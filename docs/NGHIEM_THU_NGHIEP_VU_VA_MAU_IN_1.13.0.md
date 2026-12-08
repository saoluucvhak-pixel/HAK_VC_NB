# Nghiệm thu nghiệp vụ và mẫu in — DGVC 1.13.0

Phạm vi: nhánh làm việc dựng từ `origin/main` (cb71b1d). Dữ liệu: bộ dữ liệu giả lập trong `app/tests/fixtures` + dữ liệu sinh thêm trong test; không có khóa/giấy phép/dữ liệu thật.
Lưu ý: nhóm sửa mã `app/main` (mẫu in, import, danh mục) nên EXE đã nghiệm thu trước đó (dựng từ d0329b8) **khác** mã nguồn nhánh này; cần dựng và nghiệm thu lại trước khi phát hành.

## A. Nghiệm thu nghiệp vụ

Số test: trước 726 (721 đạt, 5 bỏ qua do thiếu môi trường, 0 lỗi) → sau 732 (727 đạt, 5 bỏ qua, 0 lỗi); thêm 6 test (5 trong `business.invalid-input.test.js`, 1 trong `print.layout.test.js`), không xóa/bỏ qua test nào. Kết quả mong đợi của các test mới viết tay theo quy tắc nghiệp vụ, không gọi lại hàm đang kiểm.

| Hạng mục | Cách kiểm / dữ liệu | Kết quả |
|---|---|---|
| Đơn giá, từng xe, tổng kỳ, VAT, tổng tiền, làm tròn, đơn vị | `calc.knownanswer.test.js` (tính tay: 35.473 kg → 6.810.816 đ; tổng 12.901.056 + VAT 1.032.084 = 13.933.140), `rounding.test.js` (5.160 ca đối chiếu Decimal), `period.golden.test.js`, `price.*`, `vehicle.volume.m3.test.js` | PASS (có sẵn) |
| Phân quyền ADMIN / KE_TOAN / XEM, bảo vệ ADMIN cuối | `acceptance.slice-business.test.js`, `security.ipc-matrix.test.js`, `ui.roles182.e2e.test.js` | PASS (có sẵn) |
| Đối chiếu, tổng hợp, kỳ đã chốt | `reconcile.test.js`, `acceptance.slice-business.test.js` (trước/sau JSON→SQLite) | PASS (có sẵn) |
| Excel nhập/xuất round-trip | `excel.roundtrip.test.js`, `report.multipage.test.js` (1.800 dòng: Excel = PDF = nguồn) | PASS (có sẵn) |
| Sao lưu / khôi phục | `backup.*`, `storage.fixes182.test.js`, `data-integrity.regression.test.js` | PASS (có sẵn) |
| Bảo toàn dữ liệu qua nâng cấp (JSON→SQLite, 1.12.0→1.13.0) | `storage.migrate*.test.js`, `upgrade-features.test.js`, `hinhthuc.upgrade.test.js`, `tests/electron.upgrade.js` (cần Electron, không chạy ở đây) | PASS phần test node; phần Electron chưa chạy |
| Dữ liệu không hợp lệ khi nhập phiếu cân: âm, rỗng, ngày 30/02, giờ 99:99, cân 2 trước cân 1, ký tự lạ/đảo chiều trong biển số, trùng dòng, thiếu số phiếu, tuyến lạ | `business.invalid-input.test.js` #1 (11 dòng) | PASS sau sửa — dòng "KL 99.999.999.999 kg" trước đó lọt (LỖI 1) |
| Chống trùng biển số (hoa/thường, bỏ gạch, thừa khoảng trắng), biển rỗng/`<script>`/5.000 ký tự/fullwidth, chủ xe không có | `business.invalid-input.test.js` #2 | PASS |
| Văn bản danh mục quá dài (100.000 ký tự) | `business.invalid-input.test.js` #3 | PASS sau sửa (LỖI 2) |
| Giao nhận dầu: 1e12 lít, 1e15 đ/lít; số hợp lý 40 × 29.000 | `business.invalid-input.test.js` #4 | PASS sau sửa (LỖI 3) |
| Mã hợp đồng ký tự nguy hiểm | `business.invalid-input.test.js` #5 | PASS sau sửa (LỖI 4) |

### Lỗi nghiệp vụ đã sửa (RED → GREEN)
1. Phiếu cân KL > 1.000.000 kg (ví dụ 99.999.999.999 kg) qua xem trước ở trạng thái OK. Sửa: `app/main/import/ImportService.js` (`KG_MAX_PER_TICKET`, kiểm net_kg), thông báo `app/main/engine/issues.js` E_KG_INVALID.
2. Danh mục (xe/đơn vị/hợp đồng) nhận ô văn bản 100.000 ký tự. Sửa: `app/main/services/MasterDataService.js` (`MAX_TEXT_LEN = 2000` trong `_save`).
3. Giao nhận dầu nhận số lít và đơn giá phi thực tế. Sửa: `ImportService.js` (`FUEL_MAX_QTY_L`, `FUEL_MAX_PRICE`) + thông báo trong `issues.js`.
4. Mã hợp đồng nhận `< > " \ | ? * :` và ký tự điều khiển/đảo chiều (mã này đi vào tên tệp xuất). Sửa: `MasterDataService.js` (validate hợp đồng).

Giới hạn 1.000.000 kg/phiếu, 1.000.000 lít/dòng, 1.000.000 đ/lít, 2.000 ký tự/ô là ngưỡng bảo thủ do người kiểm thử chọn (docs chưa quy định); chủ sản phẩm cần xác nhận.

## B. Kiểm tra trực quan mẫu in / xuất PDF

Cách kiểm: `app/tools/render-print-evidence.js` dựng từng mẫu bằng Chromium (cùng đường `chromiumPdfRenderer`/`preferCSSPageSize` với bản cài), xuất PDF A4, chụp từng trang PNG và xem từng ảnh. Biến thể: dữ liệu thật của bộ mẫu (17 xe/326 chuyến), 120 dòng, 90 xe, 80 lượt dầu, 40 tuyến, 150 phiếu, tên đơn vị 130 ký tự, tên người ký dài. Ảnh bằng chứng: `docs/evidence/print-1.13.0/` (18 ảnh, mỗi ảnh < 60 KB).

| Mẫu | Khổ/chiều | Dữ liệu kiểm | Kết quả |
|---|---|---|---|
| BKVC (bảng xác nhận KL) | A4 dọc | 17 dòng; 3; 120 dòng (5 trang); tên dài; bản nháp | PASS sau sửa (ảnh 01–05): tiêu đề bảng lặp, tổng cộng đúng, 4 người ký; tên dài ban đầu bị cắt ở lề phải (LỖI B1); khối "bằng chữ + ngày + ký" ban đầu tách khỏi nhau (LỖI B3). Bản NHÁP có watermark đúng ý. |
| Bảng tính đơn giá (PRICING_SHEET) | A4 dọc | 1 tuyến (2 trang); tên bên dài | PASS (06–07). Đã bỏ "lần tính N" và danh sách ghi chú kỹ thuật (nhập trùng…) (B2) |
| Biên bản giao nhận dầu | A4 dọc | 2 biên bản; 80 lượt/26 xe (4 trang) | PASS (08–09): bảng II tách trang có lặp tiêu đề, kết luận + ký giữ liền |
| Biên bản đối chiếu công nợ | A4 dọc | thật; 90 xe; tên dài | PASS sau sửa (10–12): tên đơn vị dài đè lên quốc hiệu (B4) và tiêu đề mục mồ côi cuối trang (B5) đã sửa |
| Căn cứ giá hợp đồng | A4 ngang | 12 tuyến; 40 tuyến (4 trang) | PASS sau sửa (13–14): trước đó chữ ký nằm trang riêng cách "Cách tính" (B6) |
| Danh sách phiếu cân (TICKETS) | A4 ngang | 326 dòng (8 trang); 150 dòng | PASS (15): lặp tiêu đề, tổng |
| BKCT chi tiết | A4 ngang | 326 dòng; 120 dòng | PASS có lưu ý (16): trang cuối chỉ còn khối chữ ký |
| Bảng tính đơn giá dạng bảng (PRICING), diễn giải hóa đơn (INVOICE), bảng kê dầu (FUEL_LIST), tổng hợp KL (VOLUME), nhật trình xe (VEHICLE_LOG) | A4 ngang | dữ liệu thật, 1 trang | PASS (17–18 là mẫu đại diện) |

Lỗi bố cục đã sửa, mã: `app/main/reports/htmlTemplates.js`
- B1: chữ ký/tên đơn vị `white-space:nowrap` bị cắt khi tên dài → cho xuống dòng (`.sign .u/.ti/.nm/.b`, cột ký chia đều).
- B2: bỏ "lần tính N" (htmlTemplates pricingSheet; `ReportService.pricing` subtitle) và danh sách `notes` khỏi mẫu in.
- B3: BKVC: "bằng chữ + ngày + ký" bọc `.keep`.
- B4: `.hdr .co` bỏ `nowrap`.
- B5: `h2 {break-after:avoid}`.
- B6: "Cách tính" + ký của Căn cứ giá bọc `.keep`.
Test tự động tương ứng: `app/tests/print.layout.test.js` (đo hộp phần tử bằng Chromium; RED trên mã cũ, GREEN sau sửa).

### Còn lại / chưa kiểm được
- In trực tiếp qua Electron (`webContents.printToPDF`, `reports.print`) và đường `window.print()` ở màn hình báo cáo: chưa chạy (cần Electron/màn hình). Đường PDF Chromium đã kiểm là cùng engine nhưng không phải bản đóng gói.
- Bố cục in của tệp Excel (`.xlsx`) chưa render trực quan; mẫu Excel vẫn còn dòng "lần tính N" ở `xlsxExport.js:346` (chưa sửa).
- BKCT/BKVC: trang cuối có thể chỉ chứa khối chữ ký khi dữ liệu vừa hết trang (chấp nhận được, chưa ép giữ dòng tổng cùng khối ký).
- Mẫu "BẢN NHÁP" cố ý có watermark; không dùng để ký.
- Tên đơn vị trong dữ liệu mẫu "CN CÔNG TY TNHH HOÀNG ANH KHÔI" là dữ liệu của bộ mẫu.
