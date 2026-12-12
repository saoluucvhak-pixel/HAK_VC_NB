'use strict';
/* Cài đặt (4.11: tham số, người dùng, dữ liệu & sao lưu, thông tin) (tách từ views/system.js; hành vi, data-testid và router action không đổi) */
(function () {
  const D = window.DGVC; const { h } = D;
  const { vehicleEdit, backupJson, restoreFromFile, storageCard, archiveCard, reminder } = D.sys;
  // ───────── Ngưỡng cảnh báo khi nhập liệu (CONFIG: IMPORT_REVIEW_*) ─────────
  // Giá trị hợp lệ nhưng bất thường vẫn nhập được, chỉ bị cảnh báo để kiểm lại. ADMIN sửa (ghi nhật ký); vai trò khác chỉ xem.
  const THRESHOLDS = [['IMPORT_REVIEW_KG_ABOVE', 'Phiếu cân: khối lượng một phiếu vượt mức này thì cảnh báo (kg)'], ['IMPORT_REVIEW_FUEL_QTY_ABOVE', 'Giao nhận dầu: số lượng một dòng vượt mức này thì cảnh báo (lít)'],
    ['IMPORT_REVIEW_FUEL_PRICE_ABOVE', 'Giao nhận dầu: đơn giá vượt mức này thì cảnh báo (đ/lít)']];
  function thresholdCard(items, admin) {
    const cur = Object.fromEntries(items.map((c) => [c.config_key, c.config_value]));
    const val = (k) => { const n = Number(cur[k]); return Number.isFinite(n) && n > 0 && n <= 1e9 ? n : 100000; };
    const f = D.form([...THRESHOLDS.map(([key, label]) => ({ key, label, decimal: true, readonly: !admin, hint: 'Mặc định 100.000 · tối đa 1.000.000.000' })), ...(admin ? [{ key: 'reason', label: 'Lý do thay đổi (không bắt buộc)', full: true }] : [])],
      Object.fromEntries(THRESHOLDS.map(([k]) => [k, val(k)])));
    const save = async () => {
      const bad = f.validate(); const v = f.values(); let wrong = bad.length;
      for (const [k] of THRESHOLDS) if (typeof v[k] === 'number' && !Number.isNaN(v[k]) && !(v[k] > 0 && v[k] <= 1e9)) { f.setError(k, 'Phải là số lớn hơn 0 (tối đa 1.000.000.000)'); if (!wrong) f.inputs[k].focus(); wrong += 1; }
      if (wrong) { D.toast('Ngưỡng cảnh báo chưa hợp lệ — xem ô báo đỏ', 'err'); return; }
      const changed = THRESHOLDS.filter(([k]) => v[k] !== val(k)); if (!changed.length) { D.toast('Chưa thay đổi ngưỡng nào', 'info'); return; }
      for (const [k] of changed) await D.api('config.save', { key: k, value: String(v[k]), reason: v.reason || '' });
      await D.refreshBoot(); D.toast(`Đã lưu ${changed.length} ngưỡng cảnh báo`, 'ok'); D.go('settings', { tab: 'params' });
    };
    return h('div', { class: 'card', 'data-testid': 'thresholds-card' }, h('h2', {}, 'Ngưỡng cảnh báo khi nhập liệu'),
      h('p', { class: 'small muted' }, 'Số liệu vượt ngưỡng vẫn nhập được nhưng bị cảnh báo để kiểm tra lại (không chặn, không tự cắt). Đổi ngưỡng có hiệu lực ngay cho lần xem trước / nhập tiếp theo.'), f,
      admin ? h('div', { class: 'btns', style: { marginTop: '10px' } }, h('button', { class: 'btn primary', onclick: save, 'data-testid': 'thresholds-save' }, 'Lưu ngưỡng cảnh báo')) : h('p', { class: 'small muted' }, 'Chỉ ADMIN sửa được các ngưỡng này.'));
  }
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
        body.append(thresholdCard(d.items, admin));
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

})();
