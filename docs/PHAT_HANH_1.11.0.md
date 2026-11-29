## DGVC 1.11.0

- **Cấp phép offline HAK v4.** Phần mềm yêu cầu kích hoạt theo từng máy: gửi mã yêu cầu `HAK4.…` cho HAK, nhận mã `HAKA4.…` và file `.haksetup`. Giấy phép được kiểm tra mỗi lần mở và gắn với máy, mã ứng dụng, hạn dùng. Còn ≤ 14 ngày sẽ nhắc gia hạn.
- **Thông tin công ty theo giấy phép.** Tên, mã số thuế, địa chỉ, điện thoại, nhà máy (cùng tên ghi trên chứng từ và loại theo mã số thuế) lấy từ giấy phép và có dấu `*`; muốn đổi phải cấp lại giấy phép. Các thông tin khác vẫn sửa tay. Công ty ở Công ty & đối tác có hai nút: **Sửa thông tin pháp lý** (cập nhật từ giấy phép) và **Sửa thông tin khác**.
- **Đối chiếu mã số thuế:** giấy phép phải cùng mã số thuế với dữ liệu trên máy; không khớp thì phần mềm không mở và nêu rõ lý do.
- **Bộ cài có trang chọn Cài mới / Cập nhật.** Cài đè vẫn giữ dữ liệu; cài im lặng (`/S`) bỏ qua kích hoạt, phần mềm yêu cầu kích hoạt ở lần mở đầu.
- **Quên mật khẩu quản trị:** nút trên màn đăng nhập, phục hồi bằng giấy phép HAK (đối chiếu mã số thuế), ghi nhật ký `AUTH_RESET_BY_LICENSE`, giữ nguyên tài khoản và dữ liệu.
- Lưu ý khi cập nhật: tên ghi trên chứng từ của công ty bản cài đổi theo tên công ty trong giấy phép; nên kiểm tra lại chứng từ in ra.

Bộ cài Windows x64 đi kèm tệp SHA-256. Cần giấy phép HAK để dùng; xem `docs/CAP_PHEP_HAK_V4.md`.
