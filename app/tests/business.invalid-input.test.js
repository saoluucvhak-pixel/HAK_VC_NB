'use strict';
/**
 * Nghiệm thu nghiệp vụ — dữ liệu không hợp lệ / chống trùng / quá lớn / ký tự lạ. Kết quả mong đợi viết tay theo quy tắc nghiệp vụ (độc lập với mã sản phẩm):
 *  - KL 99.999.999.999 kg (một chuyến xe) và KL âm / rỗng / ngày 30/02 / giờ 99:99 / cân 2 trước cân 1 / biển số lạ phải bị chặn ở bước xem trước.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { install, ADMIN } = require('./install');
const { MasterDataService } = require('../main/services/MasterDataService');
const { ImportService } = require('../main/import/ImportService');

const q = (s) => `"${String(s).replace(/"/g, '""')}"`;
const HDR = ['Số phiếu', 'Ngày cân 1', 'Giờ cân 1', 'Ngày cân 2', 'Giờ cân 2', 'Biển số', 'Cân lần 1', 'Cân lần 2', 'KL hàng (kg)', 'Mã tuyến'];
const base = ['2026-09-18', '08:00:00', '2026-09-18', '09:00:00', '43H-01021', 13000, 31000, 18000, 'VC.007'];
const csv = (rows) => { const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-inv-')), 'm.csv'); fs.writeFileSync(f, `﻿${[HDR, ...rows].map((r) => r.map(q).join(',')).join('\n')}`); return f; };
const withBase = (no, over = {}) => { const r = [no, ...base]; for (const [i, v] of Object.entries(over)) r[Number(i)] = v; return r; };

test('Import phiếu cân: dòng sai (âm, rỗng, quá lớn, ngày/giờ sai, biển số lạ, trùng, thiếu số phiếu, tuyến lạ) bị chặn; dòng đúng qua', async () => {
  const { store } = await install('HAKQN', { withData: false });
  const imp = new ImportService(store);
  const rows = [
    withBase('OK1'),                                   // 2: hợp lệ
    withBase('NEG', { 8: -18000 }),                    // 3: KL âm
    withBase('EMPTY', { 6: '', 7: '', 8: '' }),         // 4: KL rỗng
    withBase('HUGE', { 6: 0, 7: 99999999999, 8: 99999999999 }), // 5: 100 triệu tấn trên 1 chuyến
    withBase('D30', { 1: '2026-02-30', 3: '2026-02-30' }),      // 6: ngày không tồn tại
    withBase('T99', { 2: '99:99:99' }),                 // 7: giờ sai
    withBase('REV', { 3: '2026-09-17' }),               // 8: cân 2 trước cân 1
    withBase('PLATE', { 5: '43H-01021 <b>"é‮' }),  // 9: ký tự lạ trong biển số
    withBase('OK1'),                                   // 10: trùng dòng 2
    withBase('', {}),                                  // 11: thiếu số phiếu
    withBase('ROUTE', { 9: 'VC.999' }),                 // 12: tuyến không có
  ];
  const pv = await imp.preview({ importType: 'PHIEU_CAN', filePath: csv(rows), user: 'ketoan' });
  const st = Object.fromEntries(pv.rows.map((r) => [r.rowNo, r.status]));
  assert.equal(st[2], 'OK');
  for (const n of [3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) assert.equal(st[n], 'ERROR', `dòng ${n} phải bị chặn (đang ${st[n]})`);
  assert.equal(pv.summary.ok, 1);
});

test('Danh mục xe: biển số rỗng / ký tự lạ / quá dài / fullwidth bị từ chối; trùng (khác hoa-thường, bỏ gạch, thừa khoảng trắng) bị chặn; chủ xe không tồn tại bị chặn', async () => {
  const { store } = await install('HAKQN', { withData: false });
  const m = new MasterDataService(store);
  const add = (plateNo, extra = {}) => m.saveVehicle({ create: true, record: { plateNo, ownerUnitCode: 'HAKQN', ...extra }, user: ADMIN });
  for (const bad of ['', '<script>', `43H-${'9'.repeat(5000)}`, '43H-７７７７９']) await assert.rejects(add(bad), /không đúng dạng|quá dài/, `biển "${bad.slice(0, 12)}"`);
  await add('43H-77777');
  const before = store.find('XE', () => true).length;
  for (const dup of ['43h-77777', '43H77777', ' 43H-77777 ']) await assert.rejects(add(dup), /đã có|Trùng/, `trùng "${dup}"`);
  await assert.rejects(m.saveVehicle({ create: true, record: { plateNo: '43H-77779', ownerUnitCode: 'ZZZ' }, user: ADMIN }), /không có trong danh mục đơn vị/);
  assert.equal(store.find('XE', () => true).length, before, 'không bản ghi trùng/sai nào lọt vào danh mục');
});

test('Ghi chú danh mục quá dài (100.000 ký tự) bị từ chối, không phình kho dữ liệu', async () => {
  const { store } = await install('HAKQN', { withData: false });
  const m = new MasterDataService(store);
  await assert.rejects(m.saveVehicle({ create: true, record: { plateNo: '43H-77780', ownerUnitCode: 'HAKQN', note: 'x'.repeat(100000) }, user: ADMIN }), /quá dài|tối đa/i);
  assert.equal(store.get('XE', '43H-77780'), null);
});

test('Giao nhận dầu: số lít / đơn giá quá lớn (1e12 lít, 1e15 đ/lít) bị chặn; số hợp lý (40 lít × 29.000) được ghi', async () => {
  const { RecordService } = require('../main/services/RecordService'); const { KETOAN, rid } = require('./install');
  const { store, contractId } = await install('HAKQN', { withData: false });
  const rec = new RecordService(store, { importService: new ImportService(store) });
  const row = (over) => ({ receive_date: '2026-09-19', route_code: 'VC.007', fuel_vehicle_code: 'DH_92H00192', uom: 'LÍT', qty_liter: 40, fuel_price_excl_vat: 29000, giver_unit_code: 'DH', ...over });
  const save = (over) => rec.saveFuelRows({ contractId, acceptWarnings: true, clientRequestId: rid(), user: KETOAN, rows: [row(over)] });
  await assert.rejects(save({ qty_liter: 1e12 }), /dòng lỗi/);
  await assert.rejects(save({ fuel_price_excl_vat: 1e15 }), /dòng lỗi/);
  assert.equal(store.find('GIAO_NHAN_DAU', () => true).length, 0, 'không dòng sai nào được ghi');
  const ok = await save({}); assert.equal(ok.inserted, 1);
  assert.equal(store.find('GIAO_NHAN_DAU', () => true)[0].qty_liter * store.find('GIAO_NHAN_DAU', () => true)[0].fuel_price_excl_vat, 40 * 29000);
});

test('Hợp đồng: mã chứa ký tự nguy hiểm (< > " \\ | ? * :) bị từ chối', async () => {
  const { store } = await install('HAKQN', { withData: false });
  const m = new MasterDataService(store);
  await assert.rejects(m.saveContract({ create: true, record: { contractCode: 'HD <x>"é', customerUnitCode: 'DH', carrierUnitCode: 'HAKQN', effectiveFrom: '2026-01-01' }, user: ADMIN }), /ký tự không hợp lệ/);
  await m.saveContract({ create: true, record: { contractCode: 'HD-X1/2026', customerUnitCode: 'DH', carrierUnitCode: 'HAKQN', effectiveFrom: '2026-01-01' }, user: ADMIN });
});
