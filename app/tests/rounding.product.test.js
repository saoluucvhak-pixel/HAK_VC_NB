'use strict';
// Thành tiền phải nhân CHÍNH XÁC rồi mới làm tròn: nhân số thực trước có thể thiếu 1 đồng khi kết quả rơi đúng nửa đồng.
const test = require('node:test');
const assert = require('node:assert/strict');
const { roundProduct, roundDigits } = require('../main/engine/rounding');
const E = require('../main/engine');
const { rentAmountOf, fuelAmountOf, rentLine } = require('../main/services/rentMath');

const cfg = { roundMoneyDigits: 0, roundMoneyMode: 'HALF_UP' };

/** Đối chứng độc lập bằng số nguyên: kg nguyên × đơn giá nguyên ÷ 1000, nửa xa số 0. */
const exact = (kg, price) => Number((BigInt(kg) * BigInt(price) + 500n) / 1000n);

test('16.130 kg × 30.050 = 484.706,5 → 484.707 ở tiền thuê và dòng xác nhận khối lượng', () => {
  assert.equal(rentAmountOf(16130, 30050), 484707);
  assert.equal(E.calculateConfirmationLine({ kg: 16130, unitPrice: 30050, vatRate: 0 }, cfg).amount, 484707);
  // HALF_EVEN: đúng điểm giữa thì về số chẵn
  assert.equal(E.calculateConfirmationLine({ kg: 16130, unitPrice: 30050, vatRate: 0 }, { ...cfg, roundMoneyMode: 'HALF_EVEN' }).amount, 484706);
});

test('Quét mọi điểm nửa đồng: khớp phép tính số nguyên, bản cũ (nhân số thực) có sai', () => {
  let oldWrong = 0;
  for (let kg = 10010; kg < 40000; kg += 10) for (const price of [30050, 47150, 52350, 178050]) {
    assert.equal(rentAmountOf(kg, price), exact(kg, price), `${kg} × ${price}`);
    if (roundDigits((kg / 1000) * price, 0, 'HALF_UP') !== exact(kg, price)) oldWrong++;
  }
  assert.ok(oldWrong > 0, 'bộ dữ liệu phải chạm được lỗi cũ');
});

test('VAT, lít lẻ, số âm, số 0 và đầu vào hỏng', () => {
  assert.equal(E.calculateInvoiceVat(1006.25, 0.08, cfg), 81);          // 80,5
  assert.equal(fuelAmountOf(57.6, 15500), 892800);
  assert.equal(roundProduct(-16130, 30050, { mode: 'HALF_UP', shift10: -3 }), -484707);
  assert.equal(rentAmountOf(0, 30050), 0);
  assert.equal(rentAmountOf('x', 30050), 0);
  assert.equal(rentAmountOf(Infinity, 30050), 0);
  assert.throws(() => roundProduct(NaN, 1), TypeError);
  assert.throws(() => roundProduct(1, 1, { mode: 'UP' }), RangeError);
  assert.deepEqual(rentLine({ kg: 16130, liter: 10, rentPrice: 30050, fuelPrice: 20000, deductFuel: true }),
    { rentAmount: 484707, fuelAmount: 200000, deductFuelAmount: 200000, payable: 284707 });
});
