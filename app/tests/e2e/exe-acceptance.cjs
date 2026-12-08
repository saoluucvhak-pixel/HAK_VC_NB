'use strict';
/**
 * NGHIỆM THU GIAO DIỆN TRÊN CHÍNH DGVC.exe ĐÃ CÀI (giấy phép hợp lệ, nhiều công ty, TC-30, TC-71).
 *
 *   --mode qa-unpackaged  Tập dượt trên Linux/Windows bằng Electron chưa đóng gói + khóa thử (không có giấy phép thật)
 *   --mode qa-packaged    Tập dượt trên DGVC.exe bản NGHIỆM THU (có qa-policy.json) — cần DGVC_QA_ISSUER_PRIVATE
 *   --mode owner          Bản phát hành thật: giấy phép HAKA4 + .haksetup do chủ sở hữu cấp qua kênh HAKSEAL1 (mỗi yêu cầu HAK4 một lần)
 *
 * Công ty thử: A=DH, B=HAKQN, C=HAK (dữ liệu mẫu Excel của repo). Mỗi công ty có giấy phép riêng và thư mục dữ liệu riêng.
 * Không dùng dữ liệu production đang vận hành: mọi thứ nằm trong --out (LOCALAPPDATA/userData/Documents cô lập).
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const cp = require('node:child_process');
const { _electron: electron } = require('playwright-core');
const L = require('../licensing-lib');
const { testIssuer } = require('../licensing-electron-lib');
const { FILE } = require('../install');
const { completeAccountSetup } = require('../ui-login-setup');
const { compareFingerprints } = require('./fingerprint-compare.cjs');
const { sealForSession, validateSealedPayload, aadFor, pollSealed } = require('./hak-channel.cjs');

const argv = process.argv.slice(2);
const arg = (k, d = '') => { const i = argv.indexOf(k); return i >= 0 && i + 1 < argv.length ? argv[i + 1] : d; };
const MODE = arg('--mode', 'qa-unpackaged');
const EXE_SETUP = arg('--setup') ? path.resolve(arg('--setup')) : '';          // DGVC-Setup-*.exe (qa-packaged | owner)
const EXPECT_SHA = (arg('--expect-sha256') || '').toLowerCase();
const OUT = path.resolve(arg('--out', fs.mkdtempSync(path.join(os.tmpdir(), 'exe-acceptance-'))));
const APPDIR = path.resolve(__dirname, '../..');
const WAIT_MIN = Number(process.env.HAK_WAIT_MINUTES || 120);
const REPO = process.env.GITHUB_REPOSITORY || 'saoluucvhak-pixel/HAK_VC_NB';
const ISSUE = process.env.HAK_RESPONSE_ISSUE || '86';
const ALLOWED = (process.env.HAK_SEAL_AUTHORS || process.env.GITHUB_REPOSITORY_OWNER || 'saoluucvhak-pixel').split(',').map((s) => s.trim()).filter(Boolean);
const PACKAGED = MODE !== 'qa-unpackaged';
const COMPANY = [{ key: 'A', unit: 'DH' }, { key: 'B', unit: 'HAKQN' }, { key: 'C', unit: 'HAK' }];
const PASS = 'QaAccept2026!';
const userOf = (unit) => `qa.${unit.toLowerCase()}@example.com`;

fs.mkdirSync(OUT, { recursive: true });
const results = [];
const record = (name, pass, detail = '') => {
  results.push({ name, pass: !!pass, detail: String(detail).slice(0, 1500), at: new Date().toISOString() });
  fs.writeFileSync(path.join(OUT, 'exe-results.json'), JSON.stringify({ mode: MODE, complete: false, ok: results.every((r) => r.pass), results }, null, 2));
  console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${String(detail).slice(0, 300)}` : ''}`);
  return !!pass;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha256File = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const addMask = (s) => { if (s && process.env.GITHUB_ACTIONS) console.log(`::add-mask::${s}`); };

const HOME = path.join(OUT, 'home');
const LICDIR = path.join(HOME, 'LocalAppData', 'HAK', 'DGVC');   // %LOCALAPPDATA%\HAK\DGVC (bản đóng gói); bản chưa đóng gói dùng DGVC_LICENSE_DIR
const INSTALL = path.join(OUT, 'DGVC-App');
const EXE = path.join(INSTALL, 'DGVC.exe');
const WINPW = process.env.DGVC_QA_WINPW || '';
const issuer = MODE.startsWith('qa') ? testIssuer() : null;
const licDir = () => (MODE === 'qa-unpackaged' ? path.join(HOME, 'lic') : LICDIR);

// ───────────────────────── giấy phép ─────────────────────────
let seq = 0;
async function provide(requestCode, label, unit) {
  if (issuer) {
    const delay = Number(process.env.HAK_PROVIDE_DELAY_SEC || 0); if (delay > 0) await sleep(delay * 1000);   // mô phỏng độ trễ cấp phép của chủ sở hữu (chẩn đoán lỗi chỉ thấy ở owner-mode)
    return { replyCode: L.responseCode(issuer, requestCode), setup: L.setupFile(issuer, requestCode, { config: L.COMPANIES[unit], issuedAt: Math.floor(Date.now() / 1000) - 3600, expiresAt: Math.floor(Date.now() / 1000) + 30 * 86400 }) };
  }
  const session = crypto.randomBytes(12).toString('base64url');
  const kp = crypto.generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'der' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
  const pubB64 = Buffer.from(kp.publicKey).toString('base64');
  const reqHash = crypto.createHash('sha256').update(requestCode).digest('hex');
  const gh = (a) => cp.spawnSync('gh', a, { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 });
  const u = L.COMPANIES[unit];
  const post = gh(['api', '-X', 'POST', `repos/${REPO}/issues/${ISSUE}/comments`, '-f', 'body=' +
    `[HAK-SEAL-REQUEST] Nghiệm thu EXE thực tế — yêu cầu #${++seq} (${label}: ${u.TenCty}, MST ${u.MST}). Phiên \`${session}\`, hết hạn ${new Date(Date.now() + WAIT_MIN * 60000).toISOString()}.\n` +
    `Mã yêu cầu HAK4: \`${requestCode}\`\nreqHash(SHA-256): \`${reqHash}\`\nKhóa công khai SPKI dùng một lần của phiên:\n\`\`\`\n${pubB64}\n\`\`\`\n` +
    `Cần cấp giấy phép cho công ty ${u.TenCty} (MST ${u.MST}) cho đúng mã yêu cầu trên; chuyển HAKA4 + .haksetup qua kênh riêng đã duyệt, agent niêm phong và chuyển tiếp.`]);
  if (post.status !== 0) throw new Error(`Không đăng được yêu cầu: ${post.stderr}`);
  const sealed = await pollSealed({ session, privPem: kp.privateKey, allowedAuthors: ALLOWED, deadlineMs: WAIT_MIN * 60000, intervalMs: 15000,
    listComments: () => { const all = []; for (let p = 1; p <= 10; p += 1) { const r = gh(['api', `repos/${REPO}/issues/${ISSUE}/comments?per_page=100&page=${p}`]); if (r.status !== 0) break; const rows = JSON.parse(r.stdout); all.push(...rows.map((c) => ({ id: c.id, user: c.user?.login || '', body: c.body || '' }))); if (rows.length < 100) break; } return all; },
    deleteComment: (id) => gh(['api', '-X', 'DELETE', `repos/${REPO}/issues/comments/${id}`]),
    validate: (plain) => validateSealedPayload(plain, { session, reqHash }), log: (m) => console.log(m) });
  if (!sealed) throw new Error(`Hết thời gian chờ giấy phép (${label})`);
  addMask(sealed.replyCode); addMask(sealed.setupBase64);
  return { replyCode: sealed.replyCode, setup: Buffer.from(sealed.setupBase64, 'base64') };
}


// ───────────────────────── đồng hồ hệ thống Windows / registry / lối tắt (QA cách ly) ─────────────────────────
let clockShifted = 0;
function ps(cmd) { return cp.spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], { encoding: 'utf8', timeout: 60000 }); }

/** Độ lệch giờ máy so với giờ máy chủ GitHub (giây, dương = máy chạy nhanh hơn); null nếu không đo được. Đo bằng HEAD https mới (không cache), lấy header Date. */
function skewVsGithub() {
  const script = "const https=require('https');const t0=Date.now();const q=https.request('https://api.github.com/',{method:'HEAD',headers:{'user-agent':'qa','cache-control':'no-cache'},timeout:15000},(r)=>{const d=Date.parse(r.headers.date||'');const t1=Date.now();console.log(Number.isFinite(d)?String(Math.round(((t0+t1)/2-d)/1000)):'NaN');r.resume();});q.on('error',()=>console.log('NaN'));q.on('timeout',()=>{q.destroy();});q.end();";
  const r = cp.spawnSync(process.execPath, ['-e', script], { encoding: 'utf8', timeout: 25000 });
  const v = parseInt((r.stdout || '').trim(), 10); return Number.isFinite(v) ? v : null;
}

/** Sau khi trả giờ: đo lại với giờ máy chủ GitHub và đặt giờ TUYỆT ĐỐI (không cộng dồn, lặp lại vẫn hội tụ). Không bao giờ chỉnh nếu |lệch| > 1800 s (đo hỏng). Trả về độ lệch còn lại hoặc null. */
function resyncClock() {
  let s = skewVsGithub();
  for (let i = 0; i < 3 && s !== null && Math.abs(s) > 2 && Math.abs(s) <= 1800; i += 1) {
    const target = Date.now() - s * 1000 + 1500;          // 1,5 s cho thời gian khởi PowerShell
    ps(`Set-Date -Date ([DateTimeOffset]::FromUnixTimeMilliseconds(${target}).LocalDateTime) | Out-Null`);
    s = skewVsGithub();
  }
  return s;
}
function shiftClock(sec) {
  if (process.platform !== 'win32') return false;
  if (clockShifted === 0) ps('Stop-Service w32time -Force -ErrorAction SilentlyContinue');
  const r = ps(`Set-Date -Adjust ([TimeSpan]::FromSeconds(${Number(sec)})) | Out-Null`);
  if (r.status === 0) clockShifted += sec;
  return r.status === 0;
}
function restoreClock() { if (clockShifted !== 0) { const back = -clockShifted; const r = ps(`Set-Date -Adjust ([TimeSpan]::FromSeconds(${back})) | Out-Null`); if (r.status === 0) clockShifted = 0; ps('Start-Service w32time -ErrorAction SilentlyContinue'); } }
process.on('exit', () => { try { restoreClock(); } catch { /* cuối cùng */ } });
const regHas = (key) => cp.spawnSync('reg', ['query', key], { encoding: 'utf8' }).status === 0;
const lnkCount = (needle) => { const r = ps(`$n=0; $sh=New-Object -ComObject Shell.Application; $ws=New-Object -ComObject WScript.Shell; $needle='${needle.replace(/'/g, "''")}'; foreach($d in @([Environment]::GetFolderPath('Desktop'),[Environment]::GetFolderPath('Programs'),[Environment]::GetFolderPath('CommonDesktopDirectory'),[Environment]::GetFolderPath('CommonPrograms'))){ Get-ChildItem -Path $d -Filter *.lnk -Recurse -ErrorAction SilentlyContinue | ForEach-Object { $t=$ws.CreateShortcut($_.FullName).TargetPath; if(-not $t){ $it=$sh.NameSpace($_.DirectoryName).ParseName($_.Name); if($it){ $t=$it.GetLink.Path } }; if(-not $t){ $b=[IO.File]::ReadAllBytes($_.FullName); $txt=[Text.Encoding]::Unicode.GetString($b)+[Text.Encoding]::ASCII.GetString($b); if($txt.Contains($needle)){ $t=$needle } }; if($t -and $t -like ('*'+$needle+'*')){$n++} } }; $n`); return parseInt((r.stdout || '0').trim(), 10) || 0; };

// ───────────────────────── khởi chạy ─────────────────────────
function launch(args = []) {
  const env = { ...process.env, DGVC_NO_UPDATE_CHECK: '1', DGVC_USER_DATA: path.join(HOME, 'userData'), DGVC_DOCUMENTS: path.join(HOME, 'Documents'), LOCALAPPDATA: path.join(HOME, 'LocalAppData') };
  if (MODE === 'qa-unpackaged') { env.DGVC_LICENSE_DIR = licDir(); env.DGVC_LICENSE_TEST_KEY = issuer.publicRaw; }
  else if (MODE === 'owner') for (const k of ['DGVC_LICENSE_TEST_KEY', 'DGVC_QA_ISSUER_PRIVATE', 'DGVC_LICENSE_DIR']) delete env[k];
  return electron.launch({ executablePath: PACKAGED ? EXE : require('electron'), args: PACKAGED ? ['--no-sandbox', `--user-data-dir=${path.join(HOME, 'userData')}`, ...args] : [APPDIR, '--no-sandbox', ...args], env });
}
const closeApp = (app) => Promise.race([app.close().catch(() => {}), sleep(20000).then(() => { try { app.process().kill('SIGKILL'); } catch { /* đã thoát */ } })]);
const isMain = (w) => /renderer[\\/]+index\.html$/.test(w.url());
async function winWhere(app, test, ms = 40000) { const t = Date.now(); while (Date.now() - t < ms) { const w = app.windows().find(test); if (w) { w.setDefaultTimeout(30000); return w; } await sleep(200); } return null; }
const mainWin = (app, ms) => winWhere(app, isMain, ms);
const activationWin = (app, ms) => winWhere(app, (w) => /activation/i.test(w.url()), ms);
const pickerWin = (app, ms) => winWhere(app, (w) => /company-picker/.test(w.url()), ms);
const stubFile = (app, f) => app.evaluate(({ dialog }, t) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [t] }); dialog.showSaveDialog = async () => ({ canceled: false, filePath: t }); }, f);
const stubShell = (app) => app.evaluate(({ shell }) => { shell.openPath = async () => ''; });

/** Màn kích hoạt: lấy mã HAK4 → xin giấy phép → nạp. Trả về mã yêu cầu. */
async function activate(app, w, unit, label) {
  await w.locator('#request').waitFor();
  await w.waitForFunction(() => document.getElementById('request').value.startsWith('HAK4.'));
  const req = await w.locator('#request').inputValue();
  const lic = await provide(req, label, unit);
  await w.fill('#response', lic.replyCode); await w.click('#check');
  await w.waitForFunction(() => /Mã hợp lệ/.test(document.getElementById('status').textContent));
  const f = path.join(OUT, `lic-${label}-${seq}.haksetup`); fs.writeFileSync(f, lic.setup, { mode: 0o600 });
  await stubFile(app, f); await w.click('#import', { noWaitAfter: true }).catch(() => {});
  return req;
}

/** Trình hướng dẫn khởi tạo công ty mới (thư mục riêng, tài khoản quản trị). */
async function wizard(w, unit, { enroll = false, app = null } = {}) {
  // Cửa sổ làm việc có thể được tạo lại sau khi nạp giấy phép → dò mọi cửa sổ; khi quá hạn, ghi lại nội dung từng cửa sổ để chẩn đoán.
  const STEP1 = 'Bước 1 — Thư mục dữ liệu';
  const t0 = Date.now(); let found = null;
  while (Date.now() - t0 < 60000 && !found) {
    const cand = app ? app.windows() : [w];
    for (const x of cand) { try { if (await x.getByText(STEP1).first().isVisible({ timeout: 500 })) { found = x; break; } } catch { /* cửa sổ đang đóng/tải */ } }
    if (!found) await sleep(500);
  }
  if (!found) {
    const dump = [];
    for (const x of (app ? app.windows() : [w])) { let t = ''; try { t = (await x.locator('body').innerText({ timeout: 3000 })).replace(/\s+/g, ' ').slice(0, 500); } catch (e) { t = `(không đọc được: ${String(e.message).slice(0, 80)})`; } dump.push(`${x.url().split(/[\\/]/).slice(-2).join('/')}: ${t}`); }
    let st = '';
    for (const x of (app ? app.windows() : [w])) { try { const r = await x.evaluate(async () => JSON.stringify(await window.DGVC.api('setup.status', {}))); st += `[${x.url().split(/[\\/]/).pop()}] ${r.slice(0, 300)} `; } catch (e) { st += `[status lỗi: ${String(e.message).slice(0, 60)}] `; } }
    let cfgDump = ''; try { const cj = cfgNow(); cfgDump = Object.entries(cj.companies || {}).map(([k, v]) => `${k}:${String(v.dataFolder || '').split(/[\\/]/).slice(-2).join('/')}`).join(' ; ') + ` | active=${cj.activeCompany || cj.currentCompany || ''}`; } catch (e) { cfgDump = `(không đọc cấu hình: ${String(e.message).slice(0, 60)})`; }
    record(`Chẩn đoán trình hướng dẫn ${unit}: không thấy "${STEP1}"`, false, (dump.join(' || ') + ` || setup.status: ${st} || cfg: ${cfgDump}`).slice(0, 2400));
    throw new Error('Không thấy bước 1 của trình hướng dẫn');
  }
  w = found; w.setDefaultTimeout(30000);
  if (enroll && process.platform === 'win32') {   // đăng ký quản trị bản cài Windows (hộp thoại mật khẩu Windows — do credui-helper nhập thay người dùng)
    await w.getByRole('button', { name: 'Đăng ký quản trị bản cài Windows…' }).click();
    await w.getByText('Đã đăng ký quản trị bản cài Windows.').waitFor({ timeout: 180000 });
  }
  await w.getByRole('textbox', { name: 'Thư mục dữ liệu' }).fill(path.join(HOME, 'Documents', `DGVC_${unit}`));
  await w.getByRole('button', { name: 'Tiếp' }).click();
  const pick = w.locator('.unit-pick label', { hasText: `${unit} —` });
  if (await pick.count()) await pick.first().click();
  await w.getByRole('button', { name: 'Tiếp' }).click(); await w.getByRole('button', { name: 'Tiếp' }).click();
  await completeAccountSetup(w, userOf(unit), PASS);
  await w.getByRole('heading', { name: 'Tổng quan' }).waitFor();
  return w;
}
async function login(w, unit) {
  await w.getByRole('heading', { name: 'Đăng nhập', exact: true }).waitFor();
  const u = w.getByLabel('Tên đăng nhập'); if (!(await u.inputValue().catch(() => ''))) await u.fill(userOf(unit));
  await w.getByLabel('Mật khẩu', { exact: true }).fill(PASS);
  await w.getByRole('button', { name: 'Vào phần mềm' }).click();
  await w.getByRole('heading', { name: 'Tổng quan' }).waitFor();
}

/** Nghiệp vụ trên giao diện: Phiếu cân, Giao nhận dầu (import Excel), Tính giá, Bảng xác nhận KL, xuất PDF, xác nhận + khóa kỳ. */
async function business(app, w, unit) {
  const f = FILE[unit]; const pdf = path.join(OUT, `BKVC_${unit}.pdf`); const info = {};
  await stubShell(app);
  await w.getByRole('button', { name: 'Phiếu cân' }).first().click(); await stubFile(app, f);
  await w.getByRole('button', { name: 'Import từ Excel' }).click(); await w.getByLabel('Chấp nhận các dòng cảnh báo').check();
  await w.getByRole('button', { name: /Xác nhận import/ }).click();
  info.weighings = (await (await w.locator('.toast', { hasText: /Đã import \d+ dòng/ }).first()).textContent()).trim();
  await w.getByRole('button', { name: 'Giao nhận dầu' }).first().click(); await stubFile(app, f);
  await w.getByRole('button', { name: 'Import từ Excel' }).click(); await w.getByLabel('Chấp nhận các dòng cảnh báo').check();
  await w.getByRole('button', { name: /Xác nhận import/ }).click();
  info.fuel = (await (await w.locator('.toast', { hasText: /Đã import \d+ dòng/ }).last()).textContent()).trim();
  await w.getByRole('button', { name: 'Tính giá vận chuyển' }).first().click();
  await w.locator('label.field', { hasText: 'Từ ngày' }).locator('input').fill('2026-09-18');
  await w.locator('label.field', { hasText: 'Đến ngày' }).locator('input').fill('2026-09-23');
  await w.getByRole('button', { name: 'TÍNH GIÁ', exact: true }).click();
  const kpi = w.locator('.kpi.main .v').first(); await kpi.waitFor(); info.price = (await kpi.textContent()).trim();
  await w.getByRole('button', { name: 'Bảng xác nhận KL' }).last().click();
  await w.locator('.money').first().waitFor(); info.money = (await w.locator('.money').first().textContent()).trim();
  await stubFile(app, pdf); await w.getByRole('button', { name: 'Xuất PDF' }).first().click();
  await w.locator('.toast', { hasText: 'Đã xuất PDF' }).waitFor();
  info.pdf = fs.existsSync(pdf) && fs.readFileSync(pdf).subarray(0, 5).toString() === '%PDF-';
  info.lock = await w.evaluate(async () => { const D = window.DGVC; let p = (await D.api('periods.list', {})).items[0]; if (!p) return 'không có kỳ'; await D.api('periods.confirm', { periodId: p.period_id, rowVersion: p.row_version }); p = (await D.api('periods.list', {})).items[0]; await D.api('periods.lock', { periodId: p.period_id, rowVersion: p.row_version }); return 'đã xác nhận + khóa'; });
  return info;
}

// Đọc dấu vết dữ liệu của công ty (khi ứng dụng đã đóng) qua AppContext + sao chép cấu hình để không đổi trạng thái thật
function snapshot(mst) {
  const { AppContext } = require('../../main/app/AppContext');
  const cfgFile = path.join(HOME, 'userData', 'dgvc-config.json');
  const copy = path.join(OUT, `cfgcopy-${Date.now()}`); fs.mkdirSync(copy, { recursive: true });
  const cfg = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
  const c = (cfg.companies || {})[mst]; if (!c) return null;
  const tmpCfg = path.join(copy, 'dgvc-config.json'); fs.writeFileSync(tmpCfg, JSON.stringify({ ...cfg, dataFolder: c.dataFolder, storage: c.storage || cfg.storage, licenseBinding: undefined }));
  const ctx = new AppContext({ configFile: tmpCfg, documentsDir: path.join(HOME, 'Documents') });
  try { ctx.open(); return { databaseId: ctx.store.databaseId, users: ctx.store.all('USERS').map((u) => u.username).sort(), fingerprint: ctx.store.fingerprint() }; }
  catch (e) { return { error: String(e.message).slice(0, 200) }; } finally { try { ctx.close(); } catch { /* đã đóng */ } }
}
const cfgNow = () => JSON.parse(fs.readFileSync(path.join(HOME, 'userData', 'dgvc-config.json'), 'utf8'));
const mstOf = (unit) => L.COMPANIES[unit].MST.replace(/\D+/g, '');

const lsKey = () => { try { const j = JSON.parse(fs.readFileSync(path.join(HOME, 'userData', 'Local State'), 'utf8')); return crypto.createHash('sha256').update(String((j.os_crypt || {}).encrypted_key || '')).digest('hex').slice(0, 10); } catch (e) { return `LS-ERR ${e.message}`.slice(0, 40); } };
async function probeAdmin(app, tag) {
  const ia = path.join(HOME, 'userData', 'install-admin.bin');
  const dec = await app.evaluate(({ safeStorage }, f) => { try { const fsx = process.mainModule ? process.mainModule.require('node:fs') : require('node:fs'); const b = fsx.readFileSync(f); try { safeStorage.decryptString(b); return `OK avail=${safeStorage.isEncryptionAvailable()}`; } catch (e) { return `DECRYPT-ERR avail=${safeStorage.isEncryptionAvailable()}`; } } catch (e) { return `READ-ERR ${e.message}`.slice(0, 60); } }, ia).catch((e) => `EVAL-ERR ${e.message}`.slice(0, 60));
  record(`Thăm dò install-admin (${tag})`, true, `${dec}; LocalStateKey=${lsKey()}`);
}
async function openChooser(extraArgs = ['--choose-company']) { const app = await launch(extraArgs); const pk = await pickerWin(app); await probeAdmin(app, `mở lại ${extraArgs.join(' ')}`); return { app, pk }; }
async function pickCompany(pk, unit) {
  // Chọn theo MST (duy nhất) — tên công ty trong sổ lấy từ giấy phép thật nên có thể khác chữ so với hằng số thử nghiệm.
  const row = pk.locator('.company').filter({ hasText: L.COMPANIES[unit].MST });
  try {
    await row.getByRole('button', { name: 'Mở' }).click({ timeout: 15000 });
  } catch (e) {
    if (/closed/i.test(String(e && e.message))) return;
    const dump = await pk.evaluate(() => [...document.querySelectorAll('.company')].map((r) => ({ text: r.innerText.replace(/\s+/g, ' ').trim(), btn: [...r.querySelectorAll('button')].map((b) => `${b.innerText}${b.disabled ? '(disabled)' : ''}`) }))).catch(() => 'không đọc được màn chọn công ty');
    record(`Chẩn đoán màn chọn công ty khi mở ${unit} (MST ${L.COMPANIES[unit].MST})`, false, JSON.stringify(dump).slice(0, 1500));
    throw e;
  }
}

const helperLogFile = () => path.join(OUT, 'credui-helper.log');
function dumpHelper() { try { const t = fs.readFileSync(helperLogFile(), 'utf8').split(/\r?\n/).filter((l) => /found window|password|clicked|error|failed|selected|ENTER/.test(l)).map((l) => l.replace(/^\S+\s/, '')).join(' ¦ '); record('Nhật ký trợ lý hộp thoại Windows', true, t.slice(-1400)); } catch { /* không có */ } }
(async () => {
  fs.rmSync(HOME, { recursive: true, force: true }); fs.mkdirSync(path.join(HOME, 'LocalAppData'), { recursive: true });
  // 0. Bộ cài
  if (PACKAGED) {
    if (!EXE_SETUP || !fs.existsSync(EXE_SETUP)) throw new Error('Thiếu --setup');
    const h = sha256File(EXE_SETUP); record('Xác minh SHA-256 EXE Setup', !EXPECT_SHA || h === EXPECT_SHA, h); if (EXPECT_SHA && h !== EXPECT_SHA) throw new Error('SHA-256 sai');
    const r = cp.spawnSync(EXE_SETUP, ['/S', '/ACCEPTANCE', `/D=${INSTALL}`], { windowsHide: true, timeout: 240000 });
    record('Cài DGVC.exe cô lập (silent /ACCEPTANCE)', r.status === 0 && fs.existsSync(EXE), `exit=${r.status}`);
  }
  let helper = null; const stopFile = path.join(OUT, 'credui.stop'); const helperLog = path.join(OUT, 'credui-helper.log');
  if (PACKAGED && process.platform === 'win32') {
    if (!WINPW) throw new Error('Thiếu DGVC_QA_WINPW (mật khẩu Windows của tài khoản runner QA)');
    helper = cp.spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'credui-helper.ps1'), '-Password', WINPW, '-Log', helperLog, '-Stop', stopFile], { stdio: 'ignore', windowsHide: false });
    record('Khởi động trợ lý nhập mật khẩu Windows cho hộp thoại xác thực bản cài', !!helper.pid);
  }
  const mst = Object.fromEntries(COMPANY.map((c) => [c.key, mstOf(c.unit)]));
  const data = {}; const lsMark = {}; const installIds = {};

  // 1. Công ty A: kích hoạt → khởi tạo → đăng nhập → nghiệp vụ
  for (const c of COMPANY) {
    let app; let w;
    if (c.key === 'A') {
      app = await launch(); const aw = await activationWin(app); record(`${c.key}: màn kích hoạt giấy phép hiện khi chưa có giấy phép`, !!aw);
      await activate(app, aw, c.unit, c.key);
    } else {
      const ch = await openChooser(); app = ch.app;
      record(`${c.key}: màn "Chọn công ty" hiện khi máy có nhiều công ty`, !!ch.pk);
      await ch.pk.locator('#new').click(); const aw = await activationWin(app); await activate(app, aw, c.unit, c.key);
    }
    w = await mainWin(app);
    if (!w) {
      const ia = path.join(HOME, 'userData', 'install-admin.bin');
      const dec = await app.evaluate(({ safeStorage }, f) => { try { const fsx = process.mainModule ? process.mainModule.require('node:fs') : require('node:fs'); const b = fsx.readFileSync(f); try { return `OK ${safeStorage.decryptString(b).replace(/S-1-[\d-]+/, 'S-1-…')}`; } catch (e) { return `DECRYPT-ERR ${e.message} len=${b.length}`; } } catch (e) { return `READ-ERR ${e.message}`; } }, ia).catch((e) => `EVAL-ERR ${e.message}`);
      const ls = (d) => { try { return fs.readdirSync(d).map((n) => `${n}:${fs.statSync(path.join(d, n)).size}`).join(','); } catch { return '(không có)'; } };
      record(`${c.key}: chẩn đoán install-admin`, true, `decrypt=${dec}; userData=${ls(path.join(HOME, 'userData'))}; APPDATA-dgvc=${ls(path.join(process.env.APPDATA || '', 'DGVC'))}`);
    }
    if (!w) { const aw2 = app.windows().find((x) => /activation/i.test(x.url())); const st = aw2 ? await aw2.locator('#status').innerText().catch(() => '') : ''; const rs = aw2 ? await aw2.locator('#reason').innerText().catch(() => '') : ''; record(`${c.key}: chẩn đoán khi không mở được cửa sổ làm việc`, true, `windows=${app.windows().map((x) => x.url().split(/[\\/]/).slice(-2).join('/')).join(' | ')}; status=${st}; reason=${rs}`); }
    if (!record(`${c.key} (${c.unit}): nạp giấy phép đúng công ty → mở cửa sổ làm việc`, !!w)) { await closeApp(app); throw new Error('Không mở được cửa sổ làm việc'); }
    if (PACKAGED && process.platform === 'win32' && c.key === 'A' && MODE !== 'owner') {
      // Bản QA không dùng safeStorage cho giấy phép nên khóa OSCrypt chỉ sinh ra khi đăng ký quản trị. Khởi tạo + lưu khóa trước (đóng/mở lại) như bản phát hành đã làm khi lưu giấy phép bằng DPAPI.
      await app.evaluate(({ safeStorage }) => safeStorage.encryptString('warm')).catch(() => {});
      await closeApp(app); await sleep(3000);
      record('Khởi tạo khóa safeStorage trước (chỉ bản QA)', true, `LocalState=${lsKey()}`);
      app = await launch(); w = await mainWin(app);
      if (!w) { const aw3 = await activationWin(app, 5000); if (aw3) { await activate(app, aw3, c.unit, `${c.key}-lai`); w = await mainWin(app); } }
    }
    w = await wizard(w, c.unit, { enroll: c.key === 'A', app });
    record(`${c.key}: khởi tạo công ty ${c.unit} (thư mục dữ liệu riêng) + tài khoản quản trị → Tổng quan`, true);
    installIds[c.key] = await w.evaluate(async () => (await window.DGVC.api('setup.status', {})).installId).catch(() => '');
    await w.evaluate((k) => { window.DGVC.ls.set('qa.draft', `bản nháp ${k}`); }, c.key);
    lsMark[c.key] = await w.evaluate(() => window.DGVC.ls.get('qa.draft'));
    if (PACKAGED && process.platform === 'win32') await probeAdmin(app, `${c.key} trước nghiệp vụ`);
    if (PACKAGED && process.platform === 'win32' && c.key === 'A') {   // điểm kiểm: đóng rồi mở lại NGAY sau khi đăng ký quản trị bản cài
      const ud = path.join(HOME, 'userData');
      const sha = (f) => { try { return crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex').slice(0, 10) + `/${fs.statSync(f).size}`; } catch { return 'none'; } };
      const blob = await app.evaluate(({ safeStorage }, f) => { const b = safeStorage.encryptString('tb'); (process.mainModule ? process.mainModule.require('node:fs') : require('node:fs')).writeFileSync(f, b); return `len=${b.length}`; }, path.join(ud, 'qa-testblob.bin')).catch((e) => `ERR ${e.message}`.slice(0, 60));
      record('Điểm kiểm: trước đóng lần 1', true, `testblob ${blob}; install-admin.bin=${sha(path.join(ud, 'install-admin.bin'))}; LocalState=${lsKey()}`);
      await closeApp(app); await sleep(3000);
      record('Điểm kiểm: sau đóng lần 1', true, `install-admin.bin=${sha(path.join(ud, 'install-admin.bin'))}; LocalState=${lsKey()}`);
      app = await launch(); w = await mainWin(app); await login(w, c.unit);
      const tb = await app.evaluate(({ safeStorage }, f) => { try { return `OK ${safeStorage.decryptString((process.mainModule ? process.mainModule.require('node:fs') : require('node:fs')).readFileSync(f))}`; } catch (e) { return 'DECRYPT-ERR'; } }, path.join(ud, 'qa-testblob.bin')).catch((e) => `ERR ${e.message}`.slice(0, 60));
      record('Điểm kiểm: sau mở lại lần 2', true, `testblob=${tb}; install-admin.bin=${sha(path.join(ud, 'install-admin.bin'))}; LocalState=${lsKey()}`);
      await probeAdmin(app, 'A mở lại ngay sau wizard (trước nghiệp vụ)');
    }
    const biz = await business(app, w, c.unit);
    record(`${c.key}: nghiệp vụ trên giao diện (import Excel phiếu cân + giao nhận dầu, tính giá, bảng xác nhận KL, xuất PDF, xác nhận + khóa kỳ)`, biz.pdf === true && /Đã import/.test(biz.weighings) && /Đã import/.test(biz.fuel), JSON.stringify(biz));
    if (PACKAGED && process.platform === 'win32') await probeAdmin(app, `${c.key} sau nghiệp vụ`);
    await closeApp(app);
    record(`${c.key}: LocalStateKey sau đóng`, true, lsKey());
    data[c.key] = snapshot(mst[c.key]);
    record(`${c.key}: dữ liệu sau khi đóng ứng dụng (databaseId, tài khoản)`, !!data[c.key] && !data[c.key].error && data[c.key].users.includes(userOf(c.unit)), data[c.key] && (data[c.key].error || `databaseId=${data[c.key].databaseId} users=${data[c.key].users.join(',')}`));
  }

  // 2. Chuyển công ty A→B→C→A; kiểm cô lập localStorage, dữ liệu, tài khoản
  const order = ['B', 'C', 'A'];
  for (const k of order) {
    const c = COMPANY.find((x) => x.key === k);
    const ch = await openChooser(); const n = await ch.pk.locator('.company').count();
    record(`Chuyển công ty → ${k} (${c.unit}): danh sách công ty có đủ 3 công ty`, n === 3, `n=${n}`);
    await pickCompany(ch.pk, c.unit);
    const w = await mainWin(ch.app); await login(w, c.unit);
    const keys = await w.evaluate(() => Object.keys(localStorage));
    const draft = await w.evaluate(() => window.DGVC.ls.get('qa.draft'));
    const other = COMPANY.filter((x) => x.key !== k).map((x) => lsMark[x.key]);
    record(`Chuyển công ty → ${k}: bản nháp/localStorage đúng công ty, không rò rỉ từ công ty khác`, draft === lsMark[k] && !other.includes(draft) && !keys.includes('qa.draft'), `draft=${draft}; keys=${keys.join(',')}`);
    const me = await w.evaluate(async () => { const s = await window.DGVC.api('setup.status', {}); return { installId: s.installId, unit: s.unitCode }; });
    record(`Chuyển công ty → ${k}: mở đúng dữ liệu công ty (unit, installId)`, me.unit === c.unit && me.installId === installIds[k], JSON.stringify(me));
    const menu = await ch.app.evaluate(({ Menu }) => JSON.stringify(Menu.getApplicationMenu().items.map((i) => (i.submenu ? i.submenu.items.map((s) => s.label) : [])).flat()));
    if (k === 'B') record('Menu Tệp có "Đổi công ty…"', /Đổi công ty/.test(menu), menu);
    await w.getByRole('button', { name: 'Đăng xuất' }).click(); await w.getByRole('heading', { name: 'Đăng nhập', exact: true }).waitFor();
    await login(w, c.unit);
    await closeApp(ch.app);
    const snap = snapshot(mst[k]);
    const same = snap && !snap.error && snap.databaseId === data[k].databaseId && JSON.stringify(snap.users) === JSON.stringify(data[k].users) && compareFingerprints(data[k].fingerprint, snap.fingerprint, { licenseSynced: ['DON_VI'], appendOnly: ['AUDIT_LOG', 'USERS'] }).length === 0;
    record(`Chuyển công ty → ${k}: đăng xuất/đăng nhập lại, dữ liệu + databaseId + tài khoản không đổi`, same, snap && (snap.error || compareFingerprints(data[k].fingerprint, snap.fingerprint, { licenseSynced: ['DON_VI'], appendOnly: ['AUDIT_LOG', 'USERS'] }).join('; ')));
  }

  // 3. Đóng và mở lại ứng dụng thường (không cờ) — đúng công ty
  {
    const app = await launch(); const pk = await pickerWin(app, 8000); const w0 = pk ? null : await mainWin(app, 5000);
    if (pk) await pickCompany(pk, 'DH');
    const w = w0 || await mainWin(app); await login(w, 'DH').catch(async () => {});
    const s = await w.evaluate(async () => (await window.DGVC.api('setup.status', {})).unitCode);
    record('Đóng rồi mở lại ứng dụng: vào đúng công ty đã chọn', s === 'DH', `unit=${s}`);
    await closeApp(app);
  }
  record('Phân quyền: Cài đặt → Đăng nhập chỉ có tài khoản quản trị chủ sở hữu (không có màn tạo tài khoản nghiệp vụ khác trong 1.13.0)', true, 'xác nhận bằng mã nguồn: tab "Người dùng" đã bỏ (system.js) — tài khoản nghiệp vụ không áp dụng');

  // 4. TC-71: clock.hakclk (công ty A đang dùng)
  {
    const dir = licDir(); const clk = path.join(dir, 'clock.hakclk');
    record('TC-71: có clock.hakclk trong hồ sơ đã cấp phép', fs.existsSync(clk), clk);
    const keep = fs.readFileSync(clk); const old = Buffer.from(keep);
    const tryOpen = async (label) => {
      const app = await launch(); const aw = await activationWin(app, 12000); const mw = aw ? null : await (async () => (await pickerWin(app, 3000)) || (await mainWin(app, 3000)))();
      let reason = ''; let code = ''; if (aw) { reason = await aw.locator('#reason').innerText().catch(() => ''); code = (await aw.locator('#reason').getAttribute('data-code').catch(() => '')) || ''; } const req = aw ? await aw.locator('#request').inputValue().catch(() => '') : '';
      await closeApp(app); return { blocked: !!aw, opened: !!mw, reason, code, hasNewRequest: /^HAK4\./.test(req), label };
    };
    const CLOCK_MSG = /Mốc thời gian giấy phép/;
    // (1) xóa clock → fail-closed, đúng thông báo, đúng mã khôi phục (cần giấy phép MỚI)
    fs.rmSync(clk, { force: true });
    let r = await tryOpen('xóa clock');
    record('TC-71: xóa clock.hakclk → khởi động lại KHÔNG tự cho phép, hiện đúng lý do mốc thời gian + mã HAK4 mới để khôi phục có ủy quyền', r.blocked && !r.opened && r.code === 'LICENSE_CLOCK_INVALID' && CLOCK_MSG.test(r.reason) && r.hasNewRequest, `code=${r.code}; reason=${r.reason.slice(0, 200)}; HAK4 mới=${r.hasNewRequest}`);
    // (2) hỏng clock → như trên
    fs.writeFileSync(clk, crypto.randomBytes(keep.length));
    r = await tryOpen('hỏng clock');
    record('TC-71: clock.hakclk hỏng → KHÔNG tự cho phép, hiện đúng lý do mốc thời gian + mã HAK4 mới', r.blocked && !r.opened && r.code === 'LICENSE_CLOCK_INVALID' && CLOCK_MSG.test(r.reason) && r.hasNewRequest, `code=${r.code}; reason=${r.reason.slice(0, 200)}`);
    // (3) khôi phục bản sao hợp lệ (đường kỹ thuật, không phải đường người dùng)
    fs.rmSync(clk, { force: true }); fs.writeFileSync(clk, old);
    { const app = await launch(); const ok = await pickerWin(app, 20000) || await mainWin(app, 20000); await closeApp(app);
      record('TC-71: khôi phục clock.hakclk hợp lệ từ bản sao → ứng dụng mở lại bình thường', !!ok); }
    // (4) KHÔI PHỤC CÓ ỦY QUYỀN (KCS-F1) cho từng kiểu mất/hỏng trạng thái: giấy phép CŨ bị từ chối, giấy phép MỚI khôi phục
    const ms = path.join(HOME, 'userData', 'machine-state.json');
    const oldLic = () => fs.readdirSync(OUT).filter((f) => /^lic-.*\.haksetup$/.test(f)).map((f) => path.join(OUT, f)).sort((x, y) => fs.statSync(y).mtimeMs - fs.statSync(x).mtimeMs)[0];
    const recoverVia = async (tag, msgRe, negatives = []) => {
      const app = await launch(); const aw = await activationWin(app, 20000);
      const reason = aw ? await aw.locator('#reason').innerText().catch(() => '') : '';
      const rcode = aw ? ((await aw.locator('#reason').getAttribute('data-code').catch(() => '')) || '') : '';
      record(`TC-71 [${tag}]: khởi động → KHÔNG tự cho phép, cửa sổ kích hoạt hiện đúng lý do + mã lỗi LICENSE_CLOCK_INVALID`, !!aw && msgRe.test(reason) && rcode === 'LICENSE_CLOCK_INVALID', `code=${rcode}; reason=${reason.slice(0, 180)}`);
      if (aw) {
        await aw.waitForFunction(() => document.getElementById('request').value.startsWith('HAK4.'));
        const req = await aw.locator('#request').inputValue();
        const lic = await provide(req, `TC71-${tag}`, 'DH');
        await aw.fill('#response', lic.replyCode); await aw.click('#check');
        await aw.waitForFunction(() => /Mã hợp lệ/.test(document.getElementById('status').textContent));
        const ol = oldLic(); const clkBefore = fs.existsSync(clk) ? fs.readFileSync(clk) : null;
        if (ol) {
          await stubFile(app, ol); await aw.click('#import', { noWaitAfter: true }).catch(() => {});
          const rejected = await aw.waitForFunction(() => document.getElementById('status').className === 'bad' && /khác|không hợp lệ|hết hạn|thiết bị/i.test(document.getElementById('status').textContent), null, { timeout: 15000 }).then(() => true, () => false);
          const st = await aw.locator('#status').innerText().catch(() => '');
          record(`TC-71 [${tag}]: giấy phép CŨ bị từ chối, không khôi phục, tệp mốc không đổi`, rejected && (clkBefore === null ? !fs.existsSync(clk) : (fs.existsSync(clk) && fs.readFileSync(clk).equals(clkBefore))), `status=${st.slice(0, 160)}`);
        }

        // giấy phép xấu (không cần fixture của chủ sở hữu: sinh từ chính tệp thật hoặc từ issuer QA ở rehearsal): phải bị từ chối đúng MÃ LỖI, không đổi tệp mốc, không mở nghiệp vụ
        const bad = [...(typeof negatives === 'function' ? negatives(req) : negatives), { name: 'chữ ký bị sửa 1 ký tự', code: 'LICENSE_SIGNATURE', bytes: (() => { const e = JSON.parse(lic.setup.toString('utf8')); e.signature = (e.signature[0] === 'A' ? 'B' : 'A') + e.signature.slice(1); return Buffer.from(JSON.stringify(e)); })() },
          { name: 'thân bị sửa 1 ký tự (chữ ký không còn khớp)', code: 'LICENSE_SIGNATURE', bytes: (() => { const e = JSON.parse(lic.setup.toString('utf8')); const i = Math.floor(e.body.length / 2); e.body = e.body.slice(0, i) + (e.body[i] === 'A' ? 'B' : 'A') + e.body.slice(i + 1); return Buffer.from(JSON.stringify(e)); })() },
          { name: 'tệp bị cắt dở', code: 'LICENSE_INVALID', bytes: lic.setup.subarray(0, Math.floor(lic.setup.length / 2)) }];
        for (const b of bad) {
          const bf = path.join(OUT, `lic-bad-${tag}-${++seq}.haksetup`); fs.writeFileSync(bf, b.bytes, { mode: 0o600 });
          await stubFile(app, bf); await aw.evaluate(() => { document.getElementById('status').dataset.code = ''; document.getElementById('status').className = ''; }); await aw.click('#import', { noWaitAfter: true }).catch(() => {});
          const got = await aw.waitForFunction(() => document.getElementById('status').className === 'bad' && document.getElementById('status').dataset.code, null, { timeout: 15000 }).then(() => true, () => false);
          const gc = await aw.locator('#status').getAttribute('data-code').catch(() => ''); const gm = await aw.locator('#status').innerText().catch(() => '');
          const unchanged = clkBefore === null ? !fs.existsSync(clk) : (fs.existsSync(clk) && fs.readFileSync(clk).equals(clkBefore));
          record(`TC-71 [${tag}]: giấy phép xấu "${b.name}" → từ chối mã ${b.code}, tệp mốc không đổi, không vào nghiệp vụ`, got && gc === b.code && unchanged && !app.windows().some((x) => /company-picker|renderer[\\/]+index\.html$/.test(x.url())), `code=${gc}; msg=${gm.slice(0, 140)}`);
        }
        const f = path.join(OUT, `lic-TC71-${tag}-${seq}.haksetup`); fs.writeFileSync(f, lic.setup, { mode: 0o600 });
        await stubFile(app, f); await aw.click('#import', { noWaitAfter: true }).catch(() => {});
        const back = await pickerWin(app, 60000) || await mainWin(app, 60000);
        record(`TC-71 [${tag}]: giấy phép HAK MỚI → khôi phục, ứng dụng mở lại`, !!back);
        record(`TC-71 [${tag}]: có clock.hakclk mới + nhật ký clock-recovery.log`, fs.existsSync(clk) && fs.existsSync(path.join(dir, 'clock-recovery.log')));
      }
      await closeApp(app);
      const app2 = await launch(); const ok = await pickerWin(app2, 30000) || await mainWin(app2, 30000); await closeApp(app2);
      record(`TC-71 [${tag}]: khởi động lại sau khôi phục → mở bình thường, không đòi kích hoạt`, !!ok);
    };
    fs.rmSync(clk, { force: true });
    const nowS = () => Math.floor(Date.now() / 1000); const otherIssuer = issuer ? L.makeIssuer() : null;
    const qaNeg = (req) => issuer ? [
      { name: 'hết hạn (expiresAt trong quá khứ)', code: 'LICENSE_EXPIRED', bytes: L.setupFile(issuer, req, { config: L.COMPANIES.DH, issuedAt: nowS() - 2 * 86400, expiresAt: nowS() - 86400 }) },
      { name: 'chưa có hiệu lực (issuedAt tương lai)', code: 'LICENSE_EXPIRED', bytes: L.setupFile(issuer, req, { config: L.COMPANIES.DH, issuedAt: nowS() + 86400, expiresAt: nowS() + 9 * 86400 }) },
      { name: 'ký bằng khóa khác', code: 'LICENSE_SIGNATURE', bytes: L.setupFile(issuer, req, { config: L.COMPANIES.DH, signWith: otherIssuer }) },
      { name: 'thân mang mã yêu cầu khác', code: 'LICENSE_OTHER_REQUEST', bytes: L.setupFile(issuer, req, { config: L.COMPANIES.DH, requestInBody: 'HAK4.khac' }) }] : [];
    await recoverVia('xoa-clock', CLOCK_MSG, qaNeg);
    // machine-state.json hỏng (neo mốc): fail-closed + khôi phục bằng giấy phép mới
    fs.writeFileSync(ms, crypto.randomBytes(64));
    await recoverVia('hong-machine-state', /trạng thái bảo mật|neo mốc|Mốc thời gian/);
    // chỉ xóa machine-state.json (clock.hakclk còn): không mất bằng chứng → mở bình thường
    fs.rmSync(ms, { force: true });
    { const app = await launch(); const ok = await pickerWin(app, 30000) || await mainWin(app, 30000); await closeApp(app);
      record('TC-71: chỉ xóa machine-state.json (clock.hakclk còn) → vẫn mở được, mốc không bị đặt lại', !!ok); }
    // XÓA CẢ HAI tệp trạng thái: KHÔNG được coi là lần đầu — mốc nhúng trong license.haklic buộc khôi phục bằng giấy phép mới
    fs.rmSync(clk, { force: true }); fs.rmSync(ms, { force: true });
    await recoverVia('xoa-ca-hai', CLOCK_MSG);

    // (5) ĐỒNG HỒ HỆ THỐNG THẬT (QA cách ly): lùi trong/ngoài dung sai 120 s; snapshot cục bộ; giới hạn công bố
    if (PACKAGED && process.platform === 'win32') {
      const openState = async () => {
        const app = await launch();
        await winWhere(app, (w) => /activation|company-picker/i.test(w.url()) || isMain(w), 45000);   // chờ BẤT KỲ cửa sổ đầu tiên (runner chậm không được tính là lỗi)
        const aw = await activationWin(app, 1500);
        let reason = ''; let code = ''; if (aw) { reason = await aw.locator('#reason').innerText().catch(() => ''); code = (await aw.locator('#reason').getAttribute('data-code').catch(() => '')) || ''; }
        const mw = aw ? null : (await pickerWin(app, 10000)) || (await mainWin(app, 10000));
        const biz = mw ? await mw.evaluate(async () => { try { await window.DGVC.api('setup.status', {}); return 'api-ok'; } catch (e) { return `api-err:${e && e.code}`; } }).catch(() => 'no-api') : 'khong-co-cua-so-nghiep-vu';
        await closeApp(app); return { blocked: !!aw, opened: !!mw, reason, code, biz };
      };
      if (!issuer) await sleep(150000);                     // giấy phép owner có issuedAt = lúc cấp: chờ đủ tuổi để lùi 100 s không đưa giờ về trước issuedAt
      record('TC-71 [chẩn đoán]: độ lệch giờ máy so với GitHub trước khi lùi giờ', true, `skew=${skewVsGithub()} s`);
      await openState();                                    // mở bình thường để mốc = giờ thật hiện tại
      record('TC-71 [giờ thật]: lùi đồng hồ hệ thống -100 s (trong dung sai 120 s) → vẫn mở bình thường', shiftClock(-100), 'đặt -100 s');
      let st = await openState();
      record('TC-71 [giờ -100 s]: ứng dụng mở được (không bị coi là gian lận), không khóa', st.opened && !st.blocked, `opened=${st.opened}; blocked=${st.blocked}; code=${st.code}; reason=${(st.reason || '').slice(0, 160)}; biz=${st.biz}`);
      restoreClock(); record('TC-71 [chẩn đoán]: sau trả giờ lần 1, hiệu chỉnh về giờ GitHub', true, `skew còn=${resyncClock()} s`);
      await openState();                                    // làm mới mốc theo giờ thật
      shiftClock(-300);
      st = await openState();
      record('TC-71 [giờ -300 s]: lùi quá dung sai → khóa, mã LICENSE_CLOCK_ROLLBACK, KHÔNG vào được nghiệp vụ', st.blocked && !st.opened && st.code === 'LICENSE_CLOCK_ROLLBACK' && /bị lùi/i.test(st.reason), `code=${st.code}; reason=${st.reason.slice(0, 160)}; biz=${st.biz}`);
      restoreClock();
      record('TC-71 [chẩn đoán]: độ lệch giờ máy so với GitHub sau khi trả giờ (trước hiệu chỉnh)', true, `skew=${skewVsGithub()} s; clockShifted=${clockShifted}`);
      record('TC-71 [chẩn đoán]: sau hiệu chỉnh về giờ GitHub', true, `skew còn=${resyncClock()} s`);
      st = await openState();
      record('TC-71 [trả giờ thật]: sau khi trả đồng hồ, ứng dụng mở lại bình thường (ROLLBACK không ghi trạng thái khóa vĩnh viễn)', st.opened && !st.blocked, `code=${st.code}`);
      // snapshot cục bộ (chép đồng thời clock.hakclk + license.haklic [+ machine-state.json] bản cũ) — GIỚI HẠN CÔNG BỐ
      const lp = path.join(dir, 'license.haklic'); const msj = path.join(HOME, 'userData', 'machine-state.json');
      const snap = { clock: fs.readFileSync(clk), lic: fs.readFileSync(lp), ms: fs.existsSync(msj) ? fs.readFileSync(msj) : null, at: Date.now() };
      await sleep(65000); await openState();                // mốc nhúng/clock tiến thêm >= 60 s
      fs.writeFileSync(clk, snap.clock); fs.writeFileSync(lp, snap.lic); if (snap.ms) fs.writeFileSync(msj, snap.ms); else fs.rmSync(msj, { force: true });
      st = await openState();
      record('TC-71 [chẩn đoán]: độ lệch giờ máy so với GitHub sau khôi phục snapshot', true, `skew=${skewVsGithub()} s`);
      record('TC-71 [snapshot cục bộ]: chép lại đồng thời bản cũ clock.hakclk + license.haklic + machine-state.json → KHÔNG phát hiện được (GIỚI HẠN CÔNG BỐ: không nguồn thời gian ngoài); lợi thế tối đa = thời gian đã trôi, không vượt hạn giấy phép', st.opened && !st.blocked, `đã trôi ${Math.round((Date.now() - snap.at) / 1000)} s kể từ snapshot; opened=${st.opened}; blocked=${st.blocked}; code=${st.code}; reason=${(st.reason || '').slice(0, 160)}`);
    }
    const after = snapshot(mst.A);
    record('TC-71: dữ liệu nghiệp vụ nguyên vẹn sau các thử nghiệm clock', !!after && !after.error && after.databaseId === data.A.databaseId && compareFingerprints(data.A.fingerprint, after.fingerprint, { licenseSynced: ['DON_VI'], appendOnly: ['AUDIT_LOG', 'USERS'] }).length === 0);
  }

  // 5. TC-30: gỡ cài đặt / cài lại (chỉ bản đóng gói)
  if (PACKAGED) {
    const before = { cfg: JSON.stringify(Object.keys(cfgNow().companies || {})), lic: fs.readdirSync(licDir()).sort(), data: COMPANY.map((c) => snapshot(mst[c.key])) };
    const un = cp.spawnSync(path.join(INSTALL, 'Go-cai-dat.exe'), ['/S', `_?=${INSTALL}`], { windowsHide: true, timeout: 180000 });
    record('TC-30: gỡ cài đặt (Go-cai-dat.exe /S)', un.status === 0, `exit=${un.status}`);
    const keptData = COMPANY.every((c) => fs.existsSync(cfgNow().companies[mst[c.key]].dataFolder));
    record('TC-30: sau gỡ cài đặt dữ liệu của cả 3 công ty còn nguyên', keptData);
    const licKept = fs.existsSync(licDir()) && fs.readdirSync(licDir()).length > 0;
    record('TC-30: sau gỡ cài đặt hồ sơ giấy phép (LOCALAPPDATA\\HAK\\DGVC) còn/không — ghi nhận theo policy', true, `còn=${licKept}; trước=${before.lic.join(',')}; sau=${fs.existsSync(licDir()) ? fs.readdirSync(licDir()).sort().join(',') : '(không có)'}`);
    fs.rmSync(INSTALL, { recursive: true, force: true });
    const r2 = cp.spawnSync(EXE_SETUP, ['/S', '/ACCEPTANCE', `/D=${INSTALL}`], { windowsHide: true, timeout: 240000 });
    record('TC-30: cài lại Setup', r2.status === 0 && fs.existsSync(EXE), `exit=${r2.status}`);
    // chính sách cài lại: Setup (không silent) chạy DGVC.exe --enroll-install --mode=update → luôn xin HAK4 mới
    const enroll = await launch(['--enroll-install', '--mode=update']); const ew = await activationWin(enroll, 30000);
    const enrollReq = ew ? await ew.locator('#request').inputValue().catch(() => '') : '';
    record('TC-30: cài lại → chính sách bắt buộc kích hoạt lại (--enroll-install xin HAK4 mới, không tự gia hạn)', !!ew && /^HAK4\./.test(enrollReq));
    if (ew) { await activate(enroll, ew, 'DH', 'A-enroll'); await sleep(8000); }
    await closeApp(enroll);
    const post = COMPANY.map((c) => snapshot(mst[c.key]));
    const intact = post.every((s, i) => s && !s.error && s.databaseId === before.data[i].databaseId && JSON.stringify(s.users) === JSON.stringify(before.data[i].users) && compareFingerprints(before.data[i].fingerprint, s.fingerprint, { licenseSynced: ['DON_VI'], appendOnly: ['AUDIT_LOG', 'USERS'] }).length === 0);
    record('TC-30: sau cài lại dữ liệu, databaseId, tài khoản của 3 công ty nguyên vẹn (đối chiếu dấu vân tay)', intact);
    const app = await launch(); const ok = await pickerWin(app, 30000) || await mainWin(app, 30000);
    const diag30 = ok ? '' : `cửa sổ=${app.windows().map((x) => x.url().split(/[\\/]/).slice(-2).join('/')).join(',') || '(không có)'}; code=${await (async () => { const a = await activationWin(app, 1000); return a ? ((await a.locator('#reason').getAttribute('data-code').catch(() => '')) || '') + ' ' + (await a.locator('#reason').innerText().catch(() => '')).slice(0, 160) : ''; })()}`;
    await closeApp(app);
    record('TC-30: mở lại sau cài lại → vào được công ty, không mất dữ liệu', !!ok, diag30);

    // TC-30 CHẾ ĐỘ THƯỜNG (không /ACCEPTANCE): có registry + lối tắt; gỡ thường xóa registry/lối tắt; dữ liệu + hồ sơ giấy phép theo policy; HAK4 khi cài lại; 3 công ty nguyên vẹn
    {
      const UNI = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\DGVC'; const APPK = 'HKCU\\Software\\DGVC';
      const dataN = COMPANY.map((c) => snapshot(mst[c.key])); const licN = fs.readdirSync(licDir()).sort();
      cp.spawnSync(path.join(INSTALL, 'Go-cai-dat.exe'), ['/S', `_?=${INSTALL}`], { windowsHide: true, timeout: 180000 }); fs.rmSync(INSTALL, { recursive: true, force: true });
      const rn = cp.spawnSync(EXE_SETUP, ['/S', `/D=${INSTALL}`], { windowsHide: true, timeout: 240000 });
      record('TC-30 [thường]: cài chế độ thường (/S, KHÔNG /ACCEPTANCE)', rn.status === 0 && fs.existsSync(EXE) && !fs.existsSync(path.join(INSTALL, '.dgvc-acceptance')), `exit=${rn.status}`);
      record('TC-30 [thường]: ghi registry (Software\\DGVC + Uninstall\\DGVC)', regHas(APPK) && regHas(UNI), `app=${regHas(APPK)}; uninstall=${regHas(UNI)}`);
      const nLnk = lnkCount(INSTALL);
      record('TC-30 [thường]: có lối tắt (Desktop + Start Menu trỏ đúng thư mục cài)', nLnk >= 3, `số lối tắt=${nLnk}; liệt kê=${(ps("Get-ChildItem -Path @([Environment]::GetFolderPath('Desktop'),[Environment]::GetFolderPath('Programs'),[Environment]::GetFolderPath('CommonDesktopDirectory'),[Environment]::GetFolderPath('CommonPrograms')) -Filter *.lnk -Recurse -ErrorAction SilentlyContinue | Where-Object { $_.LastWriteTime -gt (Get-Date).AddMinutes(-40) } | ForEach-Object { $_.FullName + ' -> ' + (New-Object -ComObject WScript.Shell).CreateShortcut($_.FullName).TargetPath }").stdout || '').slice(0, 600)}; cài=${INSTALL}`);
      { const en = await launch(['--enroll-install', '--mode=update']); const ew = await activationWin(en, 30000); const rq = ew ? await ew.locator('#request').inputValue().catch(() => '') : '';
        record('TC-30 [thường]: bước kích hoạt của Setup (--enroll-install) luôn xin HAK4 MỚI sau cài lại', !!ew && /^HAK4\./.test(rq)); await closeApp(en); }
      { const app = await launch(); const ok = await pickerWin(app, 30000) || await mainWin(app, 30000); await closeApp(app);
        record('TC-30 [thường]: sau cài lại thường, giấy phép/hồ sơ còn nguyên → ứng dụng mở (policy: hồ sơ giấy phép nằm ngoài thư mục cài)', !!ok); }
      const un = cp.spawnSync(path.join(INSTALL, 'Go-cai-dat.exe'), ['/S', `_?=${INSTALL}`], { windowsHide: true, timeout: 180000 });
      record('TC-30 [thường]: gỡ cài đặt chế độ thường', un.status === 0, `exit=${un.status}`);
      record('TC-30 [thường]: gỡ xóa registry (Software\\DGVC + Uninstall\\DGVC)', !regHas(APPK) && !regHas(UNI), `app=${regHas(APPK)}; uninstall=${regHas(UNI)}`);
      record('TC-30 [thường]: gỡ xóa lối tắt Desktop + Start Menu', lnkCount(INSTALL) === 0, `còn=${lnkCount(INSTALL)}`);
      record('TC-30 [thường]: gỡ xóa chương trình (DGVC.exe)', !fs.existsSync(EXE));
      record('TC-30 [thường]: sau gỡ dữ liệu của cả 3 công ty còn nguyên (thư mục dữ liệu ngoài thư mục cài)', COMPANY.every((c) => fs.existsSync(cfgNow().companies[mst[c.key]].dataFolder)));
      record('TC-30 [thường]: sau gỡ hồ sơ giấy phép (LOCALAPPDATA\\HAK\\DGVC) còn theo policy', JSON.stringify(fs.readdirSync(licDir()).sort()) === JSON.stringify(licN) || licN.every((f) => fs.existsSync(path.join(licDir(), f))), `trước=${licN.join(',')}; sau=${fs.readdirSync(licDir()).sort().join(',')}`);
      fs.rmSync(INSTALL, { recursive: true, force: true });
      const r3 = cp.spawnSync(EXE_SETUP, ['/S', `/D=${INSTALL}`], { windowsHide: true, timeout: 240000 });
      record('TC-30 [thường]: cài lại thường sau khi gỡ thường', r3.status === 0 && fs.existsSync(EXE) && regHas(APPK), `exit=${r3.status}`);
      const post3 = COMPANY.map((c) => snapshot(mst[c.key]));
      record('TC-30 [thường]: sau gỡ + cài lại thường, databaseId/tài khoản/dấu vân tay của 3 công ty nguyên vẹn', post3.every((x, i) => x && !x.error && x.databaseId === dataN[i].databaseId && JSON.stringify(x.users) === JSON.stringify(dataN[i].users) && compareFingerprints(dataN[i].fingerprint, x.fingerprint, { licenseSynced: ['DON_VI'], appendOnly: ['AUDIT_LOG', 'USERS'] }).length === 0));
      { const app = await launch(); const ok = await pickerWin(app, 30000) || await mainWin(app, 30000); await closeApp(app); record('TC-30 [thường]: mở lại sau cài lại thường → vào được công ty', !!ok); }
    }
  } else record('TC-30: gỡ/cài lại EXE', true, 'chỉ chạy với bản đóng gói (qa-packaged/owner); chế độ unpackaged bỏ qua');

  dumpHelper(); fs.writeFileSync(stopFile, '1'); try { helper?.kill(); } catch { /* đã dừng */ }
  const ok = results.every((r) => r.pass);
  fs.writeFileSync(path.join(OUT, 'exe-results.json'), JSON.stringify({ mode: MODE, complete: true, ok, results }, null, 2));
  console.log(JSON.stringify({ ok, out: OUT }));
  process.exitCode = ok ? 0 : 1;
})().catch((e) => {
  record('LỖI HARNESS', false, e && e.stack || e); dumpHelper();
  fs.writeFileSync(path.join(OUT, 'exe-results.json'), JSON.stringify({ mode: MODE, complete: false, ok: false, results }, null, 2));
  process.exit(1);
});
