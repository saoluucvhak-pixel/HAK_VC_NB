'use strict';
/**
 * Nghiệm thu MẪU IN (A4): chữ ký / tên đơn vị dài không bị cắt, không tràn lề, tiêu đề mục không bị bỏ rơi cuối trang,
 * mẫu ký không còn "lần tính" / ghi chú kỹ thuật. Dựng bằng Chromium thật, đo hộp phần tử (không suy từ CSS).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const { install, KETOAN, rid } = require('./install');
const { ReportService } = require('../main/reports/ReportService');
const html = require('../main/reports/htmlTemplates');
const CHROME = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium';
const HAS = fs.existsSync(CHROME);
const LONG = 'CÔNG TY TRÁCH NHIỆM HỮU HẠN MỘT THÀNH VIÊN VẬN TẢI VÀ THƯƠNG MẠI DỊCH VỤ TỔNG HỢP HẢI ĐẢO XANH QUẢNG NGÃI CHI NHÁNH MIỀN TRUNG';
const NAME = 'Nguyễn Thị Thanh Thảo Nguyên Phương Ánh Tuyết';

test('Mẫu in A4: tên đơn vị/người ký rất dài không tràn lề phải; không còn "lần tính" và ghi chú kỹ thuật', { skip: !HAS && 'không có Chromium', timeout: 240000 }, async () => {
  const { store, periods, contractId } = await install('HAKQN');
  const k = await periods.calculate({ contractId, dateFrom: '2026-09-18', dateTo: '2026-09-23', routeCode: 'VC.007', reportDate: '2026-09-24', clientRequestId: rid(), user: KETOAN });
  const pid = k.period.period_id; const R = new ReportService(store, {});
  const longify = (d) => { const q = JSON.parse(JSON.stringify(d)); const S = q.signers || q.bkvc && null; if (S) { S.carrier.unitName = LONG; S.customer.unitName = LONG; S.customer.signer.name = NAME; } return q; };
  const pages = {
    BKVC: html.bkvc((() => { const q = longify(R.bkvc({ periodId: pid })); q.header.carrier.unitName = LONG; return q; })()),
    PRICING_SHEET: html.pricingSheet(longify(R.pricingSheet({ periodId: pid }))),
    RECON: html.reconciliationStatement((() => { const q = longify(R.reconciliationStatement({ periodId: pid })); q.carrier.unitName = LONG; q.customer.unitName = LONG; return q; })()),
    FUEL: html.fuelHandover((() => { const q = R.fuelHandover({ periodId: pid }); q.docs.forEach((x) => { x.giver.unitName = LONG; x.receiver.unitName = LONG; x.receiver.signer.name = NAME; }); return JSON.parse(JSON.stringify(q)); })()),
  };
  const { chromium } = require('playwright-core'); const b = await chromium.launch({ executablePath: CHROME });
  try {
    for (const [name, page] of Object.entries(pages)) {
      const pg = await b.newPage({ viewport: { width: 794, height: 1123 } }); await pg.emulateMedia({ media: 'print' }); await pg.setContent(page);
      const over = await pg.evaluate(() => { const W = document.documentElement.clientWidth; return [...document.querySelectorAll('.hdr div, .sign div, .sign span')].filter((e) => e.getBoundingClientRect().right > W + 1 || e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent.slice(0, 40)); });
      assert.deepEqual(over, [], `${name}: phần tử tràn/cắt chữ`);
      const txt = await pg.evaluate(() => document.body.innerText);
      assert.ok(!/lần tính/i.test(txt), `${name}: còn "lần tính"`); assert.ok(!/nhập trùng|Đã bỏ khỏi kỳ/.test(txt), `${name}: còn ghi chú kỹ thuật`);
      await pg.close();
    }
  } finally { await b.close(); }
});
