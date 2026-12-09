'use strict';
/** Gắn / gỡ / chọn công ty cho dữ liệu của AppContext (tách từ AppContext.js; hành vi và chữ ký phương thức không đổi). Gắn vào AppContext.prototype. */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { sha256, writeAtomic } = require('../repo/Journal');
const { SCHEMA, decodeRows, relOf } = require('../repo/JsonStore');
const { STORAGE_USER_VERSION } = require('../repo/SqliteStore');
const { AppError } = require('../../shared/errors');
const { mismatchReason, normalizeMst, validMst, OWNED, licenseValues } = require('../licensing/company');
const { canonicalPath, canonicalCompareKey, pathsOverlap } = require('./pathUtils');

const companyBindingMethods = {
  /** Xác minh kho gắn vào trước khi Store có thể sửa schema hoặc chạy migration. */
  _verifyAttachIdentity(folder, kind, { license = this._license(), knownMst = false, unitCode = '', expectedDatabaseId = '' } = {}) {
    const safeFolder = canonicalPath(folder);
    const invalid = (message) => new AppError('INTEGRITY_ERROR', message);
    const verifyManifest = (manifest) => {
      if (manifest?.app !== 'DGVC' || manifest.schemaVersion !== SCHEMA.schemaVersion || !manifest.unitCode) {
        throw invalid('Không xác minh được dữ liệu DGVC và phiên bản lược đồ của thư mục đã chọn.');
      }
      if (unitCode && manifest.unitCode !== unitCode) {
        throw new AppError('VALIDATION_FAILED', `Thư mục này là dữ liệu của đơn vị ${manifest.unitCode}, không phải ${unitCode}.`);
      }
      const dbId = manifest.databaseId || `legacy:${manifest.installId}`;
      if (expectedDatabaseId && dbId !== expectedDatabaseId) {
        throw invalid(`Thư mục này thuộc một cơ sở dữ liệu khác (databaseId không khớp: ${dbId} ≠ ${expectedDatabaseId}).`);
      }
      return { ...manifest, databaseId: dbId };
    };
    let row; let manifest;
    try {
      if (kind === 'sqlite') {
        const { DatabaseSync } = require('node:sqlite');
        const db = new DatabaseSync(path.join(safeFolder, 'dgvc.sqlite'), { readOnly: true });
        try {
          if (db.prepare('PRAGMA user_version').get().user_version > STORAGE_USER_VERSION) {
            throw invalid('Kho SQLite dùng phiên bản mới hơn phiên bản DGVC đang chạy.');
          }
          manifest = verifyManifest(JSON.parse(db.prepare('SELECT "value" FROM "_meta" WHERE "key"=?').get('manifest')?.value ?? 'null'));
          if (license) row = db.prepare('SELECT unit_name, tax_code FROM DON_VI WHERE unit_code=?').get(manifest.unitCode);
        } finally { db.close(); }
      } else {
        manifest = verifyManifest(this._readManifest(safeFolder, kind));
        if (license) {
          const rel = relOf('DON_VI', null);
          const file = fs.readFileSync(path.join(safeFolder, rel));
          if (sha256(file) !== manifest.files?.[rel]?.sha256) throw invalid('Danh mục chủ dữ liệu không khớp với manifest.');
          const table = JSON.parse(file.toString('utf8'));
          if (table.table !== 'DON_VI') throw invalid('Danh mục chủ dữ liệu không hợp lệ.');
          row = decodeRows(table).find((unit) => unit.unit_code === manifest.unitCode);
        }
      }
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw invalid('Không đọc được thông tin định danh của kho dữ liệu đã chọn.');
    }
    if (!license) return manifest;
    if (!row || (knownMst && !validMst(normalizeMst(row.tax_code)))) throw invalid('Không xác minh được đơn vị sở hữu của kho dữ liệu.');
    const reason = mismatchReason(license, { name: row.unit_name, taxCode: row.tax_code });
    if (reason) throw new AppError('LICENSE_COMPANY_MISMATCH', reason);
    return manifest;
  },
  _assertNoFolderConflict(folder, { ignoreMst = '' } = {}, cfg = this.readConfig()) {
    const clean = canonicalPath(folder);
    for (const [mst, entry] of Object.entries(this._companyMap(cfg))) {
      if (ignoreMst && mst === ignoreMst) continue;
      if (pathsOverlap(clean, entry.dataFolder)) {
        throw new AppError('VALIDATION_FAILED', `Thư mục ${clean} trùng hoặc chồng lấn với dữ liệu của "${entry.name}" (MST ${mst}) tại ${entry.dataFolder}.`);
      }
    }
    return clean;
  },
  verifyExpiredRecoveryProfile(mst) {
    const config = this.readConfig();
    if (!config.dataFolder || config.licenseBinding?.mst !== mst) {
      throw new AppError('FORBIDDEN', 'Giấy phép hết hạn không khớp hồ sơ đang dùng.');
    }
    const kind = this.storageKind();
    const manifest = this._verifyAttachIdentity(config.dataFolder, kind, {
      license: { mstKey: mst, MST: mst, TenCty: config.licenseBinding.name },
      knownMst: true,
      unitCode: config.licenseBinding.unitCode,
      expectedDatabaseId: config.licenseBinding.databaseId || this._companyMap(config)[mst]?.databaseId || '',
    });
    return { folder: config.dataFolder, canonicalFolder: canonicalPath(config.dataFolder), kind, installId: manifest.installId, databaseId: manifest.databaseId };
  },
  /** Đơn vị chọn được khi khởi tạo (mọi đơn vị trong danh mục đi kèm, kèm hợp đồng mà đơn vị là 1 bên). */
  installableUnits() {
    const cat = this.catalog().tables; const lic = this._license();
    return cat.DON_VI.filter((u) => u.is_active).sort((a, b) => a.sign_priority - b.sign_priority).map((u) => ({
      unitCode: u.unit_code, unitName: u.unit_name, factoryName: u.factory_name || '', address: u.address || '', taxCode: u.tax_code || '',
      matchesLicense: !lic || normalizeMst(u.tax_code) === lic.mstKey,
      contracts: cat.HOP_DONG.filter((c) => c.carrier_unit_code === u.unit_code || c.customer_unit_code === u.unit_code)
        .map((c) => ({ contractCode: c.contract_code, role: c.carrier_unit_code === u.unit_code ? 'CARRIER' : 'CUSTOMER', other: c.carrier_unit_code === u.unit_code ? c.customer_unit_code : c.carrier_unit_code })) }));
  },
  /** Công ty của dữ liệu đang mở: đơn vị của bản cài trong DON_VI. */
  dataCompany() {
    const u = this.store && this.store.get('DON_VI', this.store.unitCode);
    return u ? { unitCode: u.unit_code, name: u.unit_name, taxCode: u.tax_code || '' } : null;
  },
  /** Trường hồ sơ công ty đang bị KHÓA theo giấy phép (không sửa tay): { unitCode, columns, keys, values } hoặc null khi không có giấy phép. */
  licenseOwned() {
    const lic = this._license(); if (!lic || !this.store) return null;
    const values = this.licenseValues(lic); const own = OWNED.filter((o) => values[o.col] !== undefined);
    return { unitCode: this.store.unitCode, columns: own.map((o) => o.col), keys: own.map((o) => o.key), values };
  },
  /** Lý do giấy phép `lic` (công ty đã kiểm tra) không khớp dữ liệu trên máy (so mã số thuế), hoặc null. */
  companyMismatch(lic = this._license()) {
    const d = lic && this.dataCompany();
    return d ? mismatchReason(lic, d) : null;
  },
  /**
   * Đối chiếu giấy phép ↔ dữ liệu trên máy (mỗi lần mở và sau khi cấp phép): khác mã số thuế → ném LICENSE_COMPANY_MISMATCH kèm lý do rõ.
   * Khớp (hoặc dữ liệu chưa có mã số thuế) → thông tin công ty (tên, địa chỉ, điện thoại, MST) lấy theo giấy phép khi giấy phép mới / đổi;
   * ghi nhật ký LICENSE_COMPANY_SYNC. Giữ dấu vết đối chiếu trong file cấu hình máy để Setup (chế độ Cập nhật) đối chiếu không cần mở dữ liệu.
   */
  async bindCompany({ user = { username: 'system' } } = {}) {
    const lic = this._license(); if (!lic || !this.store) return { state: 'skip' };
    const reason = this.companyMismatch(lic);
    if (reason) { const d = this.dataCompany(); throw new AppError('LICENSE_COMPANY_MISMATCH', reason, { license: { name: lic.TenCty, taxCode: lic.MST }, data: { name: d.name, taxCode: d.taxCode } }); }
    const unit = this.store.get('DON_VI', this.store.unitCode);
    const hash = crypto.createHash('sha256').update(JSON.stringify([lic.TenCty, lic.MST, lic.DiaChi, lic.SDT, lic.NhaMay])).digest('hex');
    const cfg = this.readConfig();
    // trường giấy phép sở hữu: LUÔN theo giấy phép (sửa tay hay gói dữ liệu ghi đè đều bị đưa về giá trị trong giấy phép)
    const want = this.licenseValues(lic);
    const patch = Object.fromEntries(Object.entries(want).filter(([k, v]) => (unit[k] || '') !== v));
    let synced = false; const adoptedTaxCode = !unit.tax_code && !!patch.tax_code;
    // các thay đổi theo giấy phép (để báo người dùng): [{field, label, before, after}]
    const label = Object.fromEntries(OWNED.map((o) => [o.col, o.label]));
    const changes = Object.entries(patch).map(([field, after]) => ({ field, label: label[field] || field, before: unit[field] || '', after }));
    if (Object.keys(patch).length) {
      await this.store.transaction((tx) => { const { before } = tx.update('DON_VI', unit.unit_code, patch); tx.audit('LICENSE_COMPANY_SYNC', 'DON_VI', unit.unit_code, Object.fromEntries(Object.keys(patch).map((k) => [k, before[k]])), patch, { reason: 'Thông tin công ty theo giấy phép HAK (CapPhep)' }); }, { user: user.username });
      synced = true;
    }
    const cfg2 = this.readConfig();
    const rawFolder = cfg.dataFolder || cfg2.dataFolder;
    const folder = canonicalPath(rawFolder);
    const dbId = this.store.databaseId;
    const prevMap = this._companyMap(cfg2);
    const prevEntry = prevMap[lic.mstKey] || {};
    this.writeConfig({
      ...cfg2,
      dataFolder: rawFolder,
      licenseBinding: {
        mst: lic.mstKey, name: lic.TenCty, unitCode: unit.unit_code, hash,
        dataFolder: rawFolder, canonicalPath: folder, databaseId: dbId,
      },
      companies: {
        ...prevMap,
        [lic.mstKey]: {
          ...prevEntry,
          status: 'ACTIVE',
          mst: lic.mstKey, name: lic.TenCty, unitCode: unit.unit_code,
          dataFolder: rawFolder, canonicalPath: folder, databaseId: dbId,
          storage: cfg2.storage || this.storageKind(), lastOpenedAt: new Date().toISOString(),
        },
      },
    });
    return { state: 'ok', synced, adoptedTaxCode, changes };
  },
  /** Gỡ hồ sơ công ty khỏi sổ chọn nhanh (tombstone): giữ nguyên thư mục dữ liệu, USERS, backups và giấy phép lưu trữ. */
  removeCompany(mst) {
    const cfg = this.readConfig();
    const map = this._companyMap(cfg);
    const c = map[mst];
    if (!c) throw new AppError('NOT_FOUND', 'Công ty này chưa có trong danh sách');
    const isActive = (cfg.licenseBinding?.mst === mst)
      || (cfg.dataFolder && canonicalCompareKey(cfg.dataFolder) === canonicalCompareKey(c.dataFolder));
    if (isActive && this.store) this.close();
    const nextCompanies = {
      ...map,
      [mst]: { ...c, status: 'REMOVED', removedAt: new Date().toISOString() },
    };
    if (isActive) {
      const { dataFolder, storage, licenseBinding, previousDataFolder, ...rest } = cfg;
      this.writeConfig({ ...rest, companies: nextCompanies });
    } else {
      this.writeConfig({ ...cfg, companies: nextCompanies });
    }
    return { removed: true, mst, preservedFolder: c.dataFolder, databaseId: c.databaseId || '' };
  },
  /** Trỏ lại thư mục dữ liệu của một công ty (sau khi chuyển máy / đổi ổ). Thư mục phải có dữ liệu DGVC đúng đơn vị đã ghi. */
  relinkCompany(mst, folder, { allowDifferentDatabase = false } = {}) {
    const cfg = this.readConfig(); const map = this._companyMap(cfg); const c = map[mst];
    if (!c) throw new AppError('NOT_FOUND', 'Công ty này chưa có trong danh sách');
    const cleanFolder = canonicalPath(folder);
    const hasJson = fs.existsSync(path.join(cleanFolder, 'manifest.json'));
    const hasSqlite = fs.existsSync(path.join(cleanFolder, 'dgvc.sqlite'));
    const kind = hasSqlite && (!hasJson || fs.existsSync(path.join(cleanFolder, 'STORAGE_MIGRATED.json'))) ? 'sqlite' : hasJson ? 'json' : null;
    if (!kind) throw new AppError('NOT_FOUND', `Thư mục ${folder} không có dữ liệu DGVC`);
    const manifest = this._verifyAttachIdentity(cleanFolder, kind, {
      license: { mstKey: c.mst, MST: c.mst, TenCty: c.name },
      knownMst: true,
      unitCode: c.unitCode,
      expectedDatabaseId: allowDifferentDatabase ? '' : (c.databaseId || ''),
    });
    this._assertNoFolderConflict(cleanFolder, { ignoreMst: mst }, cfg);
    const nextBinding = cfg.licenseBinding?.mst === mst
      ? { ...cfg.licenseBinding, dataFolder: folder, canonicalPath: cleanFolder, databaseId: manifest.databaseId }
      : cfg.licenseBinding;
    const nextDataFolder = cfg.licenseBinding?.mst === mst ? folder : cfg.dataFolder;
    this.writeConfig({
      ...cfg,
      ...(nextDataFolder !== undefined ? { dataFolder: nextDataFolder } : {}),
      ...(nextBinding ? { licenseBinding: nextBinding } : {}),
      companies: {
        ...map,
        [mst]: { ...c, status: 'ACTIVE', dataFolder: folder, canonicalPath: cleanFolder, databaseId: manifest.databaseId, storage: kind },
      },
    });
    return this.companies().find((x) => x.mst === mst);
  },
  /** Chọn công ty để mở: đặt thư mục dữ liệu đang dùng theo sổ công ty (chưa mở dữ liệu). */
  selectCompany(mst) {
    const c = this.companies().find((x) => x.mst === mst);
    if (!c) throw new AppError('NOT_FOUND', 'Công ty này chưa có dữ liệu trên máy');
    if (!c.exists) throw new AppError('NOT_FOUND', `Không thấy dữ liệu của "${c.name}" tại ${c.dataFolder}. Cắm lại ổ đĩa / chép thư mục về, hoặc tạo dữ liệu mới.`);
    if (this.store) this.close();
    const cfg = this.readConfig(); const { storage, ...rest } = cfg;
    const canon = canonicalPath(c.dataFolder);
    this.writeConfig({
      ...rest,
      ...(c.storage ? { storage: c.storage } : {}),
      dataFolder: c.dataFolder,
      companies: this._companyMap(cfg),
      licenseBinding: {
        mst: c.mst, name: c.name, unitCode: c.unitCode, hash: '',
        dataFolder: c.dataFolder, canonicalPath: canon,
        ...(c.databaseId ? { databaseId: c.databaseId } : {}),
      },
    });
    return c;
  },
  /** Tách dữ liệu đang dùng khỏi bản cài (KHÔNG xóa thư mục dữ liệu; vẫn còn trong sổ công ty) để lần mở sau tạo dữ liệu mới. */
  detachData() {
    if (this.store) this.close();
    const cfg = this.readConfig(); const { dataFolder, storage, licenseBinding, previousDataFolder, ...rest } = cfg;
    this.writeConfig({ ...rest, companies: this._companyMap(cfg) });
  },
  /** Thư mục dữ liệu gợi ý cho công ty trong giấy phép: Documents\DGVC_DATA nếu còn trống, ngược lại DGVC_DATA_<MST> (tránh đè dữ liệu công ty khác). */
  suggestFolder(lic = this._license()) {
    const entries = Object.values(this._companyMap());
    const busy = (f) => {
      const cf = canonicalPath(f);
      if (entries.some((c) => pathsOverlap(cf, c.dataFolder))) return true;
      return fs.existsSync(cf) && fs.readdirSync(cf).length > 0;
    };
    if (!busy(this.defaultFolder)) return this.defaultFolder;
    const base = `${this.defaultFolder}_${lic ? lic.mstKey : 'MOI'}`;
    if (!busy(base)) return base;
    for (let i = 2; i < 100; i++) if (!busy(`${base}_${i}`)) return `${base}_${i}`;
    return base;
  },
};

module.exports = { companyBindingMethods };
