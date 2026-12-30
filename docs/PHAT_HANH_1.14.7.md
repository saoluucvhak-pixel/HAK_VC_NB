## DGVC 1.14.7

- File Excel "Căn cứ giá hợp đồng": tuyến có đơn giá HĐ nhập tay ghi thẳng số vào ô ĐƠN GIÁ HĐ (kèm ghi chú "đơn giá HĐ nhập tay"), Excel tính lại không còn ra giá khác app/PDF. Dòng tự tính làm tròn ngân hàng như app khi ROUND_PRICE_MODE = HALF_EVEN (mặc định): 112.500 → 112.000.
- Tiền dầu nhân chính xác rồi mới làm tròn ở Biên bản giao nhận dầu, Bảng kê giao nhận dầu và thống kê dầu hợp đồng: 16,13 lít × 30.050 đ ra 484.707 đ (trước đây 484.706 đ); dòng bù trừ −12,3 lít × 18.455 đ ra −226.997 đ.

Tải `DGVC-Setup-1.14.7.exe` cùng tệp `.sha256` để đối chiếu SHA-256. Bộ cài chưa ký Authenticode. Bản Stable dùng để kiểm cài đè và rollback là 1.14.5.
