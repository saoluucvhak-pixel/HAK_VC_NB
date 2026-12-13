'use strict';
/**
 * 1.14.2 — Mục 1 (logic số liệu, giao dịch, công thức) và Mục 2 (quyền sửa mô tả dòng dầu ở kỳ đã chốt).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const { JsonStore } = require('../main/repo/JsonStore');
const { PeriodService } = require('../main/services/PeriodService');
const { TicketService } = require('../main/services/TicketService');
const { RecordService } = require('../main/services/RecordService');
const { ImportService } = require('../main/import/ImportService');
const { CatalogService } = require('../main/services/CatalogService');
const { SubcontractService } = require('../main/services/SubcontractService');
const { VehicleKmService, num, isRealDay } = require('../main/services/VehicleKmService');
const { ReportService } = require('../main/reports/ReportService');
const rentMath = require('../main/services/rentMath');
const { qtySplit } = require('../main/reports/labels');
const TR = require('../main/import/ticketRules');
const { loadDataFolder } = require('./helpers');

const TABLES = ['DON_VI', 'XE', 'TUYEN_VC', 'HOP_DONG', 'PRICE_HISTORY', 'HOP_DONG_XE', 'CONFIG', 'USERS', 'IMPORT_BATCH', 'PHIEU_CAN', 'GIAO_NHAN_DAU'];
const admin = { username: 'admin', role: 'ADMIN' };
const ketoan = { username: 'ketoan', role: 'KE_TOAN' };
async function setup({ fuelExtra } = {}) {
  const seed = loadDataFolder('HAKQN');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-1142-'));
  JsonStore.create(dir, { installCode: 'HAKQN', unitCode: seed.manifest.unitCode, installId: 'INS-1142' });
  const store = new JsonStore(dir).open();
  await store.transaction((tx) => {
    for (const t of TABLES) for (const r of seed.rows[t] || []) tx.insert(t, r);
    if (fuelExtra) tx.insert('GIAO_NHAN_DAU', fuelExtra(seed.rows.GIAO_NHAN_DAU[0]));
  }, { user: 'setup' });
  const imp = new ImportService(store);
  return { dir, store, periods: new PeriodService(store), tickets: new TicketService(store), records: new RecordService(store, { importService: imp }) };
}
const calc = (c, extra = {}) => c.periods.calculate({ contractId: 'HD-HAKQN-QS', dateFrom: '2026-09-18', dateTo: '2026-09-23', routeCode: 'VC.007', clientRequestId: `r-${Math.random()}`, user: admin, ...extra });

// ── 1.1 Mã đơn giá mặc định ──
test('1.1 listPriceCodes chỉ đọc (cả XEM gọi); backfillCodeMethods ghi xong trước khi trả về', async () => {
  const c = await setup();
  const cat = new CatalogService(c.store);
  const n0 = c.store.all('MA_DON_GIA').length; const a0 = c.store.all('AUDIT_LOG').length;
  assert.ok(!c.store.get('MA_DON_GIA', 'PT-CD'), 'kho mẫu chưa có mã mặc định');
  cat.listPriceCodes(); cat.listPriceCodes({ ensureDefaults: true });
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(c.store.all('MA_DON_GIA').length, n0, 'không gieo mã khi đọc');
  assert.equal(c.store.all('AUDIT_LOG').length, a0, 'không ghi nhật ký khi đọc');
  await cat.backfillCodeMethods({ user: { username: 'system' } });
  assert.ok(c.store.get('MA_DON_GIA', 'PT-CD') && c.store.get('MA_DON_GIA', 'PT-TD'), 'có PT-CD / PT-TD ngay sau await');
  c.store.close(); const again = new JsonStore(c.dir).open();
  assert.ok(again.get('MA_DON_GIA', 'PT-CD') && again.get('MA_DON_GIA', 'PT-TD'), 'đã ghi xuống đĩa');
  assert.deepEqual(await new CatalogService(again).ensureDefaultMethods(), [], 'gọi lại không gieo trùng'); again.close();
});

// ── 1.2 Đơn giá khi lưu đợt đối tác ──
test('1.2 subcontract.importBatch: đơn giá chữ lạ / âm / quá lớn bị chặn, không thành 0', async () => {
  const c = await setup();
  const sc = new SubcontractService(c.store);
  for (const [rent, fuel, field] of [['abc', 0, 'rentUnitPrice'], [-1, 0, 'rentUnitPrice'], [2e9, 0, 'rentUnitPrice'], [0, 'x1', 'fuelUnitPrice'], [0, '-5', 'fuelUnitPrice'], [0, '1.500.000.000', 'fuelUnitPrice']]) {
    await assert.rejects(() => sc.importBatch({ rentUnitPrice: rent, fuelUnitPrice: fuel, jsonContent: '{}', user: admin }),
      (e) => e.code === 'VALIDATION_FAILED' && e.details && e.details.field === field, `${rent} / ${fuel}`);
  }
});

// ── 1.3 Số đồng hồ km, ngày chốt ──
test('1.3 VehicleKm: số kiểu Việt và ngày lịch thật', async () => {
  assert.equal(num('125.430'), 125430); assert.equal(num('125,5'), 125.5); assert.equal(num('1.234,5'), 1234.5);
  assert.ok(Number.isNaN(num('12a'))); assert.equal(num(''), null); assert.equal(num(88), 88);
  assert.ok(!isRealDay('2026-02-30')); assert.ok(!isRealDay('2026-13-01')); assert.ok(isRealDay('2028-02-29'));
  const c = await setup(); const km = new VehicleKmService(c.store);
  const plate = c.store.all('XE')[0].plate_no;
  await assert.rejects(() => km.save({ plateNo: plate, rows: [{ date: '2026-02-30', odometer: '100' }], user: admin }), (e) => e.code === 'VALIDATION_FAILED');
  await assert.rejects(() => km.save({ plateNo: plate, rows: [{ date: '2026-03-01', odometer: '12abc' }], user: admin }), (e) => e.code === 'VALIDATION_FAILED');
  await km.save({ plateNo: plate, rows: [{ date: '2026-03-01', odometer: '125.430', readAt: 'DAU_NGAY' }], user: admin });
  assert.equal(km.list({ plateNo: plate }).items[0].odometer, 125430);
});

// ── 1.4 Sửa phiếu cân: chạy lại luật cảnh báo ──
test('1.4 tickets.update: sửa cột cốt lõi → tính lại cảnh báo; cảnh báo đổi → bỏ "đã xem"', async () => {
  const c = await setup();
  const t = c.store.find('PHIEU_CAN', (x) => !x.is_deleted && typeof x.weight1_kg === 'number' && typeof x.weight2_kg === 'number' && !x.validation_flags)[0];
  assert.ok(t, 'có phiếu sạch cảnh báo');
  const rv = () => c.store.get('PHIEU_CAN', t.ticket_id).row_version;
  const diff = Math.abs(t.weight2_kg - t.weight1_kg);
  let r = await c.tickets.update({ ticketId: t.ticket_id, rowVersion: rv(), changes: { net_kg: diff + 5000 }, user: admin });
  assert.match(r.record.validation_flags, /W_KG_MISMATCH/);
  await c.records.ackTicketFlags({ ticketIds: [t.ticket_id], note: 'đã xem', user: admin });
  assert.equal(c.store.get('PHIEU_CAN', t.ticket_id).flags_ack, true);
  // sửa mô tả: cảnh báo và "đã xem" giữ nguyên
  r = await c.tickets.update({ ticketId: t.ticket_id, rowVersion: rv(), changes: { customer: 'Khách thử' }, user: admin });
  assert.equal(r.record.flags_ack, true);
  // sửa KL về đúng: hết W_KG_MISMATCH, "đã xem" cũ bị bỏ
  r = await c.tickets.update({ ticketId: t.ticket_id, rowVersion: rv(), changes: { net_kg: diff }, user: admin });
  assert.doesNotMatch(r.record.validation_flags, /W_KG_MISMATCH/);
  assert.equal(r.record.flags_ack, false); assert.equal(r.record.flags_ack_note, '');
  // cùng nguồn luật với nhập Excel
  assert.deepEqual(TR.kgRange({ net_kg: 500 }, 100000).map((i) => i.code), ['W_KG_IMPLAUSIBLE']);
  assert.equal(TR.recomputeTicketFlags({ net_kg: 30000, weight1_kg: 10000, weight2_kg: 40000, weigh1_date: '2026-09-18', weigh2_date: '2026-09-19' }, 'W_POSSIBLE_DUPLICATE;W_KG_MISMATCH', { kgTol: 0, reviewKg: 100000 }), 'W_POSSIBLE_DUPLICATE;W_OVERNIGHT');
});

test('1.4 tickets.update: chỉ đánh dấu "cần tính lại" kỳ còn NHÁP', async () => {
  const c = await setup();
  const calc1 = await calc(c); const pid = calc1.period.period_id;
  const td = c.store.find('TRANSPORT_DETAIL', (d) => d.period_id === pid && d.is_current)[0];
  const t = c.store.get('PHIEU_CAN', td.ticket_id);
  const r = await c.tickets.update({ ticketId: t.ticket_id, rowVersion: t.row_version, changes: { net_kg: t.net_kg + 10 }, user: admin });
  assert.deepEqual(r.affectedPeriods, [pid]); assert.equal(c.store.get('KY_TINH', pid).needs_recalc, true);
});

// ── 1.5 Sửa dòng dầu ──
test('1.5 fuel.update: sửa thành bản trùng nội dung với dòng khác → DUPLICATE; cảnh báo đổi → bỏ "đã xem"', async () => {
  const c = await setup();
  const rows = c.store.find('GIAO_NHAN_DAU', (x) => !x.is_deleted && x.contract_id === 'HD-HAKQN-QS');
  const [a, b] = rows;
  const same = { receive_date: a.receive_date, route_code: a.route_code, fuel_vehicle_code: a.fuel_vehicle_code, qty_liter: a.qty_liter, fuel_price_excl_vat: a.fuel_price_excl_vat, purchase_date: a.purchase_date, giver_unit_code: a.giver_unit_code };
  await assert.rejects(() => c.records.updateFuel({ receiptId: b.receipt_id, rowVersion: b.row_version, changes: same, user: admin }), (e) => e.code === 'DUPLICATE' && e.details.receiptId === a.receipt_id);
  assert.equal(c.store.get('GIAO_NHAN_DAU', b.receipt_id).qty_liter, b.qty_liter, 'không ghi gì');
  // cảnh báo đổi: lít lớn bất thường → cờ mới, flags_ack về false
  await c.store.transaction((tx) => { tx.update('GIAO_NHAN_DAU', b.receipt_id, { validation_flags: 'W_X', flags_ack: true, flags_ack_note: 'cũ' }); }, { user: 't' });
  const r = await c.records.updateFuel({ receiptId: b.receipt_id, rowVersion: c.store.get('GIAO_NHAN_DAU', b.receipt_id).row_version, changes: { qty_liter: Number(b.qty_liter) + 1 }, user: admin });
  assert.equal(r.record.flags_ack, false); assert.equal(r.record.flags_ack_note, '');
  // chỉ đổi kho nhận (mô tả) → giữ nguyên cờ và "đã xem"; cờ trùng-trong-file (chỉ có lúc nhập) không bị mất khi sửa số
  await c.store.transaction((tx) => { tx.update('GIAO_NHAN_DAU', b.receipt_id, { validation_flags: 'W_POSSIBLE_DUPLICATE', flags_ack: true, flags_ack_note: 'đã xem' }); }, { user: 't' });
  const d = await c.records.updateFuel({ receiptId: b.receipt_id, rowVersion: c.store.get('GIAO_NHAN_DAU', b.receipt_id).row_version, changes: { fuel_depot: 'Kho mới' }, user: admin });
  assert.equal(d.record.validation_flags, 'W_POSSIBLE_DUPLICATE'); assert.equal(d.record.flags_ack, true); assert.equal(d.record.flags_ack_note, 'đã xem');
  const q = await c.records.updateFuel({ receiptId: b.receipt_id, rowVersion: c.store.get('GIAO_NHAN_DAU', b.receipt_id).row_version, changes: { qty_liter: Number(b.qty_liter) + 2 }, user: admin });
  assert.ok(String(q.record.validation_flags).split(';').includes('W_POSSIBLE_DUPLICATE'), 'giữ cờ trùng trong file');
});

// ── 2.1 Quyền sửa mô tả dòng dầu ở kỳ đã chốt ──
test('2.1 fuel.update chỉ đổi kho nhận: kỳ đã xác nhận cần lý do; kỳ đã khóa cần ADMIN / quyền mở khóa', async () => {
  const c = await setup();
  const pid = (await calc(c)).period.period_id;
  const fd = c.store.find('FUEL_DETAIL', (d) => d.period_id === pid && d.is_current && d.usage_state !== 'RELEASED')[0];
  assert.ok(fd, 'kỳ mẫu có dòng dầu');
  const rid = fd.receipt_id; const rv = () => c.store.get('GIAO_NHAN_DAU', rid).row_version;
  const desc = (depot, user, reason) => c.records.updateFuel({ receiptId: rid, rowVersion: rv(), changes: { fuel_depot: depot }, reason, user });
  await c.periods.confirm({ periodId: pid, rowVersion: c.store.get('KY_TINH', pid).row_version, user: admin });
  await assert.rejects(() => desc('Kho A', ketoan, ''), (e) => e.code === 'VALIDATION_FAILED' && /lý do/.test(e.message));
  await assert.rejects(() => desc('Kho A', ketoan, '   '), (e) => e.code === 'VALIDATION_FAILED');
  assert.equal((await desc('Kho A', ketoan, 'ghi đúng kho')).record.fuel_depot, 'Kho A');
  await c.periods.lock({ periodId: pid, rowVersion: c.store.get('KY_TINH', pid).row_version, user: admin });
  await assert.rejects(() => desc('Kho B', ketoan, 'sửa'), (e) => e.code === 'FORBIDDEN');
  assert.equal((await desc('Kho B', { ...ketoan, canUnlock: true }, 'sửa')).record.fuel_depot, 'Kho B');
  assert.equal((await desc('Kho C', admin, 'sửa')).record.fuel_depot, 'Kho C');
  await assert.rejects(() => desc('Kho D', admin, ''), (e) => e.code === 'VALIDATION_FAILED');
});

// ── 1.6 Công thức ──
test('1.6 rentMath làm tròn nửa xa số 0 chính xác (không dùng Math.round)', () => {
  assert.equal(rentMath.tonOf(1005), 1.01); assert.equal(rentMath.tonOf(-1005), -1.01);
  assert.equal(rentMath.fuelAmountOf(-0.5, 1), -1); assert.equal(rentMath.fuelAmountOf(1.005, 1000), 1005);
  assert.equal(rentMath.rentAmountOf(12345, 155000), 1913475);
  assert.deepEqual(rentMath.rentLine({ kg: 1000, liter: 0, rentPrice: 0.5, fuelPrice: 0, deductFuel: true }).rentAmount, 1);
});

test('1.6 kỳ vừa tấn vừa m³: tách hai đơn vị, giữ đủ 3 số lẻ tấn', () => {
  const s = qtySplit([{ uom: 'TAN', kg: 12345, ton: 12.35 }, { uom: 'M3', kg: 9000, ton: 10.1 }, { uom: 'M3', kg: 1, ton: 0.2 }]);
  assert.equal(s.mixed, true); assert.equal(s.tonPart, 12.345); assert.equal(s.m3Part, 10.3);
  assert.equal(s.text, '12,345 tấn + 10,3 m³');
  assert.equal(qtySplit([{ uom: 'TAN', kg: 1000 }]).mixed, false); assert.equal(qtySplit([{ uom: 'M3', ton: 1 }]).mixed, false);
});

test('1.6 biên bản đối chiếu: bảng II theo xe khớp mục I (xe chỉ có dầu, còn phải trả âm)', async () => {
  const c = await setup({ fuelExtra: (f) => ({ ...f, receipt_id: 'GD-1142-BIG', qty_liter: 200000, receive_date: '2026-09-21' }) });
  const plate = c.store.get('GIAO_NHAN_DAU', 'GD-1142-BIG').plate_no;
  const exclude = c.store.find('PHIEU_CAN', (t) => t.plate_no === plate).map((t) => t.ticket_id);
  const pid = (await calc(c, { excludeTicketIds: exclude })).period.period_id;
  const d = new ReportService(c.store).reconciliationStatement({ periodId: pid });
  const sum = (k) => d.byPlate.reduce((a, r) => a + r[k], 0);
  const only = d.byPlate.find((r) => r.plateNo === plate);
  assert.ok(only && only.trips === 0 && only.fuelAmount > 0, 'xe chỉ có dầu vẫn có dòng');
  assert.ok(d.netPayable < 0, 'còn phải trả âm');
  assert.equal(sum('freightAmount'), d.freight.total);
  assert.equal(sum('fuelAmount'), d.fuel.amount);
  assert.equal(sum('netPayable'), d.netPayable);
  assert.equal(Math.round(sum('ton') * 1000) / 1000, Math.round(d.freight.ton * 1000) / 1000);
  const html = new ReportService(c.store).html({ report: 'RECONCILIATION_STATEMENT', params: { periodId: pid } });
  assert.match(html, /CẤN TRỪ VÀO CƯỚC \(theo đơn giá chưa VAT\)/);
});
