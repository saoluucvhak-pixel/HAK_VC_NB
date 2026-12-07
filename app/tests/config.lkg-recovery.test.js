'use strict';
/** Phục hồi cấu hình từ .lkg: chỉ khi người dùng đồng ý, nêu đúng công ty, giữ tệp hỏng, không dùng bản .lkg hỏng, không đổi dữ liệu công ty. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { parseCompany } = require('../main/licensing/company');
const { AppContext } = require('../main/app/AppContext');
const { offerConfigRecovery } = require('../main/electron/configRecovery');
const L = require('./licensing-lib');
const C = (u) => parseCompany(L.COMPANIES[u]);

async function twoCompanies(t) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-lkg-'));
  let current = C('DH');
  const cfgFile = path.join(home, 'cfg', 'dgvc-config.json');
  const ctx = new AppContext({ configFile: cfgFile, defaultStorage: 'json', documentsDir: path.join(home, 'docs'), licenseCompany: () => current });
  t.after(() => { ctx.close(); fs.rmSync(home, { recursive: true, force: true }); });
  await ctx.init({ dataFolder: ctx.status().defaultDataFolder, unitCode: 'DH' });
  current = C('HAKQN'); ctx.detachData();
  await ctx.init({ dataFolder: ctx.status().defaultDataFolder, unitCode: 'HAKQN' });
  ctx.close();
  return { home, cfgFile, ctx, mk: () => new AppContext({ configFile: cfgFile, defaultStorage: 'json', documentsDir: path.join(home, 'docs'), licenseCompany: () => current }) };
}
const dlg = (choice) => { const calls = { box: [], err: [] }; return { calls, showMessageBoxSync: (o) => { calls.box.push(o); return choice; }, showErrorBox: (...a) => { calls.err.push(a); } }; };

test('cấu hình hỏng + .lkg hợp lệ: hộp thoại nêu ĐÚNG hai công ty và thư mục; đồng ý → khôi phục, giữ tệp hỏng, dữ liệu nguyên vẹn', async (t) => {
  const { cfgFile, mk } = await twoCompanies(t);
  const good = fs.readFileSync(cfgFile, 'utf8');
  fs.writeFileSync(cfgFile, '{hỏng');
  const ctx = mk(); const d = dlg(0);
  assert.equal(offerConfigRecovery(ctx, { dialog: d }), 'restored');
  const text = d.calls.box[0].detail;
  for (const u of ['DH', 'HAKQN']) { const c = C(u); assert.ok(text.includes(c.MST), `phải nêu MST ${c.MST}`); }
  assert.match(text, /công ty đang mở/);
  assert.deepEqual(JSON.parse(fs.readFileSync(cfgFile, 'utf8')), JSON.parse(good));
  const kept = fs.readdirSync(path.dirname(cfgFile)).filter((f) => f.startsWith('dgvc-config.json.corrupt-'));
  assert.equal(kept.length, 1); assert.equal(fs.readFileSync(path.join(path.dirname(cfgFile), kept[0]), 'utf8'), '{hỏng');
  assert.equal(ctx.companies().length, 2);
});

test('người dùng từ chối: không ghi gì, tệp hỏng nguyên trạng', async (t) => {
  const { cfgFile, mk } = await twoCompanies(t);
  fs.writeFileSync(cfgFile, '{hỏng');
  assert.equal(offerConfigRecovery(mk(), { dialog: dlg(1) }), 'declined');
  assert.equal(fs.readFileSync(cfgFile, 'utf8'), '{hỏng');
  assert.equal(fs.readdirSync(path.dirname(cfgFile)).filter((f) => f.includes('.corrupt-')).length, 0);
});

test('.lkg cũng hỏng / sai định dạng / không có: không hỏi khôi phục, không ghi, báo lỗi', async (t) => {
  for (const mutate of [(f) => fs.writeFileSync(`${f}.lkg`, 'khong phai json'), (f) => fs.writeFileSync(`${f}.lkg`, JSON.stringify({ companies: { '123': { mst: '999', dataFolder: 'x' } }, dataFolder: 'x' })), (f) => fs.rmSync(`${f}.lkg`)]) {
    const { cfgFile, mk } = await twoCompanies(t);
    mutate(cfgFile); fs.writeFileSync(cfgFile, '{hỏng');
    const d = dlg(0);
    assert.equal(offerConfigRecovery(mk(), { dialog: d }), 'unavailable');
    assert.equal(d.calls.box.length, 0, 'không được đưa lựa chọn khôi phục từ bản không dùng được');
    assert.equal(d.calls.err.length, 1);
    assert.equal(fs.readFileSync(cfgFile, 'utf8'), '{hỏng');
  }
});

test('cấu hình đang tốt: không hỏi gì', async (t) => {
  const { mk } = await twoCompanies(t); const d = dlg(0);
  assert.equal(offerConfigRecovery(mk(), { dialog: d }), 'no-config-problem');
  assert.equal(d.calls.box.length + d.calls.err.length, 0);
});

test('công ty đã gỡ (REMOVED) không hiện trong danh sách khôi phục; thư mục mất được đánh dấu', async (t) => {
  const { cfgFile, mk, home } = await twoCompanies(t);
  const ctx0 = mk(); ctx0.removeCompany(C('DH').mstKey);
  fs.rmSync(path.join(home, 'docs', 'DGVC_DATA_' + C('HAKQN').mstKey), { recursive: true, force: true });
  fs.writeFileSync(cfgFile, '{hỏng');
  const d = dlg(1); offerConfigRecovery(mk(), { dialog: d });
  const text = d.calls.box[0].detail;
  assert.ok(!text.includes(C('DH').MST), 'công ty đã gỡ không được liệt kê');
});
