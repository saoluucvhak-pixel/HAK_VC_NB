'use strict';
// Công cụ cấp phép dùng trong kiểm thử là bản sao GHIM của bản gốc trong HAK_BAOCAONGAY (nguồn và SHA-256 ở capphep-nguon.json).
// Sửa tay bản sao làm lệch mã băm → test báo. Khi bản gốc đổi: chép lại nguyên tệp, cập nhật sha256.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const PIN = path.join(__dirname, 'fixtures/hak-admin/capphep-nguon.json');
const HTML = path.join(__dirname, 'fixtures/hak-admin/HAK-CapPhep.html');
// Băm trên nội dung đổi CRLF về LF: git trên Windows (core.autocrlf) có thể chép tệp ra với CRLF.
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n')).digest('hex');

test('Công cụ cấp phép trong kiểm thử đúng bản gốc đã ghim', () => {
  const pin = JSON.parse(fs.readFileSync(PIN, 'utf8'));
  assert.equal(pin.repoGoc, 'saoluucvhak-pixel/HAK_BAOCAONGAY');
  assert.match(pin.sha256, /^[0-9a-f]{64}$/);
  assert.equal(sha(HTML), pin.sha256, 'bản sao công cụ cấp phép khác bản gốc đã ghim');
});

test('Công cụ gốc có com.hakgroup.dgvc trong danh mục được cấp phép', () => {
  const m = fs.readFileSync(HTML, 'utf8').match(/const approvedProducts = new Set\(\[([\s\S]*?)\]\);/);
  assert.ok(m, 'không tìm thấy danh mục approvedProducts');
  assert.ok(m[1].includes("'com.hakgroup.dgvc'"), 'com.hakgroup.dgvc chưa có trong danh mục của công cụ cấp phép');
});
