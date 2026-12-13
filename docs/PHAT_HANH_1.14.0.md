## DGVC 1.14.0

> **Bản Stable nội bộ (chính sách nghiệm thu tinh gọn V4.0). Bộ cài chưa ký số Authenticode, chưa kiểm SmartScreen trên Windows Desktop.** SHA-256, commit và run ID chính thức ghi trong `HAK_ACCEPTANCE.md` và `CHANGELOG.md` sau khi phát hành.

Bản nâng cấp giao diện, màn nhập liệu, ca biên công thức và gia cố lưu trữ/bảo mật. **Không đổi** công thức tính giá ở ca thường (số dữ liệu mẫu của HAKQN, ĐH, HAK giữ từng đồng — `npm run verify:seed`), không đổi định danh sản phẩm, khóa công khai HAK V4 hay cấu trúc gói `.dgvc`.

### Thay đổi so với 1.13.1
- Giao diện đồng bộ cho cả cửa sổ kích hoạt và chọn công ty; Sáng/Tối; kiểm tương phản 0 lỗi; bố cục gọn ở màn trạm cân 1366×768 (125%/150%).
- Giao nhận dầu: cảnh báo trước khi ghi, sửa dòng dầu đầy đủ, khóa số liệu khi kỳ đã xác nhận.
- Ô nhập: lỗi hiện ngay dưới ô; nhập số kiểu Việt hoặc quốc tế.
- Cài đặt → Tham số tính: ADMIN chỉnh 3 ngưỡng cảnh báo nhập (có nhật ký). Tự khóa màn hình khi không thao tác (chế độ tài khoản).
- Ca biên công thức: gộp biển số nhiều tuyến, chênh lệch VAT, tổng tấn m³, giá dầu gia quyền chia 0.
- Lưu trữ/bảo mật: xem `CHANGELOG.md` mục 1.14.0.

### Lưu ý khi dùng
- **Ô số kiểu Việt:** dấu `.` ngăn nghìn khi đủ nhóm 3 chữ số (`150.000` = 150000, `1.500` = 1500), `,` là thập phân; `0.4` và `0,4` đều là 0,4. Cẩn thận với số thập phân có đúng 3 chữ số lẻ viết bằng dấu chấm (ví dụ `18.500` tấn sẽ đọc là 18500): hãy dùng dấu phẩy (`18,5`).
- **Tổng tấn BKVC khi kỳ có dòng m³** được làm tròn 2 số lẻ (trước đây có thể hiện số lẻ dài kiểu 54,629000000000005); chỉ ảnh hưởng hiển thị tổng tấn, không ảnh hưởng tiền.
- **Ô trọng tải, thể tích, cự ly** có trần hợp lý (100 tấn, 500 m³, 5.000 km): gõ nhầm `57.820` (dấu chấm thay dấu phẩy) bị báo lỗi ngay thay vì lưu thành 57820.
- Tự khóa màn hình: khi hết thời gian không thao tác app che màn hình và đòi mật khẩu của tài khoản đang mở; form đang gõ và màn đang mở được giữ.

### Trước khi cài đè (từ 1.12.0, 1.13.0 hoặc 1.13.1)
1. Tải `DGVC-Setup-1.14.0.exe` và `.sha256`; tính `Get-FileHash .\DGVC-Setup-1.14.0.exe -Algorithm SHA256` và so khớp từng ký tự.
2. Đóng DGVC, dùng **Dữ liệu & sao lưu → Sao lưu ngay** (hoặc sao chép nguyên thư mục dữ liệu) trước khi cài.
3. Chạy bộ cài; dữ liệu, cấu hình và tài khoản giữ nguyên.
4. Mở DGVC: giấy phép production hợp lệ phải còn; kiểm một kỳ tính, xuất PDF/Excel.

### Quay lại bản cũ (rollback)
Gỡ cài đặt 1.14.0 (thư mục dữ liệu được giữ), cài lại `DGVC-Setup-1.13.1.exe` (SHA-256 `0ced563b0ff4161b91f765b55cb6cda238930d162cbf51300da9034d1a592e0a`). Dữ liệu 1.14.0 không đổi cấu trúc nên đọc được ở 1.13.1.

### Giới hạn kiểm chứng (công bố trung thực)
- Bộ cài **chưa ký Authenticode**; **chưa kiểm SmartScreen** trên Windows Desktop thật.
- PowerShell tự cập nhật, khóa quyền cửa sổ và hai cửa sổ phụ (kích hoạt, chọn công ty) mới kiểm bằng test/mô phỏng và trên runner GitHub, chưa kiểm trên máy Desktop.
- Nâng cấp giữ giấy phép được kiểm bằng khóa QA cách ly; **chưa chạy giấy phép production thật** trong CI (theo V4.0).
- Tỉ lệ 125%/150% kiểm bằng chiều rộng tương đương (1093/910 px), không phải zoom hệ điều hành thật.
