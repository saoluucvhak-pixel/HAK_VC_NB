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

fs.mkdirSync(OUT, { recursive: true });
const sha256File = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex').toLowerCase();
const addMask = (s) => { if (s && process.env.GITHUB_ACTIONS) console.log(`::add-mask::${s}`); };

function record(name, pass, detail = '') {
  RESULTS.push({ name, pass: !!pass, detail: String(detail || ''), at: new Date().toISOString() });
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ mode: MODE, results: RESULTS }, null, 2));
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
  try {
    const win = await app.firstWindow();
    await win.locator('#request').waitFor({ timeout: 30000 });
    req112 = await win.locator('#request').inputValue();
    assert.ok(req112.startsWith('HAK4.'), '1.12.0 phải xuất mã yêu cầu HAK4.');
    assert.equal(await win.evaluate(() => typeof window.dgvc), 'undefined');
  } finally {
    await app.close();
    killDgvc();
  }
  record('Baseline 1.12.0 cài cô lập & mở cổng kích hoạt HAK4', true, `requestLen=${req112.length}`);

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
      throw new Error(`Hết thời gian chờ (${WAIT_MIN} phút) hoặc phản hồi HAKSEAL1 thiếu replyCode/setupBase64`);
    }
    addMask(sealed.replyCode);
    addMask(sealed.setupBase64);
    const tmpSetup = path.join(process.env.RUNNER_TEMP || os.tmpdir(), `haksetup-${session}.haksetup`);
    fs.writeFileSync(tmpSetup, Buffer.from(sealed.setupBase64, 'base64'), { mode: 0o600 });
    try {
      app = await launchIsolated(exe, isoHome);
      try {
        const win = await app.firstWindow();
        await win.locator('#request').waitFor({ timeout: 30000 });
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
    const { AppContext } = require('../../main/app/AppContext');
    const cfgPath = path.join(isoHome, 'userData', 'dgvc-config.json');
    const dataPath = path.join(isoHome, 'Documents', 'DGVC_PROD_UPGRADE');
    const ctxPre = new AppContext({ configFile: cfgPath, documentsDir: path.join(isoHome, 'Documents') });
    await ctxPre.init({ mode: 'NEW', dataFolder: dataPath, unitCode: 'DH', loginMode: 'ACCOUNT', account: { username: 'prod.owner', password: 'ProdOwner2026!' } });
    await ctxPre.svc.backup.backup({ kind: 'manual', note: 'pre-113-upgrade', user: { username: 'prod.owner' } });
    preUpgradeSnap = { databaseId: ctxPre.store.databaseId, fingerprint: ctxPre.store.fingerprint(), users: ctxPre.store.all('USERS').length };
    ctxPre.close();
  }

  // Bước 2: Nâng cấp 1.12.0 → 1.13.0 candidate & kiểm repair / rollback
  exe = runInstaller(CAND_EXE, installDir, { extraArgs: ['/MODE=update'] });
  verifyInstalledAsar(installDir, buildInfo?.version || '1.13.0', officialKeyX, true);
  app = await launchIsolated(exe, isoHome);
  try {
    const win = await app.firstWindow();
    if (MODE === 'owner') {
      await win.waitForTimeout(2000);
      const url = win.url();
      record('Sau nâng cấp 1.12.0 → 1.13.0 giữ nguyên kích hoạt (không hỏi lại HAK4)', !/activation/i.test(url), url);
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
    const { AppContext } = require('../../main/app/AppContext');
    const ctxPost = new AppContext({ configFile: path.join(isoHome, 'userData', 'dgvc-config.json'), documentsDir: path.join(isoHome, 'Documents') });
    ctxPost.open();
    const postFp = ctxPost.store.fingerprint();
    const ms = ctxPost.readMachineState();
    const clkExists = fs.existsSync(path.join(isoHome, 'LocalAppData', 'HAK', 'DGVC', 'clock.hakclk'));
    assert.equal(ctxPost.store.databaseId, preUpgradeSnap.databaseId);
    assert.equal(ctxPost.store.all('USERS').length, preUpgradeSnap.users);
    assert.deepEqual(postFp.tables, preUpgradeSnap.fingerprint.tables);
    assert.ok(clkExists && Number.isSafeInteger(ms.licenseClockMaxSec), '1.13.0 phải khởi tạo clock.hakclk & neo machine-state sau nâng cấp từ 1.12.0');
    ctxPost.close();
    record('Đối chiếu dữ liệu, databaseId, USERS, clock & neo machine-state sau nâng cấp 1.12.0 → 1.13.0', true);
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

  fs.writeFileSync(path.join(OUT, 'preflight.txt'),
    `MODE=${MODE}\nCANDIDATE=${path.basename(CAND_EXE)}\nCANDIDATE_SHA256=${candSha}\nCANDIDATE_BYTES=${candSize}\nBASELINE_SHA256=${stableSha}\nRESULTS=${RESULTS.length}/${RESULTS.length} PASS\n`);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
