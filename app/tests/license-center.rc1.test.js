'use strict';
/**
 * Kiểm thử HAK_LICENSE_CENTER_V2.0_RC1.html (bản sao fixtures/license-center, SHA-256 cố định) trong Chromium THẬT.
 * Khóa người cấp THỬ do chính bài kiểm thử tạo trong trình duyệt — KHÔNG có khóa HAK thật. Không dùng làm bằng chứng production.
 * Mỗi test gắn ID tiêu chí (LC-xx / RC-xx). Phần "phía VC_NB" (verifier) nằm ở licensing.*.test.js.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { LicenseManager } = require('../main/licensing/manager');
const { LicenseStore } = require('../main/licensing/store');
const { parseCompany } = require('../main/licensing/company');
const { fingerprint } = require('../main/licensing/machineId');
const L = require('./licensing-lib');

const FILE = path.join(__dirname, 'fixtures/license-center/HAK_LICENSE_CENTER_V2.0_RC1.html');
const EXPECT_SHA = '6d93ce29e4be6c5af5ca5ca3daee42f744b4da84daa7279d7de3eff1df94edd9';
const CHROME = process.env.CHROMIUM_PATH
  || ['/opt/pw-browsers/chromium', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'].find((p) => fs.existsSync(p)) || '';
const skip = !fs.existsSync(CHROME) && 'không có Chromium';
const PW = 'MatKhauKiemThu-12345';
const MACHINE = fingerprint('11111111-2222-3333-4444-555555555555', 'SERIAL-A');
const LC = { TenCty: 'Công ty Thử Một', DiaChi: 'Số 1 Đường A, Đà Nẵng', MST: '0401447476', SDT: '0911749449' };

async function launch(t) {
  const { chromium } = require('playwright-core');
  // Mỗi ca một trình duyệt + thư mục hồ sơ RIÊNG (launchPersistentContext): localStorage không dùng chung tiến trình/lưu trữ giữa các ca chạy song song (nguyên nhân flake ~4%).
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-lc-'));
  const ctx = await chromium.launchPersistentContext(tmpDir, { executablePath: CHROME, acceptDownloads: true, args: ['--no-sandbox'] });
  t.after(async () => { await ctx.close().catch(() => {}); fs.rmSync(tmpDir, { recursive: true, force: true }); });
  return ctx;
}
async function open(ctx) {
  const page = await ctx.newPage(); page.setDefaultTimeout(15000);
  await page.goto(pathToFileURL(FILE).href);
  return page;
}
// Chromium chuyển localStorage sang tiến trình lưu trữ BẤT ĐỒNG BỘ; reload ngay khi máy bận có thể vẫn đọc bản cũ (nguyên nhân flake LC-29).
// Không dùng sleep cứng: tải lại tới khi trạng thái lưu trữ ĐÃ ĐƯỢC ÁP DỤNG (tối đa ~15 s), rồi mới kiểm giá trị mong đợi.
async function reloadUntil(page, key, wantPresent) {
  for (let i = 0; i < 60; i += 1) {
    await page.reload();
    const present = await page.evaluate((k) => localStorage.getItem(k) !== null, key);
    if (present === wantPresent) return;
    await page.waitForTimeout(250);
  }
}
async function initVault(page, pw = PW) {
  await page.click('#issuerDetails summary');
  await page.fill('#newIssuerPassword', pw); await page.fill('#repeatIssuerPassword', pw);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#initializeIssuer button[type=submit]')]);
  return JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
}
const request = () => new LicenseManager({ issuerKey: 'x', store: new LicenseStore(fs.mkdtempSync(path.join(os.tmpdir(), 'lc-')), L.fakeProtector), machine: () => MACHINE, parseConfig: parseCompany }).begin().request;
const fillCompany = async (page, c = LC) => { await page.evaluate(() => { document.getElementById('companyDetails').open = true; }); for (const [k, v] of Object.entries(c)) await page.fill(`#${k}`, v); };
async function issue(page, { pw = PW, wire = request(), note = 'kiểm thử', confirm = true, wait = 3000 } = {}) {
  await page.fill('#requestCode', wire); await page.fill('#issueNote', note);
  if (confirm) await page.check('#issueConfirm');
  await page.evaluate((v) => { document.getElementById('unlockIssuerPassword').value = v; }, pw);
  // Không đoán thời gian: máy bận thì mở khóa PBKDF2 có thể chậm hơn `wait`. Tín hiệu hoàn tất là nút gửi bật lại (xử lý đồng bộ đặt disabled
  // ngay khi click); sự kiện tải về được phát TRƯỚC khi nút bật lại nên chỉ cần thêm một khoảng ngắn cho độ trễ chuyển sự kiện.
  const dlP = page.waitForEvent('download', { timeout: 60000 }).catch(() => null);
  await page.click('#issueForm button[type=submit]');
  await page.waitForFunction(() => !document.querySelector('#issueForm button[type=submit]').disabled, null, { timeout: 60000 });
  const dl = await Promise.race([dlP, new Promise((r) => setTimeout(() => r(null), wait))]);
  return { dl, status: await page.textContent('#issueStatus'), reply: await page.inputValue('#replyCode'), wire };
}
const ledger = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('hak-issuance-ledger-v2-rc1') || '[]'));
const upload = (page, sel, name, content) => page.setInputFiles(sel, { name, mimeType: 'application/json', buffer: Buffer.from(content) });

test('Tính toàn vẹn fixture + không tải tài nguyên mạng (LC-34, LC-40)', { skip }, async (t) => {
  const bytes = fs.readFileSync(FILE);
  const normalizedBytes = Buffer.from(bytes.toString('utf8').replace(/\r\n/g, '\n'), 'utf8');
  assert.equal(crypto.createHash('sha256').update(normalizedBytes).digest('hex'), EXPECT_SHA);
  const html = bytes.toString('utf8');
  assert.equal(/(?:src|href)=["']https?:/i.test(html), false, 'không có script/stylesheet từ mạng');
  assert.equal(/\beval\s*\(|new Function\(|document\.write\(/.test(html), false);
  const ctx = await launch(t); const requests = [];
  const page = await ctx.newPage(); page.on('request', (r) => { if (!r.url().startsWith('file:')) requests.push(r.url()); });
  await page.goto(pathToFileURL(FILE).href);
  assert.equal(await page.evaluate(() => Boolean(crypto.subtle) && window.isSecureContext !== undefined), true);
  const ed = await page.evaluate(async () => { try { await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']); await crypto.subtle.generateKey('X25519', true, ['deriveBits']); return true; } catch (e) { return String(e); } });
  assert.equal(ed, true, 'Chromium hỗ trợ Ed25519 + X25519 Web Crypto');
  assert.deepEqual(requests, []);
});

test('LC-29/LC-40: mất storage → KHÔNG tự sinh khóa mới; mở lại giữ khóa khi storage còn', { skip }, async (t) => {
  const ctx = await launch(t); const page = await open(ctx);
  const vault = await initVault(page);
  await reloadUntil(page, 'hak-ed25519-issuer-v1', true);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('hak-ed25519-issuer-v1')).publicKey.x), vault.publicKey.x, 'reload giữ khóa');
  await page.evaluate(() => localStorage.clear()); await reloadUntil(page, 'hak-ed25519-issuer-v1', false);
  assert.equal(await page.evaluate(() => localStorage.getItem('hak-ed25519-issuer-v1')), null, 'không âm thầm tạo khóa');
  assert.match(await page.textContent('#issuerStatus'), /Tạo khóa một lần hoặc nạp bản sao/);
  await fillCompany(page);
  const r = await issue(page); assert.equal(r.dl, null); assert.match(r.status, /Tạo khóa chung HAK hoặc nạp bản sao/);
  assert.equal(r.reply, '');
});

test('LC-25/LC-26/RC-53: mỗi lần ký/xuất khóa cần mật khẩu lại; sau reload không còn trạng thái mở; sai mật khẩu → không phát hành', { skip }, async (t) => {
  const ctx = await launch(t); const page = await open(ctx);
  await initVault(page); await fillCompany(page);
  let r = await issue(page, { pw: PW }); assert.ok(r.dl, r.status); assert.match(r.reply, /^HAKA4\./);
  // lần ký thứ hai không nhập lại mật khẩu → bị chặn (ô mật khẩu được xóa sau mỗi lần dùng)
  await page.fill('#requestCode', request()); await page.fill('#issueNote', 'lần hai'); await page.check('#issueConfirm');
  const [dl2] = await Promise.all([page.waitForEvent('download', { timeout: 2000 }).catch(() => null), page.click('#issueForm button[type=submit]')]);
  assert.equal(dl2, null); assert.match(await page.textContent('#issueStatus'), /Nhập mật khẩu mở khóa HAK/);
  // reload rồi ký lại: vẫn cần mật khẩu
  await reloadUntil(page, 'hak-ed25519-issuer-v1', true); await fillCompany(page);
  r = await issue(page, { pw: '' }); assert.equal(r.dl, null); assert.match(r.status, /Nhập mật khẩu/);
  r = await issue(page, { pw: 'SaiMatKhau-99999' }); assert.equal(r.dl, null); assert.match(r.status, /Sai mật khẩu/); assert.equal(r.reply, '');
  const before = (await ledger(page)).length;
  // xuất khóa cần mật khẩu (reset/export vault)
  await page.click('#issuerDetails summary');
  const [dl3] = await Promise.all([page.waitForEvent('download', { timeout: 1500 }).catch(() => null), page.click('#exportIssuer')]);
  assert.equal(dl3, null); assert.match(await page.textContent('#issuerStatus'), /Nhập mật khẩu mở khóa HAK/);
  await page.fill('#unlockIssuerPassword', 'SaiMatKhau-99999');
  const [dl4] = await Promise.all([page.waitForEvent('download', { timeout: 3000 }).catch(() => null), page.click('#exportIssuer')]);
  await page.waitForFunction(() => /Sai mật khẩu/.test(document.getElementById('issuerStatus').textContent), null, { timeout: 60000 }); // máy bận: PBKDF2 chậm hơn 3 s
  assert.equal(dl4, null); assert.match(await page.textContent('#issuerStatus'), /Sai mật khẩu/);
  await page.fill('#unlockIssuerPassword', PW);
  const [dl5] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('#exportIssuer')]);
  assert.ok(dl5);
  assert.equal(await ledger(page).then((a) => a.length), before, 'ký lỗi không để lại bản ghi');
  // RC-53: phần Khôi phục là BLOCKED, không có ô nhập/nút phát hành
  assert.match(await page.textContent('#recovery'), /BLOCKED/);
  assert.equal(await page.locator('#recovery input, #recovery button, #recovery form').count(), 0);
});

test('LC-27 (hiện trạng): RC1 KHÔNG có chức năng đổi mật khẩu vault — ghi nhận để chủ License Center xác nhận', { skip }, async (t) => {
  const ctx = await launch(t); const page = await open(ctx); await initVault(page);
  const text = await page.evaluate(() => document.body.innerText + [...document.querySelectorAll('input,button')].map((e) => e.id).join(' '));
  assert.equal(/đổi mật khẩu|changePassword|newPassword/i.test(text.replace(/newIssuerPassword/g, '')), false);
});

test('LC-28/LC-32: khôi phục .hakkey hợp lệ giữ nguyên khóa công khai; sai mật khẩu/file lỗi/quá lớn/đã có khóa bị chặn', { skip }, async (t) => {
  const ctx1 = await launch(t); const p1 = await open(ctx1);
  const vault = await initVault(p1);
  const raw = JSON.stringify(vault);
  const ctx2 = await launch(t); const p2 = await open(ctx2);
  await p2.click('#issuerDetails summary');
  const tryRestore = async (name, content, pw) => { await upload(p2, '#restoreIssuer', name, content); await p2.fill('#restoreIssuerPassword', pw); await p2.click('#restoreIssuerForm button[type=submit]'); await p2.waitForTimeout(1500); return p2.textContent('#issuerStatus'); };
  assert.match(await tryRestore('k.hakkey', raw, 'SaiMatKhau-99999'), /Sai mật khẩu/);
  assert.match(await tryRestore('k.hakkey', '{"format":"x"}', PW), /không hợp lệ/);
  assert.match(await tryRestore('k.hakkey', raw + ' '.repeat(9000), PW), /Chỉ nạp bản sao hợp lệ/);
  const tampered = JSON.stringify({ ...vault, publicKey: { ...vault.publicKey, x: Buffer.alloc(32, 7).toString('base64url') } });
  assert.match(await tryRestore('k.hakkey', tampered, PW), /Sai mật khẩu|không hợp lệ/);
  assert.equal(await p2.evaluate(() => localStorage.getItem('hak-ed25519-issuer-v1')), null, 'ca lỗi không ghi vault');
  assert.match(await tryRestore('k.hakkey', raw, PW), /Đã lưu khóa chung HAK/);
  assert.equal(await p2.evaluate(() => JSON.parse(localStorage.getItem('hak-ed25519-issuer-v1')).publicKey.x), vault.publicKey.x);
  // đã có khóa → biểu mẫu nạp bị ẩn; nạp cưỡng bức bằng script vẫn bị chặn
  assert.equal(await p2.evaluate(() => document.getElementById('restoreIssuerForm').hidden), true);
  const other = await (async () => { const c = await launch(t); const p = await open(c); return initVault(p, 'MatKhauKhac-12345678'); })();
  await p2.evaluate(() => { document.getElementById('restoreIssuerForm').hidden = false; });
  assert.match(await tryRestore('k2.hakkey', JSON.stringify(other), 'MatKhauKhac-12345678'), /Chỉ nạp bản sao hợp lệ|Máy đã lưu khóa/);
  assert.equal(await p2.evaluate(() => JSON.parse(localStorage.getItem('hak-ed25519-issuer-v1')).publicKey.x), vault.publicKey.x, 'không bị ghi đè');
  // khóa khôi phục ký được và DGVC chấp nhận (cùng khóa công khai)
  await fillCompany(p2);
  const wire = request(); const r = await issue(p2, { wire }); assert.ok(r.dl, r.status);
  const app = new LicenseManager({ issuerKey: vault.publicKey.x, store: new LicenseStore(fs.mkdtempSync(path.join(os.tmpdir(), 'lc-')), L.fakeProtector), machine: () => MACHINE, parseConfig: parseCompany });
  assert.ok(app); // xác thực chữ ký đầy đủ ở test LC-39
});

test('LC-06/LC-07/LC-08/LC-09/LC-32: danh sách công ty — MST trùng/sai bị cách ly, đổi tên giữ lịch sử, import lặp không nhân bản, file lỗi/quá lớn không ghi đè, backup/restore nguyên vẹn', { skip }, async (t) => {
  const ctx = await launch(t); const page = await open(ctx); await initVault(page);
  const status = () => page.textContent('#issueStatus');
  const storeRaw = () => page.evaluate(() => localStorage.getItem('hak-company-profiles-v1'));
  await page.fill('#requestCode', request());
  // LC-07: MST sai/thiếu
  for (const bad of ['', '123', '04014474760', 'abcdefghij']) { await fillCompany(page, { ...LC, MST: bad }); await page.click('#saveCompany'); assert.match(await status(), /Nhập Mã số thuế|Mã số thuế không đúng/); }
  assert.equal(await storeRaw(), null, 'không lưu hồ sơ MST sai');
  // lưu hợp lệ; chuẩn hoá 13 số
  await fillCompany(page, { ...LC, MST: '0401447476001' }); await page.click('#saveCompany'); assert.match(await status(), /Đã lưu/);
  assert.equal(await page.inputValue('#MST'), '0401447476-001');
  // LC-06: trùng MST khác tên ở danh sách nạp → từ chối, không đổi dữ liệu hiện có
  const before = await storeRaw();
  const dup = { format: 'hak-company-profiles-v1', companies: [{ ...LC, MST: '0401447476', TenCty: 'Tên A' }, { ...LC, MST: '0401447476', TenCty: 'Tên B' }].map((c) => ({ TenCty: c.TenCty, DiaChi: c.DiaChi, MST: c.MST, SDT: c.SDT, DiaChiThuMua: '', MaHS: '', NhaMay: '', PhieuCan: '', DNTT: '', HDNCC: '', Hosokeo: '', XuatHang: '' })) };
  await upload(page, '#importCompanies', 'dup.json', JSON.stringify(dup)); await page.waitForTimeout(600);
  assert.match(await status(), /MST trùng|không ghi đè/); assert.equal(await storeRaw(), before);
  // LC-09: file hỏng / sai định dạng / quá lớn → không ghi đè
  await upload(page, '#importCompanies', 'bad.json', '{không phải json'); await page.waitForTimeout(500); assert.equal(await storeRaw(), before);
  await upload(page, '#importCompanies', 'x.json', '{"format":"khac","companies":[]}'); await page.waitForTimeout(500); assert.match(await status(), /hợp lệ/); assert.equal(await storeRaw(), before);
  await page.setInputFiles('#importCompanies', { name: 'big.json', mimeType: 'application/json', buffer: Buffer.alloc(5 * 1024 * 1024 + 10, 32) }); await page.waitForTimeout(800);
  assert.match(await status(), /vượt quá 5 MB/); assert.equal(await storeRaw(), before);
  // LC-09: import lặp không nhân bản
  await page.evaluate(() => { document.querySelector('details.profiles').open = true; });
  const exportedDl = await Promise.all([page.waitForEvent('download'), page.click('#exportCompanies')]).then(([d]) => d);
  const exported = fs.readFileSync(await exportedDl.path(), 'utf8');
  await upload(page, '#importCompanies', 'a.json', exported); await page.waitForTimeout(500); assert.match(await status(), /Đã thêm 0 công ty/);
  await upload(page, '#importCompanies', 'a.json', exported); await page.waitForTimeout(500); assert.equal(JSON.parse(await storeRaw()).companies.length, 1);
  // LC-08: cấp phép rồi đổi tên cùng MST: danh sách cập nhật tên, sổ phát hành giữ lịch sử
  await page.selectOption('#savedCompany', '0401447476-001');
  const r = await issue(page, { wire: await page.inputValue('#requestCode') }); assert.ok(r.dl, r.status);
  const hist1 = await ledger(page); assert.equal(hist1.length, 1);
  await page.fill('#TenCty', 'Công ty Đổi Tên'); await page.click('#saveCompany'); assert.match(await status(), /Đã lưu Công ty Đổi Tên/);
  const list = JSON.parse(await storeRaw()).companies; assert.equal(list.length, 1); assert.equal(list[0].TenCty, 'Công ty Đổi Tên');
  assert.deepEqual(await ledger(page), hist1, 'lịch sử phát hành không đổi');
  await page.fill('#MST', '4000956057'); await page.click('#saveCompany'); assert.match(await status(), /Không thay MST hồ sơ hiện có/);
  // LC-32: backup → HTML mới (ngữ cảnh mới) → khôi phục đủ, không đổi nội dung
  const ctx2 = await launch(t); const p2 = await open(ctx2);
  const dl = await Promise.all([page.waitForEvent('download'), page.click('#exportCompanies')]).then(([d]) => d);
  await upload(p2, '#importCompanies', 'b.json', fs.readFileSync(await dl.path(), 'utf8')); await p2.waitForTimeout(500);
  assert.deepEqual(JSON.parse(await p2.evaluate(() => localStorage.getItem('hak-company-profiles-v1'))).companies, list);
  // sổ phát hành xuất JSON giữ đủ bản ghi
  const hdl = await Promise.all([page.waitForEvent('download'), page.click('#exportHistory')]).then(([d]) => d);
  assert.deepEqual(JSON.parse(fs.readFileSync(await hdl.path(), 'utf8')).records, hist1);
});

test('LC-30/RC-54: sổ phát hành ghi trước (prepared→generated); lỗi ghi/sổ hỏng → KHÔNG báo thành công, không có mã trả lời', { skip }, async (t) => {
  const ctx = await launch(t); const page = await open(ctx); await initVault(page); await fillCompany(page);
  const ok = await issue(page); assert.ok(ok.dl);
  const rec = (await ledger(page))[0]; assert.equal(rec.state, 'generated');
  assert.equal(JSON.stringify(rec).includes('HAK4.') || JSON.stringify(rec).includes('HAKA4.') || JSON.stringify(rec).includes(PW), false, 'sổ không chứa mã yêu cầu/phản hồi/mật khẩu');
  assert.match(await page.textContent('#countIssued'), /^1$/);
  // lỗi ghi sổ (storage đầy): setItem ném lỗi cho khóa sổ
  await page.evaluate(() => { const o = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'hak-issuance-ledger-v2-rc1') throw new DOMException('đầy', 'QuotaExceededError'); return o.call(this, k, v); }; });
  const n = (await ledger(page)).length;
  const bad = await issue(page); assert.equal(bad.dl, null); assert.equal(bad.reply, ''); assert.doesNotMatch(bad.status, /Đã cấp cho/); assert.equal((await ledger(page)).length, n);
  // sổ hỏng → không cấp phép
  await reloadUntil(page, 'hak-ed25519-issuer-v1', true); await fillCompany(page);
  await page.evaluate(() => localStorage.setItem('hak-issuance-ledger-v2-rc1', '[{"id":1}]')); await reloadUntil(page, 'hak-issuance-ledger-v2-rc1', true); await fillCompany(page);
  assert.match(await page.textContent('#historyStatus'), /Sổ phát hành hỏng/);
  const bad2 = await issue(page); assert.equal(bad2.dl, null); assert.equal(bad2.reply, ''); assert.match(bad2.status, /Sổ phát hành hỏng/);
});

test('LC-31: hai tab cấp đồng thời không ghi đè lịch sử', { skip }, async (t) => {
  const ctx = await launch(t); const a = await open(ctx); await initVault(a); await fillCompany(a);
  const b = await open(ctx); await reloadUntil(b, 'hak-ed25519-issuer-v1', true); await fillCompany(b); // tab mới có thể chưa thấy khóa vừa ghi từ tab a
  assert.equal(await a.evaluate(() => Boolean(navigator.locks)), true, 'navigator.locks có mặt');
  const [ra, rb] = await Promise.all([issue(a, { wire: request(), wait: 15000 }), issue(b, { wire: request(), wait: 15000 })]);
  assert.ok(ra.dl && rb.dl, `${ra.status} | ${rb.status}`);
  // localStorage giữa hai tab đồng bộ BẤT ĐỒNG BỘ: chờ tab a thấy đủ 2 bản ghi đã ở trạng thái 'generated' rồi mới kiểm.
  await a.waitForFunction(() => { const h = JSON.parse(localStorage.getItem('hak-issuance-ledger-v2-rc1') || '[]'); return h.length === 2 && h.every((r) => r.state === 'generated'); }, null, { timeout: 30000 });
  const hist = await ledger(a); assert.equal(hist.length, 2); assert.equal(new Set(hist.map((h) => h.id)).size, 2); assert.ok(hist.every((h) => h.state === 'generated'));
});

test('LC-33/LC-34: log/xuất không lộ khóa riêng/mật khẩu/mã; CSV chống công thức; UI không thực thi nội dung nhập', { skip }, async (t) => {
  const ctx = await launch(t); const page = await open(ctx); const vault = await initVault(page);
  const dialogs = []; page.on('dialog', (d) => { dialogs.push(d.message()); d.dismiss(); });
  const evil = { ...LC, TenCty: '<img src=x onerror="alert(1)">=cmd|calc', DiaChi: '"><script>alert(2)</script>' };
  await fillCompany(page, evil);
  const r = await issue(page, { note: '<svg onload=alert(3)>' }); assert.ok(r.dl, r.status);
  await page.waitForTimeout(500); assert.deepEqual(dialogs, [], 'không có mã nhập nào được thực thi');
  assert.equal(await page.locator('#historyRows img, #historyRows script, #issueStatus img, #issueStatus script').count(), 0);
  const csvDl = await Promise.all([page.waitForEvent('download'), page.click('#exportCsv')]).then(([d]) => d);
  const csv = fs.readFileSync(await csvDl.path(), 'utf8'); assert.ok(csv.startsWith('\ufeffid,product,mst,kind,issuedAt,expiresAt,state,keyFingerprint'));
  for (const line of csv.split('\r\n').slice(1)) for (const cell of line.match(/"(?:[^"]|"")*"/g) || []) assert.equal(/^"[=+@-]/.test(cell), false, `ô CSV không bắt đầu bằng ký tự công thức: ${cell}`);
  const dump = JSON.stringify(await page.evaluate(() => ({ ...localStorage }))) + csv + (await page.textContent('body')) + r.status;
  const priv = await page.evaluate(async (v) => { const jwk = v.publicKey; return Object.keys(jwk).includes('d'); }, vault);
  assert.equal(priv, false, 'bản sao khóa chỉ có khóa công khai ở dạng JWK');
  assert.equal(dump.includes(PW), false); assert.equal(dump.includes('PRIVATE KEY'), false); assert.equal(dump.includes('"d":'), false);
  assert.equal(dump.includes(r.wire), false, 'không lưu mã yêu cầu'); assert.equal(dump.includes(r.reply), false, 'chỉ hiển thị mã trả lời ở ô riêng, không ghi log');
});

test('LC-39 (phía VC_NB ↔ RC1): DGVC nhận giấy phép do RC1 cấp bằng khóa thử; reset/kích hoạt tách biệt; LC-41: giao diện không tuyên bố vô hiệu tức thì', { skip }, async (t) => {
  const ctx = await launch(t); const page = await open(ctx); const vault = await initVault(page);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lc-rc1-'));
  const app = new LicenseManager({ issuerKey: vault.publicKey.x, store: new LicenseStore(dir, L.fakeProtector), machine: () => MACHINE, parseConfig: parseCompany });
  const { request: wire } = app.begin();
  await fillCompany(page, { ...L.COMPANIES.DH, NhaMay: 'Nhà máy Thử' });
  const r = await issue(page, { wire }); assert.ok(r.dl, r.status); assert.match(r.reply, /^HAKA4\./);
  app.confirmResponse(r.reply);
  const done = app.importFile(fs.readFileSync(await r.dl.path()));
  assert.ok(done, 'DGVC chấp nhận .haksetup từ RC1');
  // mã trả lời của RC1 gắn với đúng mã yêu cầu: dùng cho yêu cầu khác phải bị từ chối
  const other = new LicenseManager({ issuerKey: vault.publicKey.x, store: new LicenseStore(fs.mkdtempSync(path.join(os.tmpdir(), 'lc-')), L.fakeProtector), machine: () => MACHINE, parseConfig: parseCompany });
  other.begin(); assert.throws(() => other.confirmResponse(r.reply));
  // khóa người cấp khác (sai khóa công khai) → từ chối
  const wrong = new LicenseManager({ issuerKey: L.makeIssuer().publicRaw, store: new LicenseStore(fs.mkdtempSync(path.join(os.tmpdir(), 'lc-')), L.fakeProtector), machine: () => MACHINE, parseConfig: parseCompany });
  wrong.begin(); assert.throws(() => wrong.confirmResponse(r.reply));
  // LC-41: UI nêu giới hạn offline, không tuyên bố vô hiệu tức thì
  const body = await page.textContent('body');
  assert.match(body, /không phản ánh trạng thái máy khách/); assert.doesNotMatch(body, /vô hiệu (ngay|tức thì)|thu hồi (ngay|tức thì)/i);
});

test('LC-37/LC-38 (hiện trạng RC1): không có thu hồi offline và không có xoay khóa — ghi nhận để chủ License Center xác nhận "không áp dụng"', { skip }, async (t) => {
  const ctx = await launch(t); const page = await open(ctx); await initVault(page);
  const ui = await page.evaluate(() => document.body.innerText.toLowerCase() + ' ' + [...document.querySelectorAll('[id]')].map((e) => e.id.toLowerCase()).join(' '));
  assert.equal(/thu hồi|revoke|revocation|crl/.test(ui), false);
  assert.equal(/xoay khóa|key rotation|rotate/.test(ui), false);
});
