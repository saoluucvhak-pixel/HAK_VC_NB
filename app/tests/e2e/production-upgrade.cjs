'use strict';
/**
 * TC-08, TC-30, TC-66, TC-71, LC-16, RC-59:
 * Harness kiểm thử nâng cấp production DGVC 1.12.0 → 1.13.0 trên máy Windows cô lập.
 * Chạy hai chế độ:
 *   --mode preflight (mặc định khi ownerGate=false):
 *     - Xác minh provenance & SHA-256 bộ cài 1.12.0 baseline + 1.13.0 candidate + BUILD_INFO.json + SHA256SUMS.txt
 *     - Cài cô lập 1.12.0, kiểm tra ASAR + khóa chính thức, nâng cấp 1.12.0 → 1.13.0, kiểm repair + rollback
 *     - Tự kiểm tra kênh niêm phong HAKSEAL1 RSA-OAEP-256 + AES-256-GCM
 *   --mode owner (ownerGate=true):
 *     - Sinh cặp khóa kênh RSA-2048 tạm trong RAM, gửi mã HAK4. qua Issue kênh riêng, chờ phản hồi HAKSEAL1.<session>.<b64>
 *     - Giải mã HAKA4. + .haksetup (mask mọi bí mật, xóa comment ngay sau nhận), kích hoạt 1.12.0 thật
 *     - Tạo dữ liệu nghiệp vụ mẫu ĐH (cân, dầu, kỳ chốt), nâng cấp 1.12.0 → 1.13.0, kiểm giữ nguyên license, clock, databaseId & số liệu, repair & rollback
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const cp = require('node:child_process');
const assert = require('node:assert/strict');
const asar = require('@electron/asar');
const { _electron: electron } = require('playwright-core');
const { compareFingerprints, auditRowHashes, compareAuditPrefix } = require('./fingerprint-compare.cjs');
const { sealForSession, decryptChannel, aadFor, validateSealedPayload, pollSealed } = require('./hak-channel.cjs');

const argv = process.argv.slice(2);
const arg = (k, def = '') => {
  const i = argv.indexOf(k);
  return i >= 0 && i + 1 < argv.length ? argv[i + 1] : def;
};

const STABLE_EXE = path.resolve(arg('--stable'));
const CAND_EXE = path.resolve(arg('--candidate'));
const BUILD_INFO_FILE = arg('--build-info') ? path.resolve(arg('--build-info')) : '';
const SHA_SUMS_FILE = arg('--sha-sums') ? path.resolve(arg('--sha-sums')) : '';
const MODE = arg('--mode', 'preflight');
const EXPECT_GIT_SHA = (arg('--expect-git-sha') || process.env.HAK_EXPECT_GIT_SHA || '').toLowerCase();
const OUT = path.resolve(arg('--out', 'production-upgrade-out'));
const ISSUE = process.env.HAK_RESPONSE_ISSUE || '86';
const REPO = process.env.GITHUB_REPOSITORY || 'saoluucvhak-pixel/HAK_VC_NB';
const WAIT_MIN = Number(process.env.HAK_WAIT_MINUTES || 90);
const ALLOWED_AUTHORS = (process.env.HAK_SEAL_AUTHORS || process.env.GITHUB_REPOSITORY_OWNER || 'saoluucvhak-pixel')
  .split(',').map((s) => s.trim()).filter(Boolean);

const EXPECTED_112_SHA256 = '918c6cb01c04b4cfaa969efaf3b31fa5725374d4186ef4ec5e9a1b6f6ff708e6';
const RESULTS = [];
let COMPLETE = false;

fs.mkdirSync(OUT, { recursive: true });
const sha256File = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex').toLowerCase();
const addMask = (s) => { if (s && process.env.GITHUB_ACTIONS) console.log(`::add-mask::${s}`); };

function record(name, pass, detail = '') {
  RESULTS.push({ name, pass: !!pass, detail: String(detail || ''), at: new Date().toISOString() });
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ mode: MODE, complete: COMPLETE, results: RESULTS }, null, 2));
  console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!pass) throw new Error(`${name}: ${detail}`);
}

function killDgvc() {
  if (process.platform === 'win32') {
    try { cp.execSync('taskkill /IM "DGVC.exe" /T /F', { stdio: 'ignore' }); } catch { /* none running */ }
  }
}

function runInstaller(installerPath, installDir, { extraArgs = [] } = {}) {
  const args = ['/S', '/ACCEPTANCE', ...extraArgs, `/D=${installDir}`];
  const r = cp.spawnSync(installerPath, args, { windowsHide: true, encoding: 'utf8', timeout: 180000 });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`Installer ${path.basename(installerPath)} thoát với mã ${r.status}`);
  const exe = path.join(installDir, 'DGVC.exe');
  if (!fs.existsSync(exe)) throw new Error(`Thiếu DGVC.exe sau cài đặt tại ${installDir}`);
  return exe;
}

function verifyInstalledAsar(installDir, expectedVersion, expectedIssuerX, requireInstallAuth) {
  const archive = path.join(installDir, 'resources', 'app.asar');
  asar.uncacheAll(); // @electron/asar cache header theo đường dẫn: sau nâng cấp app.asar đổi nội dung nên phải bỏ cache
  const read = (rel) => asar.extractFile(archive, path.join(...rel.split('/'))).toString('utf8');
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.version, expectedVersion, `Version phải là ${expectedVersion}`);
  assert.equal(require('../../package.json').build.appId, 'vn.hakgroup.dgvc'); // asar đã bị electron-builder bỏ khóa build
  assert.match(read('main/licensing/product.js'), /PRODUCT:\s*'com\.hakgroup\.dgvc'/);
  const files = asar.listPackage(archive).map((n) => n.split(path.sep).join('/'));
  assert.ok(
    !files.some((n) => /(?:^|\/)(?:(?:recovery-)?qa-policy\.json|make-qa-license-policy\.js)(?:$|\/)|\.(?:hakkey|haksetup|haklic)$/i.test(n)),
    'ASAR chứa tệp QA hoặc khóa thử'
  );
  if (requireInstallAuth) {
    assert.ok(fs.existsSync(path.join(`${archive}.unpacked`, 'main', 'native', 'InstallAuth.cs')), 'Thiếu InstallAuth.cs');
  }
  const jwk = JSON.parse(read('main/licensing/HAK-PublicKey.jwk'));
  assert.deepEqual([jwk.kty, jwk.crv, jwk.x], ['OKP', 'Ed25519', expectedIssuerX]);
  assert.ok(!Object.hasOwn(jwk, 'd'), 'JWK phát hành không được chứa private key d');
}

async function launchIsolated(exePath, isoHome) {
  const cleanEnv = { ...process.env };
  delete cleanEnv.DGVC_LICENSE_TEST_KEY;
  delete cleanEnv.DGVC_QA_ISSUER_PRIVATE;
  delete cleanEnv.DGVC_LICENSE_DIR;
  return electron.launch({
    executablePath: exePath,
    args: ['--no-sandbox'],
    env: {
      ...cleanEnv,
      DGVC_ACCEPTANCE_CONFIRM: '1',
      DGVC_NO_UPDATE_CHECK: '1',
      LOCALAPPDATA: path.join(isoHome, 'LocalAppData'),
      DGVC_USER_DATA: path.join(isoHome, 'userData'),
      DGVC_DOCUMENTS: path.join(isoHome, 'Documents'),
    },
  });
}

/** Tạo dữ liệu mẫu (không cần giấy phép) bằng AppContext trong Node, sao lưu và lấy dấu vân tay + databaseId + số USERS. */
async function seedData(home) {
  const { AppContext } = require('../../main/app/AppContext');
  const ctx = new AppContext({ configFile: path.join(home, 'userData', 'dgvc-config.json'), documentsDir: path.join(home, 'Documents') });
  await ctx.init({ mode: 'NEW', dataFolder: path.join(home, 'Documents', 'DGVC_PROD_UPGRADE'), unitCode: 'HAK', loginMode: 'ACCOUNT', account: { username: 'prod.owner', password: 'ProdOwner2026!' } });
  await ctx.svc.backup.backup({ kind: 'manual', note: 'pre-113-upgrade', user: { username: 'prod.owner' } });
  const snap = { databaseId: ctx.store.databaseId, fingerprint: ctx.store.fingerprint(), users: ctx.store.all('USERS').length, auditHashes: auditRowHashes(ctx.store.all('AUDIT_LOG')) };
  ctx.close();
  return snap;
}
function verifyData(home, snap) {
  const { AppContext } = require('../../main/app/AppContext');
  const ctx = new AppContext({ configFile: path.join(home, 'userData', 'dgvc-config.json'), documentsDir: path.join(home, 'Documents') });
  ctx.open();
  try {
    assert.equal(ctx.store.databaseId, snap.databaseId, 'databaseId phải giữ nguyên');
    assert.equal(ctx.store.all('USERS').length, snap.users, 'Số USERS phải giữ nguyên');
    const errs = compareFingerprints(snap.fingerprint, ctx.store.fingerprint(), { licenseSynced: ['DON_VI'] });
    assert.deepEqual(errs, [], `Dữ liệu thay đổi: ${errs.join('; ')}`);
    const auditErrs = compareAuditPrefix(snap.auditHashes, auditRowHashes(ctx.store.all('AUDIT_LOG')));
    assert.deepEqual(auditErrs, [], `Nhật ký AUDIT_LOG: ${auditErrs.join('; ')}`);
    return ctx.readMachineState();
  } finally { ctx.close(); }
}
async function waitFor(fn, ms, step = 500) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (fn()) return true; await new Promise((r) => setTimeout(r, step)); }
  return !!fn();
}

(async () => {
  const { loadOfficialIssuerKey } = require('../../main/licensing/issuerKey');
  const officialKeyX = loadOfficialIssuerKey();

  const stableSha = sha256File(STABLE_EXE);
  record('Xác minh SHA-256 baseline production 1.12.0', stableSha === EXPECTED_112_SHA256, `actual=${stableSha}`);

  const candSha = sha256File(CAND_EXE);
  const candSize = fs.statSync(CAND_EXE).size;
  let buildInfo = null;
  if (BUILD_INFO_FILE && fs.existsSync(BUILD_INFO_FILE)) {
    buildInfo = JSON.parse(fs.readFileSync(BUILD_INFO_FILE, 'utf8'));
    record(
      'Đối chiếu BUILD_INFO.json & SHA256SUMS với EXE ứng viên',
      buildInfo.installerSha256?.toLowerCase() === candSha && buildInfo.installerBytes === candSize && buildInfo.appId === 'vn.hakgroup.dgvc' && buildInfo.product === 'com.hakgroup.dgvc',
      `sha=${candSha}, bytes=${candSize}, gitSha=${buildInfo.gitSha}`
    );
  }
  if (EXPECT_GIT_SHA) {
    record('BUILD_INFO.gitSha khớp đúng HEAD cần nghiệm thu', (buildInfo?.gitSha || '').toLowerCase() === EXPECT_GIT_SHA, `buildInfo=${buildInfo?.gitSha} expected=${EXPECT_GIT_SHA}`);
  }
  if (SHA_SUMS_FILE && fs.existsSync(SHA_SUMS_FILE)) {
    const sums = fs.readFileSync(SHA_SUMS_FILE, 'utf8');
    record('Đối chiếu SHA256SUMS.txt chứa đúng EXE SHA-256', sums.toLowerCase().includes(candSha), candSha);
  }

  fs.writeFileSync(path.join(OUT, 'manifest-check.json'), JSON.stringify({
    mode: MODE,
    stableExe: path.basename(STABLE_EXE),
    stableSha256: stableSha,
    candidateExe: path.basename(CAND_EXE),
    candidateSha256: candSha,
    candidateBytes: candSize,
    buildInfo,
    officialIssuerKeyX: officialKeyX,
  }, null, 2));

  // Tự kiểm tra kênh niêm phong HAKSEAL1 trong bộ nhớ
  const kp = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'der' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  const pubB64 = Buffer.from(kp.publicKey).toString('base64');
  const probeTok = sealForSession('probe', { probe: 'vc-nb-seal-ok' }, pubB64);
  const probePlain = decryptChannel(JSON.parse(Buffer.from(probeTok.split('.')[2], 'base64url').toString('utf8')), kp.privateKey, aadFor('probe'));
  record('Kênh riêng HAKSEAL1 (RSA-OAEP-256 + AES-256-GCM, AAD theo phiên) tự kiểm thử', probePlain.probe === 'vc-nb-seal-ok');

  const isoHome = path.join(OUT, 'isolated-home');
  const installDir = path.join(OUT, 'DGVC-Isolated-App');
  fs.mkdirSync(path.join(isoHome, 'LocalAppData'), { recursive: true });
  fs.mkdirSync(path.join(isoHome, 'userData'), { recursive: true });
  fs.mkdirSync(path.join(isoHome, 'Documents'), { recursive: true });

  // Bước 1: Cài baseline 1.12.0
  let exe = runInstaller(STABLE_EXE, installDir);
  verifyInstalledAsar(installDir, '1.12.0', officialKeyX, false);
  let app = await launchIsolated(exe, isoHome);
  let req112 = '';
  let ownerWin = null;
  try {
    const win = await app.firstWindow();
    await win.locator('#request').waitFor({ timeout: 30000 });
    req112 = await win.locator('#request').inputValue();
    assert.ok(req112.startsWith('HAK4.'), '1.12.0 phải xuất mã yêu cầu HAK4.');
    assert.equal(await win.evaluate(() => typeof window.dgvc), 'undefined');
    // Mỗi lần mở app tạo phiên HAK4 mới (nonce + X25519, `pending` chỉ nằm trong bộ nhớ): owner-mode PHẢI giữ nguyên tiến trình này
    // trong suốt thời gian chờ phản hồi, nếu không HAKA4 cấp cho `req112` sẽ bị từ chối.
    if (MODE === 'owner' || MODE === 'channel-fake') ownerWin = win;
  } finally {
    if (!ownerWin) { await app.close(); killDgvc(); }
  }
  record('Baseline 1.12.0 cài cô lập & mở cổng kích hoạt HAK4', true, `requestLen=${req112.length}`);

  // Mô phỏng (không cần giấy phép) đoạn tạo dữ liệu → so sánh dấu vân tay, để lộ lỗi sớm trước phiên cấp phép thật.
  if (MODE !== 'channel-fake') {
    const simHome = path.join(OUT, 'sim-home');
    fs.mkdirSync(path.join(simHome, 'userData'), { recursive: true });
    fs.mkdirSync(path.join(simHome, 'Documents'), { recursive: true });
    const simSnap = await seedData(simHome);
    verifyData(simHome, simSnap);
    fs.rmSync(simHome, { recursive: true, force: true });
    record('Mô phỏng tạo dữ liệu, sao lưu, mở lại và đối chiếu dấu vân tay (không cần giấy phép)', true);
  }

  if (MODE === 'channel-fake') {
    // CHỈ DỮ LIỆU GIẢ: kiểm tạo yêu cầu → chờ → nhận phản hồi → chạy tiếp trong CÙNG tiến trình/phiên Windows.
    // Không đăng mã HAK4 thật, không nhận/ghi giấy phép thật, không kích hoạt.
    const session = `fake-${crypto.randomBytes(8).toString('base64url')}`;
    const gh = (args) => cp.spawnSync('gh', args, { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 });
    const fakeReq = `FAKE-REQUEST-NOT-A-LICENSE-${crypto.randomBytes(6).toString('hex')}`;
    const reqHash = crypto.createHash('sha256').update(fakeReq).digest('hex');
    const expiresAt = new Date(Date.now() + WAIT_MIN * 60000).toISOString();
    const post = gh(['api', '-X', 'POST', `repos/${REPO}/issues/${ISSUE}/comments`, '-f', 'body=' +
      `[HAK-SEAL-REQUEST][DỮ LIỆU GIẢ — KIỂM TRA KÊNH] Phiên \`${session}\`, hết hạn ${expiresAt}. KHÔNG phải yêu cầu giấy phép thật.\n` +
      `reqHash(SHA-256 của chuỗi giả): \`${reqHash}\`\n` +
      `Khóa công khai SPKI dùng một lần của phiên:\n\`\`\`\n${pubB64}\n\`\`\`\n`], { encoding: 'utf8' });
    if (post.status !== 0) throw new Error(`Không đăng được yêu cầu giả lên Issue #${ISSUE}: ${post.stderr}`);
    let requestCommentId = '';
    try { requestCommentId = String(JSON.parse(post.stdout || '{}').id || ''); } catch { /* bỏ qua */ }
    fs.writeFileSync(path.join(OUT, 'channel-request.json'), JSON.stringify({ fake: true, session, reqHash, publicKeyFp: crypto.createHash('sha256').update(kp.publicKey).digest('hex').slice(0, 16) }, null, 2));
    record('Kênh giả: đã đăng yêu cầu dữ liệu giả, đang chờ phản hồi (cùng tiến trình 1.12.0 giữ mở)', true, `session=${session}`);
    const sealed = await pollSealed({
      session, privPem: kp.privateKey, allowedAuthors: ALLOWED_AUTHORS, deadlineMs: WAIT_MIN * 60000, intervalMs: 10000,
      listComments: () => {
        const res = gh(['api', `repos/${REPO}/issues/${ISSUE}/comments?per_page=100&sort=created&direction=desc`]);
        if (res.status !== 0) return [];
        return JSON.parse(res.stdout).map((c) => ({ id: c.id, user: c.user?.login || '', body: c.body || '' }));
      },
      deleteComment: (id) => gh(['api', '-X', 'DELETE', `repos/${REPO}/issues/comments/${id}`]),
      validate: (plain) => validateSealedPayload(plain, { session, reqHash }),
      log: (m) => console.log(m),
    });
    if (requestCommentId) gh(['api', '-X', 'DELETE', `repos/${REPO}/issues/comments/${requestCommentId}`]);
    if (!sealed) { await app.close().catch(() => {}); killDgvc(); throw new Error('Hết thời gian chờ phản hồi giả'); }
    record('Kênh giả: nhận và giải mã đúng phản hồi niêm phong (đúng phiên, đúng tác giả, đúng reqHash)', sealed.replyCode.startsWith('HAKA4.FAKE-') && Buffer.from(sealed.setupBase64, 'base64').toString('utf8') === 'FAKE-SETUP');
    // Chạy tiếp trong cùng phiên: cửa sổ 1.12.0 vẫn mở, cùng mã yêu cầu, thao tác tiếp được (chỉ điền ô, KHÔNG bấm kiểm tra/nạp).
    const reqNow = await ownerWin.locator('#request').inputValue();
    assert.equal(reqNow, req112, 'cửa sổ 1.12.0 phải còn nguyên phiên yêu cầu sau khi nhận phản hồi');
    await ownerWin.locator('#response').fill('FAKE-NOT-A-REPLY');
    assert.equal(await ownerWin.locator('#response').inputValue(), 'FAKE-NOT-A-REPLY');
    await app.close(); killDgvc();
    record('Kênh giả: chạy tiếp trong cùng phiên Windows sau khi nhận (cùng tiến trình giữ mở suốt thời gian chờ)', true);
    COMPLETE = true;
    fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ mode: MODE, complete: COMPLETE, results: RESULTS }, null, 2));
    fs.writeFileSync(path.join(OUT, 'preflight.txt'), `MODE=${MODE}\nFAKE-DATA-ONLY\nCANDIDATE_SHA256=${candSha}\nRESULTS=${RESULTS.length}\n`);
    return;
  }

  if (MODE === 'owner') {
    const session = crypto.randomBytes(12).toString('base64url');
    const gh = (args) => cp.spawnSync('gh', args, { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 });
    fs.writeFileSync(path.join(OUT, 'channel-request.json'), JSON.stringify({
      session,
      product: 'com.hakgroup.dgvc',
      publicKeyFp: crypto.createHash('sha256').update(kp.publicKey).digest('hex').slice(0, 16),
      baseline: '1.12.0',
      candidateSha256: candSha,
    }, null, 2));
    const reqHash = crypto.createHash('sha256').update(req112).digest('hex');
    const expiresAt = new Date(Date.now() + WAIT_MIN * 60000).toISOString();
    const post = gh(['api', '-X', 'POST', `repos/${REPO}/issues/${ISSUE}/comments`, '-f', 'body=' +
      `[HAK-SEAL-REQUEST] Phiên \`${session}\` — DGVC-Setup-${buildInfo?.version || '1.13.0'}.exe (\`${candSha}\`), hết hạn ${expiresAt}.\n` +
      `Mã yêu cầu HAK4 (bản 1.12.0, gắn với runner cách ly): \`${req112}\`\n` +
      `reqHash(SHA-256): \`${reqHash}\`\n` +
      `Khóa công khai SPKI dùng một lần của phiên:\n\`\`\`\n${pubB64}\n\`\`\`\n` +
      'Chủ sở hữu chỉ cần cấp HAKA4 + .haksetup cho mã yêu cầu bằng License Center rồi chuyển cho agent qua kênh riêng đã duyệt; agent niêm phong và chuyển tiếp.'], { encoding: 'utf8' });
    let requestCommentId = '';
    try { requestCommentId = String(JSON.parse(post.stdout || '{}').id || ''); } catch { /* bỏ qua */ }
    if (post.status !== 0) throw new Error(`Không đăng được yêu cầu niêm phong lên Issue #${ISSUE}: ${post.stderr}`);

    const sealed = await pollSealed({
      session,
      privPem: kp.privateKey,
      allowedAuthors: ALLOWED_AUTHORS,
      deadlineMs: WAIT_MIN * 60000,
      intervalMs: 15000,
      listComments: () => {
        const all = [];
        for (let page = 1; page <= 10; page += 1) { // phân trang: Issue có thể >100 bình luận
          const res = gh(['api', `repos/${REPO}/issues/${ISSUE}/comments?per_page=100&page=${page}`]);
          if (res.status !== 0) break;
          const rows = JSON.parse(res.stdout);
          all.push(...rows.map((c) => ({ id: c.id, user: c.user?.login || '', body: c.body || '' })));
          if (rows.length < 100) break;
        }
        return all;
      },
      deleteComment: (id) => gh(['api', '-X', 'DELETE', `repos/${REPO}/issues/comments/${id}`]),
      validate: (plain) => validateSealedPayload(plain, { session, reqHash }),
      log: (m) => console.log(m),
    });
    if (!sealed?.replyCode || !sealed?.setupBase64) {
      if (requestCommentId) gh(['api', '-X', 'PATCH', `repos/${REPO}/issues/comments/${requestCommentId}`, '-f', `body=[HAK-SEAL-REQUEST] Phiên \`${session}\` ĐÃ HẾT HẠN — không còn hiệu lực, cần phiên mới.`]);
      if (ownerWin) { await app.close().catch(() => {}); killDgvc(); }
      throw new Error(`Hết thời gian chờ (${WAIT_MIN} phút) hoặc phản hồi HAKSEAL1 thiếu replyCode/setupBase64`);
    }
    addMask(sealed.replyCode);
    addMask(sealed.setupBase64);
    const tmpSetup = path.join(process.env.RUNNER_TEMP || os.tmpdir(), `haksetup-${session}.haksetup`);
    fs.writeFileSync(tmpSetup, Buffer.from(sealed.setupBase64, 'base64'), { mode: 0o600 });
    try {
      try {
        const win = ownerWin;
        const reqNow = await win.locator('#request').inputValue().catch(() => '');
        assert.equal(reqNow, req112, '1.12.0 đã đổi/đóng phiên yêu cầu HAK4 trong lúc chờ — cần phiên mới');
        await win.locator('#response').fill(sealed.replyCode);
        await win.locator('#check').click();
        await app.evaluate(({ dialog }, target) => {
          dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [target] });
        }, tmpSetup);
        await win.locator('#import').click();
        const main = await (async () => { for (let i = 0; i < 60; i++) { const w = app.windows().find((x) => /renderer[\\/]+index\.html/.test(x.url()) || /company-picker/.test(x.url())); if (w) return w; await new Promise((r) => setTimeout(r, 500)); } return null; })();
        assert.ok(main, 'Sau khi nạp .haksetup phải mở cửa sổ chính hoặc chọn đơn vị');
      } finally {
        await app.close();
        killDgvc();
      }
      record('Kích hoạt production thật 1.12.0 bằng phản hồi niêm phong chủ sở hữu', true);
    } finally {
      fs.rmSync(tmpSetup, { force: true });
    }
  }

  let preUpgradeSnap = null;
  if (MODE === 'owner') {
    preUpgradeSnap = await seedData(isoHome);
  }

  // Bước 2: Nâng cấp 1.12.0 → 1.13.0 candidate & kiểm repair / rollback
  exe = runInstaller(CAND_EXE, installDir, { extraArgs: ['/MODE=update'] });
  verifyInstalledAsar(installDir, buildInfo?.version || '1.13.0', officialKeyX, true);
  app = await launchIsolated(exe, isoHome);
  try {
    const win = await app.firstWindow();
    if (MODE === 'owner') {
      const okWin = await waitFor(() => app.windows().some((w) => /renderer[\\/]+index\.html|company-picker/.test(w.url())), 30000);
      const urls = app.windows().map((w) => w.url()).join(' | ');
      const actWin = app.windows().find((w) => /activation/i.test(w.url()));
      let diag = '';
      if (actWin) {
        const reason = await actWin.locator('#reason').innerText().catch(() => '');
        let logTail = '';
        try { logTail = fs.readFileSync(path.join(isoHome, 'userData', 'dgvc-main.log'), 'utf8').split(/\r?\n/).filter((l) => /licen|company|bind|choose|install-admin|clock/i.test(l)).slice(-12).join(' ¦ ').slice(0, 1500); } catch { /* chưa có nhật ký */ }
        diag = ` | lý do: ${String(reason).slice(0, 400)} | nhật ký: ${logTail}`;
      }
      record('Sau nâng cấp 1.12.0 → 1.13.0 giữ nguyên kích hoạt (mở cửa sổ chính/chọn đơn vị, không hỏi lại HAK4)', okWin && !actWin, urls + diag);
      const clkFile = path.join(isoHome, 'LocalAppData', 'HAK', 'DGVC', 'clock.hakclk');
      const msFile = path.join(isoHome, 'userData', 'machine-state.json');
      const anchored = await waitFor(() => fs.existsSync(clkFile) && fs.existsSync(msFile) && /licenseClockMaxSec/.test(fs.readFileSync(msFile, 'utf8')), 30000);
      record('1.13.0 ghi clock.hakclk và neo machine-state (licenseClockMaxSec)', anchored, `clk=${fs.existsSync(clkFile)} ms=${fs.existsSync(msFile)}`);
    } else {
      await win.locator('#request').waitFor({ timeout: 30000 });
      const req113 = await win.locator('#request').inputValue();
      assert.ok(req113.startsWith('HAK4.'), '1.13.0 phải xuất mã yêu cầu HAK4.');
      assert.equal(await win.evaluate(() => typeof window.dgvc), 'undefined');
      record('Nâng cấp cô lập 1.12.0 → 1.13.0 candidate & xác minh ASAR/khóa chính thức', true, `candSha=${candSha}`);
    }
  } finally {
    await app.close();
    killDgvc();
  }

  if (MODE === 'owner' && preUpgradeSnap) {
    const ms = verifyData(isoHome, preUpgradeSnap);
    assert.ok(Number.isSafeInteger(ms.licenseClockMaxSec), 'machine-state phải có licenseClockMaxSec');
    record('Đối chiếu databaseId, USERS, dấu vân tay theo bảng (AUDIT_LOG chỉ tăng) sau nâng cấp 1.12.0 → 1.13.0', true);
  }

  // Repair 1.13.0 → 1.13.0
  runInstaller(CAND_EXE, installDir, { extraArgs: ['/MODE=update'] });
  verifyInstalledAsar(installDir, buildInfo?.version || '1.13.0', officialKeyX, true);
  record('Repair cài đè 1.13.0 → 1.13.0 sạch', true);

  // Rollback 1.13.0 → 1.12.0 và tái nâng cấp
  runInstaller(STABLE_EXE, installDir);
  verifyInstalledAsar(installDir, '1.12.0', officialKeyX, false);
  runInstaller(CAND_EXE, installDir, { extraArgs: ['/MODE=update'] });
  verifyInstalledAsar(installDir, buildInfo?.version || '1.13.0', officialKeyX, true);
  record('Rollback về 1.12.0 và tái nâng cấp 1.13.0 sạch', true);

  COMPLETE = true;
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ mode: MODE, complete: COMPLETE, results: RESULTS }, null, 2));
  fs.writeFileSync(path.join(OUT, 'preflight.txt'),
    `MODE=${MODE}\nCANDIDATE=${path.basename(CAND_EXE)}\nCANDIDATE_SHA256=${candSha}\nCANDIDATE_BYTES=${candSize}\nBASELINE_SHA256=${stableSha}\nRESULTS=${RESULTS.length}/${RESULTS.length} PASS\n`);
})().catch((err) => {
  console.error(err);
  try {
    RESULTS.push({ name: `LỖI HARNESS: ${String(err && err.message || err).slice(0, 200)}`, pass: false, detail: '', at: new Date().toISOString() });
    fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ mode: MODE, complete: false, results: RESULTS }, null, 2));
  } catch { /* bỏ qua */ }
  killDgvc();
  process.exit(1);
});
