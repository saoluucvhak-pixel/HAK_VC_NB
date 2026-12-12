'use strict';
/** G3-C: bộ nhớ lô xem trước (ImportService.staging) tự dọn — TTL 60 phút + tối đa 10 lô; lô đã xác nhận không bị ảnh hưởng. Dùng đồng hồ giả. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { install, rid } = require('./install');
const { ImportService } = require('../main/import/ImportService');

const HDR = ['Số phiếu', 'Ngày cân 1', 'Giờ cân 1', 'Ngày cân 2', 'Giờ cân 2', 'Biển số', 'Cân lần 1', 'Cân lần 2', 'KL hàng (kg)', 'Mã tuyến'];
const csv = (no) => { const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-stg-')), 'm.csv'); fs.writeFileSync(f, `﻿${[HDR, [no, '2026-09-18', '08:00:00', '2026-09-18', '09:00:00', '43H-01021', 13000, 31000, 18000, 'VC.007']].map((r) => r.map((s) => `"${s}"`).join(',')).join('\n')}`); return f; };
const MIN = 60000;

test('Lô xem trước quá 60 phút không thao tác bị dọn khỏi bộ nhớ; lô còn dùng được giữ lại', async () => {
  const { store } = await install('HAKQN', { withData: false });
  let t = Date.parse('2026-09-18T08:00:00Z');
  const imp = new ImportService(store, { now: () => t });
  const a = await imp.preview({ importType: 'PHIEU_CAN', filePath: csv('A1'), user: 'ketoan' });
  t += 30 * MIN;
  const b = await imp.preview({ importType: 'PHIEU_CAN', filePath: csv('B1'), user: 'ketoan' });
  t += 31 * MIN; // A: 61 phút, B: 31 phút
  assert.throws(() => imp.previewRows({ batchId: a.batchId }), /hết|Không có lô/, 'lô A quá hạn');
  assert.equal(imp.previewRows({ batchId: b.batchId }).total, 1, 'lô B còn');
  assert.equal(imp.staging.size, 1);
  await assert.rejects(() => imp.confirm({ batchId: a.batchId, clientRequestId: rid(), user: 'ketoan' }), /đã hết|xem trước/);
  store.close();
});

test('Chạm vào lô (xem dòng) gia hạn TTL; tối đa 10 lô — lô cũ nhất bị bỏ, lô đã xác nhận trước đó không bị đụng', async () => {
  const { store } = await install('HAKQN', { withData: false });
  let t = Date.parse('2026-09-18T08:00:00Z');
  const imp = new ImportService(store, { now: () => t });
  const first = await imp.preview({ importType: 'PHIEU_CAN', filePath: csv('K0'), user: 'ketoan' });
  const done = await imp.confirm({ batchId: first.batchId, acceptWarnings: true, clientRequestId: rid(), user: 'ketoan' });
  assert.equal(done.inserted, 1);
  const ids = [];
  for (let i = 1; i <= 12; i++) { t += 1000; ids.push((await imp.preview({ importType: 'PHIEU_CAN', filePath: csv(`K${i}`), user: 'ketoan' })).batchId); }
  assert.equal(imp.staging.size, 10, 'tối đa 10 lô trong RAM');
  assert.throws(() => imp.previewRows({ batchId: ids[0] }), /Không có lô|hết/, 'lô cũ nhất bị bỏ');
  assert.equal(imp.previewRows({ batchId: ids[11] }).total, 1);
  assert.equal(store.get('IMPORT_BATCH', first.batchId).status, 'CONFIRMED', 'lô đã xác nhận không đổi');
  assert.equal(store.all('PHIEU_CAN').length, 1);
  // gia hạn: chạm lô ids[5] ở phút 50, rồi nhảy tới phút 70 → vẫn sống (20 phút từ lần chạm), lô khác chưa chạm thì chết
  t += 50 * MIN; imp.previewRows({ batchId: ids[5] }); t += 20 * MIN;
  assert.equal(imp.previewRows({ batchId: ids[5] }).total, 1);
  assert.throws(() => imp.previewRows({ batchId: ids[6] }), /Không có lô|hết/);
  store.close();
});

test('Lô đang xác nhận không bị dọn giữa chừng', async () => {
  const { store } = await install('HAKQN', { withData: false });
  let t = Date.parse('2026-09-18T08:00:00Z');
  const imp = new ImportService(store, { now: () => t });
  const a = await imp.preview({ importType: 'PHIEU_CAN', filePath: csv('Z1'), user: 'ketoan' });
  imp.confirming.add(a.batchId); t += 120 * MIN;
  assert.ok(imp.staging.has(a.batchId), 'đang xác nhận → giữ');
  imp.confirming.delete(a.batchId);
  assert.ok(!imp.staging.has(a.batchId));
  store.close();
});
