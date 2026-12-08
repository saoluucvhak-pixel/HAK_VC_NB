'use strict';
/* Khởi tạo (lần đầu mở) + Đăng nhập — UI_DESIGN §4.0. MỘT bộ cài cho mọi nhà máy: bước 2 chọn đơn vị của máy này. */
(function () {
  const D = window.DGVC; const { h } = D;
  // localStorage có thể bị chặn / ném lỗi (cửa sổ riêng tư, chính sách máy) — không để làm hỏng màn đăng nhập
  const lsGet = (k) => D.ls.get(k);
  const lsSet = (k, v) => { D.ls.set(k, v); };

  const left = (title, sub, extra) => h('section', { class: 'gl' }, h('div', { class: 'logo', style: { width: '52px', height: '52px', fontSize: '20px' } }, 'VC'),
    h('h1', {}, title), h('p', { class: 'sub' }, sub), extra || null);

  D.loginFields = ({ creating = false } = {}) => {
    const username = h('input', { required: true, autocomplete: 'username', maxlength: 64 });
    const password = h('input', { required: true, type: 'password', autocomplete: creating ? 'new-password' : 'current-password' });
    const repeat = creating ? h('input', { required: true, type: 'password', autocomplete: 'new-password' }) : null;
    const field = (label, input) => h('label', { class: 'field' }, h('span', {}, label), input);
    return {
      body: h('div', { class: 'stack' }, field('Tên đăng nhập', username), field('Mật khẩu', password),
        repeat && field('Nhập lại mật khẩu', repeat),
        creating && h('p', { class: 'small muted' }, 'Mật khẩu có ít nhất 8 ký tự, gồm chữ và số.')),
      values() {
        if (!username.reportValidity() || !password.reportValidity() || (repeat && !repeat.reportValidity())) return null;
        if (repeat && password.value !== repeat.value) {
          D.toast('Hai lần nhập mật khẩu không giống nhau', 'err');
          repeat.focus();
          return null;
        }
        return { username: username.value.trim(), password: password.value };
      }
    };
  };

  const enter = async (session, username) => {
    D.state.token = session.token;
    await D.refreshBoot(); // đặt phạm vi công ty (installId) cho localStorage trước khi nhớ tên đăng nhập — bản cài mới chưa có installId ở màn khởi tạo
    if (username) lsSet('dgvc.lastUser', username);
    D.go('dashboard');
  };

  D.views.setup = {
    async render() {
      const st = D.state.setup || await D.api('setup.status');
      const units = st.units && st.units.length ? st.units : (await D.api('setup.units')).items;
      const install = window.dgvc?.platform === 'win32' ? window.dgvc.installAdmin : null;
      let setupAdmin = install ? await install.setup() : null;
      const s = { step: 1, mode: 'NEW', dataFolder: st.defaultDataFolder, unitCode: '', packagePath: '', mirrorFolder: '' };
      const box = h('div', { class: 'box card' });
      const draw = () => {
        box.innerHTML = '';
        box.append(h('div', { class: 'steps', 'aria-label': `Bước ${s.step}/4` }, [1, 2, 3, 4].map((i) => h('span', { class: i <= s.step ? 'on' : '' }))));
        if (s.step === 1) {
          const inp = h('input', { value: s.dataFolder, 'aria-label': 'Thư mục dữ liệu' });
          const mode = h('select', {}, h('option', { value: 'NEW' }, 'Tạo dữ liệu mới cho máy này'), h('option', { value: 'ATTACH' }, 'Dùng thư mục dữ liệu có sẵn (cài lại máy / chuyển máy)'));
          mode.value = s.mode;
          box.append(h('h2', {}, 'Bước 1 — Thư mục dữ liệu'), ...(st.licenseCompany ? [h('p', { class: 'notice small', role: 'note' }, `Tạo dữ liệu cho ${st.licenseCompany.name} (MST ${st.licenseCompany.taxCode}) theo giấy phép HAK vừa nạp. Chọn thư mục lưu dữ liệu của công ty này; thư mục gợi ý đã tránh trùng dữ liệu công ty khác trên máy.`)] : []),
            setupAdmin?.eligible && h('div', { class: 'stack' },
              setupAdmin.enrolled ? h('p', { class: 'small' }, 'Đã đăng ký quản trị bản cài Windows.') :
                h('button', { class: 'btn', type: 'button', onclick: async (event) => {
                  const button = event.currentTarget;
                  button.disabled = true;
                  s.dataFolder = inp.value;
                  s.mode = mode.value;
                  try {
                    const result = await install.setup(true);
                    if (!result.ok) { D.toast(result.message, 'err'); return; }
                    setupAdmin = result;
                    draw();
                  } finally { button.disabled = false; }
                } }, 'Đăng ký quản trị bản cài Windows…')),
            h('p', { class: 'muted small' }, 'Mặc định Documents\\DGVC_DATA. Có thể chọn ổ D: để an toàn khi cài lại Windows.'),
            h('label', { class: 'field' }, h('span', {}, 'Cách khởi tạo'), mode),
            h('label', { class: 'field' }, h('span', {}, 'Thư mục'), h('div', { class: 'row' }, inp, h('button', { class: 'btn', onclick: async () => { const p = await D.pickFolder('Chọn thư mục dữ liệu'); if (p) inp.value = p; } }, 'Chọn ổ khác…'))),
            h('div', { class: 'foot btns', style: { marginTop: '16px', justifyContent: 'flex-end' } }, h('button', { class: 'btn primary', onclick: async () => {
              s.dataFolder = inp.value.trim(); s.mode = mode.value;
              if (s.mode === 'ATTACH') { await finish(); return; }
              s.step = 2; draw();
            } }, 'Tiếp')));
        } else if (s.step === 2) {
          // giấy phép HAK quyết định công ty của bản cài: chỉ đơn vị có mã số thuế trùng giấy phép được chọn; thông tin công ty lấy theo giấy phép
          const lic = st.licenseCompany; const shown = lic ? units.filter((u) => u.matchesLicense) : units;
          if (lic && shown.length === 1 && !s.unitCode) s.unitCode = shown[0].unitCode;
          box.append(h('h2', {}, 'Bước 2 — Đơn vị của bản cài này'), h('p', { class: 'muted small' }, lic ? `Theo giấy phép HAK: ${lic.name} · MST ${lic.taxCode}. Thông tin công ty trong phần mềm lấy theo giấy phép; muốn đổi phải cấp lại giấy phép.` : 'Bộ cài dùng chung cho mọi nhà máy. Chọn đúng đơn vị đang dùng máy này — không đổi được về sau.'),
            lic && !shown.length ? h('p', { class: 'small', role: 'alert', style: { color: 'var(--bad, #a12020)' } }, `Công ty trong giấy phép (MST ${lic.taxCode}) chưa có trong danh mục đơn vị của bản cài này. Liên hệ HAK để cập nhật danh mục hoặc cấp lại giấy phép.`) : null,
            h('div', { class: 'unit-pick', role: 'radiogroup' }, shown.map((u) => h('label', {}, h('input', { type: 'radio', name: 'unit', value: u.unitCode, checked: s.unitCode === u.unitCode, onchange: () => { s.unitCode = u.unitCode; } }),
              h('div', {}, h('b', {}, `${u.unitCode} — ${u.unitName}`), h('div', { class: 'small muted' }, u.factoryName || u.address || ''),
                h('div', { class: 'small' }, u.contracts.length ? u.contracts.map((c) => `${c.contractCode} (${c.role === 'CARRIER' ? 'vận chuyển cho' : 'thuê'} ${c.other})`).join(' · ') : 'Chưa có hợp đồng — thêm sau trong Hợp đồng vận chuyển'))))),
            nav(() => { if (!s.unitCode) { D.toast('Chọn đơn vị', 'err'); return false; } return true; }));
        } else if (s.step === 3) {
          const inp = h('input', { value: s.packagePath, placeholder: '(không bắt buộc) …\\Danhmuc_HAKQN_cho_DH.dgvc' });
          box.append(h('h2', {}, 'Bước 3 — Danh mục'), h('p', { class: 'muted small' }, 'Bản cài đã có sẵn danh mục đơn vị, xe, tuyến, giá, hợp đồng. Nếu nhà máy khác vừa gửi gói danh mục mới hơn thì chọn gói đó để cập nhật ngay.'),
            h('label', { class: 'field' }, h('span', {}, 'Gói danh mục (.dgvc)'), h('div', { class: 'row' }, inp, h('button', { class: 'btn', onclick: async () => { const p = await D.pickFile({ title: 'Chọn gói danh mục', filters: [{ name: 'Gói DGVC', extensions: ['dgvc'] }] }); if (p) inp.value = p; } }, 'Chọn gói…'))),
            nav(() => { s.packagePath = inp.value.trim(); return true; }));
        } else {
          const inp = h('input', { value: s.mirrorFolder, placeholder: 'vd E:\\ (USB) hoặc G:\\My Drive (Google Drive for Desktop)' });
          const choice = (mode, label) => h('label', { class: 'check' }, h('input', { type: 'radio', name: 'login-mode', value: mode,
            checked: mode === 'SINGLE', onchange: () => {
              const withAccount = mode === 'ACCOUNT';
              account.body.hidden = !withAccount;
              skip.hidden = withAccount;
              create.hidden = !withAccount;
            } }), label);
          const account = D.loginFields({ creating: true });
          account.body.hidden = true;
          const complete = async (loginMode) => {
            const credentials = loginMode === 'ACCOUNT' ? account.values() : null;
            if (loginMode === 'ACCOUNT' && !credentials) return;
            s.mirrorFolder = inp.value.trim();
            const controls = [...box.querySelectorAll('button, input')].filter((el) => !el.disabled);
            controls.forEach((el) => { el.disabled = true; });
            try { await finish(loginMode, credentials); } catch { /* lỗi được hiển thị bởi D.api */ }
            finally { controls.forEach((el) => { el.disabled = false; }); }
          };
          const skip = h('button', { class: 'btn primary', type: 'button', onclick: () => complete('SINGLE') }, 'Bỏ qua');
          const create = h('button', { class: 'btn primary', type: 'button', hidden: true, onclick: () => complete('ACCOUNT') }, 'Tạo tài khoản và khởi tạo');
          box.append(h('h2', {}, 'Bước 4 — Cách sử dụng phần mềm'),
            h('fieldset', { class: 'stack' }, h('legend', {}, 'Đăng nhập'), choice('SINGLE', 'Một người sử dụng (không cần đăng nhập)'),
              choice('ACCOUNT', 'Sử dụng tài khoản đăng nhập'), account.body),
            h('label', { class: 'field' }, h('span', {}, 'Thư mục sao lưu ngoài (tùy chọn)'), h('div', { class: 'row' }, inp,
              h('button', { class: 'btn', onclick: async () => { const p = await D.pickFolder('Chọn USB / Google Drive'); if (p) inp.value = p; } }, 'Chọn…'))),
            h('div', { class: 'btns', style: { marginTop: '16px', justifyContent: 'space-between' } },
              h('button', { class: 'btn', onclick: () => { s.step = 3; draw(); } }, 'Quay lại'), skip, create));
        }
      };
      const nav = (check) => h('div', { class: 'btns', style: { marginTop: '16px', justifyContent: 'space-between' } }, h('button', { class: 'btn', onclick: () => { s.step -= 1; draw(); } }, 'Quay lại'),
        h('button', { class: 'btn primary', onclick: () => { if (check() !== false) { s.step += 1; draw(); } } }, 'Tiếp'));
      const finish = async (loginMode, account) => {
        const r = await D.api('setup.init', { mode: s.mode, dataFolder: s.dataFolder, unitCode: s.unitCode, catalogPackagePath: s.packagePath, mirrorFolder: s.mirrorFolder, loginMode, account });
        D.toast(`Đã khởi tạo bản cài ${r.unitCode}${r.catalogImport ? ' và cập nhật danh mục từ gói' : ''}`, 'ok');
        D.state.setup = r;
        if (loginMode === 'ACCOUNT') {
          try { await enter(await D.api('auth.login', account), account.username); return; } catch { /* mở màn đăng nhập để thử lại */ }
        }
        D.go('login');
      };
      draw();
      return h('div', { class: 'gate' }, left('Khởi tạo bản cài', 'Một bộ cài dùng cho mọi nhà máy của HAK Group. Dữ liệu lưu trong thư mục trên máy, chạy không cần Internet.'), h('section', { class: 'gr' }, box));
    },
  };


  async function forgotAdminQa(username) {
    const qa = window.dgvc.recoveryQa;
    const started = await qa.begin(username);
    if (!started.ok) { D.toast(started.message, 'err'); return; }
    const request = h('textarea', { readonly: true, rows: 3, 'aria-label': 'Mã yêu cầu HAKR1' });
    request.value = started.request;
    const response = h('textarea', { rows: 4, maxlength: 4096, 'aria-label': 'Mã phản hồi HAKRA1', spellcheck: false });
    const password = h('input', { type: 'password', autocomplete: 'new-password' });
    const confirm = h('input', { type: 'password', autocomplete: 'new-password' });
    const status = h('p', { role: 'status', 'aria-live': 'polite' });
    D.modal({
      title: 'Khôi phục quản trị O04 · QA',
      body: h('div', { class: 'stack' }, h('label', {}, 'Mã yêu cầu HAKR1', request),
        h('button', { type: 'button', class: 'btn', onclick: async () => {
          const next = await qa.begin(username, true);
          if (!next.ok) { status.textContent = next.message; return; }
          request.value = next.request;
          response.value = '';
          status.textContent = 'Đã tạo mã yêu cầu mới. Mã trước đó hết hiệu lực.';
        } }, 'Tạo yêu cầu mới'),
        h('label', {}, 'Mã phản hồi HAKRA1', response), h('label', {}, 'Mật khẩu mới', password),
        h('label', {}, 'Nhập lại mật khẩu', confirm), status),
      actions: [{ label: 'Hủy', run: () => true }, { label: 'Đặt mật khẩu mới', primary: true, run: async () => {
        const result = await qa.reset({ username, response: response.value.trim(), password: password.value, confirmPassword: confirm.value });
        password.value = ''; confirm.value = '';
        if (!result.ok) { status.textContent = result.message; return false; }
        D.toast('Đã đặt mật khẩu mới. Hãy đăng nhập lại.', 'ok');
        return true;
      } }],
    });
  }

  /**
   * Quên mật khẩu quản trị → phục hồi bằng giấy phép HAK v4: yêu cầu HAK4. mới → HAKA4 + file .haksetup (xác minh ở tiến trình main) → đặt mật khẩu mới.
   * Tài khoản và dữ liệu giữ nguyên; nhật ký AUTH_RESET_BY_LICENSE.
   */
  const forgotAdmin = async ({ st, userInput, onDone }) => {
    const R = window.dgvc && window.dgvc.recovery;
    if (!R) { D.toast('Khôi phục bằng giấy phép chỉ có trong bản cài Windows', 'err'); return; }
    const qa = await window.dgvc.recoveryQa?.status();
    if (qa?.enabled) return forgotAdminQa(userInput.value.trim() || st.singleUserName || '');
    const legacy = st.loginMode === 'LEGACY';
    const info = await R.begin();
    if (!info.ok) { D.toast(info.message || 'Không tạo được mã yêu cầu', 'err'); return; }
    const status = h('p', { class: 'small', role: 'status', 'aria-live': 'polite' });
    const say = (text, ok) => { status.textContent = text; status.style.color = ok ? 'var(--ok, #1b6b3a)' : 'var(--bad, #a12020)'; };
    const request = h('input', { readonly: true, value: info.request, 'aria-label': 'Mã yêu cầu', spellcheck: false, class: 'mono' });
    const response = h('textarea', { rows: 3, maxlength: 256, 'aria-label': 'Mã phản hồi', placeholder: 'HAKA4.…', spellcheck: false });
    const check = h('button', { class: 'btn', type: 'button' }, 'Kiểm tra mã');
    const load = h('button', { class: 'btn', type: 'button', disabled: true }, 'Nạp file .haksetup…');
    const nameInput = h('input', { autocomplete: 'username', maxlength: 64, value: userInput.value.trim(), 'aria-label': 'Tên tài khoản quản trị' });
    const npw = h('input', { type: 'password', autocomplete: 'new-password', 'aria-label': 'Mật khẩu mới' });
    const npw2 = h('input', { type: 'password', autocomplete: 'new-password', 'aria-label': 'Nhập lại mật khẩu mới' });
    const save = h('button', { class: 'btn primary', type: 'button' }, 'Đặt mật khẩu mới');
    const field = (label, input) => h('label', { class: 'field', style: { marginTop: '8px' } }, h('span', {}, label), input);
    const pwBox = h('div', { class: 'stack', style: { display: 'none' } }, legacy ? field('Tài khoản quản trị (ADMIN)', nameInput) : null, field('Mật khẩu mới', npw), field('Nhập lại mật khẩu mới', npw2),
      h('p', { class: 'small muted' }, 'Ít nhất 8 ký tự, gồm chữ và số. Tài khoản và dữ liệu giữ nguyên.'), save);
    let ticket = '';
    const modal = D.modal({ title: 'Quên mật khẩu quản trị', body: h('div', { class: 'stack' },
      h('p', { class: 'small muted' }, 'Phục hồi bằng giấy phép HAK. Gửi mã yêu cầu cho HAK và giữ cửa sổ này mở khi chờ phản hồi.'),
      h('div', { class: 'row' }, request, h('button', { class: 'btn', type: 'button', onclick: async () => { const r = await R.copy(); if (r.ok) say('Đã sao chép. Gửi mã yêu cầu cho người duyệt của HAK.', true); else { request.select(); say('Không sao chép tự động được. Bấm Ctrl+C để sao chép mã đang chọn.', false); } } }, 'Sao chép')),
      h('p', { class: 'small muted' }, `Mã máy: ${info.machine}`),
      field('Mã phản hồi HAKA4 do HAK cấp', response), h('div', { class: 'row' }, check, load), status, pwBox) });
    check.onclick = async () => {
      const r = await R.confirm(response.value);
      if (r.ok) { check.disabled = true; response.readOnly = true; load.disabled = false; load.focus(); say('Mã hợp lệ. Bấm Nạp file .haksetup… và chọn file HAK gửi.', true); } else say(r.message, false);
    };
    load.onclick = async () => {
      const r = await R.verifyFile();
      if (r.ok) { ticket = r.ticket; load.disabled = true; pwBox.style.display = ''; npw.focus(); say('Giấy phép hợp lệ. Đặt mật khẩu quản trị mới.', true); } else if (r.message) say(r.message, false);
    };
    save.onclick = async () => {
      if (npw.value !== npw2.value) { say('Hai lần nhập mật khẩu không giống nhau', false); return; }
      let session; const username = legacy ? nameInput.value.trim().toLowerCase() : '';
      try { session = await D.api('auth.resetByLicense', { ticket, username, newPassword: npw.value }, { quiet: true }); } catch (err) { say(err.message, false); if (err.code === 'FORBIDDEN') { save.disabled = true; } return; }
      modal.close(); D.toast('Đã đặt mật khẩu quản trị mới bằng giấy phép HAK', 'info'); await onDone(session, session.user && session.user.username);
    };
  };

  D.views.login = {
    async render() {
      const st = await D.api('setup.status', {}, { quiet: true });
      if (st && !st.error) D.setLsScope(st.installId);
      if (st.offlineVolume) {
        return h('div', { class: 'card', role: 'alert' },
          h('h2', {}, 'Không truy cập được thư mục dữ liệu'),
          h('p', {}, `Thư mục đã cấu hình (${st.dataFolder}) hiện không có mặt hoặc ổ đĩa rời đã bị rút. Phần mềm không tạo kho trắng mới để bảo vệ dữ liệu.`),
          h('button', { class: 'btn', onclick: () => D.go('login') }, 'Thử lại'));
      }
      if (!st.initialized) { D.state.setup = st; setTimeout(() => D.go('setup')); return h('div'); }
      if (st.loginMode === 'SINGLE') {
        try {
          const session = await D.api('auth.openLocal', {}, { quiet: true });
          await enter(session);
          return h('div');
        } catch (error) {
          return h('div', { class: 'card', role: 'alert' }, error.message,
            h('button', { class: 'btn', onclick: () => D.go('login') }, 'Thử lại'));
        }
      }
      const need = new Set(st.usersNeedPassword || []);
      const user = h('input', { autocomplete: 'username', value: lsGet('dgvc.lastUser') || st.singleUserName || '', 'aria-label': 'Tên đăng nhập' });
      const pw = h('input', { type: 'password', autocomplete: 'current-password', 'aria-label': 'Mật khẩu' });
      const pw2 = h('input', { type: 'password', autocomplete: 'new-password', 'aria-label': 'Nhập lại mật khẩu' });
      const code = h('input', { autocomplete: 'one-time-code', autocapitalize: 'characters', maxlength: 12, 'aria-label': 'Mã kích hoạt' });
      const codeBox = h('label', { class: 'field', style: { display: 'none', marginTop: '10px' } }, h('span', {}, 'Mã kích hoạt (do ADMIN cấp)'), code);
      const second = h('label', { class: 'field', style: { display: 'none' } }, h('span', {}, 'Nhập lại mật khẩu mới'), pw2);
      const title = h('h2', {}, 'Đăng nhập'); const note = h('p', { class: 'small muted' });
      const sync = () => { const first = need.has(user.value.trim().toLowerCase()); second.style.display = first ? '' : 'none'; codeBox.style.display = first && !st.firstAdminOpen ? '' : 'none'; title.textContent = first ? 'Đặt mật khẩu lần đầu' : 'Đăng nhập';
        note.textContent = first ? (st.firstAdminOpen ? 'Bản cài mới — ADMIN đầu tiên đặt mật khẩu ít nhất 8 ký tự, có chữ và số.' : 'Tài khoản chưa có mật khẩu — nhập mã kích hoạt do ADMIN cấp, rồi đặt mật khẩu ít nhất 8 ký tự, có chữ và số.') : ''; };
      user.addEventListener('input', sync);
      const go = async (e) => {
        e.preventDefault(); const u = user.value.trim().toLowerCase(); let r;
        if (need.has(u)) {
          if (pw.value !== pw2.value) { D.toast('Hai lần nhập mật khẩu không giống nhau', 'err'); return; }
          try { r = await D.api('auth.setFirstPassword', { username: u, newPassword: pw.value, setupCode: code.value.trim() }); } catch { return; } // lỗi đã hiện thành thông báo (sai mã, mật khẩu yếu…)
        } else {
          try { r = await D.api('auth.login', { username: u, password: pw.value }, { quiet: true }); } catch (err) {
            if (err.code === 'PASSWORD_NOT_SET') { need.add(u); sync(); D.toast(err.message, 'info'); return; }
            D.toast(err.message, 'err'); return;
          }
        }
        await enter(r, u);
      };
      const form = h('form', { class: 'box card', onsubmit: go }, title, note,
        h('label', { class: 'field' }, h('span', {}, 'Tên đăng nhập'), user), h('label', { class: 'field', style: { marginTop: '10px' } }, h('span', {}, 'Mật khẩu'), pw), second, codeBox,
        h('button', { class: 'btn primary', type: 'submit', style: { width: '100%', marginTop: '16px' } }, 'Vào phần mềm'),
        window.dgvc && window.dgvc.recovery ? h('button', { class: 'btn', type: 'button', style: { width: '100%', marginTop: '8px' }, onclick: () => forgotAdmin({ st, userInput: user, onDone: enter }) }, 'Quên mật khẩu quản trị') : null);
      setTimeout(sync);
      return h('div', { class: 'gate' }, left('Đơn giá vận chuyển dăm', 'Tính đơn giá vận chuyển, bảng xác nhận khối lượng, diễn giải hóa đơn — thay cho Excel + Power Query.',
        h('div', { class: 'install', style: { margin: 0 } }, h('b', {}, `Bản cài · ${st.unitCode}`), h('div', { class: 'mono small' }, st.dataFolder), h('div', { class: 'small' }, `Phiên bản ${st.appVersion}`))),
      h('section', { class: 'gr' }, form));
    },
  };
})();
