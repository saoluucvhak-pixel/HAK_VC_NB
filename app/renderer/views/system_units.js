'use strict';
/* Công ty & đối tác (2 tab) (tách từ views/system.js; hành vi, data-testid và router action không đổi) */
(function () {
  const D = window.DGVC; const { h } = D;
  const { vehicleEdit, UF, uv, reminder } = D.sys;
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
