'use strict';
/** Sổ công ty trên máy: mỗi công ty (MST) một thư mục dữ liệu; chọn công ty lúc mở; tạo dữ liệu mới theo giấy phép với thư mục gợi ý riêng. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { parseCompany } = require('../main/licensing/company');
const { AppContext } = require('../main/app/AppContext');
const { storageKinds } = require('../main/repo/createStore');
const L = require('./licensing-lib');

const C = (u) => parseCompany(L.COMPANIES[u]);

for (const kind of storageKinds()) {
  test(`hai công ty trên một máy: sổ công ty nhớ thư mục, chọn / tách / tạo mới không đè nhau (${kind})`, async (t) => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-reg-'));
    let current = C('DH');
    const ctx = new AppContext({ configFile: path.join(home, 'cfg', 'dgvc-config.json'), defaultStorage: kind, documentsDir: path.join(home, 'docs'), licenseCompany: () => current });
    t.after(() => { ctx.close(); fs.rmSync(home, { recursive: true, force: true }); });

    // công ty 1: thư mục gợi ý = DGVC_DATA; sau khi tạo, sổ công ty ghi đường dẫn
    const f1 = ctx.status().defaultDataFolder; assert.equal(f1, path.join(home, 'docs', 'DGVC_DATA'));
    await ctx.init({ dataFolder: f1, unitCode: 'DH' });
    let list = ctx.companies();
    assert.deepEqual(list.map((c) => [c.mst, c.dataFolder, c.exists]), [['4000858740', f1, true]]);

    // giấy phép công ty 2 (cạnh tranh thư mục mặc định): tách dữ liệu 1 (không xóa) → thư mục gợi ý đổi sang DGVC_DATA_<MST>
    current = C('HAKQN');
    ctx.detachData();
    assert.equal(ctx.status().initialized, false);
    assert.equal(fs.existsSync(path.join(f1, kind === 'sqlite' ? 'dgvc.sqlite' : 'manifest.json')), true, 'dữ liệu công ty 1 còn nguyên');
    const f2 = ctx.status().defaultDataFolder; assert.equal(f2, `${f1}_4000956057`);
    assert.equal(ctx.status().licenseCompany.taxCode, '4000956057');
    await assert.rejects(ctx.init({ dataFolder: f2, unitCode: 'DH' }), (e) => e.code === 'LICENSE_COMPANY_MISMATCH', 'tạo mới chỉ cho công ty của giấy phép');
    await assert.rejects(ctx.init({ dataFolder: f1, unitCode: 'HAKQN' }), (e) => /không trống|đã có dữ liệu/.test(e.message), 'không đè lên dữ liệu công ty khác');
    await ctx.init({ dataFolder: f2, unitCode: 'HAKQN' });
    assert.equal(ctx.store.unitCode, 'HAKQN');
    list = ctx.companies();
    assert.deepEqual(list.map((c) => c.mst).sort(), ['4000858740', '4000956057']);

    // chọn lại công ty 1: cấu hình trỏ đúng thư mục, mở được, đúng đơn vị
    current = C('DH');
    const picked = ctx.selectCompany('4000858740'); assert.equal(picked.dataFolder, f1);
    ctx.open(); assert.equal(ctx.store.unitCode, 'DH'); assert.equal((await ctx.bindCompany()).state, 'ok');
    assert.equal(ctx.readConfig().dataFolder, f1);

    // thư mục dữ liệu bị mất → báo rõ; công ty chưa có → báo
    ctx.close(); fs.renameSync(f2, `${f2}_moved`);
    assert.equal(ctx.companies().find((c) => c.mst === '4000956057').exists, false);
    assert.throws(() => ctx.selectCompany('4000956057'), (e) => e.code === 'NOT_FOUND' && /Không thấy dữ liệu/.test(e.message));
    assert.throws(() => ctx.selectCompany('0000000000'), (e) => e.code === 'NOT_FOUND');
  });

  test(`bản cài cũ chỉ có licenseBinding: sổ công ty dựng lại từ đó (${kind})`, async (t) => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-reg-'));
    const ctx = new AppContext({ configFile: path.join(home, 'cfg', 'dgvc-config.json'), defaultStorage: kind, documentsDir: path.join(home, 'docs'), licenseCompany: () => C('DH') });
    t.after(() => { ctx.close(); fs.rmSync(home, { recursive: true, force: true }); });
    await ctx.init({ dataFolder: path.join(home, 'old'), unitCode: 'DH' });
    const cfg = ctx.readConfig(); delete cfg.companies; ctx.writeConfig(cfg);
    assert.deepEqual(ctx.companies().map((c) => [c.mst, c.name, c.exists]), [['4000858740', L.COMPANIES.DH.TenCty, true]]);
  });
}

test('xuất / nhập sổ công ty để chuyển máy: không mang giấy phép, gộp không đè, tìm lại thư mục kiểm đúng đơn vị', async (t) => {
  const mk = (name, lic) => { const home = fs.mkdtempSync(path.join(os.tmpdir(), `dgvc-${name}-`)); const ctx = new AppContext({ configFile: path.join(home, 'cfg', 'dgvc-config.json'), documentsDir: path.join(home, 'docs'), licenseCompany: () => lic }); t.after(() => { ctx.close(); fs.rmSync(home, { recursive: true, force: true }); }); return { home, ctx }; };
  const a = mk('a', C('DH')); await a.ctx.init({ dataFolder: path.join(a.home, 'dataDH'), unitCode: 'DH' });
  const doc = JSON.parse(JSON.stringify(a.ctx.exportCompanies()));
  assert.equal(doc.format, 'dgvc-companies-v1'); assert.ok(!JSON.stringify(doc).match(/session|secret|authorization|license/i), 'không có giấy phép / khóa');
  doc.companies[0].dataFolder = path.join(os.tmpdir(), 'may-cu-khong-ton-tai', 'DGVC_DATA');   // đường dẫn của máy cũ
  const b = mk('b', C('HAKQN')); await b.ctx.init({ dataFolder: path.join(b.home, 'dataQN'), unitCode: 'HAKQN' });
  const r = b.ctx.importCompanies(doc); assert.deepEqual(r, { added: ['4000858740'], kept: [] });
  assert.deepEqual(b.ctx.importCompanies(doc), { added: [], kept: ['4000858740'] }, 'nhập lần 2 không đổi');
  const dh = b.ctx.companies().find((c) => c.mst === '4000858740'); assert.equal(dh.exists, false, 'thư mục máy cũ chưa có trên máy mới');
  assert.throws(() => b.ctx.importCompanies({ format: 'x' }), /không phải file/i);
  assert.throws(() => b.ctx.importCompanies({ format: 'dgvc-companies-v1', companies: [{ mst: '12', name: 'a', dataFolder: 'x' }] }), (e) => e.code === 'VALIDATION_FAILED');
  // trỏ lại: sai đơn vị bị từ chối, đúng thì nhận
  assert.throws(() => b.ctx.relinkCompany('4000858740', path.join(b.home, 'dataQN')), /đơn vị HAKQN.*DH/);
  assert.throws(() => b.ctx.relinkCompany('4000858740', path.join(b.home, 'khong-co')), (e) => e.code === 'NOT_FOUND');
  const previous = fs.readFileSync(b.ctx.configFile);
  await a.ctx.store.transaction((tx) => tx.update('DON_VI', 'DH', { tax_code: '0401447476' }));
  assert.throws(() => b.ctx.relinkCompany('4000858740', path.join(a.home, 'dataDH')), { code: 'LICENSE_COMPANY_MISMATCH' });
  assert.deepEqual(fs.readFileSync(b.ctx.configFile), previous, 'MST khác không làm đổi cấu hình');
  await a.ctx.store.transaction((tx) => tx.update('DON_VI', 'DH', { tax_code: '4000858740' }));
  const moved = b.ctx.relinkCompany('4000858740', path.join(a.home, 'dataDH')); assert.equal(moved.exists, true);
});

test('sổ công ty đọc được cấu hình cũ, ghi phiên bản và từ chối ghi đè cấu hình hỏng', async (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-reg-validation-'));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const file = path.join(home, 'dgvc-config.json');
  const target = path.join(home, 'data');
  const ctx = new AppContext({ configFile: file, defaultStorage: 'json' });
  assert.deepEqual(ctx.readConfig(), {});
  fs.writeFileSync(file, JSON.stringify({ dataFolder: target }));
  ctx.writeConfig(ctx.readConfig());
  assert.deepEqual(ctx.readConfig(), { dataFolder: target, companyRegistryVersion: 1 });
  assert.equal(fs.existsSync(`${file}.tmp`), false);
  for (const invalid of ['{', '[]', '{"companyRegistryVersion":2}', '{"companies":{"123":null}}']) {
    fs.writeFileSync(file, invalid);
    assert.throws(() => ctx.companies(), { code: 'VALIDATION_FAILED' });
    assert.throws(() => ctx.writeConfig({}), { code: 'VALIDATION_FAILED' });
    await assert.rejects(ctx.init({ dataFolder: target, unitCode: 'DH' }), { code: 'VALIDATION_FAILED' });
    assert.equal(fs.readFileSync(file, 'utf8'), invalid);
    assert.equal(fs.existsSync(target), false);
  }
});

test('nhập sổ công ty chỉ chấp nhận đúng dạng MST và bảo toàn số 0 đầu', (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-reg-mst-'));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const ctx = new AppContext({ configFile: path.join(home, 'dgvc-config.json') });
  const document = (...companies) => ({ format: 'dgvc-companies-v1', companies });
  const row = (mst) => ({ mst, name: 'Công ty kiểm thử', dataFolder: path.join(home, 'data') });
  const valid = row('0401447476-001');
  for (const invalid of ['0401447476/001', 'A0401447476-001', '0401 447476-001', 401447476001]) {
    assert.throws(() => ctx.importCompanies(document(valid, row(invalid))), { code: 'VALIDATION_FAILED' });
    assert.deepEqual(ctx.companies(), []);
  }
  assert.deepEqual(ctx.importCompanies(document(valid)), { added: ['0401447476001'], kept: [] });
  assert.equal(ctx.exportCompanies().companies[0].mst, '0401447476001');
});

for (const kind of storageKinds()) {
  test(`gắn kho khác MST hoặc khác schema bị từ chối trước khi mở Store (${kind})`, async (t) => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-reg-preopen-'));
    t.after(() => fs.rmSync(home, { recursive: true, force: true }));
    const source = new AppContext({ configFile: path.join(home, 'source.json'), defaultStorage: kind, licenseCompany: () => C('DH') });
    const folder = path.join(home, 'source-data');
    await source.init({ dataFolder: folder, unitCode: 'DH' });
    source.close();
    const target = new AppContext({ configFile: path.join(home, 'target.json'), defaultStorage: kind, licenseCompany: () => C('HAKQN') });
    let opened = false;
    target.open = () => { opened = true; };
    await assert.rejects(target.init({ mode: 'ATTACH', dataFolder: folder }), { code: 'LICENSE_COMPANY_MISMATCH' });
    assert.equal(opened, false);
    assert.equal(fs.existsSync(target.configFile), false);
    assert.equal(fs.existsSync(path.join(folder, '.lock')), false);

    if (kind === 'sqlite') {
      const { DatabaseSync } = require('node:sqlite');
      const db = new DatabaseSync(path.join(folder, 'dgvc.sqlite'));
      try { db.exec('PRAGMA user_version=9999'); } finally { db.close(); }
    } else {
      const file = path.join(folder, 'manifest.json');
      fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, 'utf8')), schemaVersion: 9999 }));
    }
    await assert.rejects(target.init({ mode: 'ATTACH', dataFolder: folder }), { code: 'INTEGRITY_ERROR' });
    assert.equal(opened, false);
  });
}

test('sổ công ty cập nhật loại kho sau nâng cấp JSON→SQLite và quay lại, selectCompany không mở kho JSON cũ đã đóng băng', async (t) => {
  if (!storageKinds().includes('sqlite')) return t.skip('Không có SQLite');
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-reg-up-'));
  const ADMIN = { username: 'admin', role: 'ADMIN' };
  const ctx = new AppContext({ configFile: path.join(home, 'cfg', 'dgvc-config.json'), defaultStorage: 'json', documentsDir: path.join(home, 'docs'), licenseCompany: () => C('DH') });
  t.after(() => { ctx.close(); fs.rmSync(home, { recursive: true, force: true }); });
  const f1 = ctx.status().defaultDataFolder;
  await ctx.init({ dataFolder: f1, unitCode: 'DH' });
  assert.equal(ctx.store.storageKind, 'json');
  const mst = C('DH').mstKey;
  await ctx.migrateStorage({ user: ADMIN });
  assert.equal(ctx.store.storageKind, 'sqlite');
  assert.equal(ctx.readConfig().companies[mst].storage, 'sqlite', 'sổ công ty phải ghi sqlite');
  const ver = ctx.store.dataVersion;
  ctx.close();
  ctx.selectCompany(mst);
  ctx.open(); await ctx.migrated;
  assert.equal(ctx.store.storageKind, 'sqlite', 'chọn lại công ty phải mở SQLite, không mở kho JSON cũ');
  assert.equal(ctx.store.dataVersion, ver);
  await ctx.revertStorage({ user: ADMIN });
  assert.equal(ctx.readConfig().companies[mst].storage, 'json');
});

test('trạng thái nâng cấp kho theo từng công ty: A thất bại không làm B bị bỏ qua hay dùng trạng thái của A', async (t) => {
  if (!storageKinds().includes('sqlite')) return t.skip('Không có SQLite');
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-reg-su-'));
  let current = C('DH');
  const ctx = new AppContext({ configFile: path.join(home, 'cfg', 'dgvc-config.json'), defaultStorage: 'json', documentsDir: path.join(home, 'docs'), licenseCompany: () => current });
  t.after(() => { ctx.close(); fs.rmSync(home, { recursive: true, force: true }); });
  const mstA = C('DH').mstKey; const mstB = C('HAKQN').mstKey;
  await ctx.init({ dataFolder: ctx.status().defaultDataFolder, unitCode: 'DH' });
  current = C('HAKQN'); ctx.detachData();
  await ctx.init({ dataFolder: ctx.status().defaultDataFolder, unitCode: 'HAKQN' });
  assert.equal(ctx.storageKind(), 'json');
  // A: nâng cấp thất bại
  ctx.close(); current = C('DH'); ctx.selectCompany(mstA); ctx.open();
  const realMigrate = ctx.migrateStorage.bind(ctx); let calls = 0;
  ctx.migrateStorage = async (o) => { calls += 1; throw new Error('lỗi giả lập A'); };
  assert.equal((await ctx.autoUpgradeStorage()).state, 'failed');
  assert.equal(ctx.readConfig().companies[mstA].storageUpgrade.state, 'failed');
  assert.equal((await ctx.autoUpgradeStorage()).state, 'skip', 'A không thử lại ở cùng phiên bản');
  assert.equal(ctx.readConfig().storageUpgrade, undefined, 'không còn cờ toàn cục');
  // B: vẫn được nâng cấp, không bị cờ thất bại của A chặn
  ctx.close(); current = C('HAKQN'); ctx.selectCompany(mstB); ctx.open();
  assert.equal(ctx.readConfig().companies[mstB].storageUpgrade, undefined, 'B chưa có trạng thái nào');
  ctx.migrateStorage = realMigrate;
  const rb = await ctx.autoUpgradeStorage();
  assert.equal(rb.state, 'done', 'B phải được nâng cấp dù A đã thất bại');
  assert.equal(ctx.storageKind(), 'sqlite');
  assert.equal(ctx.readConfig().companies[mstB].storageUpgrade.state, 'done');
  assert.equal(ctx.readConfig().companies[mstA].storageUpgrade.state, 'failed', 'trạng thái của A không bị B ghi đè');
  // quay lại A: vẫn nhớ đã thất bại, vẫn JSON
  ctx.close(); current = C('DH'); ctx.selectCompany(mstA); ctx.open();
  assert.equal(ctx.storageKind(), 'json');
  assert.equal((await ctx.autoUpgradeStorage()).state, 'skip');
  assert.equal(calls, 1);
});

test('cờ nâng cấp kho toàn cục cũ (trước 1.13.0) của công ty có MST không chặn nâng cấp', async (t) => {
  if (!storageKinds().includes('sqlite')) return t.skip('Không có SQLite');
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-reg-su2-'));
  const ctx = new AppContext({ configFile: path.join(home, 'cfg', 'dgvc-config.json'), defaultStorage: 'json', documentsDir: path.join(home, 'docs'), licenseCompany: () => C('DH') });
  t.after(() => { ctx.close(); fs.rmSync(home, { recursive: true, force: true }); });
  await ctx.init({ dataFolder: ctx.status().defaultDataFolder, unitCode: 'DH' });
  ctx.writeConfig({ ...ctx.readConfig(), storageUpgrade: { state: 'failed', version: require('../package.json').version, at: 'x' } });
  assert.equal((await ctx.autoUpgradeStorage()).state, 'done');
});
