## DGVC 1.12.0

- **Nhiều công ty trên một máy.** Mỗi công ty (theo mã số thuế) có thư mục dữ liệu riêng, nhớ khi cấp phép; giấy phép của từng công ty được lưu riêng. Máy có từ 2 công ty hiện màn "Chọn công ty làm việc" lúc mở; menu **Tệp → Đổi công ty…** mở lại màn này.
- **Nạp giấy phép của công ty khác dữ liệu đang mở:** chọn Mở dữ liệu có sẵn / Tạo dữ liệu mới / Hủy. Tạo mới → màn khởi tạo cố định công ty theo giấy phép, chọn thư mục lưu; thư mục gợi ý không đè dữ liệu công ty khác. Dữ liệu cũ không bị xóa.
- **Tự cập nhật:** **Trợ giúp → Kiểm tra bản cập nhật…** (và tự kiểm tối đa 1 lần/24 giờ). Tải từ GitHub Releases, kiểm SHA-256, cài im lặng giữ dữ liệu và giấy phép, tự mở lại. Bộ cài chưa ký số.
- **Chuyển máy:** **Tệp → Xuất / Nhập danh sách công ty…** (không gồm giấy phép — máy mới cần HAK cấp lại), **Tìm lại thư mục…** trong màn chọn công ty.
- **Bộ cài:** kiểm tra thư mục cài ghi được trước khi chép file.
- Tách các file mã lớn cho dễ bảo trì; không đổi hành vi.

Bộ cài Windows x64 đi kèm tệp SHA-256. Cài đè để giữ dữ liệu hiện có; cần giấy phép HAK, xem `docs/CAP_PHEP_HAK_V4.md`.
