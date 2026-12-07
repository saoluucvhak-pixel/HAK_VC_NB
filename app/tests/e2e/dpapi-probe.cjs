'use strict';
// Thăm dò môi trường (không phải kiểm thử sản phẩm): safeStorage (DPAPI) của DGVC.exe đã cài có giải mã được dữ liệu ở LẦN MỞ SAU không?
//   node tests/e2e/dpapi-probe.cjs --setup <Setup.exe> --out <dir> --tag pre|post
const fs = require('node:fs'); const path = require('node:path'); const cp = require('node:child_process');
const { _electron: electron } = require('playwright-core');
const arg = (k, d = '') => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const SETUP = path.resolve(arg('--setup')); const OUT = path.resolve(arg('--out')); const TAG = arg('--tag', 'x');
const res = { tag: TAG, variants: {} };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  try { cp.execSync('taskkill /IM "DGVC.exe" /T /F', { stdio: 'ignore' }); } catch { /* không có */ }
  await sleep(2000);
  const inst = path.join(OUT, `probe-app-${TAG}`);
  cp.spawnSync(SETUP, ['/S', '/ACCEPTANCE', `/D=${inst}`], { windowsHide: true, timeout: 240000 });
  const exe = path.join(inst, 'DGVC.exe');
  const variants = {
    'mac-dinh(khong-ghi-de)': () => ({ env: { ...process.env, DGVC_NO_UPDATE_CHECK: '1' }, args: ['--no-sandbox'], ud: null }),
    'DGVC_USER_DATA': (d) => ({ env: { ...process.env, DGVC_NO_UPDATE_CHECK: '1', DGVC_USER_DATA: d }, args: ['--no-sandbox'], ud: d }),
    'DGVC_USER_DATA+LOCALAPPDATA': (d) => ({ env: { ...process.env, DGVC_NO_UPDATE_CHECK: '1', DGVC_USER_DATA: d, LOCALAPPDATA: path.join(d, '..', 'la-' + TAG) }, args: ['--no-sandbox'], ud: d }),
    'user-data-dir': (d) => ({ env: { ...process.env, DGVC_NO_UPDATE_CHECK: '1' }, args: ['--no-sandbox', `--user-data-dir=${d}`], ud: d }),
  };
  for (const [name, mk] of Object.entries(variants)) {
    const d = path.join(OUT, `ud-${TAG}-${name.replace(/\W+/g, '_')}`); fs.mkdirSync(d, { recursive: true });
    const blob = path.join(OUT, `blob-${TAG}-${name.replace(/\W+/g, '_')}.bin`);
    try {
      const o = mk(d);
      let app = await electron.launch({ executablePath: exe, args: o.args, env: o.env });
      await app.firstWindow().catch(() => {});
      const enc = await app.evaluate(({ safeStorage }, f) => { const b = safeStorage.encryptString('probe-ok'); (process.mainModule ? process.mainModule.require('node:fs') : require('node:fs')).writeFileSync(f, b); return `len=${b.length}`; }, blob);
      await app.close().catch(() => {}); await sleep(3000);
      app = await electron.launch({ executablePath: exe, args: o.args, env: o.env });
      await app.firstWindow().catch(() => {});
      const dec = await app.evaluate(({ safeStorage }, f) => { try { const b = (process.mainModule ? process.mainModule.require('node:fs') : require('node:fs')).readFileSync(f); return `OK ${safeStorage.decryptString(b)}`; } catch (e) { return `ERR ${e.message}`.slice(0, 80); } }, blob);
      await app.close().catch(() => {});
      res.variants[name] = { enc, dec };
    } catch (e) { res.variants[name] = { error: String(e.message).slice(0, 200) }; }
  }
  fs.writeFileSync(path.join(OUT, `dpapi-${TAG}.json`), JSON.stringify(res, null, 2)); console.log(JSON.stringify(res));
})().catch((e) => { console.error(e); process.exit(1); });
