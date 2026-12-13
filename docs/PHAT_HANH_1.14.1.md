## DGVC 1.14.1

> **Bản sửa lỗi nội bộ trên nền 1.14.0. Bộ cài chưa ký số Authenticode, chưa kiểm SmartScreen trên Windows Desktop.** SHA-256, commit và run ID chính thức xem ở GitHub Release `v1.14.1`.

Không đổi công thức tính giá, không đổi cấu trúc dữ liệu, định danh sản phẩm, khóa công khai HAK V4 hay cấu trúc gói `.dgvc`. Dữ liệu 1.14.1 đọc được ở 1.14.0.

### Thay đổi so với 1.14.0
- Ô tiền và khối lượng (đơn giá dầu, đơn giá thuê/dầu, ngưỡng cảnh báo, cân lần 1/2, KL hàng, đồng hồ km): gõ `19.500` là 19500 dù gõ từng phím; `150,5` là 150,5.
- Nhập Excel: `0.500` đọc là 0,5 (trước đây 500).
- Sửa/xóa phiếu cân và dòng dầu không lọt qua khi cùng lúc có người xác nhận kỳ.
- Sửa phiếu cân: chặn KL hàng ≤ 0, giờ cân 2 trước cân 1, đơn vị không có trong danh mục.
- Tuyến đã ngừng dùng được giữ nguyên khi mở sửa phiếu / dòng dầu / đợt tính.
- Tài khoản XEM mở dòng dầu từ Kiểm tra dữ liệu chỉ xem được.
- Ô chốt đồng hồ km để trống không còn xóa lần chốt đã lưu (bấm Xóa nếu muốn bỏ).
- Bảng: ô trống luôn cuối khi sắp xếp, chữ theo thứ tự tiếng Việt.
- Giao diện đồng bộ màu trạng thái theo theme Sáng/Tối, bo góc, định dạng số vi-VN.

### Lưu ý khi dùng
- Ô trọng tải, thể tích, cự ly, tỷ lệ hao hụt vẫn là ô thập phân như 1.14.0: số lẻ dùng dấu phẩy (`18,5` tấn, `57,82` m³).

### Trước khi cài đè (từ 1.12.0, 1.13.x hoặc 1.14.0)
1. Tải `DGVC-Setup-1.14.1.exe` và `.sha256`; tính `Get-FileHash .\DGVC-Setup-1.14.1.exe -Algorithm SHA256` và so khớp từng ký tự.
2. Đóng DGVC, dùng **Dữ liệu & sao lưu → Sao lưu ngay** (hoặc sao chép nguyên thư mục dữ liệu) trước khi cài.
3. Chạy bộ cài; dữ liệu, cấu hình và tài khoản giữ nguyên.
4. Mở DGVC: giấy phép production hợp lệ phải còn; kiểm một kỳ tính, xuất PDF/Excel.

### Quay lại bản cũ (rollback)
Gỡ cài đặt 1.14.1 (thư mục dữ liệu được giữ), cài lại `DGVC-Setup-1.14.0.exe` (SHA-256 `4c5ee7abb07f63a0e5b326f21573c115724dffefc5f9b002a21c990d12c7d44a`).

### Giới hạn kiểm chứng
- Bộ cài **chưa ký Authenticode**; **chưa kiểm SmartScreen** trên Windows Desktop thật.
- Workflow phát hành kiểm cài đè thật từ 1.3.2, 1.12.0, 1.13.0 và 1.13.1; cài đè từ 1.14.0 chưa có bước kiểm riêng (cùng cấu trúc dữ liệu với 1.14.1).
