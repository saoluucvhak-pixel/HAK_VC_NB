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
