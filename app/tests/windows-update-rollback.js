'use strict';

const assert = require('node:assert/strict');
const { execFileSync, spawn } = require('node:child_process');
const crypto = require('node:crypto');
const { once } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const { Readable } = require('node:stream');
const { setTimeout: delay } = require('node:timers/promises');
const { _electron: electron } = require('playwright-core');
const { checkForUpdate, downloadUpdate } = require('../main/update/updater');
const { buildWindowsUpdateLaunch, powershellPath } = require('../main/electron/selfUpdate');
const { newStore } = require('../main/repo/createStore');
const { install, KETOAN, rid } = require('./install');

const digest = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

function powershell(script, env = {}) {
  const encoded = Buffer.from("$ProgressPreference = 'SilentlyContinue'\n" + script, 'utf16le').toString('base64');
  return execFileSync(powershellPath(), ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded],
    { encoding: 'utf8', windowsHide: true, timeout: 30000, env: { ...process.env, ...env } }).trim();
}

async function until(condition, message, timeout = 30000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (condition()) return;
    await delay(400);
  }
  throw new Error(message);
}

async function run() {
  assert.equal(process.platform, 'win32', 'Bài này chỉ chạy trên Windows');
  assert.ok(process.env.RUNNER_TEMP && process.env.GITHUB_ACTIONS === 'true', 'Cần GitHub-hosted runner cô lập');
  assert.equal(powershell("if (Test-Path 'HKCU:\\Software\\DGVC') { 'present' }"), '',
    'Runner đang có DGVC đã đăng ký. Không thử trên bản cài đang dùng.');

  const candidate = path.resolve(process.argv[2]);
  const previous = path.resolve(process.argv[3]);
  const previousVersion = process.argv[4];
  assert.match(previousVersion, /^\d+\.\d+\.\d+$/);
  assert.equal(path.basename(previous), `DGVC-Setup-${previousVersion}.exe`);
  const version = require('../package.json').version;
  const setupName = `DGVC-Setup-${version}.exe`;
  assert.equal(path.basename(candidate), setupName);
  const temp = fs.mkdtempSync(path.join(process.env.RUNNER_TEMP, 'DGVC update-'));
  const installDir = path.join(temp, 'Chương trình');
  const executable = path.join(installDir, 'DGVC.exe');
  const asar = path.join(installDir, 'resources', 'app.asar');
  const env = {
    ...process.env,
    DGVC_USER_DATA: path.join(temp, 'userData'),
    DGVC_DOCUMENTS: path.join(temp, 'Documents'),
    DGVC_NO_UPDATE_CHECK: '1',
  };

  delete env.DGVC_LICENSE_TEST_KEY;
  delete env.DGVC_QA_ISSUER_PRIVATE;
  delete env.DGVC_LICENSE_DIR;

  const localPids = () => powershell(
    "Get-Process | Where-Object { $_.ProcessName -eq 'DGVC' -and $_.Path -eq $env:DGVC_CHECK_EXE } | ForEach-Object { $_.Id }\nexit 0",
    { DGVC_CHECK_EXE: executable }).split(/\s+/).filter(Boolean).map(Number);
  const stopRelaunched = async () => {
    for (const pid of localPids()) {
      try { process.kill(pid); } catch (err) { if (err.code !== 'ESRCH') throw err; }
    }
    await until(() => localPids().length === 0, 'DGVC chưa đóng hoàn toàn');
  };
  // NSIS yêu cầu /D đứng cuối và không được bọc trong dấu ngoặc kép.
  const installVersion = (setup) => execFileSync(setup, ['/S', '/MODE=update', `/D=${installDir}`],
    { windowsVerbatimArguments: true, windowsHide: true, timeout: 90000, env });
  const launchTrackedUpdate = (setup, parentPid) => {
    const launch = buildWindowsUpdateLaunch(setup, { parentPid, env });
    const child = spawn(launch.command, launch.args, { ...launch.options, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.pipe(process.stdout, { end: false });
    child.stderr.pipe(process.stderr, { end: false });
    return child;
  };

  let app;
  let hold;
  let dataRoot;
  let failure;
  try {
    installVersion(previous);
    const { extractFile, uncache } = await import('@electron/asar');
    const currentVersion = () => {
      uncache(asar);
      return JSON.parse(extractFile(asar, 'package.json').toString('utf8')).version;
    };
    assert.equal(currentVersion(), previousVersion);
    const previousAsar = digest(asar);

    const { store, dir, periods, contractId } = await install('DH', { kind: 'sqlite' });
    dataRoot = dir;
    let periodId;
    try {
      const result = await periods.calculate({ contractId, dateFrom: '2026-09-18', dateTo: '2026-09-23', routeCode: 'VC.007',
        clientRequestId: rid(), user: KETOAN });
      periodId = result.period.period_id;
      await periods.confirm({ periodId, rowVersion: store.get('KY_TINH', periodId).row_version, user: KETOAN });
      await periods.lock({ periodId, user: KETOAN });
    } finally { store.close(); }
    const financialHash = () => {
      const db = newStore(dataRoot, {}, 'sqlite').open();
      try {
        assert.equal(db.get('KY_TINH', periodId).status, 'DA_KHOA');
        const tables = ['PHIEU_CAN', 'GIAO_NHAN_DAU', 'KY_TINH', 'BKVC_LINE', 'TRANSPORT_DETAIL', 'FUEL_DETAIL'];
        return crypto.createHash('sha256').update(JSON.stringify(tables.map((table) => db.all(table)))).digest('hex');
      } finally { db.close(); }
    };
    const fixtureRoot = dataRoot;
    dataRoot = path.join(env.DGVC_DOCUMENTS, 'DGVC_DATA');
    fs.mkdirSync(env.DGVC_DOCUMENTS, { recursive: true });
    fs.cpSync(fixtureRoot, dataRoot, { recursive: true, force: false, errorOnExist: true });
    fs.rmSync(fixtureRoot, { recursive: true, force: true });
    fs.mkdirSync(env.DGVC_USER_DATA, { recursive: true });
    fs.writeFileSync(path.join(env.DGVC_USER_DATA, 'dgvc-config.json'), JSON.stringify({ dataFolder: dataRoot, storage: 'sqlite' }));
    const before = financialHash();

    const base = 'https://github.com/saoluucvhak-pixel/HAK_VC_NB/releases/download/v' + version + '/';
    const releaseJson = {
      tag_name: `v${version}`,
      assets: [
        { name: setupName, size: fs.statSync(candidate).size, browser_download_url: base + setupName },
        { name: setupName + '.sha256', browser_download_url: base + setupName + '.sha256' },
      ],
    };
    // Bộ cài và checksum là tệp thật từ chính run này. Phản hồi HTTP đi qua fixture để khỏi cần công khai tag.
    const result = await checkForUpdate({ currentVersion: currentVersion(), fetchImpl: async () => Response.json(releaseJson) });
    assert.equal(result.available, true);
    const downloadDir = path.join(temp, "Tải & O'Brien 100% ^");
    const sourceHash = digest(candidate);
    const fetchAsset = (hash) => async (url) => url.endsWith('.sha256')
      ? new Response(`${hash}  ${setupName}\r\n`)
      : new Response(Readable.toWeb(fs.createReadStream(candidate)));
    await assert.rejects(downloadUpdate(result.release, downloadDir, { fetchImpl: fetchAsset('0'.repeat(64)) }), /SHA-256.*không khớp/);
    assert.deepEqual(fs.readdirSync(downloadDir), []);
    assert.equal(digest(asar), previousAsar);
    console.log('WINDOWS UPDATE: rejected wrong SHA-256 before install');

    const setup = await downloadUpdate(result.release, downloadDir, { fetchImpl: fetchAsset(sourceHash) });
    assert.equal(digest(setup), sourceHash);
    console.log('WINDOWS UPDATE: downloaded and verified candidate EXE');
    const holder = path.join(temp, 'hold.cjs');
    fs.writeFileSync(holder, "setInterval(() => {}, 1000); process.send('ready');");
    hold = spawn(process.execPath, [holder], { windowsHide: true, stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
    const [ready] = await Promise.race([
      once(hold, 'message'),
      once(hold, 'exit').then(([code]) => { throw new Error(`Tiến trình thử đã thoát với mã ${code}`); }),
    ]);
    assert.equal(ready, 'ready');
    assert.equal(Number(powershell('(Get-Process -Id $env:DGVC_WAIT_PID -ErrorAction Stop).Id', { DGVC_WAIT_PID: String(hold.pid) })), hold.pid);
    const timeoutStarted = performance.now();
    const timeoutUpdate = launchTrackedUpdate(setup, hold.pid);
    timeoutUpdate.ref();
    const [timeoutExit] = await once(timeoutUpdate, 'exit');
    assert.equal(hold.exitCode, null, 'Tiến trình chờ vẫn đang chạy');
    assert.equal(timeoutExit, 75, 'Quá thời gian chờ phải từ chối gọi trình cài');
    assert.ok(performance.now() - timeoutStarted >= 44000, 'PowerShell chưa chờ đủ thời gian');
    assert.equal(digest(asar), previousAsar, 'Hết thời gian chờ không thay chương trình');
    assert.equal(financialHash(), before);
    const holdExit = once(hold, 'exit');
    hold.kill();
    await holdExit;
    hold = undefined;
    console.log('WINDOWS UPDATE: finished real 45-second timeout without installing');

    app = await electron.launch({ executablePath: executable, args: ['--no-sandbox'], env });
    await app.firstWindow({ timeout: 30000 });
    assert.equal(await app.evaluate(({ app }) => app.getVersion()), previousVersion);
    const parentPid = app.process().pid;
    const launcher = path.join(temp, 'launch.cjs');
    const updateModule = require.resolve('../main/electron/selfUpdate');
    fs.writeFileSync(launcher, `require(${JSON.stringify(updateModule)}).startWindowsUpdate(process.argv[2], {
      parentPid: Number(process.argv[3])
    }).catch((error) => { console.error(error); process.exitCode = 1; });`);
    execFileSync(process.execPath, [launcher, setup, String(parentPid)], { env, stdio: 'inherit', windowsHide: true, timeout: 30000 });
    await delay(1200);
    assert.equal(digest(asar), previousAsar, 'Trình cập nhật phải đợi DGVC thoát');
    await app.close();
    app = undefined;
    await until(() => powershell("(Get-ItemProperty -LiteralPath 'HKCU:\\Software\\DGVC' -Name Version).Version") === version,
      'Bộ cài chưa cập nhật phiên bản đã đăng ký', 90000);
    assert.equal(currentVersion(), version);
    await until(() => localPids().length > 0, 'Bộ cài chưa mở lại DGVC');
    await stopRelaunched();
    app = await electron.launch({ executablePath: executable, args: ['--no-sandbox'], env });
    await app.firstWindow({ timeout: 30000 });
    const installed = await app.evaluate(({ app }) => ({ version: app.getVersion(), electron: process.versions.electron }));
    assert.deepEqual(installed, { version, electron: require('../package.json').devDependencies.electron });
    await app.close();
    app = undefined;
    assert.equal(financialHash(), before);
    console.log('WINDOWS AUTO-UPDATE OK: verified EXE, waited for DGVC exit, installed and relaunched');
    console.log(`WINDOWS ELECTRON OK: ${installed.electron}`);

    // Mô phỏng chương trình cài dở trong chính thư mục thử; dữ liệu SQLite nằm ngoài thư mục cài.
    fs.renameSync(asar, path.join(temp, 'incomplete-update.asar'));
    installVersion(previous);
    assert.equal(currentVersion(), previousVersion);
    assert.equal(digest(asar), previousAsar, 'Cài lại bản Stable phục hồi đúng ASAR cũ');
    app = await electron.launch({ executablePath: executable, args: ['--no-sandbox'], env });
    await app.firstWindow({ timeout: 30000 });
    assert.equal(await app.evaluate(({ app }) => app.getVersion()), previousVersion);
    await app.close();
    app = undefined;
    assert.equal(financialHash(), before);
    console.log('WINDOWS MANUAL ROLLBACK OK: recovered executable after simulated incomplete program install, locked-period data unchanged');
  } catch (error) {
    failure = error;
    throw error;
  } finally {
    try {
      if (hold) hold.kill();
      if (app) await app.close();
      await stopRelaunched();
      const uninstaller = path.join(installDir, 'Go-cai-dat.exe');
      if (fs.existsSync(uninstaller)) {
        execFileSync(uninstaller, ['/S', `_?=${installDir}`], { windowsVerbatimArguments: true, windowsHide: true, timeout: 90000 });
      }
      fs.rmSync(temp, { recursive: true, force: true });
      if (dataRoot) fs.rmSync(dataRoot, { recursive: true, force: true });
    } catch (cleanupError) {
      if (!failure) throw cleanupError;
      console.error('WINDOWS UPDATE: cleanup failed:', cleanupError.message);
    }
  }
}

run().catch((error) => { console.error(error); process.exitCode = 1; });
