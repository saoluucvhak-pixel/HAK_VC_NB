'use strict';
/** Vòng đời kho dữ liệu (đổi thư mục, nâng cấp/di chuyển JSON↔SQLite, xuất) của AppContext (tách từ AppContext.js; hành vi và chữ ký phương thức không đổi). Gắn vào AppContext.prototype. */
const { hasPendingRestore, pendingRestoreKind } = require('../repo/RestoreJournal');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { sha256, writeAtomic } = require('../repo/Journal');
const { AppError } = require('../../shared/errors');
const { canonicalPath, canonicalCompareKey, pathsOverlap, syncFolderKind } = require('./pathUtils');
const APP_VERSION = require('../../package.json').version;
/** Ngưỡng gợi ý chạy "Lưu trữ theo năm" (archive.*) khi dữ liệu phình lớn — chỉ GỢI Ý, không tự lưu trữ. */
const ARCHIVE_HINT = { phieuCanRows: 200000, auditLogRows: 500000, dbBytes: 512 * 1024 * 1024, walBytes: 64 * 1024 * 1024 };

const storageLifecycleMethods = {
  /** Kiểm tra tiền điều kiện thư mục / ổ đĩa (read-only/offline/locked) mà không tạo kho trắng. */
  preflightFolder(folder, { requireWrite = true, checkData = false } = {}) {
    if (!folder) return { ok: false, code: 'NOT_INITIALIZED', message: 'Chưa cấu hình thư mục dữ liệu.' };
    const cleanFolder = canonicalPath(folder);
    if (!fs.existsSync(cleanFolder)) {
      return { ok: false, code: 'VOLUME_OFFLINE', folder: cleanFolder, message: `Không truy cập được thư mục dữ liệu ${folder} (ổ đĩa chưa gắn hoặc đã rút). Không tạo kho trắng mới.` };
    }
    let st;
    try { st = fs.statSync(cleanFolder); } catch (e) {
      return { ok: false, code: 'VOLUME_OFFLINE', folder: cleanFolder, message: `Không đọc được thư mục dữ liệu ${folder}: ${e.message}` };
    }
    if (!st.isDirectory()) {
      return { ok: false, code: 'VALIDATION_FAILED', folder: cleanFolder, message: `${folder} không phải là thư mục.` };
    }
    if (requireWrite) {
      const probe = path.join(cleanFolder, `.dgvc-probe-${process.pid}-${crypto.randomBytes(4).toString('hex')}`);
      try {
        fs.writeFileSync(probe, 'ok', { flag: 'wx' });
      } catch (e) {
        if (['EROFS', 'EACCES', 'EPERM'].includes(e.code)) {
          return { ok: false, code: 'STORAGE_ERROR', reason: 'READ_ONLY', folder: cleanFolder, message: `Thư mục dữ liệu ${folder} chỉ đọc hoặc không có quyền ghi (${e.code}).` };
        }
        return { ok: false, code: 'STORAGE_ERROR', folder: cleanFolder, message: `Không thể ghi vào thư mục dữ liệu ${folder}: ${e.message}` };
      } finally {
        try { if (fs.existsSync(probe)) fs.rmSync(probe, { force: true }); } catch { /* bỏ qua */ }
      }
    }
    const hasJson = fs.existsSync(path.join(cleanFolder, 'manifest.json'));
    const hasSqlite = fs.existsSync(path.join(cleanFolder, 'dgvc.sqlite'));
    const pendingRestore = hasPendingRestore(cleanFolder);
    const kind = hasSqlite && (!hasJson || fs.existsSync(path.join(cleanFolder, 'STORAGE_MIGRATED.json'))) ? 'sqlite' : hasJson ? 'json' : '';
    const locked = fs.existsSync(path.join(cleanFolder, '.lock'));
    if (checkData && !hasJson && !hasSqlite && !pendingRestore) {
      return { ok: false, code: 'NOT_FOUND', folder: cleanFolder, locked, hasData: false, message: `Thư mục ${folder} không chứa dữ liệu DGVC.` };
    }
    return { ok: true, folder: cleanFolder, kind, hasData: hasJson || hasSqlite || pendingRestore, pendingRestore, locked };
  },
  /** Thông tin kho cho màn hình Cài đặt: loại kho, vùng đồng bộ, dấu chuyển, khả năng chuyển / quay lại. */
  storageInfo() {
    const kind = this.storageKind(); const folder = this.readConfig().dataFolder || '';
    let sqliteOk = true; try { require('node:sqlite'); } catch { sqliteOk = false; }
    let marker = null; try { marker = JSON.parse(fs.readFileSync(path.join(folder, 'STORAGE_MIGRATED.json'), 'utf8')); } catch { /* chưa chuyển */ }
    const sync = syncFolderKind(folder);
    const canRevert = kind === 'sqlite' && !!marker && !!this.store && this.store.dataVersion <= marker.sourceDataVersion + 1;
    return { storage: kind, dataFolder: folder, sqliteAvailable: sqliteOk, syncFolder: sync, migratedAt: marker ? marker.migratedAt : null, sourceDataVersion: marker ? marker.sourceDataVersion : null,
      canMigrate: kind === 'json' && sqliteOk && !sync, canRevert, blockedReason: kind !== 'json' ? '' : !sqliteOk ? 'Môi trường không hỗ trợ SQLite' : sync ? `Thư mục dữ liệu nằm trong vùng đồng bộ / ổ mạng (${sync}) — chuyển sang ổ cục bộ cố định (vd D:\\DGVC_DATA) trước` : '' };
  },
  /**
   * Thống kê dung lượng kho cho Cài đặt (action `storage.stats`, ADMIN, chỉ đọc):
   * { storage:'json'|'sqlite', dbBytes, walBytes, shmBytes, phieuCanRows, auditLogRows, thresholds:{…}, suggestArchive:boolean, reasons:[mã] }
   * reasons ⊂ ['PHIEU_CAN_ROWS','AUDIT_LOG_ROWS','DB_BYTES','WAL_BYTES']; suggestArchive=true → Cài đặt nên gợi ý vào Lưu trữ theo năm (archive.years / archive.preview).
   */
  storageStats() {
    if (!this.store) throw new AppError('NOT_INITIALIZED', 'Kho dữ liệu chưa mở');
    const st = this.store.storageStats();
    const reasons = [];
    if (st.phieuCanRows >= ARCHIVE_HINT.phieuCanRows) reasons.push('PHIEU_CAN_ROWS');
    if (st.auditLogRows >= ARCHIVE_HINT.auditLogRows) reasons.push('AUDIT_LOG_ROWS');
    if (st.dbBytes >= ARCHIVE_HINT.dbBytes) reasons.push('DB_BYTES');
    if (st.walBytes >= ARCHIVE_HINT.walBytes) reasons.push('WAL_BYTES');
    return { ...st, thresholds: { ...ARCHIVE_HINT }, suggestArchive: reasons.length > 0, reasons };
  },
  /** Loại kho đang dùng của bản cài này. */
  storageKind() {
    const cfg = this.readConfig();
    if (cfg.storage === 'sqlite' || cfg.storage === 'json') return cfg.storage;
    const f = cfg.dataFolder || '';
    const pendingKind = pendingRestoreKind(f);
    if (pendingKind) return pendingKind;
    if (f && fs.existsSync(path.join(f, 'manifest.json'))) return 'json'; // bản cài cũ chưa nâng cấp
    if (f && fs.existsSync(path.join(f, 'dgvc.sqlite'))) return 'sqlite';
    return this.defaultStorage; // bản cài mới
  },
  /** Đọc manifest của thư mục dữ liệu theo loại kho (không mở kho, không khóa). */
  _readManifest(folder, kind) {
    try {
      if (kind === 'sqlite') {
        const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(path.join(folder, 'dgvc.sqlite'), { readOnly: true });
        try { return JSON.parse(db.prepare('SELECT "value" FROM "_meta" WHERE "key"=?').get('manifest').value); } finally { db.close(); }
      }
      return JSON.parse(fs.readFileSync(path.join(folder, 'manifest.json'), 'utf8'));
    } catch { return null; }
  },
  /** Cập nhật phiên bản: thêm các tham số CONFIG mới của bản cài (vd VAT_RATE_OPTIONS) vào dữ liệu cũ — không đổi giá trị đang có. */
  async migrateConfig() {
    let cat; try { cat = this.catalog().tables.CONFIG || []; } catch { return []; }
    const miss = cat.filter((r) => !this.store.get('CONFIG', r.config_key));
    if (!miss.length) return [];
    await this.store.transaction((tx) => { for (const r of miss) { tx.insert('CONFIG', { ...r }); tx.audit('CONFIG_ADD', 'CONFIG', r.config_key, null, { value: r.config_value }, { reason: `cập nhật lên bản ${APP_VERSION}` }); } }, { user: 'system' });
    return miss.map((r) => r.config_key);
  },
  /** Thư mục đích (hoặc thư mục cha hiện hữu gần nhất nếu chưa tạo) phải là thư mục ghi được: thử ghi tệp nháp rồi xóa. Lỗi → STORAGE_ERROR, chưa đổi gì. */
  _assertDestWritable(dest) {
    let probeDir = dest;
    while (!fs.existsSync(probeDir)) { const up = path.dirname(probeDir); if (up === probeDir) break; probeDir = up; }
    let st; try { st = fs.statSync(probeDir); } catch (e) { throw new AppError('STORAGE_ERROR', `Không truy cập được ${probeDir}: ${e.message}`); }
    if (!st.isDirectory()) throw new AppError('STORAGE_ERROR', `${probeDir} không phải là thư mục — không thể tạo thư mục dữ liệu mới ở ${dest}`);
    const probe = path.join(probeDir, `.dgvc-probe-${process.pid}-${crypto.randomBytes(4).toString('hex')}`);
    try { fs.writeFileSync(probe, 'ok', { flag: 'wx' }); }
    catch (e) { throw new AppError('STORAGE_ERROR', `Không ghi được vào ${probeDir} (${e.code || e.message}) — chọn thư mục khác; kho hiện tại giữ nguyên`); }
    finally { try { fs.rmSync(probe, { force: true }); } catch { /* bỏ qua */ } }
  },
  /** Đổi thư mục dữ liệu (vd sang ổ D:): sao lưu an toàn → chép → mở ở chỗ mới. */
  async changeFolder({ newFolder, user }) {
    if (!newFolder) throw new AppError('VALIDATION_FAILED', 'Chọn thư mục mới');
    const cleanNew = canonicalPath(newFolder);
    if (fs.existsSync(cleanNew) && fs.readdirSync(cleanNew).length) throw new AppError('VALIDATION_FAILED', 'Thư mục mới phải trống');
    const old = this.store.root;
    // rà soát 1.8.2: thư mục mới nằm TRONG thư mục cũ (hoặc ngược lại) → chép đệ quy vào chính nó
    if (pathsOverlap(old, cleanNew)) throw new AppError('VALIDATION_FAILED', 'Thư mục mới không được nằm trong thư mục dữ liệu hiện tại (hoặc chứa nó) — chọn một thư mục riêng, vd D:\\DGVC_DATA');
    // kho SQLite (WAL, -shm) không chịu được trình đồng bộ đám mây / ổ mạng — cùng quy tắc chặn với chuyển JSON→SQLite ở storageInfo()
    const isSqlite = this.storageKind() === 'sqlite';
    const syncNew = isSqlite ? (syncFolderKind(newFolder) || syncFolderKind(cleanNew)) : '';
    if (syncNew) throw new AppError('BUSINESS_RULE', `Thư mục mới nằm trong vùng đồng bộ / ổ mạng (${syncNew}) — kho SQLite không chạy an toàn ở đó. Chọn ổ cục bộ cố định (vd D:\\DGVC_DATA)`, { code: 'E_STORAGE_BLOCKED' });
    // tiền điều kiện quyền ghi: kiểm TRƯỚC khi sao lưu an toàn / ghi nhật ký / đóng kho (thất bại sớm thì kho đang dùng không bị đụng tới)
    this._assertDestWritable(cleanNew);
    const cfgBefore = this.readConfig();
    const curMst = cfgBefore.licenseBinding?.mst || '';
    this._assertNoFolderConflict(cleanNew, { ignoreMst: curMst }, cfgBefore);
    await this.svc.backup.backup({ kind: 'safety', note: 'truoc-doi-thu-muc', user });
    const existed = fs.existsSync(cleanNew);
    await this.store.transaction((tx) => tx.audit('CHANGE_FOLDER', 'DATA', 'dataFolder', { dataFolder: old }, { dataFolder: cleanNew }), { user: user.username });
    const dbId = this.store.databaseId;
    if (typeof this.store.checkpoint === 'function') this.store.checkpoint();
    this.close();
    try {
      fs.mkdirSync(cleanNew, { recursive: true });
      for (const e of fs.readdirSync(old)) if (e !== '.lock' && !/\.sqlite-(wal|shm)$/.test(e)) fs.cpSync(path.join(old, e), path.join(cleanNew, e), { recursive: true }); // SQLite: đã đóng + checkpoint nên chép tệp .sqlite là nhất quán
    } catch (e) {
      // chép lỗi (đầy ổ, rút USB, quyền…) → bỏ bản chép dở, giữ cấu hình, MỞ LẠI kho cũ rồi báo lỗi
      try { if (existed) { for (const x of fs.readdirSync(cleanNew)) fs.rmSync(path.join(cleanNew, x), { recursive: true, force: true }); } else fs.rmSync(cleanNew, { recursive: true, force: true }); } catch { /* cố hết sức */ }
      try { this.open(); } catch (e2) { throw new AppError('STORAGE_ERROR', `Không chép được sang ${cleanNew} (${e.message}) và không mở lại được thư mục cũ ${old}: ${e2.message} — khởi động lại phần mềm`); }
      try { await this.store.transaction((tx) => tx.audit('CHANGE_FOLDER_FAILED', 'DATA', 'dataFolder', null, { dataFolder: cleanNew, error: e.message }), { user: user.username }); } catch { /* chỉ nhật ký */ }
      throw new AppError('STORAGE_ERROR', `Không chép được dữ liệu sang ${cleanNew}: ${e.message} — vẫn dùng thư mục cũ ${old}`);
    }
    const cfg0 = this.readConfig();
    const nextCompanies = { ...this._companyMap(cfg0) };
    const oldKey = canonicalCompareKey(old);
    for (const [mst, entry] of Object.entries(nextCompanies)) {
      if (canonicalCompareKey(entry.dataFolder) === oldKey || (curMst && mst === curMst)) {
        nextCompanies[mst] = { ...entry, dataFolder: newFolder, canonicalPath: cleanNew, databaseId: entry.databaseId || dbId };
      }
    }
    const nextBinding = cfg0.licenseBinding
      ? { ...cfg0.licenseBinding, dataFolder: newFolder, canonicalPath: cleanNew, databaseId: cfg0.licenseBinding.databaseId || dbId }
      : undefined;
    try {
      this.writeConfig({
        ...cfg0,
        ...(Object.keys(nextCompanies).length ? { companies: nextCompanies } : {}),
        ...(nextBinding ? { licenseBinding: nextBinding } : {}),
        dataFolder: newFolder,
        previousDataFolder: old,
      });
    } catch (e) {
      try { if (existed) { for (const x of fs.readdirSync(cleanNew)) fs.rmSync(path.join(cleanNew, x), { recursive: true, force: true }); } else fs.rmSync(cleanNew, { recursive: true, force: true }); } catch { /* cố hết sức */ }
      try { this.open(); } catch { /* báo lỗi gốc */ }
      throw new AppError('STORAGE_ERROR', `Không lưu được cấu hình thư mục mới ${newFolder}: ${e.message} — vẫn dùng thư mục cũ ${old}`);
    }
    try { this.open(); } catch (e) { // mở ở chỗ mới lỗi (khóa .lock, tệp hỏng…) → dọn thư mục mới tạo, trả cấu hình về thư mục cũ và mở lại
      try { if (existed) { for (const x of fs.readdirSync(cleanNew)) fs.rmSync(path.join(cleanNew, x), { recursive: true, force: true }); } else fs.rmSync(cleanNew, { recursive: true, force: true }); } catch { /* cố hết sức */ }
      this.writeConfig(cfg0); try { this.open(); } catch { /* ném lỗi gốc bên dưới */ }
      throw new AppError('STORAGE_ERROR', `Đã chép sang ${newFolder} nhưng không mở được kho ở đó: ${e.message} — vẫn dùng thư mục cũ ${old}`);
    }
    return { dataFolder: newFolder, previousDataFolder: old, note: 'Thư mục cũ vẫn giữ nguyên — xóa tay khi đã kiểm tra xong' };
  },
  /**
   * Trạng thái nâng cấp kho (JSON→SQLite) THEO TỪNG CÔNG TY — không dùng cờ toàn cục: công ty A thất bại không được làm công ty B bị bỏ qua,
   * và trạng thái của A không được dùng cho B. Công ty có sổ (theo MST) → ghi trong `companies[mst].storageUpgrade`; bản cài cũ chưa có MST →
   * ghi `storageUpgrade` kèm `folder` và chỉ áp dụng khi đúng thư mục dữ liệu đang mở. Cờ toàn cục cũ (không `folder`) của công ty có MST bị bỏ qua.
   * Gọi không tham số → đọc; có `record` → ghi. Trả về bản ghi hiện hành hoặc null.
   */
  _storageUpgradeRecord(record) {
    const cfg = this.readConfig();
    const mst = cfg.licenseBinding && cfg.licenseBinding.mst;
    const map = this._companyMap(cfg);
    if (mst && map[mst]) {
      if (record === undefined) return map[mst].storageUpgrade || null;
      const { storageUpgrade: _legacy, ...rest } = cfg;
      this.writeConfig({ ...rest, companies: { ...map, [mst]: { ...map[mst], storageUpgrade: record } } });
      return record;
    }
    const folder = cfg.dataFolder || '';
    if (record === undefined) { const t = cfg.storageUpgrade; return t && t.folder && t.folder === folder ? t : null; }
    this.writeConfig({ ...cfg, storageUpgrade: { ...record, folder } });
    return record;
  },
  /**
   * Nâng cấp TỰ ĐỘNG bản cài cũ (kho JSON) sang SQLite — gọi một lần lúc khởi động. An toàn: sao lưu trước, đối chiếu từng bảng và từng kỳ đã chốt,
   * kho JSON cũ được giữ nguyên làm dự phòng; lỗi bất kỳ → vẫn dùng JSON. Không làm khi thư mục dữ liệu nằm trong vùng đồng bộ / ổ mạng.
   * Đã thất bại ở đúng bản app này thì không thử lại (tránh vòng lặp) — vẫn chuyển tay được ở Cài đặt.
   */
  async autoUpgradeStorage() {
    if (!this.store || this.storageKind() !== 'json') return { state: 'skip' };
    const info = this.storageInfo();
    if (!info.sqliteAvailable) return { state: 'skip', reason: 'no-sqlite' };
    if (info.syncFolder) { this.storageNotice = { level: 'warn', message: `Dữ liệu đang ở thư mục đồng bộ / ổ mạng (${info.syncFolder}) nên chưa dùng được kho SQLite. Chuyển thư mục dữ liệu sang ổ cục bộ (vd D:\\DGVC_DATA) trong Cài đặt để app tự nâng cấp.` }; return { state: 'blocked' }; }
    const tried = this._storageUpgradeRecord();
    if (tried && tried.state === 'failed' && tried.version === APP_VERSION) return { state: 'skip', reason: 'failed-before' };
    try {
      await this.migrateStorage({ user: { username: 'system' } });
      this._storageUpgradeRecord({ state: 'done', at: new Date().toISOString(), version: APP_VERSION });
      this.storageNotice = { level: 'ok', message: 'Dữ liệu đã được nâng cấp sang kho SQLite (đã sao lưu và đối chiếu; kho JSON cũ được giữ làm dự phòng).' };
      return { state: 'done' };
    } catch (e) {
      this._storageUpgradeRecord({ state: 'failed', at: new Date().toISOString(), version: APP_VERSION, message: e.message });
      this.storageNotice = { level: 'warn', message: `Chưa nâng cấp được sang SQLite (${e.message}). Vẫn dùng kho JSON — dữ liệu an toàn.` };
      if (!this.store) { try { this.open(); } catch { /* báo ở nơi gọi */ } }
      return { state: 'failed', error: e.message };
    }
  },
  /**
   * SAO LƯU PHỤ (JSON) để GỬI MÁY KHÁC: một file .zip duy nhất gồm manifest.json + tables/ + snapshot-info.json (đọc được trên mọi bản, không phụ thuộc kho SQLite).
   * Máy nhận dùng "Khôi phục từ file…" chọn đúng file này.
   */
  async exportJsonShare({ file, user = { username: 'system' } }) {
    if (!file) throw new AppError('VALIDATION_FAILED', 'Chọn nơi lưu file');
    const AdmZip = require('adm-zip'); const tmp = path.join(os.tmpdir(), `dgvc-share-${process.pid}-${Date.now()}`);
    try {
      if (this.storageKind() === 'sqlite') await this.exportStorageToJson({ dest: tmp }); else await this.svc.backup.exportJsonFolder({ dest: tmp, user });
      const m = JSON.parse(fs.readFileSync(path.join(tmp, 'manifest.json'), 'utf8'));
      if (!fs.existsSync(path.join(tmp, 'snapshot-info.json'))) fs.writeFileSync(path.join(tmp, 'snapshot-info.json'), JSON.stringify({ app: 'DGVC', source: 'sqlite', exportedAt: new Date().toISOString(), exportedBy: user.username, dataVersion: m.dataVersion, schemaVersion: m.schemaVersion, installId: m.installId, unitCode: m.unitCode, appVersion: APP_VERSION }, null, 1));
      const zip = new AdmZip(); zip.addLocalFolder(tmp);
      require('../services/BackupService').addSidecar(zip, tmp, true); // sidecar.json: máy nhận khôi phục đúng dữ liệu Thuê vận chuyển (thiếu → bị coi là bản cũ và bỏ qua)
      zip.addFile('backup-info.json', Buffer.from(JSON.stringify({ app: 'DGVC', kind: 'json-share', note: 'sao lưu phụ JSON gửi máy khác', createdAt: new Date().toISOString(), createdBy: user.username, installId: m.installId, unitCode: m.unitCode, dataVersion: m.dataVersion }, null, 1)));
      const out = file.toLowerCase().endsWith('.zip') ? file : `${file}.zip`; fs.mkdirSync(path.dirname(out), { recursive: true });
      const buf = zip.toBuffer(); fs.writeFileSync(`${out}.part`, buf); fs.renameSync(`${out}.part`, out);
      return { ok: true, file: out, sizeBytes: buf.length, unitCode: m.unitCode, dataVersion: m.dataVersion };
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  },
  /**
   * Chuyển bản cài sang kho SQLite (giai đoạn 2: CHƯA có nút trên giao diện — gọi từ công cụ dòng lệnh / thí điểm có kiểm soát).
   * Đóng kho JSON → di chuyển + kiểm chứng (kho JSON nguồn nguyên vẹn) → điểm chốt = ghi cấu hình `storage:'sqlite'` (nguyên tử) → mở từ SQLite + audit.
   * Lỗi ở bất kỳ bước nào → mở lại kho JSON như cũ, ném lỗi. dryRun: chỉ kiểm chứng, không đổi gì.
   */
  async migrateStorage({ user = { username: 'system' }, dryRun = false } = {}) {
    if (this.storageKind() === 'sqlite') throw new AppError('VALIDATION_FAILED', 'Bản cài đã dùng kho SQLite');
    const cfgBefore = this.readConfig();
    const { dataFolder } = cfgBefore; if (!dataFolder) throw new AppError('NOT_INITIALIZED', 'Bản cài chưa khởi tạo');
    const blocked = this.storageInfo().blockedReason; if (blocked) throw new AppError('BUSINESS_RULE', blocked, { code: 'E_STORAGE_BLOCKED' });
    const { migrateJsonToSqlite } = require('../repo/migrate/migrate');
    const sessions = this.svc ? this.svc.auth.sessions : null;
    this.close();
    let res;
    try { res = await migrateJsonToSqlite({ root: dataFolder, dryRun, user: user.username }); }
    catch (e) { this.open(); throw e; }
    if (dryRun) { this.open(); return res; }
    try {
      this.writeConfig(this._withRegistryStorage({ ...cfgBefore, storage: 'sqlite', sqliteMigratedAt: res.report.startedAt, jsonSourceManifestSha256: res.report.source.manifestSha256 })); // ĐIỂM CHỐT
      this.open();
    } catch (e) {
      try { this.close(); } catch { /* chưa mở */ }
      try { this.writeConfig(cfgBefore); } catch { /* giữ được bản ghi trước */ }
      try { this.open(); } catch { /* ném lỗi gốc */ }
      throw e;
    }
    if (sessions) this.svc.auth.sessions = sessions;
    await this.store.transaction((tx) => tx.audit('MIGRATE_STORAGE', 'DATA', 'storage', { storage: 'json', dataVersion: res.report.source.dataVersion }, { storage: 'sqlite', rows: res.report.verification.rows, fingerprint: res.report.verification.fingerprint }, { reason: 'chuyển kho JSON → SQLite' }), { user: user.username });
    return res;
  },
  /**
   * Đường lui về JSON. Chưa có giao dịch mới trên SQLite (dataVersion = mốc lúc chuyển) → chỉ đổi cấu hình về `json` (kho JSON đóng băng trùng khớp, kiểm SHA-256 manifest).
   * Đã có giao dịch mới → kho JSON cũ KHÔNG có chúng: phải xuất ngược (exportStorageToJson) rồi dùng "Dùng dữ liệu có sẵn" trỏ vào thư mục xuất.
   */
  async revertStorage({ user = { username: 'system' } } = {}) {
    if (this.storageKind() !== 'sqlite') throw new AppError('VALIDATION_FAILED', 'Bản cài đang dùng kho JSON');
    const cfg = this.readConfig(); const root = this.store.root;
    const marker = JSON.parse(fs.readFileSync(path.join(root, 'STORAGE_MIGRATED.json'), 'utf8'));
    // dataVersion sau chuyển = mốc nguồn + 1 (giao dịch audit MIGRATE_STORAGE); lớn hơn nghĩa là đã có giao dịch mới
    if (this.store.dataVersion > marker.sourceDataVersion + 1) throw new AppError('BUSINESS_RULE', 'Đã có giao dịch mới trên SQLite mà kho JSON cũ không có — hãy xuất ngược SQLite → JSON (exportStorageToJson) rồi trỏ vào thư mục xuất', { code: 'E_NEW_TRANSACTIONS' });
    const mp = path.join(root, 'manifest.json'); const sha = crypto.createHash('sha256').update(fs.readFileSync(mp)).digest('hex');
    if (sha !== marker.sourceManifestSha256) throw new AppError('INTEGRITY_ERROR', 'Kho JSON cũ đã bị thay đổi sau khi chuyển — không dùng làm đường lui');
    this.close();
    this.writeConfig(this._withRegistryStorage({ ...cfg, storage: 'json' }));
    this.open();
    await this.store.transaction((tx) => tx.audit('REVERT_STORAGE', 'DATA', 'storage', { storage: 'sqlite' }, { storage: 'json' }, { reason: 'quay lại kho JSON' }), { user: user.username });
    return { storage: 'json', dataVersion: this.store.dataVersion };
  },
  /** Sao lưu JSON ra thư mục trống (kho JSON: bản chụp manifest.json + tables/; kho SQLite: xuất ngược có kiểm chứng). */
  async exportJsonSnapshot({ dest, user = { username: 'system' } }) {
    if (this.storageKind() === 'sqlite') return this.exportStorageToJson({ dest });
    return this.svc.backup.exportJsonFolder({ dest, user });
  },
  /**
   * Xuất ngược SQLite → thư mục JSON mới (bản chụp nhất quán + kiểm chứng). Không đổi cấu hình và KHÔNG đóng kho đang dùng:
   * chụp ảnh DB (VACUUM INTO) sang thư mục tạm rồi xuất từ ảnh đó — người dùng vẫn thao tác bình thường trong lúc xuất.
   */
  async exportStorageToJson({ dest }) {
    if (this.storageKind() !== 'sqlite') throw new AppError('VALIDATION_FAILED', 'Bản cài đang dùng kho JSON');
    const { exportSqliteToJson } = require('../repo/migrate/migrate');
    await this.store.queue; // chờ giao dịch đang ghi xong
    const tmpRoot = path.join(os.tmpdir(), `dgvc-snap-${process.pid}-${Date.now()}`); fs.mkdirSync(tmpRoot, { recursive: true });
    try {
      this.store.snapshotDbTo(path.join(tmpRoot, 'dgvc.sqlite')); const out = await exportSqliteToJson({ root: tmpRoot, dest });
      // dữ liệu Thuê vận chuyển + năm lưu trữ nằm ngoài kho (cạnh dgvc.sqlite): mang theo, nếu không thư mục JSON xuất ra rồi khôi phục sẽ mất các đợt nạp (luôn tạo thư mục, kể cả rỗng)
      const { listSidecar, SIDE_DIRS } = require('../services/BackupService');
      for (const dir of SIDE_DIRS) fs.mkdirSync(path.join(dest, dir), { recursive: true });
      for (const name of listSidecar(this.store.root)) { const to = path.join(dest, name); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(path.join(this.store.root, name), to); }
      return out;
    } finally { fs.rmSync(tmpRoot, { recursive: true, force: true }); }
  },
};

module.exports = { storageLifecycleMethods };
