'use strict';
/** Dữ liệu mẫu dùng chung cho các bài quét giao diện (không phải test). */
const { install, KETOAN, rid } = require('./install');
const { ExchangeService } = require('../main/services/ExchangeService');

/** Gói kỳ tính mẫu từ máy khác đơn vị (DH): nhập vào bản cài HAKQN để các màn có kỳ / phiếu cân / dầu / hợp đồng thật. */
async function samplePackage(file) {
  const { store, periods, contractId } = await install('DH', { installId: 'INS-CONTRAST-DH' });
  const k = await periods.calculate({ contractId, dateFrom: '2026-09-18', dateTo: '2026-09-23', routeCode: 'VC.007', excludeReceiptIds: [], reportDate: '2026-09-25', clientRequestId: rid(), user: KETOAN });
  await periods.confirm({ periodId: k.period.period_id, user: KETOAN });
  await new ExchangeService(store).exportPackage({ packageType: 'KY_TINH', periodIds: [k.period.period_id], targetPath: file, user: { username: 'ketoan' } });
  store.close(); return file;
}

module.exports = { samplePackage };
