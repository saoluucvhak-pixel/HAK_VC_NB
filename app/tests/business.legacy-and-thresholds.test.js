'use strict';
/**
 * (1) Hồ sơ cũ: mã hợp đồng có ký tự mà quy tắc nhập MỚI cấm vẫn đọc/in/xuất/lưu trường khác được, mã lưu trữ giữ nguyên;
 *     quy tắc mới chỉ áp khi TẠO hoặc THỰC SỰ ĐỔI mã.
 * (2) Giá trị hợp lệ nhưng bất thường → CẢNH BÁO (không chặn, không cắt); chỉ chặn cứng khi vượt giới hạn kỹ thuật.
 * (3) Giới hạn kỹ thuật theo trường: không cắt âm thầm; JSON người ký không bị áp ngưỡng ô văn bản thường.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { install, ADMIN, KETOAN, rid } = require('./install');
const { MasterDataService } = require('../main/services/MasterDataService');
const { ImportService } = require('../main/import/ImportService');
const { ReportService } = require('../main/reports/ReportService');
const html = require('../main/reports/htmlTemplates');

const LEGACY = 'HD<c>:cũ?1/2026';

async function legacyContract() {
  const { store, contractId } = await install('HAKQN');
  const c = store.get('HOP_DONG', contractId);
  await store.transaction((tx) => { tx.update('HOP_DONG', contractId, { contract_code: LEGACY }, { expectedRowVersion: c.row_version }); }, { user: 'test' });
  return { store, contractId };
}

test('Hợp đồng cũ (mã có ký tự cấm theo quy tắc mới): sửa trường khác → lưu → mở lại: mã giữ nguyên, liên kết nguyên vẹn, báo cáo/xuất hoạt động', async () => {
  const { store, contractId } = await legacyContract();
  const m = new MasterDataService(store);
  const before = store.get('HOP_DONG', contractId);
  const rel = () => ({ vehicles: store.find('HOP_DONG_XE', (v) => v.contract_id === contractId).length, prices: store.find('PRICE_HISTORY', (p) => p.contract_id === contractId).length, fuel: store.find('GIAO_NHAN_DAU', (p) => p.contract_id === contractId).length, weigh: store.find('PHIEU_CAN', () => true).length });
  const relBefore = rel();
  const r = await m.saveContract({ record: { contractId, contractCode: LEGACY, note: 'sửa ghi chú' }, rowVersion: before.row_version, user: ADMIN });
  assert.equal(r.record.contract_code, LEGACY, 'mã lưu trữ không bị sửa/làm sạch');
  const again = store.get('HOP_DONG', contractId);
  assert.equal(again.contract_code, LEGACY); assert.equal(again.note, 'sửa ghi chú'); assert.equal(again.contract_id, contractId);
  assert.deepEqual(rel(), relBefore, 'quan hệ dữ liệu không đổi');
  assert.equal(store.find('HOP_DONG', (c) => c.contract_code === LEGACY).length, 1);
  // in / xuất: hiển thị an toàn (escape), xuất Excel không lỗi
  const rs = new ReportService(store);
  const cb = rs.contractBasis({ contractId, asOf: '2026-09-20' });
  const out = html.contractBasis(cb);
  assert.ok(!out.includes('HD<c>'), 'mã không được chèn thô vào HTML'); assert.ok(out.includes('HD&lt;c&gt;:cũ?1/2026'));
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-legacy-')), 'cancu.xlsx');
  await rs.export({ report: 'CONTRACT_BASIS', format: 'XLSX', params: { contractId, asOf: '2026-09-20' }, targetPath: f });
  assert.ok(fs.statSync(f).size > 1000);
  store.close();
});

test('Hợp đồng cũ: đổi sang mã mới vẫn bị kiểm tra như mã mới; trùng mã bị chặn; tạo mới mã có ký tự cấm vẫn bị từ chối; mã hợp lệ đổi được', async () => {
  const { store } = await install('HAKQN', { withData: false });
  const m = new MasterDataService(store);
  const mk = await m.saveContract({ create: true, record: { contractCode: 'HD-TAM-1', customerUnitCode: 'DH', carrierUnitCode: 'HAKQN', effectiveFrom: '2026-01-01' }, user: ADMIN });
  const contractId = mk.record.contract_id;
  const c0 = store.get('HOP_DONG', contractId);
  await store.transaction((tx) => { tx.update('HOP_DONG', contractId, { contract_code: LEGACY }, { expectedRowVersion: c0.row_version }); }, { user: 'test' });
  const cur = () => store.get('HOP_DONG', contractId);
  const base = { customerUnitCode: cur().customer_unit_code, carrierUnitCode: cur().carrier_unit_code, effectiveFrom: cur().effective_from };
  await assert.rejects(m.saveContract({ record: { contractId, contractCode: 'ĐỔI<x>:2', ...base }, rowVersion: cur().row_version, user: ADMIN }), /ký tự không hợp lệ|đã có|Hợp đồng/);
  assert.equal(cur().contract_code, LEGACY, 'lỗi không làm đổi mã');
  await assert.rejects(m.saveContract({ create: true, record: { contractCode: 'MOI<x>:2', ...base }, user: ADMIN }), /ký tự không hợp lệ/);
  const other = store.find('HOP_DONG', (c) => c.contract_id !== contractId)[0];
  if (other) await assert.rejects(m.saveContract({ record: { contractId, contractCode: other.contract_code, ...base }, rowVersion: cur().row_version, user: ADMIN }), /đã dùng|đã có|Hợp đồng/);
  const ok = await m.saveContract({ record: { contractId, contractCode: 'HD-MOI/2026', ...base }, rowVersion: cur().row_version, user: ADMIN });
  assert.equal(ok.record.contract_code, 'HD-MOI/2026');
  store.close();
});

const q = (s) => `"${String(s).replace(/"/g, '""')}"`;
const HDR = ['Số phiếu', 'Ngày cân 1', 'Giờ cân 1', 'Ngày cân 2', 'Giờ cân 2', 'Biển số', 'Cân lần 1', 'Cân lần 2', 'KL hàng (kg)', 'Mã tuyến'];
const row = (no, net, w1 = 13000, w2 = w1 + net) => [no, '2026-09-18', '08:00:00', '2026-09-18', '09:00:00', '43H-01021', w1, w2, net, 'VC.007'];
const csv = (rows) => { const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-thr-')), 'm.csv'); fs.writeFileSync(f, `﻿${[HDR, ...rows].map((r) => r.map(q).join(',')).join('\n')}`); return f; };

test('Phiếu cân: KL lớn nhưng hợp lệ → CẢNH BÁO (không chặn, giá trị giữ nguyên); chỉ vượt giới hạn kỹ thuật mới bị chặn', async () => {
  const { store } = await install('HAKQN', { withData: false });
  const pv = await new ImportService(store).preview({ importType: 'PHIEU_CAN', filePath: csv([row('N1', 18000), row('BIG', 120000), row('TECH', 2e9, 0, 2e9)]), user: 'ketoan' });
  const by = Object.fromEntries(pv.rows.map((r) => [r.rowNo, r]));
  assert.equal(by[2].status, 'OK');
  assert.notEqual(by[3].status, 'ERROR', 'KL 120.000 kg hợp lệ không bị chặn');
  assert.ok((by[3].issues || []).some((i) => i.code === 'W_KG_UNUSUAL_HIGH'), 'có cảnh báo kiểm tra lại');
  assert.equal(by[3].record ? by[3].record.net_kg : 120000, 120000, 'không cắt/đổi giá trị');
  assert.equal(by[4].status, 'ERROR', 'vượt giới hạn kỹ thuật bị chặn');
  store.close();
});

test('Giao nhận dầu: 150.000 lít và 120.000 đ/lít (hợp lệ, bất thường) ghi được kèm cảnh báo; vượt giới hạn kỹ thuật bị chặn', async () => {
  const { RecordService } = require('../main/services/RecordService');
  const { store, contractId } = await install('HAKQN', { withData: false });
  const rec = new RecordService(store, { importService: new ImportService(store) });
  const mk = (over) => ({ receive_date: '2026-09-19', route_code: 'VC.007', fuel_vehicle_code: 'DH_92H00192', uom: 'LÍT', qty_liter: 40, fuel_price_excl_vat: 29000, giver_unit_code: 'DH', ...over });
  const save = (over) => rec.saveFuelRows({ contractId, acceptWarnings: true, clientRequestId: rid(), user: KETOAN, rows: [mk(over)] });
  const ok = await save({ qty_liter: 150000, fuel_price_excl_vat: 120000 }); assert.equal(ok.inserted, 1);
  const saved = store.find('GIAO_NHAN_DAU', () => true)[0]; assert.equal(saved.qty_liter, 150000); assert.equal(saved.fuel_price_excl_vat, 120000);
  await assert.rejects(save({ qty_liter: 1e12 }), /dòng lỗi/);
  await assert.rejects(save({ fuel_price_excl_vat: 1e15 }), /dòng lỗi/);
  store.close();
});

test('Giới hạn kỹ thuật theo trường: ô thường 2.500 ký tự được lưu nguyên vẹn; JSON người ký dài (20.000 ký tự) không bị áp ngưỡng ô thường; vượt giới hạn trường bị từ chối rõ ràng, không cắt', async () => {
  const { store } = await install('HAKQN', { withData: false });
  const m = new MasterDataService(store);
  const long = `${'Ghi chú dài '.repeat(210)}hết`; // ~2.520 ký tự, không khoảng trắng cuối
  const v = await m.saveVehicle({ create: true, record: { plateNo: '43H-77790', ownerUnitCode: 'HAKQN', note: long }, user: ADMIN });
  assert.equal(store.get('XE', '43H-77790').note, long, 'không cắt chuỗi');
  assert.equal(v.record.note.length, long.length);
  const signers = JSON.stringify(Array.from({ length: 200 }, (_, i) => ({ title: `Chức danh ${i}`, name: `Họ và tên người ký số ${i} `.repeat(3) })));
  assert.ok(signers.length > 10000 && signers.length < 65536);
  const c = await m.saveContract({ create: true, record: { contractCode: 'HD-KY-DAI', customerUnitCode: 'DH', carrierUnitCode: 'HAKQN', effectiveFrom: '2026-01-01', customerSignersJson: signers }, user: ADMIN });
  assert.equal(store.get('HOP_DONG', c.record.contract_id).customer_signers_json, signers, 'JSON người ký giữ nguyên');
  await assert.rejects(m.saveVehicle({ create: true, record: { plateNo: '43H-77791', ownerUnitCode: 'HAKQN', note: 'x'.repeat(100000) }, user: ADMIN }), /giới hạn kỹ thuật/);
  assert.equal(store.get('XE', '43H-77791'), null);
  await assert.rejects(m.saveContract({ create: true, record: { contractCode: 'HD-KY-QUA-DAI', customerUnitCode: 'DH', carrierUnitCode: 'HAKQN', effectiveFrom: '2026-01-01', carrierSignersJson: `[{"title":"${'a'.repeat(70000)}"}]` }, user: ADMIN }), /giới hạn kỹ thuật/);
  store.close();
});

test('Trùng mã hợp đồng khác hoa/thường: tạo mới mã chỉ khác hoa/thường bị chặn (id viết hoa trùng); đổi mã sang mã đã có (khác hoa/thường) bị chặn; không tự đổi quy tắc nghiệp vụ', async () => {
  const { store } = await install('HAKQN', { withData: false });
  const m = new MasterDataService(store);
  const base = { customerUnitCode: 'DH', carrierUnitCode: 'HAKQN', effectiveFrom: '2026-01-01' };
  await m.saveContract({ create: true, record: { contractCode: 'HD-TRUNG-1', ...base }, user: ADMIN });
  await assert.rejects(m.saveContract({ create: true, record: { contractCode: 'hd-trung-1', ...base }, user: ADMIN }), /đã có|đã dùng/);
  const b = await m.saveContract({ create: true, record: { contractCode: 'HD-TRUNG-2', ...base }, user: ADMIN });
  await assert.rejects(m.saveContract({ record: { contractId: b.record.contract_id, contractCode: 'hd-trung-1', ...base }, rowVersion: b.record.row_version, user: ADMIN }), /đã dùng/);
  assert.equal(store.get('HOP_DONG', b.record.contract_id).contract_code, 'HD-TRUNG-2', 'lỗi không làm đổi mã');
  assert.equal(store.find('HOP_DONG', (c) => c.contract_code.toUpperCase() === 'HD-TRUNG-1').length, 1);
  store.close();
});

test('Ngưỡng cảnh báo nhập (Pha 1, 1.13.1) đọc từ CONFIG: đổi tham số có hiệu lực ngay; thiếu/sai/≤0 → mặc định 100000; câu cảnh báo nêu đúng ngưỡng đang dùng', async () => {
  const { QueryService } = require('../main/services/QueryService');
  const { store } = await install('HAKQN', { withData: false });
  const imp = new ImportService(store); const qs = new QueryService(store);
  const warn = async () => { const pv = await imp.preview({ importType: 'PHIEU_CAN', filePath: csv([row('A', 60000)]), user: 'k' }); const r = pv.rows.find((x) => x.rowNo === 2); return (r.issues || []).find((i) => i.code === 'W_KG_UNUSUAL_HIGH'); };
  assert.equal(await warn(), undefined, 'mặc định 100000: 60.000 kg chưa cảnh báo');
  assert.ok((await qs.configList()).items.some((c) => c.config_key === 'IMPORT_REVIEW_KG_ABOVE' && c.config_value === '100000'), 'tham số hiện trong danh sách với mặc định');
  await qs.configSave({ key: 'IMPORT_REVIEW_KG_ABOVE', value: '50000', user: ADMIN });
  const w = await warn(); assert.ok(w, 'ngưỡng 50.000: 60.000 kg có cảnh báo'); assert.match(w.message, /50[.,]?000/, 'câu cảnh báo nêu ngưỡng đang dùng');
  await qs.configSave({ key: 'IMPORT_REVIEW_KG_ABOVE', value: '70000', user: ADMIN });
  assert.equal(await warn(), undefined, 'đổi lên 70.000 → hết cảnh báo, không cần khởi động lại');
  await assert.rejects(qs.configSave({ key: 'IMPORT_REVIEW_KG_ABOVE', value: '-5', user: ADMIN }), /lớn hơn 0/);
  await assert.rejects(qs.configSave({ key: 'IMPORT_REVIEW_KG_ABOVE', value: 'abc', user: ADMIN }), /phải là số|lớn hơn 0/);
  // dữ liệu hỏng (≤0 / không phải số) → mặc định, không làm hỏng việc nhập
  await store.transaction((tx) => tx.update('CONFIG', 'IMPORT_REVIEW_KG_ABOVE', { config_value: '0' }), { user: 'k' });
  assert.equal(await warn(), undefined, 'giá trị 0 → dùng mặc định 100000');
  await store.transaction((tx) => tx.update('CONFIG', 'IMPORT_REVIEW_KG_ABOVE', { config_value: 'xx' }), { user: 'k' });
  assert.equal(await warn(), undefined, 'không phải số → dùng mặc định 100000');
  store.close();
});
