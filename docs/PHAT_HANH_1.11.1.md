## DGVC 1.11.1

- **Cài mới cho công ty khác có hỏi xác nhận.** Khi máy đang có dữ liệu của công ty B mà cài mới bằng giấy phép của công ty A, Setup nêu rõ hai công ty (kèm mã số thuế) và hỏi trước khi tách dữ liệu cũ. Chọn Hủy thì giữ nguyên dữ liệu và giấy phép đang dùng. Dữ liệu cũ không bị xóa, vẫn nằm trong thư mục của nó.
- **Báo khi thông tin công ty đổi theo giấy phép.** Khi giấy phép (cùng mã số thuế) có tên, địa chỉ, điện thoại, nhà máy, tên ghi trên chứng từ hoặc loại khác với dữ liệu, phần mềm cập nhật theo giấy phép và hiện hộp thoại liệt kê từng thay đổi (trước → sau). "Sửa thông tin pháp lý" cũng nêu các thay đổi.
- **Báo khi nhận mã số thuế từ giấy phép.** Nếu dữ liệu của công ty chưa có mã số thuế, phần mềm ghi mã số thuế theo giấy phép và báo cho người dùng.
- Số lần mở sau không báo lại nếu không có thay đổi.

Bộ cài Windows x64 đi kèm tệp SHA-256. Cài đè để giữ dữ liệu hiện có; cần giấy phép HAK, xem `docs/CAP_PHEP_HAK_V4.md`.
