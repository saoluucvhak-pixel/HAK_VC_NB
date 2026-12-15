'use strict';
/**
 * Ngày "hôm nay" theo giờ Việt Nam khi máy chạy giờ UTC.
 * Tệp này tự đặt TZ=UTC (mỗi tệp test chạy trong tiến trình riêng) và giả lập đồng hồ ở 00:30 ngày 15/12/2026 giờ Việt Nam
 * = 17:30 ngày 14/12/2026 giờ UTC. Trước khi sửa, các chỗ dùng toISOString().slice(0, 10) hoặc giờ máy ra ngày 14/12.
 */
process.env.TZ = 'UTC';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const ExcelJS = require('exceljs');
const { install, KETOAN, ADMIN, CONTRACT, rid } = require('./install');
const V = require('../main/util/vnDate');
const { ImportTemplates } = require('../main/import/templates');
const { ExchangeService } = require('../main/services/ExchangeService');
const { SubcontractService } = require('../main/services/SubcontractService');
const { ReconcileService } = require('../main/services/ReconcileService');
const { CatalogService } = require('../main/services/CatalogService');
const { MasterDataService } = require('../main/services/MasterDataService');
const { BackupService } = require('../main/services/BackupService');
const { Router } = require('../main/api/router');
const { localToday } = require('../main/services/catalog/shared');

const NOW = Date.parse('2026-12-14T17:30:00Z'); // 00:30 ngày 15/12/2026 giờ Việt Nam
const VN = '2026-12-15'; const VN_DMY = '15/12/2026'; const UTC_DAY = '2026-12-14';
const OUT = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-vn-date-'));
let seq = 0; const outFile = (name) => path.join(OUT, `${++seq}-${name}`);

/** Chạy `fn` với đồng hồ (Date) dừng ở 00:30 giờ Việt Nam; hẹn giờ (setTimeout…) vẫn chạy thật. */
async function atVnHalfPastMidnight(t, fn) {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  try { return await fn(); } finally { t.mock.timers.reset(); }
}

test('Điều kiện thử: máy chạy giờ UTC, 00:30 giờ Việt Nam vẫn là ngày hôm trước theo UTC', async (t) => {
  assert.equal(new Date().getTimezoneOffset(), 0);
  await atVnHalfPastMidnight(t, () => {
    assert.equal(new Date().toISOString().slice(0, 10), UTC_DAY, 'cách lấy ngày cũ ra ngày hôm trước');
    assert.equal(new Date().getDate(), 14, 'giờ máy (UTC) cũng ra ngày hôm trước');
  });
});

test('Tiện ích ngày Việt Nam dùng chung (main/util/vnDate → shared/vnDate)', async (t) => {
  await atVnHalfPastMidnight(t, () => {
    assert.equal(V.TIME_ZONE, 'Asia/Ho_Chi_Minh');
    assert.equal(V.vnToday(), VN);
    assert.equal(V.vnDate(), VN);
    assert.equal(V.vnCompact(), '20261215');
    assert.equal(V.vnStamp(), '20261215-003000');
    assert.equal(V.vnDayStartIso(), '2026-12-14T17:00:00.000Z');
    assert.equal(localToday(), VN, 'catalog/shared localToday');
  });
  // ranh giới: 23:59:59 giờ Việt Nam vẫn là ngày cũ, 00:00:00 sang ngày mới
  assert.equal(V.vnDate(Date.parse('2026-12-14T16:59:59Z')), '2026-12-14');
  assert.equal(V.vnDate(Date.parse('2026-12-14T17:00:00Z')), '2026-12-15');
  assert.equal(V.vnDate(new Date('2026-12-31T17:00:00Z')), '2027-01-01', 'sang năm mới theo giờ Việt Nam');
  assert.throws(() => V.vnDate('không phải ngày'), /không hợp lệ/);
});

test('Giao diện dùng cùng tệp: index.html nạp ../shared/vnDate.js trước app.js; D.today, tên tệp báo cáo thuê VC, lọc "nhập hôm nay"', async (t) => {
  const R = path.join(__dirname, '..', 'renderer');
  const html = fs.readFileSync(path.join(R, 'index.html'), 'utf8');
  assert.ok(html.indexOf('../shared/vnDate.js') > 0 && html.indexOf('../shared/vnDate.js') < html.indexOf('"app.js"'));
  const app = fs.readFileSync(path.join(R, 'app.js'), 'utf8');
  assert.match(app, /D\.today = \(\) => window\.HAKVN\.vnToday\(\)/);
  const rent = fs.readFileSync(path.join(R, 'views', 'rentreport.js'), 'utf8');
  assert.match(rent, /const stamp = D\.today\(\);/);
  assert.doesNotMatch(rent, /toISOString\(\)\.slice\(0, 10\)/);
  assert.match(fs.readFileSync(path.join(R, 'views', 'data.js'), 'utf8'), /importedSince: .*window\.HAKVN\.vnDayStartIso\(\)/);
  // chạy chính tệp giao diện nạp (không qua require) như trình duyệt: gắn window.HAKVN
  const win = {}; win.self = win;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'shared', 'vnDate.js'), 'utf8'), win);
  await atVnHalfPastMidnight(t, () => {
    // Date trong ngữ cảnh vm là bản riêng — truyền mốc giả lập vào để kiểm cùng một phép tính
    assert.equal(win.HAKVN.vnDate(Date.now()), VN);
    assert.equal(win.HAKVN.vnDayStartIso(Date.now()), '2026-12-14T17:00:00.000Z');
  });
});

test('Mẫu bảng kê dầu: lọc xe theo hiệu lực hợp đồng đúng ngày đầu / ngày cuối và dòng "Mẫu tạo ngày" theo giờ Việt Nam', async (t) => {
  const { store } = await install('HAKQN', { withData: false });
  const contractId = CONTRACT.HAKQN;
  const plates = store.all('XE').map((x) => x.plate_no).sort();
  const [startsToday, endsToday, endedYesterday, startsTomorrow] = plates.slice(-4);
  // đưa 4 xe vào hợp đồng với hiệu lực xoay quanh "hôm nay" theo giờ Việt Nam
  await store.transaction((tx) => {
    for (const r of store.find('HOP_DONG_XE', (v) => v.contract_id === contractId && [startsToday, endsToday, endedYesterday, startsTomorrow].includes(v.plate_no))) tx.update('HOP_DONG_XE', r.id, { effective_to: '2020-01-01' });
    tx.insert('HOP_DONG_XE', { id: tx.nextId('HX', 5), contract_id: contractId, plate_no: startsToday, effective_from: VN, effective_to: '' });
    tx.insert('HOP_DONG_XE', { id: tx.nextId('HX', 5), contract_id: contractId, plate_no: endsToday, effective_from: '2026-01-01', effective_to: VN });
    tx.insert('HOP_DONG_XE', { id: tx.nextId('HX', 5), contract_id: contractId, plate_no: endedYesterday, effective_from: '2026-01-01', effective_to: UTC_DAY });
  }, { user: 'setup' });
  const T = new ImportTemplates(store);
  const cat = await atVnHalfPastMidnight(t, () => T._catalog('GIAO_NHAN_DAU', contractId));
  const got = cat.plates.map((x) => x.plate_no);
  assert.ok(got.includes(startsToday), `xe bắt đầu hiệu lực hôm nay (${startsToday}) có trong mẫu`);
  assert.ok(got.includes(endsToday), `xe hết hiệu lực cuối ngày hôm nay (${endsToday}) vẫn có trong mẫu`);
  assert.ok(!got.includes(endedYesterday), `xe hết hiệu lực hôm qua (${endedYesterday}) không còn trong mẫu (trước khi sửa bị thừa)`);
  const f = outFile('Mau_BangKeDau.xlsx');
  await atVnHalfPastMidnight(t, () => T.build({ importType: 'GIAO_NHAN_DAU', contractId, targetPath: f }));
  const wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(f);
  assert.match(String(wb.worksheets[0].getCell('A2').value), new RegExp(`Mẫu tạo ngày ${VN_DMY}$`));
});

test('Báo cáo đối chiếu và báo cáo thuê vận chuyển: "lập ngày" theo giờ Việt Nam; mã lô SCB-yyyymmdd theo giờ Việt Nam', async (t) => {
  const { store } = await install('DH', { withData: false });
  const ex = new ExchangeService(store);
  const sub = new SubcontractService(store, { exchange: ex });
  const rec = new ReconcileService(store, { exchange: ex, subcontract: sub });
  const audit = await atVnHalfPastMidnight(t, () => rec.report({ kind: 'AUDIT', params: {} }));
  assert.match(audit.subtitle, new RegExp(`lập ${VN_DMY} \\)$`));
  const plate = store.all('XE')[0].plate_no;
  const file = outFile('dot.json');
  fs.writeFileSync(file, JSON.stringify({ partnerName: 'ĐỐI TÁC THỬ', batchName: 'Đợt thử giờ UTC', tickets: [{ ticket_no: 'UTC-1', weigh1_date: '2026-12-10', weigh1_time: '08:00:00', plate_no: plate, net_kg: 10000, route_code: 'VC.007' }], fuel: [] }));
  const b = await atVnHalfPastMidnight(t, () => sub.importBatch({ filePath: file, partnerName: 'ĐỐI TÁC THỬ', batchName: 'Đợt thử giờ UTC', rentUnitPrice: 150000, fuelUnitPrice: 20000, deductFuel: true, user: KETOAN }));
  assert.match(b.batchId, /^SCB-20261215-[0-9A-F]{6}$/);
  const sheets = await atVnHalfPastMidnight(t, () => sub.reportSheets({}));
  assert.match(sheets.subtitle, new RegExp(`lập ${VN_DMY} \\)$`));
  // nạp lại cùng tệp: thông báo trùng ghi ngày nạp theo giờ Việt Nam
  await atVnHalfPastMidnight(t, () => assert.rejects(sub.importBatch({ filePath: file, partnerName: 'ĐỐI TÁC THỬ', batchName: 'lần 2', rentUnitPrice: 150000, fuelUnitPrice: 20000, user: KETOAN }), new RegExp(`${b.batchId}, ${VN_DMY}\\)`)));
});

test('Giá đang áp dụng khi không truyền ngày: lấy theo ngày Việt Nam', async (t) => {
  const { store } = await install('HAKQN', { withData: false });
  const cat = new CatalogService(store);
  const base = store.all('PRICE_HISTORY').find((p) => p.status !== 'DRAFT' && !p.effective_to && !(p.price_code || ''));
  assert.ok(base, 'có dòng giá mẫu');
  await store.transaction((tx) => {
    tx.insert('PRICE_HISTORY', { ...base, price_id: 'PH-UTC-NEW', effective_from: VN, effective_to: '', base_price_excl_vat: 777777 });
  }, { user: 'setup' });
  const p = await atVnHalfPastMidnight(t, () => cat._activePrice(base.route_code, base.contract_id || '', ''));
  assert.equal(p.price_id, 'PH-UTC-NEW', 'giá bắt đầu áp dụng hôm nay (giờ Việt Nam) đã có hiệu lực lúc 00:30');
  assert.notEqual(cat._activePrice(base.route_code, base.contract_id || '', UTC_DAY).price_id, 'PH-UTC-NEW', 'ngày hôm trước vẫn là giá cũ');
});

test('Tên tệp xuất mặc định (router subcontract.reportExport và reconcile.export) theo ngày Việt Nam', async (t) => {
  const { store } = await install('DH', { withData: false });
  const seen = [];
  const exportStub = async ({ targetPath }) => { seen.push(path.basename(targetPath)); return { path: targetPath }; };
  const router = new Router({ store, svc: { auth: { check: () => ({ user: KETOAN }) }, backup: { autoDaily: async () => {} },
    subcontract: { exportReport: exportStub }, reconcile: { export: exportStub } } });
  await atVnHalfPastMidnight(t, async () => {
    const a = await router.handle('subcontract.reportExport', { params: {} }, 'test');
    const b = await router.handle('reconcile.export', { kind: 'AUDIT', params: {} }, 'test');
    assert.equal(a.ok, true, JSON.stringify(a.error)); assert.equal(b.ok, true, JSON.stringify(b.error));
  });
  assert.deepEqual(seen, [`BaoCaoThueVanChuyen_${VN}.xlsx`, `DoiChieu_AUDIT_${VN}.xlsx`]);
});

test('Bỏ xe khỏi hợp đồng: ngày hết hiệu lực ghi theo ngày Việt Nam', async (t) => {
  const { store } = await install('HAKQN', { withData: false });
  const contractId = CONTRACT.HAKQN;
  const cur = store.find('HOP_DONG_XE', (v) => v.contract_id === contractId && !v.effective_to && v.effective_from < UTC_DAY);
  assert.ok(cur.length >= 2, 'hợp đồng mẫu có xe đang hiệu lực');
  const keep = cur.slice(1).map((v) => ({ plateNo: v.plate_no, effectiveFrom: v.effective_from, effectiveTo: v.effective_to || '' }));
  const master = new MasterDataService(store);
  await atVnHalfPastMidnight(t, () => master.setContractVehicles({ contractId, vehicles: keep, reason: 'thử giờ UTC', user: ADMIN }));
  assert.equal(store.get('HOP_DONG_XE', cur[0].id).effective_to, VN);
});

test('Sao lưu tự động: "hôm nay" và tên tệp theo giờ Việt Nam', async (t) => {
  const { store } = await install('HAKQN', { withData: false });
  const bs = new BackupService(store, { now: () => new Date(NOW) });
  const made = await bs.autoDaily();
  const daily = made.find((x) => x.kind === 'daily' || /_daily/.test(x.file || x.name || ''));
  assert.ok(daily, JSON.stringify(made));
  assert.match(path.basename(daily.file || daily.path || daily.name), /_20261215-003000-\d{3}_daily_/);
  assert.deepEqual(await bs.autoDaily(), [], 'cùng ngày Việt Nam: không tạo thêm');
  void rid;
});
