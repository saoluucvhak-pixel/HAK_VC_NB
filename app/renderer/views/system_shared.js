'use strict';
/* Cài đặt/Công ty — phần dùng chung (sửa xe, sao lưu, kho, lưu trữ, biểu mẫu công ty) (tách từ views/system.js; hành vi, data-testid và router action không đổi) */
(function () {
  const D = window.DGVC; const { h } = D;
  // ───────── Sửa xe (Cài đặt → Đơn vị & xe) ─────────
  async function vehicleEdit(x, reminder) {
    const back = () => D.go('vehicles'); // sửa xe chỉ mở được từ màn Xe
    const u = await D.api('vehicles.usage', { plateNo: x.plate_no });
    const used = [u.tickets ? `${D.vn(u.tickets)} phiếu cân` : '', u.fuelRows ? `${D.vn(u.fuelRows)} dòng dầu` : '', u.contracts.length ? `hợp đồng ${u.contracts.join(', ')}` : '', u.periodLines ? 'kết quả kỳ tính' : ''].filter(Boolean);
    const f = D.form([
      { key: 'plateNo', label: 'Biển số', readonly: true },
      { key: 'ownerUnitCode', label: 'Chủ xe (nhóm xe)', type: 'select', options: D.unitOptions() },
      { key: 'payloadTon', label: 'Trọng tải xe (tấn)', type: 'number', max: 100, hint: 'vd 18 hoặc 18,5 tấn' },
      { key: 'volumeM3', label: 'Thể tích thùng (m³)', type: 'number', max: 500, hint: 'vd 57,82 m³ (dấu phẩy) — dùng quy đổi tuyến m³' },
      { key: 'fuelCode', label: 'Mã xe trong bảng kê dầu', hint: 'vd DH_92H00057' },
      { key: 'note', label: 'Ghi chú', full: true }
    ], {
      plateNo: x.plate_no,
      ownerUnitCode: x.owner_unit_code,
      payloadTon: x.payload_ton != null ? x.payload_ton : '',
      volumeM3: x.volume_m3 != null ? x.volume_m3 : '',
      fuelCode: x.fuel_code,
      note: x.note
    });
    const info = h('p', { class: 'small u-m-10_0_0' }, used.length ? `Xe đang có: ${used.join(' · ')}.` : 'Xe chưa dùng ở đâu (chưa có phiếu cân, dòng dầu, hợp đồng).',
      u.canRename ? ' Sửa được biển số.' : ' Đã có phiếu cân / kỳ tính nên KHÔNG sửa được biển số — nếu nhập nhầm xe: thêm xe đúng rồi Ngừng dùng xe này.');
    const rename = () => D.formModal({ title: `Sửa biển số ${x.plate_no}`, fields: [{ key: 'newPlateNo', label: 'Biển số đúng', required: true, hint: 'vd 92H-00057' }, { key: 'reason', label: 'Lý do', full: true }], values: { reason: 'Nhập nhầm biển số' },
      submit: async (val) => { const r = await D.api('vehicles.rename', { plateNo: x.plate_no, newPlateNo: val.newPlateNo, reason: val.reason, rowVersion: x.row_version });
        D.toast(`Đã sửa biển số ${r.from} → ${r.to}${r.contractRows ? ` · chuyển ${r.contractRows} dòng phạm vi hợp đồng` : ''}${r.fuelRows ? ` · ${r.fuelRows} dòng dầu` : ''}`, 'ok', 8000); reminder(r); back(); } });
    D.modal({ title: `Xe ${x.plate_no}`, body: h('div', {}, f, info), actions: [
      ...(u.canRename ? [{ label: 'Sửa biển số…', run: () => { rename(); return true; } }] : []),
      ...(!used.length ? [{ label: 'Xóa xe nhập nhầm', danger: true, run: async () => { if (!(await D.confirm({ title: 'Xóa xe', message: `Xóa hẳn xe ${x.plate_no} khỏi danh mục?`, danger: true }))) return false;
        reminder(await D.api('vehicles.delete', { plateNo: x.plate_no, reason: 'Nhập nhầm' })); D.toast(`Đã xóa xe ${x.plate_no}`, 'ok'); back(); return true; } }] : []),
      { label: x.is_active ? 'Ngừng dùng' : 'Dùng lại', run: async () => { reminder(await D.api('vehicles.setActive', { plateNo: x.plate_no, active: !x.is_active, rowVersion: x.row_version })); back(); return true; } },
      { label: 'Lưu', primary: true, run: async () => { const val = f.values(); reminder(await D.api('vehicles.save', { record: { ...val, plateNo: x.plate_no }, rowVersion: x.row_version })); D.toast('Đã lưu xe', 'ok'); back(); return true; } }] });
  }

  // ───────── Lưu trữ theo năm (bản 1.2.5) ─────────
  /** SAO LƯU PHỤ (JSON) để GỬI MÁY KHÁC: một file .zip; máy nhận dùng "Khôi phục từ file…". */
  async function backupJson() {
    const unit = D.state.boot.install.unitCode; const day = D.today().replace(/-/g, '');
    const f = await D.pickFile({ title: 'Lưu file sao lưu JSON để gửi máy khác', save: true, defaultPath: `DGVC_JSON_${unit}_${day}.zip`, filters: [{ name: 'Sao lưu JSON (.zip)', extensions: ['zip'] }] }); if (!f) return;
    let r; try { r = await D.api('data.exportJson', { file: f }); } catch { return; }
    D.toast(`Đã lưu ${r.file} — gửi file này cho máy khác, máy nhận bấm "Khôi phục từ file…"`, 'ok', 12000);
  }

  /** Khôi phục từ MỘT FILE tự chọn (.zip sao lưu hoặc manifest.json của thư mục dữ liệu JSON): xem trước thông tin → xác nhận có lý do → khôi phục. */
  async function restoreFromFile() {
    const file = await D.pickFile({ title: 'Chọn file sao lưu (.zip) hoặc manifest.json của thư mục dữ liệu JSON', filters: [{ name: 'Sao lưu DGVC (.zip, manifest.json)', extensions: ['zip', 'json'] }] });
    if (!file) return;
    let i; try { i = await D.api('data.inspectBackup', { file }); } catch { return; }
    if (!i.canRestore) { D.modal({ title: 'Không khôi phục được file này', body: h('div', {}, h('p', {}, i.problem), h('p', { class: 'small mono' }, file)), actions: [{ label: 'Đóng', primary: true, run: () => true }] }); return; }
    const reason = await D.confirm({ title: 'Khôi phục từ file', danger: true, reason: true, okLabel: 'Khôi phục',
      message: `File: ${file}\nĐơn vị ${i.unitCode} · phiên bản dữ liệu ${i.dataVersion}${i.createdAt ? ` · lập lúc ${D.dt(i.createdAt)}` : ''} · ${i.storageFormat === 'sqlite' ? 'kho SQLite' : 'kho JSON'}.\n`
        + (i.needsOtherInstallConfirm ? 'Bản sao lưu đến từ kho khác cùng đơn vị. Chỉ tiếp tục nếu bạn xác nhận đúng nguồn. ' : '')
        + (i.manifestVersion === 1 ? 'Bản sao lưu cũ chưa có Manifest V2. Kiểm tra nguồn tệp trước khi xác nhận.\n' : '')
        + (i.subcontractNote ? `${i.subcontractNote}.\n` : '')
        + 'APP sao lưu an toàn hiện trạng trước khi thay.' });
    if (!reason) return;
    let rr; try { rr = await D.api('data.restore', { file, reason, allowOtherInstall: !!i.needsOtherInstallConfirm }); } catch { return; }
    D.toast(`Đã khôi phục từ file${rr && rr.subcontractFiles != null ? ` · Thuê vận chuyển: ${rr.subcontractFiles} tệp · năm lưu trữ: ${rr.archiveFiles || 0} tệp` : ' · dữ liệu Thuê vận chuyển và năm lưu trữ giữ nguyên (bản sao lưu chưa có phần này)'}`, 'ok', 7000); await D.refreshBoot(); D.go('dashboard');
  }

  /** Kho lưu trữ (thí điểm SQLite) — chỉ ADMIN. Mặc định vẫn là kho JSON; chuyển là thao tác chủ động, có chạy thử, có đường lui. */
  async function storageCard() {
    const d = await D.api('storage.info', {}, { quiet: true }).catch(() => null);
    if (!d) return null;
    const again = async () => { await D.refreshBoot(); D.go('settings', { tab: 'backup' }); };
    const result = (r) => h('div', {},
      h('p', {}, r.verified ? D.tag('ok', r.dryRun ? 'Chạy thử đạt' : 'Đã chuyển và kiểm chứng') : D.tag('err', 'Không đạt'),
        ` Kho JSON nguồn ${r.sourceUnchanged ? 'nguyên vẹn' : 'đã đổi (!)'}.`, r.safetyBackup ? ` Bản sao an toàn: ${r.safetyBackup}` : ''),
      h('p', { class: 'small mono' }, Object.entries(r.rows || {}).filter(([, n]) => n).map(([t, n]) => `${t}: ${D.vn(n)}`).join(' · ')),
      h('p', { class: 'small' }, `Đã đối chiếu số dòng, dấu vân tay từng bảng, bộ đếm sinh mã và tổng của ${Object.keys(r.closedPeriods || {}).length} kỳ đã chốt.`));
    const migrate = async (dryRun) => {
      if (!dryRun && !(await D.confirm({ title: 'Nâng cấp sang kho SQLite', danger: true,
        message: 'APP sao lưu an toàn, dựng kho SQLite, đối chiếu từng bảng và từng kỳ đã chốt rồi mới chuyển. Kho JSON cũ được giữ nguyên làm dự phòng.' }))) return;
      let r; try { r = await D.api('storage.migrate', { dryRun }); } catch { return; }
      D.modal({ title: dryRun ? 'Kết quả chạy thử' : 'Kết quả chuyển kho', wide: true, body: result(r), actions: [{ label: 'Đóng', primary: true, run: async () => { if (!dryRun) await again(); return true; } }] });
    };
    const adv = h('details', { class: 'storage-adv' }, h('summary', { class: 'storage-sum' }, 'Nâng cao (kỹ thuật)'),
      h('div', { class: 'btns' },
        d.storage === 'json' ? h('button', { class: 'btn', disabled: !d.canMigrate, onclick: () => migrate(true) }, 'Chạy thử chuyển sang SQLite (không đổi gì)') : null,
        d.storage === 'sqlite' && d.canRevert ? h('button', { class: 'btn', onclick: async () => { if (!(await D.confirm({ title: 'Quay lại kho JSON', message: 'Dùng lại kho JSON cũ (đã đóng băng, trùng khớp với SQLite vì chưa có giao dịch mới).' }))) return; try { await D.api('storage.revert', {}); } catch { return; } await again(); } }, 'Quay lại kho JSON') : null,
        d.storage === 'sqlite' ? h('button', { class: 'btn', onclick: async () => { const f = await D.pickFolder('Chọn thư mục TRỐNG để xuất ngược ra JSON'); if (!f) return; try { const r = await D.api('storage.exportJson', { dest: f }); D.toast(`Đã xuất JSON ra ${r.dest} và kiểm chứng đạt`, 'ok', 9000); } catch { /* lỗi đã hiện */ } } }, 'Xuất ngược ra thư mục JSON') : null));
    return h('div', { class: 'card storage-card' }, h('h2', {}, 'Kho dữ liệu'),
      h('p', {}, 'Máy đang lưu dữ liệu bằng: ', D.tag(d.storage === 'sqlite' ? 'ok' : 'warn', d.storage === 'sqlite' ? 'SQLite (kho chính)' : 'JSON (kho cũ)'),
        d.migratedAt ? ` · nâng cấp lúc ${D.dt(d.migratedAt)}` : ''),
      h('p', { class: 'small muted' }, 'SQLite là kho chính và máy tự sao lưu mỗi ngày. JSON chỉ là sao lưu phụ để gửi máy khác.'),
      d.storage === 'json' ? h('p', {}, D.tag('warn', 'Cần nâng cấp'), ` ${d.blockedReason || 'App sẽ tự nâng cấp sang SQLite khi mở lại; hoặc bấm nút bên dưới.'}`) : null,
      d.storage === 'json' && d.canMigrate ? h('div', { class: 'btns' }, h('button', { class: 'btn primary', onclick: () => migrate(false) }, 'Nâng cấp sang SQLite ngay')) : null,
      adv);
  }

  async function archiveCard() {
    const d = await D.api('archive.years', {}, { quiet: true }).catch(() => null);
    if (!d) return null;
    const st = await D.api('storage.stats', {}, { quiet: true }).catch(() => null); // 1.14.0: gợi ý chủ động lưu trữ khi dữ liệu phình
    const REASON_TXT = { PHIEU_CAN_ROWS: 'số phiếu cân lớn', AUDIT_LOG_ROWS: 'nhật ký thao tác lớn', DB_BYTES: 'tệp dữ liệu lớn', WAL_BYTES: 'tệp ghi tạm (-wal) lớn' };
    const mb = (b) => `${D.vn(Math.round((b || 0) / 1048576 * 10) / 10)} MB`;
    const hint = st ? h('p', { class: 'small', role: 'status', 'data-testid': 'storage-hint' },
      st.suggestArchive ? [D.tag('warn', `Nên lưu trữ năm cũ: ${(st.reasons || []).map((r) => REASON_TXT[r] || r).join(', ')}`), ' '] : null,
      `Kho ${st.storage === 'sqlite' ? 'SQLite' : 'JSON'}: ${D.vn(st.phieuCanRows)} phiếu cân, ${D.vn(st.auditLogRows)} dòng nhật ký${st.storage === 'sqlite' ? `, dữ liệu ${mb(st.dbBytes)}, tệp ghi tạm ${mb(st.walBytes)}` : ''}.`) : null;
    const again = () => D.go('settings', { tab: 'backup' });
    const doArchive = async (y) => {
      const pv = await D.api('archive.preview', { year: y });
      const reason = h('textarea', { rows: 2, 'aria-label': 'Lý do lưu trữ' }); reason.value = `Lưu trữ dữ liệu đến hết năm ${y}`;
      const C = pv.counts;
      D.modal({ title: `Lưu trữ đến hết năm ${y}`, wide: true, body: h('div', {},
        h('p', {}, 'Chuyển khỏi kho đang dùng: ', h('b', {}, `${D.vn(pv.tickets)} phiếu cân, ${D.vn(pv.fuel)} dòng dầu, ${D.vn(pv.periods)} kỳ tính`), ` (kèm kết quả kỳ, ${D.vn(C.AUDIT_LOG || 0)} dòng lịch sử thao tác). Mở app sẽ không nạp các dữ liệu này nữa.`),
        h('p', { class: 'small' }, 'Xem / in lại: báo cáo theo khoảng ngày của năm này tự mở ở chế độ chỉ xem. Muốn nhập / sửa: bấm "Mở lại năm". App sao lưu an toàn trước, rồi ghi 1 file lưu trữ riêng (chép ra USB / Google Drive nếu đã bật).'),
        pv.checks.length ? D.issueList(pv.checks) : h('p', {}, D.tag('ok', 'Không có cảnh báo')),
        h('label', { class: 'field full' }, h('span', {}, 'Lý do'), reason)),
      actions: [{ label: 'Hủy', run: () => true }, { label: `Lưu trữ đến hết năm ${y}`, primary: true, run: async () => {
        const r = await D.api('archive.archive', { year: y, reason: reason.value });
        D.toast(`Đã lưu trữ đến hết năm ${y} · file ${r.zip.split(/[\\/]/).pop()}${r.mirrored ? (r.mirrored.ok ? ' · đã chép ra ngoài' : ` · ${r.mirrored.message}`) : ''}`, 'ok', 10000); again(); return true; } }] });
    };
    const reopen = async (y) => {
      const reason = await D.confirm({ title: `Mở lại năm ${y}`, message: `Đưa toàn bộ dữ liệu năm ${y} trở lại kho đang dùng (nhập / sửa được; mở app sẽ nạp lại năm này). Lưu trữ lại lúc nào cũng được.`, reason: true });
      if (!reason) return; await D.api('archive.reopen', { year: y, reason }); D.toast(`Đã mở lại năm ${y}`, 'ok'); again();
    };
    const loadFile = async () => { const f = await D.pickFile({ title: 'Chọn file lưu trữ năm (DGVC_..._LUU_TRU_DEN_HET_NAM_….zip)', filters: [{ name: 'File lưu trữ', extensions: ['zip'] }] }); if (!f) return; const r = await D.api('archive.restoreFile', { file: f }); D.toast(`Đã nạp lưu trữ năm ${r.year}`, 'ok'); again(); };
    const status = (r) => (r.archived ? [D.tag('info', r.archive.folderOk ? 'Đã lưu trữ' : 'Thiếu thư mục lưu trữ'), r.mounted ? [' ', D.tag('warn', 'đang xem')] : '']
      : r.live.tickets + r.live.fuel + r.live.periods ? D.tag('ok', 'Đang dùng') : h('span', { class: 'muted' }, '—'));
    return h('div', { class: 'card' }, h('h2', {}, 'Lưu trữ theo năm'),
      hint,
      h('p', { class: 'small' }, 'Năm cũ đã làm xong nên lưu trữ: mở app nhanh hơn, tốn ít bộ nhớ, bản sao lưu hằng ngày nhỏ (chỉ năm đang làm + danh mục). Năm lưu trữ vẫn xem / in lại được (tự mở chế độ chỉ xem) và mở lại được khi cần sửa.'),
      D.table({ rows: d.items, empty: 'Chưa có dữ liệu', columns: [{ key: 'year', label: 'Năm' }, { key: 's', label: 'Trạng thái', render: status },
        { key: 't', label: 'Phiếu cân', num: true, render: (r) => D.vn(r.archived ? r.archive.counts.PHIEU_CAN : r.live.tickets) + (r.archived && r.live.tickets ? ` (+${D.vn(r.live.tickets)} giữ lại)` : '') },
        { key: 'f', label: 'Dòng dầu', num: true, render: (r) => D.vn(r.archived ? r.archive.counts.GIAO_NHAN_DAU : r.live.fuel) },
        { key: 'p', label: 'Kỳ tính', num: true, render: (r) => (r.archived ? D.vn(r.archive.counts.KY_TINH) : `${D.vn(r.live.periods)}${r.live.drafts ? ` (${r.live.drafts} nháp)` : ''}`) },
        { key: 'w', label: 'Lưu trữ lúc', render: (r) => (r.archived ? h('span', { class: 'small' }, `${D.dt(r.archive.archivedAt)} · ${r.archive.by}`, h('div', { class: 'mono small muted' }, r.archive.zip)) : '') },
        { key: 'x', label: '', render: (r) => h('span', { class: 'btns' },
          r.canArchive ? h('button', { class: 'btn small', onclick: () => doArchive(r.year) }, 'Lưu trữ đến hết năm…') : null,
          r.archived && r.archive.folderOk ? h('button', { class: 'btn small', onclick: async () => { if (r.mounted) await D.api('archive.unmount', { year: r.year }); else { await D.api('archive.mount', { year: r.year }); D.toast(`Đang xem năm ${r.year} (chỉ xem) — vào Báo cáo / Phiếu cân chọn ngày năm ${r.year}`, 'info', 8000); } again(); } }, r.mounted ? 'Thôi xem' : 'Xem') : null,
          r.archived && !r.archive.folderOk ? h('button', { class: 'btn small primary', onclick: loadFile }, 'Nạp file lưu trữ…') : null,
          r.canReopen ? h('button', { class: 'btn small danger', onclick: () => reopen(r.year) }, 'Mở lại năm…') : null) }] }));
  }

  const UF = [{ key: 'unitCode', label: 'Mã công ty', required: true }, { key: 'unitName', label: 'Tên công ty', required: true, full: true }, { key: 'docDisplayName', label: 'Tên ghi trên chứng từ', full: true, hint: 'in trên BKVC / bảng kê (vd "CN Công ty TNHH Hoàng Anh Khôi")' },
    { key: 'shortName', label: 'Tên ngắn' }, { key: 'unitType', label: 'Loại', type: 'select', options: [['CONG_TY', 'Công ty'], ['CHI_NHANH', 'Chi nhánh']] }, { key: 'taxCode', label: 'MST' }, { key: 'phone', label: 'Điện thoại' }, { key: 'address', label: 'Địa chỉ', full: true }, { key: 'email', label: 'Email' },
    { key: 'legalRepSalutation', label: 'Người đại diện — xưng hô', type: 'select', options: [['', '—'], ['Ông', 'Ông'], ['Bà', 'Bà']] }, { key: 'legalRepName', label: 'Người đại diện (ký hợp đồng)' }, { key: 'legalRepTitle', label: 'Chức danh' },
    { key: 'bankName', label: 'Ngân hàng' }, { key: 'bankAccount', label: 'Số tài khoản' },
    { key: 'signPriority', label: 'Thứ tự ký (số nhỏ ký Giám đốc)', type: 'number' }, { key: 'accountantName', label: 'Kế toán ký BKVC' }, { key: 'factoryName', label: 'Nhà máy' }, { key: 'nameAliases', label: 'Tên khác trong file cân (;)', full: true }];
  const uv = (x) => ({ unitCode: x.unit_code, unitName: x.unit_name, docDisplayName: x.doc_display_name, shortName: x.short_name, unitType: x.unit_type, taxCode: x.tax_code, address: x.address, phone: x.phone, email: x.email, legalRepSalutation: x.legal_rep_salutation, legalRepName: x.legal_rep_name, legalRepTitle: x.legal_rep_title,
    bankName: x.bank_name, bankAccount: x.bank_account, signPriority: x.sign_priority, accountantName: x.accountant_name, factoryName: x.factory_name, nameAliases: x.name_aliases });
  const reminder = (r) => { for (const w of r.warnings || []) D.toast(w.message, 'info', 9000); };
  D.sys = { vehicleEdit, backupJson, restoreFromFile, storageCard, archiveCard, reminder, UF, uv };
})();
