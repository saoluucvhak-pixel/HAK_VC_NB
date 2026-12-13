'use strict';
/**
 * 1.14.1 — sửa / xóa phiếu cân, dòng dầu gửi CÙNG LÚC với lệnh xác nhận kỳ:
 * trước đây phép kiểm "phiếu đang ở kỳ đã xác nhận?" chạy NGOÀI giao dịch, nên lệnh sửa xếp hàng sau lệnh xác nhận
 * vẫn ghi được → kỳ đã xác nhận chứa phiếu đã xóa / KL khác bảng kê mà không cảnh báo. Nay kiểm lại trong giao dịch.
 * Kèm: tickets.update dùng cùng luật với nhập Excel (KL hàng > 0, cân 2 không trước cân 1, đơn vị chủ xe phải có).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const { JsonStore } = require('../main/repo/JsonStore');
const { PeriodService } = require('../main/services/PeriodService');
const { TicketService } = require('../main/services/TicketService');
const { RecordService } = require('../main/services/RecordService');
const { ImportService } = require('../main/import/ImportService');
const { loadDataFolder } = require('./helpers');

const TABLES = ['DON_VI', 'XE', 'TUYEN_VC', 'HOP_DONG', 'PRICE_HISTORY', 'HOP_DONG_XE', 'CONFIG', 'USERS', 'IMPORT_BATCH', 'PHIEU_CAN', 'GIAO_NHAN_DAU'];
const admin = { username: 'admin', role: 'ADMIN' };
const locked = (r) => r.status === 'rejected' && r.reason.code === 'BUSINESS_RULE' && r.reason.details && r.reason.details.code === 'E_TICKET_LOCKED';
async function setup() {
  const seed = loadDataFolder('HAKQN');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-race-'));
  JsonStore.create(dir, { installCode: 'HAKQN', unitCode: seed.manifest.unitCode, installId: 'INS-RACE' });
  const store = new JsonStore(dir).open();
  await store.transaction((tx) => { for (const t of TABLES) for (const r of seed.rows[t] || []) tx.insert(t, r); }, { user: 'setup' });
  const imp = new ImportService(store);
  return { store, periods: new PeriodService(store), tickets: new TicketService(store), records: new RecordService(store, { importService: imp }) };
}
async function calcPeriod(c) {
  const calc = await c.periods.calculate({ contractId: 'HD-HAKQN-QS', dateFrom: '2026-09-18', dateTo: '2026-09-23', routeCode: 'VC.007', clientRequestId: `r-${Math.random()}`, user: admin });
  return calc.period.period_id;
}

test('Xác nhận kỳ và sửa / xóa phiếu gửi cùng lúc: phiếu trong kỳ đã xác nhận không bị đổi', async () => {
  const c = await setup();
  const pid = await calcPeriod(c);
  const td = c.store.find('TRANSPORT_DETAIL', (d) => d.period_id === pid && d.is_current);
  assert.ok(td.length >= 4, 'kỳ mẫu có đủ phiếu');
  const [a, b, d1, d2] = td.slice(0, 4).map((x) => c.store.get('PHIEU_CAN', x.ticket_id));
  const p0 = c.store.get('KY_TINH', pid);
  const res = await Promise.allSettled([
    c.periods.confirm({ periodId: pid, rowVersion: p0.row_version, user: admin }),
    c.tickets.update({ ticketId: a.ticket_id, rowVersion: a.row_version, changes: { net_kg: a.net_kg + 5000 }, user: admin }),
    c.records.softDeleteTicket({ ticketId: b.ticket_id, reason: 'thử', user: admin }),
    c.records.softDeleteTickets({ ticketIds: [d1.ticket_id, d2.ticket_id], reason: 'thử', user: admin }),
  ]);
  assert.equal(res[0].status, 'fulfilled', 'lệnh xác nhận chạy trước thì thành công');
  assert.equal(c.store.get('KY_TINH', pid).status, 'DA_XAC_NHAN');
  assert.ok(locked(res[1]), 'lệnh sửa bị chặn E_TICKET_LOCKED');
  assert.ok(locked(res[2]), 'lệnh xóa bị chặn E_TICKET_LOCKED');
  assert.equal(res[3].status, 'fulfilled'); assert.equal(res[3].value.deleted, 0); assert.equal(res[3].value.skipped.length, 2);
  assert.equal(c.store.get('PHIEU_CAN', a.ticket_id).net_kg, a.net_kg, 'KL phiếu giữ nguyên');
  for (const t of [b, d1, d2]) assert.ok(!c.store.get('PHIEU_CAN', t.ticket_id).is_deleted, `phiếu ${t.ticket_no} không bị xóa`);
  assert.ok(!c.store.get('KY_TINH', pid).needs_recalc, 'kỳ đã xác nhận không bị đánh dấu phải tính lại');
});

test('Xác nhận kỳ và xóa / sửa dòng dầu gửi cùng lúc: dòng dầu trong kỳ đã xác nhận không bị đổi', async () => {
  const c = await setup();
  const pid = await calcPeriod(c);
  const fd = c.store.find('FUEL_DETAIL', (d) => d.period_id === pid && d.is_current && d.usage_state !== 'RELEASED');
  if (fd.length < 3) return; // dữ liệu mẫu không có đủ dòng dầu trong kỳ
  const [f1, f2, f3] = fd.slice(0, 3).map((x) => c.store.get('GIAO_NHAN_DAU', x.receipt_id));
  const p0 = c.store.get('KY_TINH', pid);
  const res = await Promise.allSettled([
    c.periods.confirm({ periodId: pid, rowVersion: p0.row_version, user: admin }),
    c.records.softDeleteFuel({ receiptId: f1.receipt_id, reason: 'thử', user: admin }),
    c.records.softDeleteFuelMany({ receiptIds: [f2.receipt_id], reason: 'thử', user: admin }),
    c.records.updateFuel({ receiptId: f3.receipt_id, rowVersion: f3.row_version, changes: { qty_liter: Number(f3.qty_liter) + 10 }, user: admin }),
  ]);
  assert.equal(res[0].status, 'fulfilled');
  assert.ok(locked(res[1]), 'lệnh sửa bị chặn E_TICKET_LOCKED');
  assert.equal(res[2].status, 'fulfilled'); assert.equal(res[2].value.deleted, 0);
  assert.ok(locked(res[3]), 'lệnh sửa dòng dầu bị chặn E_TICKET_LOCKED');
  for (const f of [f1, f2]) assert.ok(!c.store.get('GIAO_NHAN_DAU', f.receipt_id).is_deleted);
  assert.equal(Number(c.store.get('GIAO_NHAN_DAU', f3.receipt_id).qty_liter), Number(f3.qty_liter));
});

test('tickets.update: cùng luật với nhập Excel — KL hàng > 0, cân 2 không trước cân 1, đơn vị chủ xe có trong danh mục', async () => {
  const c = await setup();
  const t = c.store.find('PHIEU_CAN', (x) => !x.is_deleted && x.weigh2_date)[0];
  const upd = (changes) => c.tickets.update({ ticketId: t.ticket_id, rowVersion: c.store.get('PHIEU_CAN', t.ticket_id).row_version, changes, user: admin });
  await assert.rejects(() => upd({ net_kg: 0 }), (e) => e.code === 'VALIDATION_FAILED' && /lớn hơn 0/.test(e.message));
  await assert.rejects(() => upd({ weigh2_date: '2020-01-01' }), (e) => e.code === 'VALIDATION_FAILED' && /cân 2/.test(e.message));
  await assert.rejects(() => upd({ owner_unit_code: 'KHONG_CO' }), (e) => e.code === 'VALIDATION_FAILED' && /KHONG_CO/.test(e.message));
  const r = await upd({ net_kg: t.net_kg + 10 });
  assert.equal(r.record.net_kg, t.net_kg + 10, 'sửa hợp lệ vẫn được');
});
