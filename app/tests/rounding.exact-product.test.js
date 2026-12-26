'use strict';
/**
 * Tiền thuê vận chuyển và Thành tiền BKVC phải bằng ROUND(kg ÷ 1000 × đơn giá, 0) tính CHÍNH XÁC (như Excel ROUND / MISA).
 * Trước đây nhân bằng số thực rồi mới làm tròn nên lệch 1 đ ở điểm giữa: 10.014 kg × 47.250 đ/tấn = 473161,49999999994 → 473.161 (đúng 473.162).
 * So với kết quả tham chiếu tính bằng BigInt trên một dải rộng kg × đơn giá.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { roundProduct } = require('../main/engine/rounding');
const { calculateConfirmationLine, calculateConfirmationLineM3 } = require('../main/engine/formulas');
const { rentAmountOf, rentLine } = require('../main/services/rentMath');

/** Tham chiếu: làm tròn n ÷ 10^scale (n là BigInt) đến số nguyên, theo mode — không dùng số thực. */
function refRound(n, scale, mode) {
  const div = 10n ** BigInt(scale);
  const neg = n < 0n; const a = neg ? -n : n;
  let q = a / div; const rem2 = (a % div) * 2n;
  if (rem2 > div || (rem2 === div && (mode === 'HALF_UP' || q % 2n === 1n))) q += 1n;
  const v = Number(q);
  return neg && v ? -v : v;
}
const refAmount = (kg, price, mode) => refRound(BigInt(kg) * BigInt(price), 3, mode);

const cfgOf = (mode) => ({ roundMoneyDigits: 0, roundMoneyMode: mode });
// Đơn giá đ/tấn: các mức thực tế (bội 50/250/1.000) và vài số lẻ
const PRICES = [47250, 47500, 152750, 160000, 178000, 12345, 98765, 250, 1500, 33333, 85050, 120125, 999999];

test('Điểm giữa: 10.014 kg × 47.250 đ/tấn → 473.162 (không phải 473.161)', () => {
  assert.equal(rentAmountOf(10014, 47250), 473162);
  assert.equal(rentLine({ kg: 10014, liter: 0, rentPrice: 47250, fuelPrice: 0, deductFuel: false }).rentAmount, 473162);
  assert.equal(calculateConfirmationLine({ kg: 10014, unitPrice: 47250, vatRate: 0.08 }, cfgOf('HALF_UP')).amount, 473162);
  // HALF_EVEN: 473161,5 → 473.162 (số chẵn); 473160,5 → 473.160
  assert.equal(calculateConfirmationLine({ kg: 10014, unitPrice: 47250, vatRate: 0.08 }, cfgOf('HALF_EVEN')).amount, 473162);
  assert.equal(roundProduct([1, 4731605], 0, 'HALF_EVEN', -1), 473160);
  assert.equal(roundProduct([1, 4731605], 0, 'HALF_UP', -1), 473161);
  // Số âm (dòng điều chỉnh giảm): làm tròn xa số 0 như ROUND của Excel
  assert.equal(rentAmountOf(-10014, 47250), -473162);
  assert.equal(calculateConfirmationLine({ kg: -10014, unitPrice: 47250, vatRate: 0.08 }, cfgOf('HALF_UP')).amount, -473162);
});

test('Đầu vào rỗng / 0 / không phải số vẫn ra 0 như cũ', () => {
  assert.equal(rentAmountOf(0, 47250), 0);
  assert.equal(rentAmountOf(10014, 0), 0);
  assert.equal(rentAmountOf(null, 47250), 0);
  assert.equal(rentAmountOf('abc', 47250), 0);
  assert.equal(rentAmountOf(Infinity, 47250), 0);
  assert.equal(Object.is(rentAmountOf(-0, 47250), 0), true);
  assert.equal(calculateConfirmationLine({ kg: 0, unitPrice: 47250, vatRate: 0.08 }, cfgOf('HALF_UP')).amount, 0);
});

test('Tiền thuê khớp tham chiếu BigInt trên dải kg × đơn giá (HALF_UP)', () => {
  const bad = []; let halfPoints = 0;
  for (const price of PRICES) {
    for (let kg = 1; kg <= 40000; kg += 1) {
      const want = refAmount(kg, price, 'HALF_UP');
      if ((BigInt(kg) * BigInt(price)) % 1000n === 500n) halfPoints += 1;
      const got = rentAmountOf(kg, price);
      if (got !== want) bad.push({ kg, price, want, got });
    }
  }
  assert.ok(halfPoints > 1000, `dải thử phải có nhiều điểm giữa (có ${halfPoints})`);
  assert.equal(bad.length, 0, `Sai ${bad.length} trường hợp, vd ${JSON.stringify(bad.slice(0, 5))}`);
});

test('Thành tiền BKVC khớp tham chiếu BigInt trên dải kg × đơn giá (HALF_UP và HALF_EVEN)', () => {
  for (const mode of ['HALF_UP', 'HALF_EVEN']) {
    const cfg = cfgOf(mode); const bad = [];
    for (const price of PRICES) {
      for (let kg = 1; kg <= 400000; kg += 7) {
        const want = refAmount(kg, price, mode);
        const got = calculateConfirmationLine({ kg, unitPrice: price, vatRate: 0.08 }, cfg).amount;
        if (got !== want) bad.push({ kg, price, want, got });
      }
    }
    assert.equal(bad.length, 0, `${mode}: sai ${bad.length} trường hợp, vd ${JSON.stringify(bad.slice(0, 5))}`);
  }
});

test('Thành tiền BKVC dòng m³ (m³ làm tròn 2 số × đơn giá) khớp tham chiếu BigInt', () => {
  for (const mode of ['HALF_UP', 'HALF_EVEN']) {
    const cfg = cfgOf(mode); const bad = [];
    for (const price of [150050, 98765, 47250, 33333]) {
      for (let c = 1; c <= 50000; c += 1) {           // m³ = c / 100
        const want = refRound(BigInt(c) * BigInt(price), 2, mode);
        const got = calculateConfirmationLineM3({ m3: c / 100, unitPrice: price, vatRate: 0.08 }, cfg).amount;
        if (got !== want) bad.push({ m3: c / 100, price, want, got });
      }
    }
    assert.equal(bad.length, 0, `${mode}: sai ${bad.length} trường hợp, vd ${JSON.stringify(bad.slice(0, 5))}`);
  }
});

test('roundProduct nhân chính xác cả số lẻ thập phân và số rất lớn', () => {
  assert.equal(roundProduct([10014.5, 47250], 0, 'HALF_UP', -3), refRound(100145n * 47250n, 4, 'HALF_UP'));
  assert.equal(roundProduct([0.1, 0.2], 2, 'HALF_UP'), 0.02);
  assert.equal(roundProduct([1.005], 2, 'HALF_UP'), 1.01);
  // vượt Number.MAX_SAFE_INTEGER khi nhân: 9.007.199.254 kg × 1.000.001 đ/tấn
  assert.equal(roundProduct([9007199254, 1000001], 0, 'HALF_UP', -3), refAmount(9007199254, 1000001, 'HALF_UP'));
  assert.throws(() => roundProduct([NaN, 1], 0, 'HALF_UP'), TypeError);
});
