'use strict';
/**
 * rentMath — công thức tiền THUÊ vận chuyển dùng CHUNG cho Đối chiếu 3 tiêu chí (ReconcileService.compare) và Báo cáo thuê vận chuyển
 * (SubcontractService.report). Một nơi duy nhất để hai màn không bao giờ lệch nhau:
 *   tiền thuê  = làm tròn(khối lượng kg ÷ 1000 × đơn giá thuê đ/tấn)          — TÍNH THEO TỪNG XE rồi cộng lại
 *   tiền dầu   = làm tròn(số lít × đơn giá dầu đ/lít)
 *   dầu trừ    = tiền dầu nếu đợt có "trừ dầu", ngược lại 0
 *   thực trả   = tiền thuê − dầu trừ
 */
const { roundDigits, roundProduct } = require('../engine/rounding');
// 1.14.2: làm tròn thập phân chính xác, nửa xa số 0 (như ROUND của Excel) — Math.round lệch ở số âm (−0,5 → 0) và sai số dấu phẩy động
// Nhân chính xác trên số thập phân rồi mới làm tròn — 16.130 kg × 30.050 ra 484.707, không còn thiếu 1 đồng
const r0 = (a, b, shift10 = 0) => (Number.isFinite(a) && Number.isFinite(b) ? roundProduct(a, b, { mode: 'HALF_UP', shift10 }) : 0);
const rentAmountOf = (kg, rentPrice) => r0(Number(kg) || 0, Number(rentPrice) || 0, -3);
const fuelAmountOf = (liter, fuelPrice) => r0(Number(liter) || 0, Number(fuelPrice) || 0);
const tonOf = (kg) => { const t = (Number(kg) || 0) / 1000; return Number.isFinite(t) && t ? roundDigits(t, 2, 'HALF_UP') : 0; };

/** Một xe (hoặc một bên của một xe): { rentAmount, fuelAmount, deductFuelAmount, payable }. */
function rentLine({ kg, liter, rentPrice, fuelPrice, deductFuel }) {
  const rentAmount = rentAmountOf(kg, rentPrice);
  const fuelAmount = fuelAmountOf(liter, fuelPrice);
  const deductFuelAmount = deductFuel ? fuelAmount : 0;
  return { rentAmount, fuelAmount, deductFuelAmount, payable: rentAmount - deductFuelAmount };
}

module.exports = { rentAmountOf, fuelAmountOf, tonOf, rentLine };
