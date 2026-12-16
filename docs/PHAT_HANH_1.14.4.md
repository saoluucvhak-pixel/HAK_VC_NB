## DGVC 1.14.4

> **Bản sửa lỗi nội bộ trên nền 1.14.3. Bộ cài chưa ký số Authenticode, chưa kiểm SmartScreen trên Windows Desktop.** SHA-256, commit và run ID chính thức xem ở GitHub Release `v1.14.4`.

Không đổi công thức tính giá, không đổi cấu trúc dữ liệu, định danh sản phẩm, khóa công khai HAK V4 hay cấu trúc gói `.dgvc`. Dữ liệu 1.14.4 đọc được ở 1.14.3.

### Thay đổi so với 1.14.3
- Màn hình thuê vận chuyển: cột "Ngày nạp" của đợt nạp hiện theo ngày Việt Nam. Trước đây đợt nạp từ 0h đến 7h sáng hiện ngày hôm trước vì cột này lấy ngày UTC; nay khớp với ngày trong cảnh báo "File này đã nạp ở đợt…".

### Lưu ý khi dùng
- Các nút lọc nhanh "Tháng này", "Tháng trước", "7 ngày" ở màn Dữ liệu, báo cáo thuê và Công việc vẫn theo giờ của máy; chỉ lệch khi máy không để múi giờ Việt Nam.

### Trước khi cài đè (từ 1.12.0, 1.13.x hoặc 1.14.x)
1. Tải `DGVC-Setup-1.14.4.exe` và `.sha256`; tính `Get-FileHash .\DGVC-Setup-1.14.4.exe -Algorithm SHA256` và so khớp từng ký tự.
2. Đóng DGVC, dùng **Dữ liệu & sao lưu → Sao lưu ngay** (hoặc sao chép nguyên thư mục dữ liệu) trước khi cài.
3. Chạy bộ cài; dữ liệu, cấu hình và tài khoản giữ nguyên.
4. Mở DGVC: giấy phép production hợp lệ phải còn; kiểm một kỳ tính, xuất PDF/Excel.

### Quay lại bản cũ (rollback)
Gỡ cài đặt 1.14.4 (thư mục dữ liệu được giữ), cài lại `DGVC-Setup-1.14.3.exe` (SHA-256 `99f356fad0abac983a58e6ae65f97c6ef789731cba1a1c59f0439c8946e67918`).

### Giới hạn kiểm chứng
- Bộ cài **chưa ký Authenticode**; **chưa kiểm SmartScreen** trên Windows Desktop thật.
- Workflow phát hành kiểm cài đè thật từ 1.3.2, 1.12.0, 1.13.0, 1.13.1, 1.14.1, 1.14.2 và 1.14.3.
