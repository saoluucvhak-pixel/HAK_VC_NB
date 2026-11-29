'use strict';
/** Ràng buộc đóng gói của cấp phép HAK v4: khóa nhúng đúng, bản phát hành không mang khóa thử, Setup gọi bước kích hoạt. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '..'); const repo = path.join(root, '..');
const read = (f) => fs.readFileSync(f, 'utf8').replace(/^﻿/, '');

test('file khóa công khai nhúng là bản y hệt khóa chính thức của HAK', () => {
  const jwk = JSON.parse(read(path.join(root, 'main/licensing/HAK-PublicKey.jwk')));
  assert.deepEqual(jwk, { kty: 'OKP', crv: 'Ed25519', x: 'aS9Vy_CfraLPjzI_TEcJWjDoccAnhxdN_E54iPQOE_E' });
});

test('gói ứng dụng chứa mã cấp phép và khóa; không chứa file khóa thử', () => {
  const files = require('../package.json').build.files;
  assert.ok(files.includes('main/**') && files.includes('renderer/**'));
  assert.ok(!fs.existsSync(path.join(root, 'main/licensing/qa-policy.json')), 'qa-policy.json không được nằm trong cây mã');
  assert.match(read(path.join(repo, '.gitignore')), /app\/main\/licensing\/qa-policy\.json/);
  execFileSync(process.execPath, [path.join(root, 'tools/assert-no-qa-policy.js')]);
});

test('Setup (NSIS) gọi bước kích hoạt, cài im lặng bỏ qua, cài mới thất bại thì hủy', () => {
  const nsi = read(path.join(root, 'installer/dgvc.nsi'));
  assert.match(nsi, /ExecWait '"\$INSTDIR\\DGVC\.exe" --enroll-install --mode=\$InstallMode' \$0/);
  assert.match(nsi, /Page custom ModePageCreate ModePageLeave/);      // trang chọn Cài mới / Cập nhật
  assert.match(nsi, /StrCpy \$InstallMode "update"/); assert.match(nsi, /StrCpy \$InstallMode "new"/);
  assert.match(nsi, /IfSilent license_done/);
  assert.match(nsi, /StrCmp \$0 0 license_done/);
  assert.match(nsi, /Abort/);
});

test('workflow phát hành: nghiệm thu bằng bản dựng có khóa thử, rồi dựng lại bản phát hành không có khóa thử', () => {
  const wf = read(path.join(repo, '.github/workflows/release.yml'));
  const qa = wf.indexOf('make-qa-license-policy.js'); const accept = wf.indexOf('windows-installer.ps1');
  const strip = wf.indexOf('Remove-Item -Force main/licensing/qa-policy.json'); const assertNo = wf.indexOf('assert-no-qa-policy.js');
  const sha = wf.indexOf('Get-FileHash $f'); const publish = wf.indexOf('gh release create');
  assert.ok(qa > 0 && qa < accept && accept < strip && strip < assertNo && assertNo < sha && sha < publish, 'thứ tự: sinh khóa thử → nghiệm thu → xóa → kiểm → SHA-256 → phát hành');
  assert.match(read(path.join(root, 'tests/windows-installer.ps1')), /licensing\.electron\.js/);
});

test('cổng cấp phép nằm trước mọi nơi mở dữ liệu và đăng ký API trong main.js', () => {
  const main = read(path.join(root, 'main/electron/main.js'));
  const gate = main.indexOf('createGate('); const open = main.indexOf('ctx = new AppContext'); const api = main.indexOf("ipcMain.handle('api'"); const win = main.indexOf('createWindow();');
  assert.ok(gate > 0 && gate < open && open < api && api < win);
  assert.match(main, /if \(!gate\.stillValid\(\)\)/);
});
