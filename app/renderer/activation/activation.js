'use strict';
const $ = (id) => document.getElementById(id);
const status = (text, kind, code) => { $('status').textContent = text; $('status').className = kind || ''; $('status').dataset.code = code || ''; };
const lock = (busy) => { for (const id of ['copy', 'check', 'import']) $(id).disabled = busy || (id === 'import' && !approved); };
let approved = false;

(async () => {
  const info = await window.hakLicense.begin();
  $('name').textContent = `Kích hoạt ${info.name}`;
  $('machine').textContent = info.machine;
  $('request').value = info.request;
  if (info.reason) { $('reason').textContent = info.reason; $('reason').dataset.code = info.code || ''; $('reason').hidden = false; }
  $('recovery').hidden = !info.expiredRecovery;
  $('response').focus();
})().catch((e) => status(e.message || String(e), 'bad'));

$('copy').addEventListener('click', async () => {
  const r = await window.hakLicense.copy();
  if (r.ok) status('Đã sao chép. Gửi mã yêu cầu cho người duyệt của HAK.', 'good');
  else { $('request').select(); $('request').focus(); status('Không sao chép tự động được. Bấm Ctrl+C để sao chép mã đang chọn.', 'bad'); }
});
$('check').addEventListener('click', async () => {
  lock(true);
  const r = await window.hakLicense.confirm($('response').value);
  if (r.ok) {
    approved = true; $('check').disabled = true; $('response').readOnly = true; $('import').disabled = false; $('import').focus();
    status('Mã hợp lệ. Bấm Nạp file .haksetup… và chọn file HAK gửi.', 'good');
  } else { lock(false); status(r.message, 'bad', r.code); }
});
$('import').addEventListener('click', async () => {
  lock(true);
  const r = await window.hakLicense.importFile();
  if (r.ok) { status('Đã kích hoạt. Đang mở phần mềm…', 'good'); return; }
  lock(false); $('check').disabled = approved; if (r.message) status(r.message, 'bad', r.code);
});
$('close').addEventListener('click', () => window.hakLicense.close());

const handleRecovery = async (event, run, done) => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    const result = await run();
    if (!result.ok) $('recovery-status').textContent = result.message;
    else done(result);
  } catch (error) { $('recovery-status').textContent = error.message; }
  finally { button.disabled = false; }
};
const requestRecovery = (event, renew) => handleRecovery(event,
  () => window.hakLicense.recoveryBegin($('recovery-user').value.trim(), renew),
  (result) => {
    $('recovery-request').value = result.request;
    $('recovery-response').value = '';
    $('recovery-status').textContent = 'Gửi mã HAKR1 cho người duyệt QA.';
  });
$('recovery-begin').addEventListener('click', (event) => requestRecovery(event, false));
$('recovery-renew').addEventListener('click', (event) => requestRecovery(event, true));
$('recovery-reset').addEventListener('click', (event) => handleRecovery(event, () => {
  const password = $('recovery-password').value;
  const confirmPassword = $('recovery-confirm').value;
  $('recovery-password').value = '';
  $('recovery-confirm').value = '';
  return window.hakLicense.recoveryReset({ username: $('recovery-user').value.trim(), response: $('recovery-response').value.trim(), password, confirmPassword });
}, () => {
  $('recovery-response').value = '';
  $('recovery-status').textContent = 'Đã đặt mật khẩu mới. Cần giấy phép hợp lệ để đăng nhập.';
}));
