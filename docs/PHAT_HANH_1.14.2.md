## DGVC 1.14.2

> **Bản sửa lỗi nội bộ trên nền 1.14.1. Bộ cài chưa ký số Authenticode, chưa kiểm SmartScreen trên Windows Desktop.** SHA-256, commit và run ID chính thức xem ở GitHub Release `v1.14.2`.

Không đổi công thức tính giá ở ca thường (`verify:seed` khớp Excel cho HAKQN, ĐH, HAK), không đổi cấu trúc dữ liệu, định danh sản phẩm, khóa công khai HAK V4 hay cấu trúc gói `.dgvc`. Dữ liệu 1.14.2 đọc được ở 1.14.1.

### Thay đổi so với 1.14.1
- Kỳ có cả dòng tính theo tấn và dòng tính theo m³: tổng hiện "x tấn + y m³" thay vì cộng lẫn hai đơn vị.
- Sửa phiếu cân / dòng dầu: cờ cảnh báo được tính lại, đổi cờ thì phải xác nhận lại; chỉ kỳ nháp bị đánh dấu tính lại.
- Sửa dòng dầu trùng nội dung với dòng khác cùng hợp đồng bị chặn.
- Dòng dầu ở kỳ đã xác nhận: sửa mô tả phải ghi lý do, không có nút Xóa. Kỳ đã khóa: chỉ ADMIN hoặc người có quyền mở khóa sửa được mô tả.
- Đồng hồ km đọc đúng số kiểu Việt (`125.430`), từ chối ngày không có thật.
- Đơn giá thầu phụ nhập sai báo lỗi tại ô, không âm thầm thành 0.
- Mở màn Mã giá không còn ghi dữ liệu.
- Đóng form đang nhập dở: app hỏi "Bỏ thay đổi chưa lưu?" (Hủy / Bỏ thay đổi).
- Từ chối file đối tác, gói `.dgvc`, file lưu trữ năm quá lớn hoặc giải nén bất thường; không mở tệp qua đường dẫn mạng hay liên kết trỏ tới tệp chạy được.
- Dòng (8) trên đối chiếu ghi rõ "theo đơn giá chưa VAT".

### Lưu ý khi dùng
- Ô trọng tải, thể tích, cự ly, tỷ lệ hao hụt vẫn là ô thập phân như 1.14.x: số lẻ dùng dấu phẩy (`18,5` tấn).
- File đối tác lớn hơn 64 MB (.json/.dgvc) hoặc 100 MB (Excel) sẽ bị từ chối; tách file nếu gặp.

### Trước khi cài đè (từ 1.12.0, 1.13.x hoặc 1.14.x)
1. Tải `DGVC-Setup-1.14.2.exe` và `.sha256`; tính `Get-FileHash .\DGVC-Setup-1.14.2.exe -Algorithm SHA256` và so khớp từng ký tự.
2. Đóng DGVC, dùng **Dữ liệu & sao lưu → Sao lưu ngay** (hoặc sao chép nguyên thư mục dữ liệu) trước khi cài.
3. Chạy bộ cài; dữ liệu, cấu hình và tài khoản giữ nguyên.
4. Mở DGVC: giấy phép production hợp lệ phải còn; kiểm một kỳ tính, xuất PDF/Excel.

### Quay lại bản cũ (rollback)
Gỡ cài đặt 1.14.2 (thư mục dữ liệu được giữ), cài lại `DGVC-Setup-1.14.1.exe` (SHA-256 `f2a73a3d5f26ff330312cea35de94036c843f1ed7a56b6fb28570e51ef0749c1`).

### Giới hạn kiểm chứng
- Bộ cài **chưa ký Authenticode**; **chưa kiểm SmartScreen** trên Windows Desktop thật.
- Workflow phát hành kiểm cài đè thật từ 1.3.2, 1.12.0, 1.13.0, 1.13.1 và 1.14.1. Bài tự cập nhật và phục hồi vẫn chạy với nguồn 1.13.1.
- Mã cờ cảnh báo giữ tên hiện có trong mã nguồn (`W_KG_MISMATCH`, `W_KG_UNUSUAL_HIGH`, `W_KG_IMPLAUSIBLE`, `W_OVERNIGHT`); cảnh báo quá tải xe vẫn tính lúc tính kỳ, không lưu thành cờ trên phiếu.
