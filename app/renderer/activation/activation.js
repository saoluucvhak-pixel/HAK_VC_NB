'use strict';
const $ = (id) => document.getElementById(id);
const status = (text, kind) => { $('status').textContent = text; $('status').className = kind || ''; };
const lock = (busy) => { for (const id of ['copy', 'check', 'import']) $(id).disabled = busy || (id === 'import' && !approved); };
let approved = false;

(async () => {
  const info = await window.hakLicense.begin();
  $('name').textContent = `Kích hoạt ${info.name}`;
  $('machine').textContent = info.machine;
  $('request').value = info.request;
  if (info.reason) { $('reason').textContent = info.reason; $('reason').hidden = false; }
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
  } else { lock(false); status(r.message, 'bad'); }
});
$('import').addEventListener('click', async () => {
  lock(true);
  const r = await window.hakLicense.importFile();
  if (r.ok) { status('Đã kích hoạt. Đang mở phần mềm…', 'good'); return; }
  lock(false); $('check').disabled = approved; if (r.message) status(r.message, 'bad');
});
$('close').addEventListener('click', () => window.hakLicense.close());
