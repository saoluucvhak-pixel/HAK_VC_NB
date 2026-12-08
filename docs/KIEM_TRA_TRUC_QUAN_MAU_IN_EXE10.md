# Kiểm tra trực quan mẫu in / Excel — mã sản phẩm của EXE #10 (commit 51d9be0)

Cách làm: xuất qua đúng luồng `ReportService.export` (Excel `.xlsx` và HTML) trên dữ liệu mẫu DH-HAKQN kỳ 18–23/09/2026; Excel → PDF bằng LibreOffice, HTML → PDF bằng Chromium (A4), rasterize, xem từng ảnh tới trang cuối. PDF do Electron `printToPDF` của EXE chưa chụp (cần Windows có giao diện) — dùng Chromium cùng HTML làm đại diện.

| Ảnh (`docs/evidence/print-1.13.0-exe10/`) | Kết quả |
|---|---|
| 01 Excel bảng tính đơn giá | 1 trang; không còn khối "Ghi chú"/nội dung kỹ thuật; có "Bằng chữ"; khối ký đủ, không bị cắt |
| 02 Excel căn cứ giá hợp đồng | 1 trang; không còn khối "Ghi chú:"; khối ký đủ |
| 03 Excel bảng kê MISA/BKVC trang cuối | dòng tổng cộng đầy đủ |
| 04 PDF bảng tính đơn giá trang cuối | mục D + khối ký liền một trang, không bị tách |
| 05 PDF căn cứ giá trang cuối | khối ký ở trang cuối không bị tách; **còn đoạn "CÁCH TÍNH"** (công thức/làm tròn) in trên bản ký |
| 06 PDF bảng xác nhận khối lượng | một trang, khối ký đủ; "BẢN NHÁP — CHƯA XÁC NHẬN" chỉ ở bản nháp |

**Mở cho chủ sản phẩm:** đoạn "CÁCH TÍNH" của bản PDF căn cứ giá là diễn giải phương pháp tính chứ không phải chú dẫn nhập; Agent không đổi (đổi = sửa mã + dựng EXE mới). Nếu muốn bỏ khỏi bản ký thì cần quyết định rõ.

**Chú dẫn nhập:** chỉ đặt ở mẫu nhập riêng (`Mẫu nhập Excel`, artifact `mau-nhap-excel-chromium` của CI), không đặt trên bản ký. Bản xuất căn cứ giá không còn chú dẫn ô nhập — đúng chủ trương.
