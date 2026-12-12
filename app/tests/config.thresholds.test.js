'use strict';
/** G3-E (dịch vụ): 3 ngưỡng cảnh báo nhập liệu — chỉ ADMIN ghi (đặc tả + router), số dương ≤ 1e9, mỗi lần đổi ghi AUDIT_LOG, đổi có hiệu lực ngay cho lần nhập sau. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { ROUTES } = require('../main/api/router');
const SPEC = require('../shared/api_spec.json');
const { install, ADMIN, rid } = require('./install');
const { QueryService } = require('../main/services/QueryService');
const { RecordService } = require('../main/services/RecordService');
const { ImportService } = require('../main/import/ImportService');

const KEYS = ['IMPORT_REVIEW_KG_ABOVE', 'IMPORT_REVIEW_FUEL_QTY_ABOVE', 'IMPORT_REVIEW_FUEL_PRICE_ABOVE'];
test('Ngưỡng cảnh báo: quyền (config.save chỉ ADMIN, config.list mọi vai trò), kiểm số dương, nhật ký, hiệu lực ngay', async () => {
  const sp = (a) => SPEC.actions.find((x) => x.action === a);
  assert.deepEqual(sp('config.save').roles, ['ADMIN']); assert.ok(sp('config.list').roles.includes('XEM') && sp('config.list').roles.includes('KE_TOAN'));
  assert.ok(ROUTES['config.save'] && ROUTES['config.list']);
  const { store, contractId } = await install('DH', { withData: false });
  const qs = new QueryService(store); const imp = new ImportService(store); const rec = new RecordService(store, { importService: imp });
  const listed = (await qs.configList()).items.filter((c) => KEYS.includes(c.config_key));
  assert.equal(listed.length, 3, 'đủ 3 ngưỡng trong danh sách (kể cả chưa có dòng — hiện mặc định)');
  assert.ok(listed.every((c) => c.config_value === '100000'));
  for (const bad of ['0', '-5', 'abc', '1e10', '1000000001']) {
    for (const k of KEYS) await assert.rejects(qs.configSave({ key: k, value: bad, user: ADMIN }), /lớn hơn 0|phải là số/, `${k}=${bad}`);
  }
  assert.equal(store.all('AUDIT_LOG').filter((a) => a.action === 'CONFIG_SAVE').length, 0, 'giá trị sai không để lại nhật ký');
  for (const [k, v] of [['IMPORT_REVIEW_KG_ABOVE', '50000'], ['IMPORT_REVIEW_FUEL_QTY_ABOVE', '20000'], ['IMPORT_REVIEW_FUEL_PRICE_ABOVE', '40000']]) await qs.configSave({ key: k, value: v, reason: 'siết ngưỡng', user: ADMIN });
  const log = store.all('AUDIT_LOG').filter((a) => a.action === 'CONFIG_SAVE');
  assert.deepEqual(log.map((a) => a.entity_id).sort(), [...KEYS].sort());
  assert.ok(log.every((a) => a.username === ADMIN.username && a.reason === 'siết ngưỡng' && JSON.parse(a.after_json).value));
  // hiệu lực ngay: 30.000 lít > ngưỡng 20.000 → cảnh báo; nhập tay không chấp nhận cảnh báo thì bị chặn kèm danh sách cảnh báo
  const sample = store.all('XE').find((x) => store.all('HOP_DONG_XE').some((h) => h.contract_id === contractId && h.plate_no === x.plate_no));
  const route = store.all('TUYEN_VC').find((r) => r.is_active).route_code;
  const row = { receive_date: '2026-09-20', route_code: route, fuel_vehicle_code: sample.plate_no, qty_liter: 30000, fuel_price_excl_vat: 20000, giver_unit_code: store.get('HOP_DONG', contractId).customer_unit_code };
  await assert.rejects(rec.saveFuelRows({ contractId, rows: [row], acceptWarnings: false, clientRequestId: rid(), user: ADMIN }), (e) => e.code === 'VALIDATION_FAILED' && e.details.rows[0].issues.some((i) => i.code === 'W_FUEL_QTY_UNUSUAL_HIGH' && /20[.,]?000/.test(i.message)));
  const ok = await rec.saveFuelRows({ contractId, rows: [row], acceptWarnings: true, clientRequestId: rid(), user: ADMIN });
  assert.equal(ok.inserted, 1);
  store.close();
});
