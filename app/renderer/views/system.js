'use strict';
/* Trao đổi dữ liệu · Lịch sử thao tác (4.10) · Cài đặt (4.11: tham số, đơn vị & xe, người dùng, dữ liệu & sao lưu, thông tin) */
(function () {
  const D = window.DGVC; const { h } = D;
  const ACT = { NEW: ['ok', 'Mới'], SAME: ['mute', 'Đã có'], UPDATE: ['info', 'Cập nhật'], CONFLICT: ['err', 'Xung đột'], SKIP: ['mute', 'Bỏ qua'], REPLACE: ['info', 'Thay bản cũ'], REJECT: ['err', 'Từ chối'] };

  // ───────── Sửa xe (Cài đặt → Đơn vị & xe) ─────────
  async function vehicleEdit(x, reminder) {
    const back = () => D.go('vehicles'); // sửa xe chỉ mở được từ màn Xe
    const u = await D.api('vehicles.usage', { plateNo: x.plate_no });
    const used = [u.tickets ? `${D.vn(u.tickets)} phiếu cân` : '', u.fuelRows ? `${D.vn(u.fuelRows)} dòng dầu` : '', u.contracts.length ? `hợp đồng ${u.contracts.join(', ')}` : '', u.periodLines ? 'kết quả kỳ tính' : ''].filter(Boolean);
    const f = D.form([
      { key: 'plateNo', label: 'Biển số', readonly: true },
      { key: 'ownerUnitCode', label: 'Chủ xe (nhóm xe)', type: 'select', options: D.unitOptions() },
      { key: 'payloadTon', label: 'Trọng tải xe (tấn)', type: 'number', hint: 'vd 18 tấn' },
      { key: 'volumeM3', label: 'Thể tích thùng (m³)', type: 'number', hint: 'vd 57.82 m³ — dùng quy đổi tuyến m³' },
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
    const info = h('p', { class: 'small', style: { margin: '10px 0 0' } }, used.length ? `Xe đang có: ${used.join(' · ')}.` : 'Xe chưa dùng ở đâu (chưa có phiếu cân, dòng dầu, hợp đồng).',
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

  // ───────── Trao đổi dữ liệu ─────────
  D.views.exchange = {
    async render(p) {
      let tab = p.tab || 'import'; const body = h('div');
      const tabs = h('div', { class: 'tabs', role: 'tablist' }, [['import', 'Nhập gói'], ['export', 'Xuất gói'], ['history', 'Lịch sử gói']].map(([k, t]) => h('button', { role: 'tab', 'aria-selected': String(tab === k), onclick: () => D.go('exchange', { tab: k }) }, t)));
      if (tab === 'import') {
        const res = h('div');
        const pick = async () => {
          const fp = await D.pickFile({ title: 'Chọn gói .dgvc hoặc .json', filters: [{ name: 'Gói DGVC (.dgvc) hoặc .json', extensions: ['dgvc', 'json'] }] }); if (!fp) return;
          await show(fp, false);
        };
        const done = (r) => {
          const line = (t, c) => `${{ PHIEU_CAN: 'Phiếu cân', GIAO_NHAN_DAU: 'Dòng dầu', KY_TINH: 'Kỳ tính', HOP_DONG: 'Hợp đồng' }[t] || t}: ${Object.entries(c).map(([a, n]) => `${(ACT[a] || [, a])[1]} ${D.vn(n)}`).join(', ')}`;
          res.innerHTML = '';
          res.append(h('div', { class: 'card ok-card' }, h('h2', {}, 'Đã nhập gói'), h('p', { class: 'small' }, Object.entries(r.counts || {}).map(([t, c]) => line(t, c)).join(' · ') || 'Không có dòng nào thay đổi.'),
            h('div', { class: 'btns' }, h('button', { class: 'btn primary', onclick: () => D.go('reconcile', { tab: 'compare' }) }, 'Mở đối chiếu'),
              h('button', { class: 'btn', onclick: () => D.go('exchange', { tab: 'history' }) }, 'Xem lịch sử gói'), h('button', { class: 'btn', onclick: () => D.go('exchange', { tab: 'import' }) }, 'Nhập gói khác'))));
          res.scrollIntoView({ block: 'start' });
        };
        const show = async (fp, ticketsOnly) => {
          const pv = await D.api('exchange.previewPackage', { filePath: fp, ticketsOnly });
          const decisions = {};
          res.innerHTML = '';
          const hd = pv.header;
          res.append(h('div', { class: 'grid g2' }, h('div', { class: 'card' }, h('h2', {}, 'Thông tin gói'), h('p', {}, h('b', {}, { DANH_MUC: 'Danh mục', PHIEU_CAN: 'Phiếu cân', KY_TINH: 'Kỳ tính' }[hd.packageType]), ` · từ bản cài ${hd.sourceUnitCode} (máy ${hd.sourceInstallId}) → ${hd.targetUnitCode || 'mọi nhà máy'}`),
            h('p', { class: 'small' }, `Người lập ${hd.createdBy} · ${D.dt(hd.createdAt)} · ${D.vn(pv.sizeBytes / 1024, 1)} KB · `, h('span', { class: 'tag ok' }, 'Toàn vẹn SHA-256: đúng')), h('p', { class: 'small muted' }, pv.role)),
          h('div', { class: 'card' }, h('h2', {}, 'Tóm tắt'), pv.totals.periods.length ? h('div', {}, h('p', {}, `Kỳ: ${pv.totals.periods.join(', ')}`), h('p', {}, `${D.vn(pv.totals.trips)} chuyến · ${D.vn(pv.totals.ton, 2)} tấn · đơn giá ${pv.totals.prices.map((x) => D.vn(x.transportPrice)).join(' · ')}`),
            h('p', {}, 'Tổng thanh toán: ', h('span', { class: 'money' }, D.vn(pv.totals.totalInclVat))))
            : h('p', {}, Object.entries(pv.totals.catalog).map(([t, n]) => `${t}: ${n}`).join(' · ') || `${pv.totals.tickets} phiếu cân${pv.fuelInPackage && !pv.ticketsOnly ? ` · ${pv.fuelInPackage} dòng dầu` : ''}`))),
          h('div', { class: 'card flush' }, D.table({ rows: Object.entries(pv.summary).map(([t, s]) => ({ t, ...s })), columns: [{ key: 't', label: 'Bảng' }, ...Object.keys(ACT).map((k) => ({ key: k, label: ACT[k][1], fmt: 'int' }))] })),
          h('details', { class: 'card small' }, h('summary', {}, h('b', {}, 'Các chữ trong bảng nghĩa là gì?')), h('ul', { style: { margin: '8px 0 0 18px', padding: 0 } },
            h('li', {}, h('b', {}, 'Mới'), ': máy này chưa có — thêm vào.'), h('li', {}, h('b', {}, 'Đã có'), ': giống hệt dữ liệu đang có — bỏ qua.'),
            h('li', {}, h('b', {}, 'Cập nhật'), ': bên gửi sửa sau (danh mục, dòng dầu của kỳ gửi lại) — cập nhật theo.'),
            h('li', {}, h('b', {}, 'Xung đột'), ': hai bên khác nhau (cùng sửa 1 mục, hoặc CÙNG kỳ nhưng gửi từ máy khác) — anh/chị chọn Giữ bản này / Lấy bản đến, mặc định giữ.'),
            h('li', {}, h('b', {}, 'Thay bản cũ'), ': CHÍNH máy đã gửi kỳ này gửi lại sau khi tính lại — kỳ cũ được thay, không thành 2 kỳ. Kỳ của máy khác không bao giờ bị thay tự động.'),
            h('li', {}, h('b', {}, 'Thay kỳ cũ'), ': cùng máy gửi, cùng hợp đồng, cùng khoảng ngày nhưng kỳ mới (vd mã …#2 do bên gửi hủy kỳ rồi lập lại) — chọn "Thay kỳ cũ bằng kỳ này" thì kỳ cũ thành Đã hủy; mặc định giữ kỳ cũ.'), h('li', {}, h('b', {}, 'Bỏ qua'), ': không liên quan đơn vị này.'), h('li', {}, h('b', {}, 'Từ chối'), ': không nhận được — xem lý do bên dưới; không ghi gì.'))),
          pv.remapped && pv.remapped.length ? h('div', { class: 'card small' }, `Kỳ ${pv.remapped.join(', ')} trùng MÃ với kỳ đang có nhưng là kỳ khác (máy khác cùng đơn vị) — lưu thành kỳ riêng, không đè kỳ đang có.`) : null,
          pv.rejected.length ? h('div', { class: 'card' }, h('h2', {}, 'Không nhận được'), h('ul', {}, pv.rejected.map((x) => h('li', {}, x.note))),
            pv.ticketsInPackage && !pv.ticketsOnly ? h('div', { class: 'btns' }, h('button', { class: 'btn primary', onclick: () => show(fp, true) }, `Chỉ nhập ${D.vn(pv.ticketsInPackage)} phiếu cân trong gói`),
              h('span', { class: 'small muted' }, 'Phiếu đã có tự bỏ qua; phiếu thuộc kỳ đã chốt sẽ hiện ở Đối chiếu dữ liệu.')) : null) : null,
          pv.ticketsOnly ? h('div', { class: 'card small' }, h('b', {}, 'Chỉ nhập phiếu cân'), ' trong gói — bỏ qua kỳ tính, dầu, danh mục.') : null,
          pv.fuelSkipped && pv.fuelSkipped.length ? h('div', { class: 'card small' }, h('b', {}, 'Dòng dầu chưa nhận được'), h('ul', { style: { margin: '6px 0 0 18px', padding: 0 } }, pv.fuelSkipped.map((x) => h('li', {}, `${D.vn(x.count)} dòng: ${x.note}`)))) : null,
          pv.conflicts.length ? h('div', { class: 'card' }, h('h2', {}, `Xung đột (${pv.conflicts.length}) — chọn giữ bản này hay lấy bản đến`), pv.conflicts.map((c) => {
            const sup = c.kind === 'SUPERSEDE'; const dup = c.kind === 'POSSIBLE_DUPLICATE'; // nghi trùng dòng dầu: SKIP (mặc định) / KEEP
            const sel = dup ? h('select', { 'aria-label': 'Xử lý dòng dầu nghi trùng', onchange: (e) => { decisions[`${c.table}:${c.id}`] = e.target.value; } }, h('option', { value: 'SKIP' }, 'Bỏ qua (đã có ở máy này)'), h('option', { value: 'KEEP' }, 'Vẫn nhập (ghi thêm)'))
              : h('select', { onchange: (e) => { decisions[`${c.table}:${c.id}`] = e.target.value; } }, h('option', { value: 'KEEP' }, sup ? 'Giữ kỳ cũ (không nhận kỳ này)' : 'Giữ bản này'), h('option', { value: 'TAKE' }, sup ? 'Thay kỳ cũ bằng kỳ này' : 'Lấy bản đến'));
            const label = dup ? 'Dòng dầu nghi trùng —' : sup ? `Kỳ tính mới thay kỳ ${(c.supersedeCodes || []).join(', ')} —` : c.table === 'KY_TINH' ? 'Kỳ tính' : c.table;
            return h('div', { style: { borderBottom: '1px dashed var(--line)', padding: '10px 0' } },
              h('div', { class: 'row' }, h('b', { class: 'grow' }, `${label} `, h('span', { class: 'mono' }, c.id)), h('span', { class: 'small muted' }, 'Chọn:'), sel),
              c.note ? h('div', { class: 'small muted', style: { margin: '4px 0' } }, c.note) : null,
              (c.changes || []).length ? h('table', { class: 't', style: { marginTop: '6px', maxWidth: '720px' } }, h('thead', {}, h('tr', {}, h('th', {}, 'Mục'), h('th', {}, 'Bản đang có (giữ bản này)'), h('th', {}, 'Bản đến (lấy bản đến)'))),
                h('tbody', {}, c.changes.map((x) => h('tr', {}, h('td', {}, x.field), h('td', { class: 'wrap' }, String(x.local ?? '')), h('td', { class: 'wrap' }, h('b', {}, String(x.incoming ?? ''))))))) : null);
          })) : null,
          h('div', { class: 'btns sticky-act' }, h('button', { class: 'btn primary', disabled: !pv.canImport || !D.writer(), onclick: async () => {
            if (!(await D.confirm({ title: 'Nhập gói', message: 'APP tự sao lưu an toàn trước khi ghi. Tiếp tục?' }))) return;
            const r = await D.api('exchange.importPackage', { previewId: pv.previewId, decisions }); D.toast(`Đã nhập gói · sao lưu an toàn: ${r.safetyBackup || '—'}`, 'ok', 8000); await D.refreshBoot(); done(r);
          } }, 'Nhập gói')));
          res.style.scrollMarginTop = '90px'; res.scrollIntoView({ block: 'start' }); // chọn gói mới → cuộn tới kết quả, thấy ngay nút Nhập gói
        };
        body.append(h('div', { class: 'card' }, h('p', {}, 'Nhận gói .dgvc hoặc .json do nhà máy / đối tác gửi: kỳ tính (bên vận chuyển gửi bên thuê), danh mục (nhà máy nào sửa danh mục cũng gửi được), phiếu cân kèm dầu.'), (D.writer() ? h('button', { class: 'btn primary', onclick: pick }, 'Chọn gói…') : h('p', { class: 'small muted' }, 'Vai trò Chỉ xem không nhận gói.'))), res,
          h('details', { class: 'card small' }, h('summary', {}, h('b', {}, 'Đối tác gửi gì → làm gì?')), h('ul', { style: { margin: '8px 0 0 18px', padding: 0 } },
            h('li', {}, h('b', {}, 'Gói Kỳ tính / Danh mục / Phiếu cân (.dgvc hoặc .json)'), ': nhập ở đây (Chọn gói…) — ghi vào máy này sau khi xem trước.'),
            h('li', {}, h('b', {}, 'File Excel phiếu cân hoặc Excel dầu, hoặc muốn chỉ SO SÁNH mà không ghi vào máy'), ': vào ', h('a', { href: '#', onclick: (e) => { e.preventDefault(); D.go('reconcile', { tab: 'compare' }); } }, 'Đối chiếu dữ liệu → Đối chiếu 3 tiêu chí'), ' → Chọn file (có nút tải file mẫu).'))));
      } else if (tab === 'export') {
        const kind0 = ['DANH_MUC', 'KY_TINH', 'PHIEU_CAN'].includes(p.kind) ? p.kind : 'DANH_MUC';
        const f = D.form([{ key: 'packageType', label: 'Loại gói', type: 'select', options: [['DANH_MUC', 'Danh mục (đơn vị, xe, tuyến, mã đơn giá, đơn giá, hợp đồng)'], ['KY_TINH', 'Kỳ tính vận chuyển đã chốt — xác nhận / khóa (gửi bên thuê mình)'], ['PHIEU_CAN', 'Phiếu cân & dầu nhận theo khoảng ngày (đối chiếu 2 chiều)']] },
          { key: 'targetUnitCode', label: 'Gửi cho nhà máy / đối tác', type: 'select', options: [['', '— tất cả —'], ...D.state.boot.units.filter((u) => u.unit_code !== D.state.boot.install.unitCode).map((u) => [u.unit_code, `${u.unit_code} · ${u.unit_name}`])] },
          { key: 'dateFrom', label: 'Phiếu cân từ ngày', type: 'date' }, { key: 'dateTo', label: 'đến ngày', type: 'date' },
          { key: 'plates', label: 'Biển số xe (cách nhau dấu phẩy; trống = mọi xe)', type: 'text', placeholder: 'Ví dụ: 92H-00057, 92H-00133', full: true },
          { key: 'format', label: 'Định dạng file', type: 'select', options: [['dgvc', 'Gói nén .dgvc (khuyên dùng)'], ['json', 'File .json (mở xem được bằng trình soạn thảo)']] }], { packageType: kind0, format: 'dgvc' });
        const periods = (await D.api('periods.list', {})).items.filter((x) => x.origin === 'LOCAL' && x.role === 'CARRIER' && ['DA_XAC_NHAN', 'DA_KHOA'].includes(x.status));
        const checks = periods.map((x) => ({ x, c: h('input', { type: 'checkbox', value: x.period_id }) }));
        const kyBox = h('div', {}, h('h2', { style: { marginTop: '14px' } }, 'Kỳ cần gửi (gói Kỳ tính)'), checks.length ? h('div', {}, checks.map(({ x, c }) => h('label', { class: 'check' }, c, `${x.period_code} → ${x.customer}`))) : h('p', { class: 'muted small' }, 'Chưa có kỳ đã xác nhận để gửi.'));
        const labelOf = (k) => f.inputs[k].closest('label');
        const noteEl = h('p', { class: 'small muted', 'aria-live': 'polite' });
        const sync = () => {
          const t = f.inputs.packageType.value; noteEl.textContent = note[t];
          for (const k of ['dateFrom', 'dateTo', 'plates']) labelOf(k).hidden = t !== 'PHIEU_CAN';
          kyBox.hidden = t !== 'KY_TINH';
        };
        const note = { DANH_MUC: 'Gói danh mục cập nhật đơn vị, xe, tuyến, đơn giá, hợp đồng ở nhà máy nhận.', KY_TINH: 'Gói kỳ tính chứa kết quả tính cước, bảng kê sản lượng, phiếu cân và dầu của kỳ đã chốt — bên thuê nhập để xem / in lại (không sửa được).', PHIEU_CAN: 'Gói phiếu cân kèm dòng giao nhận dầu trong khoảng ngày — đối tác kiểm tra trước khi lập kỳ, hoặc nạp vào Đối chiếu dữ liệu.' };
        f.inputs.packageType.addEventListener('change', sync); sync();
        body.append(h('div', { class: 'card' }, h('p', { class: 'small muted', style: { marginTop: 0 } }, 'Một cổng duy nhất để gửi dữ liệu cho nhà máy / đối tác: chọn loại gói, bấm Xuất gói. Kỳ đã xác nhận / khóa chỉ được gửi đi, không bị đổi số.'), f,
          noteEl, kyBox,
          h('div', { class: 'btns', style: { marginTop: '14px' } }, h('button', { class: 'btn primary', disabled: !D.writer(), onclick: async () => {
            const v = f.values(); const type = v.packageType; const ext = v.format === 'json' ? 'json' : 'dgvc';
            const req = { packageType: type, targetUnitCode: v.targetUnitCode }; let base = 'GOI_DANH_MUC';
            if (type === 'KY_TINH') {
              const picked = checks.filter((k) => k.c.checked).map((k) => k.x);
              if (!picked.length) { D.toast('Chọn ít nhất 1 kỳ cần gửi', 'warn'); return; }
              req.periodIds = picked.map((x) => x.period_id); base = `GOI_KY_TINH_${picked[0].period_code}${picked.length > 1 ? `_va_${picked.length - 1}_ky` : ''}`.replace(/[/#\\\\]/g, '_');
            } else if (type === 'PHIEU_CAN') {
              if (!v.dateFrom || !v.dateTo) { D.toast('Chọn khoảng ngày phiếu cân cần xuất', 'warn'); return; }
              req.dateFrom = v.dateFrom; req.dateTo = v.dateTo; req.plates = v.plates ? v.plates.split(',').map((x) => x.trim()).filter(Boolean) : []; base = `GOI_PHIEU_CAN_${v.dateFrom}_${v.dateTo}`;
            }
            const target = window.dgvc ? await D.pickFile({ title: 'Lưu gói', save: true, defaultPath: `${base}.${ext}`, filters: [{ name: ext.toUpperCase(), extensions: [ext] }] }) : '';
            if (window.dgvc && !target) return;
            const r = await D.api('exchange.exportPackage', { ...req, targetPath: target || undefined });
            D.toast(`Đã xuất gói ${r.file}${r.remindersMarked ? ` · đánh dấu ${r.remindersMarked} thay đổi danh mục đã gửi ${v.targetUnitCode}` : ''}`, 'ok', 9000);
            if (window.dgvc) D.api('system.openPath', { path: r.file }, { quiet: true }).catch(() => {});
            D.go('exchange', { tab: 'history' });
          } }, 'Xuất gói'))));
      } else {
        const d = await D.api('exchange.list');
        body.append(h('div', { class: 'card flush' }, D.table({ rows: d.items, columns: [{ key: 'created_at', label: 'Lúc', fmt: 'datetime' }, { key: 'direction', label: 'Chiều' }, { key: 'package_type', label: 'Loại' },
          { key: 'source_unit_code', label: 'Từ' }, { key: 'target_unit_code', label: 'Cho' }, { key: 'file_name', label: 'File' }, { key: 'counts_json', label: 'Số dòng' }, { key: 'created_by', label: 'Người' }] })));
      }
      return D.page('Trao đổi dữ liệu', 'Gói .dgvc / .json với nhà máy và đối tác — nhập · xuất · lịch sử', [], tabs, body);
    },
  };

  // ───────── Lịch sử thao tác ─────────
  D.views.audit = {
    async render() {
      const f = D.form([{ key: 'username', label: 'Người' }, { key: 'action', label: 'Hành động' }, { key: 'entity', label: 'Đối tượng' }, { key: 'dateFrom', label: 'Từ ngày', type: 'date' }, { key: 'dateTo', label: 'Đến ngày', type: 'date' }], {});
      f.className = 'filters'; const out = h('div', { class: 'card flush' });
      const PAGE = 200; let pg = 1; const guard = D.latest();
      const load = async (opts) => { if (opts === true || (opts && opts.reset)) pg = 1; const tok = guard.next(); const d = await D.api('audit.list', { ...f.values(), page: pg, pageSize: PAGE }); if (!guard.ok(tok)) return; out.innerHTML = '';
        out.append(D.table({ rows: d.items, onRow: (r) => D.modal({ title: `${r.action} · ${r.entity} ${r.entity_id}`, body: h('div', {}, h('p', {}, `${D.dt(r.ts)} · ${r.username}${r.reason ? ` · lý do: ${r.reason}` : ''}`),
          h('div', { class: 'grid g2' }, h('div', {}, h('h2', {}, 'Trước'), h('pre', { class: 'small mono', style: { whiteSpace: 'pre-wrap' } }, pretty(r.before_json))), h('div', {}, h('h2', {}, 'Sau'), h('pre', { class: 'small mono', style: { whiteSpace: 'pre-wrap' } }, pretty(r.after_json))))) }),
        columns: [{ key: 'ts', label: 'Lúc', fmt: 'datetime' }, { key: 'username', label: 'Người' }, { key: 'action', label: 'Hành động' }, { key: 'entity', label: 'Đối tượng' }, { key: 'entity_id', label: 'Mã' }, { key: 'reason', label: 'Lý do' }] }), D.pager({ total: d.total, page: pg, pageSize: PAGE, goto: (n) => { pg = n; load(); } })); };
      const page = D.page('Lịch sử thao tác', '10 · Audit', [], h('div', { class: 'card' }, h('div', { class: 'filters' }, f, h('button', { class: 'btn primary', onclick: () => load({ reset: true }) }, 'Lọc'))), out);
      await load(); return page;
    },
  };
  const pretty = (s) => { try { return JSON.stringify(JSON.parse(s || 'null'), null, 1); } catch { return s; } };

  const UF = [{ key: 'unitCode', label: 'Mã công ty', required: true }, { key: 'unitName', label: 'Tên công ty', required: true, full: true }, { key: 'docDisplayName', label: 'Tên ghi trên chứng từ', full: true, hint: 'in trên BKVC / bảng kê (vd "CN Công ty TNHH Hoàng Anh Khôi")' },
    { key: 'shortName', label: 'Tên ngắn' }, { key: 'unitType', label: 'Loại', type: 'select', options: [['CONG_TY', 'Công ty'], ['CHI_NHANH', 'Chi nhánh']] }, { key: 'taxCode', label: 'MST' }, { key: 'phone', label: 'Điện thoại' }, { key: 'address', label: 'Địa chỉ', full: true }, { key: 'email', label: 'Email' },
    { key: 'legalRepSalutation', label: 'Người đại diện — xưng hô', type: 'select', options: [['', '—'], ['Ông', 'Ông'], ['Bà', 'Bà']] }, { key: 'legalRepName', label: 'Người đại diện (ký hợp đồng)' }, { key: 'legalRepTitle', label: 'Chức danh' },
    { key: 'bankName', label: 'Ngân hàng' }, { key: 'bankAccount', label: 'Số tài khoản' },
    { key: 'signPriority', label: 'Thứ tự ký (số nhỏ ký Giám đốc)', type: 'number' }, { key: 'accountantName', label: 'Kế toán ký BKVC' }, { key: 'factoryName', label: 'Nhà máy' }, { key: 'nameAliases', label: 'Tên khác trong file cân (;)', full: true }];
  const uv = (x) => ({ unitCode: x.unit_code, unitName: x.unit_name, docDisplayName: x.doc_display_name, shortName: x.short_name, unitType: x.unit_type, taxCode: x.tax_code, address: x.address, phone: x.phone, email: x.email, legalRepSalutation: x.legal_rep_salutation, legalRepName: x.legal_rep_name, legalRepTitle: x.legal_rep_title,
    bankName: x.bank_name, bankAccount: x.bank_account, signPriority: x.sign_priority, accountantName: x.accountant_name, factoryName: x.factory_name, nameAliases: x.name_aliases });
  const reminder = (r) => { for (const w of r.warnings || []) D.toast(w.message, 'info', 9000); };

  // ───────── Cài đặt ─────────
  D.views.settings = {
    async render(p) {
      const tab = p.tab === 'users' ? 'login' : p.tab || 'backup'; const admin = D.can('ADMIN'); const only = p.only || ''; // only: 'units' | 'vehicles' — màn riêng tách từ tab cũ "Công ty & xe"
      if (tab === 'units' && !only) { setTimeout(() => D.go('units')); return h('div'); } // đường dẫn cũ D.go('settings', { tab: 'units' }) vẫn chạy
      const tabs = h('div', { class: 'tabs', role: 'tablist' }, [['backup', 'Dữ liệu & sao lưu'], ['params', 'Tham số tính'], ['importProfiles', 'Mẫu nhập Excel'], ['login', 'Đăng nhập'], ['info', 'Thông tin']].map(([k, t]) => h('button', { role: 'tab', 'aria-selected': String(tab === k), onclick: () => D.go('settings', { tab: k }) }, t)));
      const body = h('div');
      if (tab === 'importProfiles') {
        body.append(await D.renderImportProfiles());
      } else if (tab === 'backup') {
        const b = await D.api(admin ? 'data.listBackups' : 'data.listBackups', {}, { quiet: true }).catch(() => ({ items: [], warning: null }));
        const cfg = D.state.boot.config;
        body.append(h('div', { class: 'grid g2' }, h('div', { class: 'card' }, h('h2', {}, 'Sao lưu'), h('p', { class: 'small' }, 'Tự động: bản hằng ngày (giữ 30) và hằng tháng (giữ 24) trong thư mục dữ liệu; bản an toàn trước khi khôi phục / nhập gói / đổi thư mục.'),
          b.warning ? h('p', {}, h('span', { class: 'tag warn' }, 'Cảnh báo'), ` ${b.warning.message}`) : h('p', { class: 'small' }, `Lần sao lưu gần nhất: ${D.dt(b.lastBackupAt)}`),
          h('div', { class: 'btns' }, !D.writer() ? null : h('button', { class: 'btn primary', onclick: async () => { const r = await D.api('data.backupNow', { note: 'thu cong' }); D.toast(`Đã sao lưu ${r.file}${r.mirrored ? (r.mirrored.ok ? ` · đã chép ra ${r.mirrored.path}` : ` · ${r.mirrored.message}`) : ''}`, r.mirrored && !r.mirrored.ok ? 'err' : 'ok', 9000); D.go('settings', { tab: 'backup' }); } }, 'Sao lưu ngay'),
            admin ? h('button', { class: 'btn', onclick: () => backupJson() }, 'Sao lưu JSON gửi máy khác…') : null,
            admin ? h('button', { class: 'btn', onclick: () => restoreFromFile() }, 'Khôi phục từ file…') : null),
          h('p', { class: 'small muted' }, 'Dữ liệu chính lưu trong kho SQLite và máy luôn tự sao lưu hằng ngày. Sao lưu JSON là bản phụ để gửi máy khác. Khôi phục từ file: chọn bản sao lưu SQL (.zip) hoặc bản JSON (.zip / manifest.json) — cả hai đều được.')),
        h('div', { class: 'card' }, h('h2', {}, 'Sao lưu ra ngoài (USB / Google Drive)'), h('p', { class: 'small mono' }, cfg.BACKUP_MIRROR_FOLDER || '(chưa chọn)'), h('p', { class: 'small' }, `Đang ${cfg.BACKUP_MIRROR_ENABLED === 'TRUE' ? 'BẬT' : 'TẮT'}`),
          b.lastMirror && !b.lastMirror.ok ? h('p', { role: 'alert', class: 'warn-line' }, h('span', { class: 'tag warn' }, 'Cảnh báo'), ` Lần chép ra ngoài gần nhất bị lỗi: ${b.lastMirror.message}`) : null,
          admin ? h('div', { class: 'btns' }, h('button', { class: 'btn', onclick: async () => { const f = await D.pickFolder('Chọn USB / thư mục Google Drive'); if (!f) return; await D.api('config.save', { key: 'BACKUP_MIRROR_FOLDER', value: f }); await D.api('config.save', { key: 'BACKUP_MIRROR_ENABLED', value: 'TRUE' }); await D.refreshBoot(); D.go('settings', { tab: 'backup' }); } }, 'Chọn thư mục…'),
            h('button', { class: 'btn', onclick: async () => { await D.api('config.save', { key: 'BACKUP_MIRROR_ENABLED', value: cfg.BACKUP_MIRROR_ENABLED === 'TRUE' ? 'FALSE' : 'TRUE' }); await D.refreshBoot(); D.go('settings', { tab: 'backup' }); } }, cfg.BACKUP_MIRROR_ENABLED === 'TRUE' ? 'Tắt' : 'Bật')) : null,
          h('div', { class: 'sep' }), h('h2', {}, 'Thư mục dữ liệu'), h('p', { class: 'small mono' }, D.state.boot.install.dataFolder),
          admin ? h('button', { class: 'btn', onclick: async () => { const f = await D.pickFolder('Chọn thư mục mới (trống), vd D:\\DGVC_DATA'); if (!f) return; if (!(await D.confirm({ title: 'Đổi thư mục dữ liệu', message: `Chép toàn bộ dữ liệu sang ${f} rồi dùng thư mục mới. Thư mục cũ giữ nguyên.` }))) return; await D.api('data.changeFolder', { newFolder: f }); await D.refreshBoot(); D.go('settings', { tab: 'backup' }); } }, 'Đổi sang ổ khác…') : null)),
        admin ? await archiveCard() : null,
        admin ? await storageCard() : null,
        h('div', { class: 'card flush' }, D.table({ rows: b.items, columns: [{ key: 'createdAt', label: 'Lúc', fmt: 'datetime' }, { key: 'kind', label: 'Loại' }, { key: 'name', label: 'File' }, { key: 'sizeBytes', label: 'Dung lượng (byte)', fmt: 'int' },
          { key: 'x', label: '', render: (r) => (admin ? h('button', { class: 'btn small danger', onclick: async () => { const reason = await D.confirm({ title: 'Khôi phục sao lưu', message: `Dữ liệu trở về lúc ${D.dt(r.createdAt)}. APP sao lưu an toàn hiện trạng trước.`, reason: true, danger: true }); if (!reason) return; await D.api('data.restore', { file: r.file, reason }); D.toast('Đã khôi phục', 'ok'); await D.refreshBoot(); D.go('dashboard'); } }, 'Khôi phục') : '') }], empty: 'Chưa có bản sao lưu' })));
      } else if (tab === 'params') {
        const d = await D.api('config.list');
        body.append(h('div', { class: 'card flush' }, D.table({ rows: d.items, onRow: admin ? (r) => D.formModal({ title: r.config_key, fields: [{ key: 'value', label: `Giá trị (${r.value_type})`, full: true }, { key: 'reason', label: 'Lý do', full: true }], values: { value: r.config_value },
          submit: async (v) => { await D.api('config.save', { key: r.config_key, value: v.value, reason: v.reason }); await D.refreshBoot(); D.go('settings', { tab: 'params' }); } }) : null,
        columns: [{ key: 'config_key', label: 'Tham số' }, { key: 'config_value', label: 'Giá trị' }, { key: 'description', label: 'Ý nghĩa' }, { key: 'updated_by', label: 'Sửa bởi' }] })));
      } else if (tab === 'units') {
        if (only === 'units') return D.views.units.render(p);
        const [v] = await Promise.all([D.api('vehicles.list')]);
        const tableWrap = h('div', { class: 'card flush' });
        const sfSlot = h('div', { class: 'card', style: { marginBottom: '12px' } });
        let sfState = D.sf ? D.sf.empty() : { q: '', one: {} };
        let sfInfo = { kept: 0, total: 0 };
        let sfMount = null;

        const sfCfg = {
          screenId: 'vehicles',
          searchPlaceholder: 'Tìm không dấu: biển số, mã xe dầu, chủ xe, ghi chú…',
          qAttrs: { 'aria-label': 'Tìm xe vận chuyển' },
          quickFields: ['q', 'owner', 'status'],
          advancedFields: ['q', 'owner', 'status', 'hasFuelCode'],
          fields: [
            { key: 'owner', label: 'Lọc theo chủ xe', type: 'enum', options: () => D.unitOptions().map(([c, lbl]) => ({ value: c, label: lbl })), match: (x, val) => x.owner_unit_code === val },
            { key: 'status', label: 'Lọc theo trạng thái xe', type: 'enum', options: [{ value: 'active', label: 'Đang dùng' }, { value: 'inactive', label: 'Ngừng dùng' }], match: (x, val) => (val === 'active' ? !!x.is_active : !x.is_active) },
            { key: 'hasFuelCode', label: 'Chưa có mã xe dầu', type: 'bool', match: (x) => !x.fuel_code }
          ],
          matchQ: (x, q) => D.sf.hay([x.plate_no, x.fuel_code, x.owner_unit_code, x.note]).indexOf(q) >= 0,
          state: { get: () => sfState, set: (s) => { sfState = s; } },
          dataSource: () => sfInfo,
          onApply: () => drawVeh(),
          onReset: () => drawVeh(),
          scopeFallback: () => 'Tất cả xe vận chuyển'
        };

        const drawVeh = () => {
          const res = D.sf ? D.sf.filterRows(v.items || [], sfCfg, sfState) : { rows: v.items || [], kept: (v.items || []).length, total: (v.items || []).length };
          sfInfo = { kept: res.kept, total: res.total, unsupported: res.unsupported };
          tableWrap.replaceChildren(D.table({
            rows: res.rows,
            onRow: D.writer() ? (x) => vehicleEdit(x, reminder) : null,
            empty: 'Không có xe vận chuyển phù hợp bộ lọc',
            columns: [
              { key: 'plate_no', label: 'Biển số' },
              { key: 'owner_unit_code', label: 'Chủ xe' },
              { key: 'payload_ton', label: 'Trọng tải (tấn)', num: true, render: (r) => (r.payload_ton != null ? D.vnAuto(r.payload_ton) : '—') },
              { key: 'volume_m3', label: 'Thể tích thùng (m³)', num: true, render: (r) => (r.volume_m3 != null ? D.vnAuto(r.volume_m3) : '—') },
              { key: 'fuel_code', label: 'Mã xe dầu' },
              { key: 'note', label: 'Ghi chú' },
              { key: 'is_active', label: 'Đang dùng', fmt: 'bool' }
            ]
          }));
        };
        drawVeh();
        if (D.smartFilter) {
          sfMount = D.smartFilter.mount(sfCfg);
          sfSlot.append(sfMount.el);
        }
        const importVehiclesExcel = async () => {
          const filePath = await D.pickFile({
            title: 'Chọn file Excel danh mục xe (.xlsx, .xlsm, .csv)',
            filters: [{ name: 'File Excel', extensions: ['xlsx', 'xlsm', 'csv'] }]
          });
          if (!filePath) return;

          let preview;
          try {
            preview = await D.api('vehicles.previewImport', { filePath });
          } catch (err) {
            D.toast(D.errorText(err), 'err');
            return;
          }

          if (!preview.rows || !preview.rows.length) {
            D.toast('File Excel không có dòng dữ liệu xe nào', 'warn');
            return;
          }

          const kpis = h('div', { class: 'kpis', style: { marginBottom: '12px' } },
            kpi('Tổng số xe', D.vn(preview.totalRows)),
            kpi('Thêm mới', D.vn(preview.insertCount), 'chưa có trong danh mục', preview.insertCount ? 'main' : ''),
            kpi('Cập nhật', D.vn(preview.updateCount), 'đã có (sẽ cập nhật Trọng tải / Thể tích / Chủ xe)', preview.updateCount ? 'warn' : ''),
            kpi('Dòng lỗi', D.vn(preview.errorCount), preview.errorCount ? 'sẽ bỏ qua khi nạp' : 'không có lỗi', preview.errorCount ? 'bad' : 'ok')
          );

          const table = D.table({
            rows: preview.rows,
            maxHeight: '48vh',
            empty: 'Không có dòng dữ liệu',
            columns: [
              { key: 'rowNo', label: 'Dòng', num: true },
              { key: 'plateNo', label: 'Biển số', render: (r) => h('b', { class: 'mono' }, r.plateNo) },
              { key: 'payloadTon', label: 'Trọng tải (tấn)', num: true, render: (r) => (r.payloadTon != null ? D.vnAuto(r.payloadTon) : '—') },
              { key: 'volumeM3', label: 'Thể tích (m³)', num: true, render: (r) => (r.volumeM3 != null ? D.vnAuto(r.volumeM3) : '—') },
              { key: 'ownerUnitCode', label: 'Chủ xe' },
              { key: 'fuelCode', label: 'Mã xe dầu' },
              { key: 'action', label: 'Hành động', render: (r) => {
                if (r.action === 'INSERT') return D.tag('ok', 'Thêm mới');
                if (r.action === 'UPDATE') return D.tag('warn', 'Cập nhật');
                return D.tag('bad', `Lỗi: ${r.error}`);
              } }
            ]
          });

          const validRows = preview.rows.filter((r) => r.action !== 'ERROR');

          D.modal({
            title: `Xem trước nạp danh mục xe từ file "${preview.fileName}"`,
            wide: true,
            body: h('div', {},
              h('p', { class: 'small muted', style: { margin: '0 0 10px' } },
                `Hệ thống nhận diện được ${preview.totalRows} xe từ sheet "${preview.sheet}". Bấm "Xác nhận nạp" để lưu vào danh mục xe.`
              ),
              kpis,
              table
            ),
            actions: [
              { label: 'Hủy', run: () => true },
              {
                label: `Xác nhận nạp (${validRows.length} xe)`,
                primary: true,
                disabled: !validRows.length,
                run: async () => {
                  try {
                    const res = await D.api('vehicles.import', { rows: validRows });
                    D.toast(`Đã nạp thành công ${res.total} xe (Thêm mới: ${res.inserted}, Cập nhật: ${res.updated})`, 'ok');
                    D.go('vehicles');
                    return true;
                  } catch (err) {
                    D.toast(D.errorText(err), 'err');
                    return false;
                  }
                }
              }
            ]
          });
        };

        const vehPart = [
          h('div', { class: 'head' }, h('h2', { class: 'grow' }, 'Xe vận chuyển'), D.writer() ? h('div', { class: 'btns', style: { margin: 0 } },
            h('button', { class: 'btn', onclick: importVehiclesExcel }, 'Nạp từ Excel'),
            h('button', { class: 'btn primary', onclick: () => D.formModal({ title: 'Thêm xe', fields: [
            { key: 'plateNo', label: 'Biển số', required: true, hint: 'vd 92H-00057' },
            { key: 'ownerUnitCode', label: 'Chủ xe', type: 'select', options: D.unitOptions() },
            { key: 'payloadTon', label: 'Trọng tải xe (tấn)', type: 'number', hint: 'vd 18 tấn' },
            { key: 'volumeM3', label: 'Thể tích thùng (m³)', type: 'number', hint: 'vd 57.82 m³' },
            { key: 'fuelCode', label: 'Mã xe trong bảng kê dầu', hint: 'vd DH_92H00057' },
            { key: 'note', label: 'Ghi chú', full: true }
          ], values: { ownerUnitCode: D.state.boot.install.unitCode },
            submit: async (x) => { reminder(await D.api('vehicles.save', { create: true, record: x })); D.go('vehicles'); } }) }, 'Thêm xe')
          ) : null),
          sfSlot,
          tableWrap,
          D.writer() ? h('p', { class: 'small muted' }, 'Bấm vào 1 xe để sửa chủ xe, mã xe dầu, ghi chú, sửa biển số nhập nhầm, ngừng dùng hoặc xóa xe nhập nhầm.') : null
        ];
        body.append(...vehPart);
      } else if (tab === 'login') {
        const mode = D.state.boot.loginMode;
        const single = mode === 'SINGLE';
        const switchMode = () => {
          const fields = D.loginFields({ creating: single });
          D.modal({
            title: single ? 'Tạo tài khoản đăng nhập' : 'Chuyển sang một người sử dụng',
            body: h('div', { class: 'stack' },
              !single && h('p', {}, 'Nhập lại tên đăng nhập và mật khẩu hiện tại để xác nhận. Sau khi chuyển, phần mềm mở trực tiếp trên máy này.'),
              fields.body),
            actions: [{ label: 'Hủy', run: () => true }, {
              label: single ? 'Tạo tài khoản' : 'Xác nhận chuyển', primary: true, run: async () => {
                const credentials = fields.values();
                if (!credentials) return false;
                const next = await D.api('auth.setLoginMode', { ...credentials, mode: single ? 'ACCOUNT' : 'SINGLE' });
                D.state.token = next.token || '';
                D.state.boot = null;
                D.toast(single ? 'Đã tạo tài khoản. Hãy đăng nhập để tiếp tục.' : 'Đã chuyển sang một người sử dụng.', 'ok');
                D.go('login');
                return true;
              }
            }]
          });
        };
        body.append(h('div', { class: 'card stack' },
          h('h2', {}, 'Cách sử dụng phần mềm'),
          h('p', {}, single ? 'Đang dùng: Một người sử dụng (không cần đăng nhập).' : 'Đang dùng: Tài khoản đăng nhập.'),
          admin ? h('div', { class: 'btns' }, h('button', { class: 'btn primary', onclick: switchMode },
            single ? 'Sử dụng tài khoản đăng nhập' : 'Chuyển sang một người sử dụng')) :
            h('p', { class: 'muted' }, 'Đăng nhập bằng tài khoản quản trị hiện có để thay đổi cách sử dụng.')));

        if (admin && window.dgvc?.platform === 'win32') {
          const token = D.state.token;
          const status = await window.dgvc.installAdmin.status(token);
          const password = single ? null : h('input', { type: 'password', autocomplete: 'current-password', 'aria-label': 'Mật khẩu quản trị hồ sơ' });
          const enroll = () => D.modal({
            title: 'Đăng ký quản trị bản cài',
            body: h('div', { class: 'stack' },
              password && h('label', {}, 'Mật khẩu quản trị hồ sơ', password),
              h('p', {}, 'Xác thực tài khoản Windows hiện tại để đăng ký. Tài khoản này sẽ duyệt thao tác thêm hồ sơ, nhập sổ công ty và tìm lại thư mục dữ liệu.')),
            actions: [{ label: 'Hủy', run: () => true }, { label: 'Xác thực Windows', primary: true, run: async () => {
              const value = password?.value || '';
              if (password) password.value = '';
              const result = await window.dgvc.installAdmin.enroll(token, value);
              if (!result.ok) { D.toast(result.message, 'err'); return false; }
              D.go('settings', { tab: 'login' });
              return true;
            } }],
          });
          body.append(h('div', { class: 'card stack' }, h('h2', {}, 'Quản trị bản cài'),
            !status.ok ? h('p', {}, status.message) :
              status.enrolled ? h('p', {}, 'Đã đăng ký tài khoản Windows.') :
                h('button', { class: 'btn', onclick: enroll }, 'Đăng ký tài khoản Windows')));
        }
      } else {
        const i = D.state.boot.install; const hl = await D.api('system.health', {}, { quiet: true }).catch(() => null);
        body.append(h('div', { class: 'card' }, h('table', { class: 't info' }, h('tbody', {}, [['Phiên bản APP', i.appVersion], ['Bản cài', `${i.unitCode} · ${i.unitName}`], ['Mã bản cài', i.installId], ['Thư mục dữ liệu', i.dataFolder], ['schemaVersion', i.schemaVersion], ['dataVersion', i.dataVersion],
          ['Số file dữ liệu', hl ? hl.files : '']].map(([k, v]) => h('tr', {}, h('td', {}, k), h('td', { class: 'mono' }, v)))))));
      }
      if (only) return only === 'units' ? D.page('Công ty & đối tác', 'Danh mục · Công ty vận chuyển và công ty đối tác', [], body) : D.page('Xe vận chuyển', 'Danh mục · Xe vận chuyển', [], body);
      return D.page('Cài đặt', '11 · Cài đặt', [], tabs, body);
    },
  };
  // Màn riêng (menu Danh mục): Xe vận chuyển
  D.views.vehicles = { render: (p) => D.views.settings.render({ ...p, tab: 'units', only: 'vehicles' }) };

  // ───────── Công ty & đối tác (2 tab: Công ty vận chuyển / Công ty đối tác) ─────────
  D.views.units = {
    async render(p = {}) {
      const [u, cs, vs] = await Promise.all([D.api('units.list'), D.api('contracts.list'), D.api('vehicles.list')]);
      const me = D.state.boot.install.unitCode;
      const mine = u.items.find((x) => x.unit_code === me);
      const partners = u.items.filter((x) => x.unit_code !== me);
      const admin = D.can('ADMIN');
      const w = D.writer();

      let currentTab = p.tab || 'mine';
      let selPartner = p.selPartner || '';

      const addVehicleFor = (unitCode) => D.formModal({
        title: `Thêm xe cho đơn vị ${unitCode}`,
        fields: [
          { key: 'plateNo', label: 'Biển số', required: true, hint: 'vd 92H-00057' },
          { key: 'ownerUnitCode', label: 'Chủ xe (Đơn vị cha)', type: 'select', options: D.unitOptions(), readonly: true },
          { key: 'payloadTon', label: 'Trọng tải xe (tấn)', type: 'number', hint: 'vd 18 tấn' },
          { key: 'volumeM3', label: 'Thể tích thùng (m³)', type: 'number', hint: 'vd 57.82 m³' },
          { key: 'fuelCode', label: 'Mã xe trong bảng kê dầu', hint: 'vd DH_92H00057' },
          { key: 'note', label: 'Ghi chú', full: true }
        ],
        values: { ownerUnitCode: unitCode },
        submit: async (x) => {
          reminder(await D.api('vehicles.save', { create: true, record: x }));
          D.go('units', { tab: currentTab, selPartner });
        }
      });

      const unitVehiclesCard = (unitCode, unitName) => {
        const list = (vs.items || []).filter((v) => v.owner_unit_code === unitCode);
        return h('div', { class: 'card', style: { marginTop: '14px' } },
          h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '10px' } },
            h('div', {},
              h('h2', { style: { margin: '0 0 4px' } }, `Danh mục xe vận chuyển của ${unitCode} (bảng con)`),
              h('p', { class: 'small muted', style: { margin: 0 } }, `Đơn vị ${unitName || unitCode} là cha của ${list.length} xe vận chuyển.`)
            ),
            h('div', { class: 'btns', style: { margin: 0 } },
              w ? h('button', { class: 'btn small primary', onclick: () => addVehicleFor(unitCode) }, `+ Thêm xe cho ${unitCode}`) : null,
              h('button', { class: 'btn small', onclick: () => D.go('vehicles') }, 'Mở màn Xe vận chuyển →')
            )
          ),
          D.table({
            rows: list,
            onRow: w ? (x) => vehicleEdit(x, (r) => { reminder(r); D.go('units', { tab: currentTab, selPartner }); }) : null,
            empty: `Đơn vị ${unitCode} chưa có xe nào trong danh mục`,
            columns: [
              { key: 'plate_no', label: 'Biển số' },
              { key: 'payload_ton', label: 'Trọng tải (tấn)', num: true, render: (r) => (r.payload_ton != null ? D.vnAuto(r.payload_ton) : '—') },
              { key: 'volume_m3', label: 'Thể tích thùng (m³)', num: true, render: (r) => (r.volume_m3 != null ? D.vnAuto(r.volume_m3) : '—') },
              { key: 'fuel_code', label: 'Mã xe dầu' },
              { key: 'note', label: 'Ghi chú' },
              { key: 'is_active', label: 'Đang dùng', fmt: 'bool' }
            ]
          })
        );
      };

      // Công ty của bản cài: trường PHÁP LÝ (trùng giấy phép HAK, đánh dấu *) không hiện ở đây — đổi bằng "Sửa thông tin pháp lý" (cập nhật từ giấy phép).
      const legalKeys = (x) => { const lk = D.state.boot && D.state.boot.licenseLock; return lk && lk.unitCode === x.unit_code ? lk.keys : []; };
      const editUnit = (x, title) => D.formModal({
        title: legalKeys(x).length ? `${title} — thông tin khác` : title,
        fields: UF.filter((f) => !legalKeys(x).includes(f.key)).map((f) => (f.key === 'unitCode' ? { ...f, readonly: true } : f)),
        values: uv(x),
        wide: true,
        submit: async (val) => {
          reminder(await D.api('units.save', { record: val, rowVersion: x.row_version }));
          await D.refreshBoot();
          D.go('units', { tab: currentTab });
        }
      });

      /** Sửa thông tin pháp lý = ĐỀ NGHỊ CẬP NHẬT TỪ GIẤY PHÉP: HAK sửa ở CapPhep và cấp lại mã HAKA4 + file .haksetup (cùng mã số thuế) → app lấy thông tin mới. */
      const legalUpdate = async (x) => {
        const R = window.dgvc && window.dgvc.licenseUpdate;
        const tok = () => (window.DGVC && window.DGVC.state && window.DGVC.state.token) || '';
        if (!R) { D.toast('Cập nhật từ giấy phép chỉ có trong bản cài Windows', 'err'); return; }
        const info = await R.begin(tok());
        if (!info.ok) { D.toast(info.message || 'Không tạo được mã yêu cầu', 'err'); return; }
        const status = h('p', { class: 'small', role: 'status', 'aria-live': 'polite' });
        const say = (t, ok) => { status.textContent = t; status.style.color = ok ? 'var(--ok, #1b6b3a)' : 'var(--bad, #a12020)'; };
        const request = h('input', { readonly: true, value: info.request, 'aria-label': 'Mã yêu cầu', spellcheck: false, class: 'mono' });
        const response = h('textarea', { rows: 3, maxlength: 256, 'aria-label': 'Mã phản hồi', placeholder: 'HAKA4.…', spellcheck: false });
        const check = h('button', { class: 'btn', type: 'button' }, 'Kiểm tra mã');
        const load = h('button', { class: 'btn primary', type: 'button', disabled: true }, 'Nạp file .haksetup…');
        const legalRows = [['Tên công ty', x.unit_name], ['Mã số thuế', x.tax_code], ['Địa chỉ', x.address], ['Số điện thoại', x.phone], ['Nhà máy', x.factory_name]].filter(([, v]) => v);
        const field = (label, input) => h('label', { class: 'field', style: { marginTop: '8px' } }, h('span', {}, label), input);
        const modal = D.modal({ title: 'Sửa thông tin pháp lý — cập nhật từ giấy phép', body: h('div', { class: 'stack' },
          h('p', { class: 'small muted' }, 'Thông tin pháp lý (đánh dấu *) lấy theo giấy phép HAK. Muốn đổi: nhờ HAK sửa ở CapPhep và cấp lại mã phản hồi + file .haksetup, rồi nạp vào đây. Mã số thuế phải trùng công ty của dữ liệu này.'),
          h('div', { class: 'card', style: { padding: '8px 12px' } }, legalRows.map(([k, v]) => h('div', { class: 'small' }, h('b', {}, `${k}: `), v))),
          h('p', { class: 'small' }, '1. Gửi mã yêu cầu cho HAK và giữ cửa sổ này mở khi chờ phản hồi:'),
          h('div', { class: 'row' }, request, h('button', { class: 'btn', type: 'button', onclick: async () => { const r = await R.copy(tok()); if (r.ok) say('Đã sao chép. Gửi mã yêu cầu cho người duyệt của HAK.', true); else { request.select(); say('Không sao chép tự động được. Bấm Ctrl+C để sao chép mã đang chọn.', false); } } }, 'Sao chép')),
          h('p', { class: 'small muted' }, `Mã máy: ${info.machine}`),
          field('2. Mã phản hồi HAKA4 do HAK cấp', response), h('div', { class: 'row' }, check, load), status) });
        check.onclick = async () => {
          const r = await R.confirm(tok(), response.value);
          if (r.ok) { check.disabled = true; response.readOnly = true; load.disabled = false; load.focus(); say('Mã hợp lệ. Bấm Nạp file .haksetup… và chọn file HAK gửi.', true); } else say(r.message, false);
        };
        load.onclick = async () => {
          const r = await R.importFile(tok());
          if (r.ok) { modal.close(); D.toast(r.synced ? `Đã cập nhật thông tin pháp lý theo giấy phép mới:\n${(r.changes || []).join('\n')}` : 'Đã nạp giấy phép mới — thông tin pháp lý không đổi', 'ok', 9000); await D.refreshBoot(); D.go('units', { tab: 'mine' }); } else if (r.message) say(r.message, false);
        };
      };

      const addPartner = () => D.formModal({
        title: 'Thêm công ty đối tác',
        fields: UF,
        values: { unitType: 'CONG_TY', signPriority: 50 },
        wide: true,
        submit: async (x) => {
          reminder(await D.api('units.save', { create: true, record: x }));
          await D.refreshBoot();
          D.go('units', { tab: 'partners' });
        }
      });

      const rel = (code) => {
        const a = cs.items.some((c) => c.carrier_unit_code === me && c.customer_unit_code === code);
        const b2 = cs.items.some((c) => c.customer_unit_code === me && c.carrier_unit_code === code);
        return a && b2 ? { text: 'Bên thuê + bên vận chuyển', tag: 'ok' } : a ? { text: 'Bên thuê vận chuyển', tag: 'info' } : b2 ? { text: 'Bên vận chuyển cho mình', tag: 'ok' } : { text: 'Chưa có hợp đồng', tag: 'mute' };
      };

      // dấu * cạnh trường PHÁP LÝ do giấy phép HAK sở hữu (tên, MST, địa chỉ, SĐT, nhà máy của công ty bản cài)
      const lockOf = (key) => { const lk = D.state.boot && D.state.boot.licenseLock; return !!(lk && lk.unitCode === me && lk.keys.includes(key)); };
      const kv = (lbl, val, key) => h('div', { class: 'unit-kv' }, h('span', { class: 'lbl' }, lbl + (key && lockOf(key) ? ' *' : '')), h('span', { class: 'val' }, val || '—'));

      const tabs = h('div', { class: 'tabs', role: 'tablist' });
      const tabContent = h('div', { class: 'tab-content' });
      const actionsBox = h('div', { class: 'btns' });

      const renderTab = (k) => {
        currentTab = k;
        tabs.innerHTML = '';
        tabs.append(
          h('button', { role: 'tab', 'aria-selected': String(currentTab === 'mine'), onclick: () => renderTab('mine') }, 'Công ty vận chuyển'),
          h('button', { role: 'tab', 'aria-selected': String(currentTab === 'partners'), onclick: () => renderTab('partners') }, `Công ty đối tác (${partners.length})`)
        );

        actionsBox.innerHTML = '';
        tabContent.innerHTML = '';

        if (currentTab === 'mine') {
          if (admin && mine) {
            if (legalKeys(mine).length) actionsBox.append(
              h('button', { class: 'btn', onclick: () => legalUpdate(mine) }, 'Sửa thông tin pháp lý'),
              h('button', { class: 'btn primary', onclick: () => editUnit(mine, `Công ty ${mine.unit_code}`) }, 'Sửa thông tin khác'));
            else actionsBox.append(h('button', { class: 'btn primary', onclick: () => editUnit(mine, `Công ty ${mine.unit_code}`) }, 'Sửa thông tin công ty'));
          }

          if (!mine) {
            tabContent.append(h('div', { class: 'card' }, h('p', { class: 'muted' }, `Chưa có thông tin công ty ${me} trong danh mục.`)));
            return;
          }

          const col1 = h('div', { class: 'card' },
            h('h2', {}, 'Thông tin doanh nghiệp & Liên hệ'),
            h('div', { class: 'unit-kv-list' },
              h('div', { class: 'unit-kv' }, h('span', { class: 'lbl' }, 'Mã đơn vị'), h('span', { class: 'val' }, h('b', { class: 'mono' }, mine.unit_code), ' ', h('span', { class: 'tag ok' }, 'Bản cài này'))),
              kv('Tên công ty', mine.unit_name, 'unitName'),
              h('div', { class: 'unit-kv' }, h('span', { class: 'lbl' }, 'Tên trên chứng từ' + (lockOf('docDisplayName') ? ' *' : '')), h('div', { class: 'val' }, h('div', {}, mine.doc_display_name || mine.unit_name), h('span', { class: 'small muted' }, 'In trên BKVC & Bảng tính đơn giá'))),
              kv('Mã số thuế', mine.tax_code, 'taxCode'),
              kv('Loại hình', mine.unit_type === 'CHI_NHANH' ? 'Chi nhánh' : 'Công ty', 'unitType'),
              kv('Tên viết tắt', mine.short_name),
              kv('Số điện thoại', mine.phone, 'phone'),
              kv('Email', mine.email),
              kv('Địa chỉ trụ sở', mine.address, 'address')
            ),
            legalKeys(mine).length ? h('p', { class: 'small muted', style: { marginTop: '10px' } }, '* Thông tin pháp lý lấy theo giấy phép HAK. Muốn đổi, bấm "Sửa thông tin pháp lý" (cập nhật từ giấy phép).') : null
          );

          const col2 = h('div', { class: 'card' },
            h('h2', {}, 'Ký duyệt chứng từ & Thanh toán'),
            h('div', { class: 'unit-kv-list' },
              kv('Người đại diện', [mine.legal_rep_salutation, mine.legal_rep_name].filter(Boolean).join(' ') + (mine.legal_rep_title ? ` (${mine.legal_rep_title})` : '')),
              kv('Kế toán ký BKVC', mine.accountant_name),
              kv('Thứ tự ký', mine.sign_priority != null ? String(mine.sign_priority) : '—'),
              kv('Số tài khoản', mine.bank_account),
              kv('Tại ngân hàng', mine.bank_name),
              kv('Tên nhà máy', mine.factory_name, 'factoryName'),
              kv('Tên trong file cân', mine.name_aliases)
            )
          );

          const asCarrier = cs.items.filter((c) => c.carrier_unit_code === me);
          const asCustomer = cs.items.filter((c) => c.customer_unit_code === me);
          const contractCard = h('div', { class: 'card' },
            h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' } },
              h('div', {},
                h('h2', { style: { margin: '0 0 6px' } }, 'Hợp đồng vận chuyển liên quan'),
                h('p', { class: 'small muted', style: { margin: 0 } }, `${asCarrier.length} hợp đồng làm bên vận chuyển · ${asCustomer.length} hợp đồng làm bên thuê`)
              ),
              h('button', { class: 'btn', onclick: () => D.go('contracts') }, 'Xem danh mục Hợp đồng →')
            )
          );

          tabContent.append(h('div', { class: 'grid g2' }, col1, col2), contractCard, unitVehiclesCard(mine.unit_code, mine.unit_name));
        } else {
          // Tab Đối tác
          if (admin) {
            actionsBox.append(h('button', { class: 'btn primary', onclick: addPartner }, 'Thêm công ty đối tác'));
          }

          const tableBox = h('div', { class: 'card flush' });
          const partnerVehBox = h('div');
          const sfSlot = h('div', { class: 'card', style: { padding: '12px 18px', marginBottom: '14px' } });
          let sfState = D.sf ? D.sf.empty() : { q: '', one: {} };
          let sfInfo = { kept: 0, total: 0 };

          const sfCfg = {
            screenId: 'partners',
            searchPlaceholder: 'Tìm không dấu: mã, tên, MST, địa chỉ đối tác…',
            qAttrs: { 'aria-label': 'Tìm đối tác' },
            quickFields: ['q', 'relType'],
            advancedFields: ['q', 'relType', 'hasVehicles'],
            fields: [
              { key: 'relType', label: 'Quan hệ hợp đồng', type: 'enum', options: [
                { value: 'customer', label: 'Bên thuê vận chuyển' },
                { value: 'carrier', label: 'Bên vận chuyển cho mình' },
                { value: 'none', label: 'Chưa có hợp đồng' }
              ], match: (r, v) => {
                const txt = rel(r.unit_code).text.toLowerCase();
                if (v === 'customer') return txt.includes('bên thuê');
                if (v === 'carrier') return txt.includes('bên vận chuyển');
                return txt === 'chưa có hợp đồng';
              } },
              { key: 'hasVehicles', label: 'Đã có xe trong danh mục', type: 'bool', match: (r) => (vs.items || []).some((v) => v.owner_unit_code === r.unit_code) }
            ],
            matchQ: (x, q) => D.sf.hay([x.unit_code, x.unit_name, x.tax_code, x.address, x.phone]).indexOf(q) >= 0,
            state: { get: () => sfState, set: (s) => { sfState = s; } },
            dataSource: () => sfInfo,
            onApply: () => filterPartners(),
            onReset: () => filterPartners(),
            scopeFallback: () => 'Tất cả đối tác'
          };

          const drawPartnerVeh = () => {
            partnerVehBox.innerHTML = '';
            if (!selPartner) return;
            const pRec = partners.find((x) => x.unit_code === selPartner);
            if (pRec) partnerVehBox.append(unitVehiclesCard(pRec.unit_code, pRec.unit_name));
          };

          const filterPartners = () => {
            const res = D.sf ? D.sf.filterRows(partners, sfCfg, sfState) : { rows: partners, kept: partners.length, total: partners.length };
            sfInfo = { kept: res.kept, total: res.total, unsupported: res.unsupported };
            tableBox.innerHTML = '';
            tableBox.append(D.table({
              rows: res.rows,
              onRow: admin ? (x) => editUnit(x, `Đối tác ${x.unit_code}`) : null,
              columns: [
                { key: 'unit_code', label: 'Mã' },
                { key: 'unit_name', label: 'Tên đối tác', wrap: true },
                { key: 'x', label: 'Quan hệ', render: (r) => { const info = rel(r.unit_code); return h('span', { class: `tag ${info.tag}` }, info.text); } },
                { key: 'veh', label: 'Xe vận chuyển', render: (r) => { const n = (vs.items || []).filter((v) => v.owner_unit_code === r.unit_code).length; return h('button', { class: `btn small${selPartner === r.unit_code ? ' primary' : ''}`, onclick: (e) => { e.stopPropagation(); selPartner = selPartner === r.unit_code ? '' : r.unit_code; filterPartners(); drawPartnerVeh(); } }, `Xe (${n})`); } },
                { key: 'tax_code', label: 'MST' },
                { key: 'phone', label: 'Điện thoại' },
                { key: 'rep', label: 'Đại diện / Kế toán', render: (r) => [r.legal_rep_name, r.accountant_name].filter(Boolean).join(' · ') || '—' },
                { key: 'address', label: 'Địa chỉ', wrap: true },
                ...(admin ? [{ key: 'act', label: '', render: (r) => h('button', { class: 'btn small', onclick: (e) => { e.stopPropagation(); editUnit(r, `Đối tác ${r.unit_code}`); } }, 'Sửa') }] : [])
              ],
              empty: 'Không tìm thấy công ty đối tác phù hợp'
            }));
          };

          filterPartners();
          if (D.smartFilter) {
            sfSlot.append(D.smartFilter.mount(sfCfg).el);
          }
          drawPartnerVeh();

          const guideNote = h('p', { class: 'small muted', style: { marginTop: '8px' } },
            admin ? 'Bấm "Xe (N)" để xem/thêm danh mục xe con của đối tác. Bấm vào một dòng để sửa thông tin đối tác.' : 'Bấm "Xe (N)" để xem danh mục xe con của đối tác. Chỉ ADMIN sửa được thông tin công ty / đối tác.'
          );

          tabContent.append(sfSlot, tableBox, guideNote, partnerVehBox);
        }
      };

      renderTab(currentTab);

      const notice = !admin ? h('p', { class: 'small muted', style: { margin: '0 0 10px' } }, 'Chỉ ADMIN sửa được thông tin công ty / đối tác.') : null;
      return D.page('Công ty & đối tác', 'Danh mục · Công ty vận chuyển và công ty đối tác', [actionsBox], notice, tabs, tabContent);
    }
  };
})();
