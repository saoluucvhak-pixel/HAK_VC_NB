'use strict';
// Ca biên công thức (PHA 4 / G4): BKVC gộp theo biển số nhiều tuyến, dồn VAT, sai số dấu phẩy động tổng tấn, giá dầu WEIGHTED lít = 0.
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildConfirmation } = require('../main/engine/period');
const { calculateFuelPrice } = require('../main/engine/formulas');
const { DEFAULTS } = require('../main/engine/config');

const cfg = (o = {}) => ({ ...DEFAULTS, vatRate: 0.08, roundMoneyDigits: 0, roundMoneyMode: 'HALF_EVEN', bkvcSort: 'PLATE_ASC', ...o });
const res = (routeCode, price, extra = {}) => ({ routeCode, transportPrice: price, priceMethod: 'THEO_GIA_DAU', uom: 'TAN', basisM3: false, ...extra });
const tk = (plate, route, kg) => ({ ticket_id: `${plate}${route}${kg}`, plate_no: plate, route_code: route, net_kg: kg, owner_unit_code: 'U1' });

test('BKVC PLATE: 1 biển số 1 tuyến vẫn gộp như cũ', () => {
  const r = buildConfirmation([res('A', 100000)], [tk('X1', 'A', 10000), tk('X1', 'A', 20000)], [], cfg({ bkvcGroupBy: 'PLATE' }));
  assert.equal(r.lines.length, 1);
  assert.equal(r.lines[0].kg, 30000);
  assert.equal(r.lines[0].amount, 3000000);
});

test('BKVC PLATE: cùng biển số, 2 tuyến khác đơn giá -> tách dòng theo (biển số, tuyến), không dùng nhầm đơn giá tuyến đầu', () => {
  const r = buildConfirmation([res('A', 100000), res('B', 200000)],
    [tk('X1', 'A', 10000), tk('X1', 'B', 10000), tk('X2', 'A', 5000)], [], cfg({ bkvcGroupBy: 'PLATE' }));
  const x1 = r.lines.filter((l) => l.plateNo === 'X1');
  assert.equal(x1.length, 2);
  assert.deepEqual(x1.map((l) => [l.routeCode, l.unitPrice, l.amount]), [['A', 100000, 1000000], ['B', 200000, 2000000]]);
  assert.equal(r.lines.filter((l) => l.plateNo === 'X2').length, 1);
  assert.equal(r.totals.amount, 1000000 + 2000000 + 500000);
});

test('BKVC PLATE: cùng biển số, 2 tuyến CÙNG đơn giá và cùng ĐVT -> vẫn gộp như cũ', () => {
  const r = buildConfirmation([res('A', 100000), res('B', 100000)], [tk('X1', 'A', 10000), tk('X1', 'B', 10000)], [], cfg({ bkvcGroupBy: 'PLATE' }));
  assert.equal(r.lines.length, 1);
  assert.equal(r.lines[0].amount, 2000000);
});

test('BKVC VAT TOTAL: diff không dồn vào dòng cuối có amount = 0 (không sinh vat < 0)', () => {
  // 3 dòng tiền lẻ làm tròn VAT từng dòng lệch so với VAT trên tổng; dòng cuối amount = 0
  const results = [res('A', 125), res('Z', 0)];
  const tickets = [tk('P1', 'A', 1000), tk('P2', 'A', 1000), tk('P3', 'A', 1000), tk('P9', 'Z', 1000)];
  const c = cfg({ vatRoundBasis: 'TOTAL', vatRate: 0.1 });
  const r = buildConfirmation(results, tickets, [], c);
  for (const l of r.lines) assert.ok(l.vat >= 0, `vat dòng ${l.plateNo} < 0`);
  const sumAmt = r.lines.reduce((a, l) => a + l.amount, 0);
  assert.equal(r.totals.vat, 38); // 375 × 10% = 37,5 → HALF_EVEN = 38; từng dòng 12 → diff = +2
  assert.equal(sumAmt, 375);
  const last = r.lines[r.lines.length - 1];
  assert.equal(last.amount, 0);
  assert.equal(last.vat, 0);
});

test('BKVC VAT TOTAL: ca thường (dòng cuối có tiền) vẫn dồn vào dòng cuối', () => {
  const results = [res('A', 125)];
  const tickets = [tk('P1', 'A', 1000), tk('P2', 'A', 1000), tk('P3', 'A', 1000)];
  const r = buildConfirmation(results, tickets, [], cfg({ vatRoundBasis: 'TOTAL', vatRate: 0.1, bkvcGroupBy: 'PLATE' }));
  assert.equal(r.totals.vat, 38);
  assert.deepEqual(r.lines.map((l) => l.vat), [12, 12, 14]);
  assert.equal(r.totals.total, r.totals.amount + r.totals.vat);
});

test('BKVC VAT TOTAL: giảm theo VAT còn lại, bỏ qua dòng cuối không có VAT', () => {
  const c = cfg({ vatRoundBasis: 'TOTAL', bkvcGroupBy: 'PLATE' });
  const results = [res('A', 7), res('Z', 1)];
  for (const [count, expectedVat] of [[2, 1], [5, 3]]) {
    const taxed = Array.from({ length: count }, (_, i) => tk(`P${i}`, 'A', 1000));
    const r = buildConfirmation(results, [...taxed, tk('Z', 'Z', 1000)], [], c);
    assert.equal(r.totals.vat, expectedVat);
    assert.equal(r.lines.at(-1).vat, 0);
    assert.ok(r.lines.every((l) => l.vat >= 0 && l.amountInclVat === l.amount + l.vat));
    assert.equal(r.lines.reduce((sum, l) => sum + (l.vatAdjust || 0), 0), expectedVat - count);
  }
});

test('BKVC kỳ có dòng m3: tổng tấn làm tròn 2 số, không còn đuôi dấu phẩy động', () => {
  const results = [res('M', 1000, { priceMethod: 'CO_DINH', uom: 'M3' })];
  const routes = [{ route_code: 'M' }];
  const vehicles = [{ plate_no: 'V1', volume_m3: 0.1 }, { plate_no: 'V2', volume_m3: 0.2 }, { plate_no: 'V3', volume_m3: 0.3 }];
  const tickets = [tk('V1', 'M', 1), tk('V2', 'M', 1), tk('V3', 'M', 1)];
  const r = buildConfirmation(results, tickets, [], cfg(), vehicles, routes);
  assert.equal(r.totals.ton, 0.6);
});

test('Giá dầu WEIGHTED: tổng lít = 0 hoặc âm -> null thay vì NaN/Infinity', () => {
  const c = { ...DEFAULTS, fuelPriceMethod: 'WEIGHTED', pqInt64Cast: false };
  assert.equal(calculateFuelPrice([{ qty_liter: 0, fuel_price_excl_vat: 20000 }], c), null);
  assert.equal(calculateFuelPrice([{ qty_liter: 100, fuel_price_excl_vat: 20000 }, { qty_liter: -100, fuel_price_excl_vat: 20000 }], c), null);
  assert.equal(calculateFuelPrice([{ qty_liter: 100, fuel_price_excl_vat: 20000 }, { qty_liter: 100, fuel_price_excl_vat: 22000 }], c), 21000);
});
