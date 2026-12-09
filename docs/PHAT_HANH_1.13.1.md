## DGVC 1.13.1

> **Bản Stable nội bộ (chính sách nghiệm thu tinh gọn V4.0). Bộ cài chưa ký số Authenticode, chưa kiểm SmartScreen trên Windows Desktop.** SHA-256 chính thức nằm trong tệp `DGVC-Setup-1.13.1.exe.sha256` đính kèm bản phát hành, `BUILD_INFO.json` và [`HAK_ACCEPTANCE.md`](../HAK_ACCEPTANCE.md). Đối chiếu trước khi cài; không tắt Windows Defender/SmartScreen để cài.

Bản ổn định hóa của 1.13.0: sửa lỗi giao diện/dữ liệu, tách mô-đun mã nguồn, siết kiểm thử và quy trình dựng. **Không đổi** công thức tính giá, định dạng gói `.dgvc`, `PRODUCT = 'com.hakgroup.dgvc'`, `appId = 'vn.hakgroup.dgvc'`, khóa công khai HAK V4 và chính sách cấp phép. HAKR1/HAKRA1 production vẫn TẮT.

### Thay đổi so với 1.13.0
- Lệnh ghi qua giao diện không còn bị nuốt kết quả khi người dùng đổi màn (STALE_CONTEXT); mọi lệnh của router phải được phân loại ghi/đọc (test `ui.write-actions`).
- Mã hợp đồng không phân biệt hoa/thường khi kiểm trùng; hồ sơ cũ vẫn sửa được.
- Bỏ nội suy chuỗi lỗi vào `innerHTML`; băm mật khẩu `setup.init` bất đồng bộ; ngưỡng cảnh báo nhập đọc từ bảng CONFIG (mặc định 100000, thiếu khóa vẫn chạy).
- Tách `AppContext`, `views/system`, `CatalogService` thành mô-đun (hành vi không đổi).
- Quy trình dựng kiểm nâng cấp từ cả `1.12.0` và `1.13.0` (cài đè thật trên Windows Runner) và từ `1.3.2`; `audit` là cổng bắt buộc.

### Trước khi cài đè (từ 1.12.0 hoặc 1.13.0)
1. Tải `DGVC-Setup-1.13.1.exe` và `.sha256`; tính `Get-FileHash .\DGVC-Setup-1.13.1.exe -Algorithm SHA256` và so khớp từng ký tự.
2. Đóng DGVC, rồi dùng **Dữ liệu & sao lưu → Sao lưu ngay** (hoặc sao chép nguyên thư mục dữ liệu) trước khi cài.
3. Chạy bộ cài; dữ liệu, cấu hình và tài khoản được giữ nguyên (cài đè không đụng thư mục dữ liệu).
4. Mở DGVC: giấy phép production hợp lệ đang dùng phải được giữ; kiểm một kỳ tính và xuất PDF/Excel.

### Quay lại bản cũ (rollback)
- Gỡ cài đặt 1.13.1 (thư mục dữ liệu được giữ), cài lại `DGVC-Setup-1.13.0.exe` (SHA-256 `99e0aba480679c431ff9c477e6632fce041b7adbe4b7739ecdea3bc59bd505bc`) hoặc `DGVC-Setup-1.12.0.exe` (SHA-256 `918c6cb01c04b4cfaa969efaf3b31fa5725374d4186ef4ec5e9a1b6f6ff708e6`). Nếu dữ liệu đã được kho mới ghi sau nâng cấp, khôi phục từ bản sao lưu đã tạo ở bước 2.

### Giới hạn kiểm chứng (công bố trung thực)
- Bộ cài **chưa ký Authenticode**; **chưa kiểm SmartScreen** trên Windows Desktop thật.
- Nâng cấp giữ giấy phép được kiểm bằng khóa QA cách ly; **chưa chạy giấy phép production thật** trong CI (theo V4.0, chủ sở hữu độc quyền cấp giấy phép production).
- 21 mục License Center thuộc phạm vi License Center, không kiểm lặp tại repo này.
