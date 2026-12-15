## DGVC 1.14.3

> **Bản sửa lỗi nội bộ trên nền 1.14.2. Bộ cài chưa ký số Authenticode, chưa kiểm SmartScreen trên Windows Desktop.** SHA-256, commit và run ID chính thức xem ở GitHub Release `v1.14.3`.

Không đổi công thức tính giá, không đổi cấu trúc dữ liệu, định danh sản phẩm, khóa công khai HAK V4 hay cấu trúc gói `.dgvc`. Dữ liệu 1.14.3 đọc được ở 1.14.2.

### Thay đổi so với 1.14.2
- Ngày "hôm nay" lấy theo giờ Việt Nam. Trước đây từ 0h đến 7h sáng, ứng dụng lấy ngày UTC nên lùi về hôm trước ở: lọc xe theo hiệu lực hợp đồng, dòng "Mẫu tạo ngày" của mẫu bảng kê dầu, "lập ngày" trên báo cáo đối chiếu và báo cáo thuê vận chuyển, giá đang áp dụng, tên tệp xuất mặc định, mã lô `SCB-yyyymmdd`, ngày đóng xe khi bỏ khỏi hợp đồng, ngày và tên tệp sao lưu tự động, ngày mặc định trên các màn hình.
- Electron 45.3.3 → 45.7.0 (bản vá bảo mật Chromium). `npm audit` 0 lỗ hổng.

### Trước khi cài đè (từ 1.12.0, 1.13.x hoặc 1.14.x)
1. Tải `DGVC-Setup-1.14.3.exe` và `.sha256`; tính `Get-FileHash .\DGVC-Setup-1.14.3.exe -Algorithm SHA256` và so khớp từng ký tự.
2. Đóng DGVC, dùng **Dữ liệu & sao lưu → Sao lưu ngay** (hoặc sao chép nguyên thư mục dữ liệu) trước khi cài.
3. Chạy bộ cài; dữ liệu, cấu hình và tài khoản giữ nguyên.
4. Mở DGVC: giấy phép production hợp lệ phải còn; kiểm một kỳ tính, xuất PDF/Excel.

### Quay lại bản cũ (rollback)
Gỡ cài đặt 1.14.3 (thư mục dữ liệu được giữ), cài lại `DGVC-Setup-1.14.2.exe` (SHA-256 `eb301a069237780ed1ebd404f22a259df62d02c12d10ccee8decfe7c83193b12`).

### Giới hạn kiểm chứng
- Bộ cài **chưa ký Authenticode**; **chưa kiểm SmartScreen** trên Windows Desktop thật.
- Workflow phát hành kiểm cài đè thật từ 1.3.2, 1.12.0, 1.13.0, 1.13.1, 1.14.1 và 1.14.2.
