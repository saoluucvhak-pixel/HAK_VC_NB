# CHANGELOG — DGVC (Đơn giá vận chuyển dăm)

Tất cả thay đổi đáng chú ý của dự án được ghi nhận tại đây. Phiên bản production baseline là **1.12.0**.

## [1.14.7] — 30/12/2026 — đơn giá HĐ trên Excel căn cứ giá, làm tròn tiền dầu

- File Excel "Căn cứ giá hợp đồng": tuyến có đơn giá HĐ nhập tay (màn Mã đơn giá) ghi thẳng số vào ô ĐƠN GIÁ HĐ, kèm ghi chú "đơn giá HĐ nhập tay"; trước đây ô là công thức ROUND nên Excel tính lại ra giá khác app/PDF. Dòng tự tính giữ công thức, nhưng khi ROUND_PRICE_MODE = HALF_EVEN (mặc định) công thức làm tròn ngân hàng như app (112.500 → 112.000; ROUND của Excel ra 113.000).
- Tiền dầu nhân chính xác rồi mới làm tròn (cùng hàm `roundProduct` của bản 1.14.6) ở Biên bản giao nhận dầu, Bảng kê giao nhận dầu và thống kê dầu của hợp đồng: 16,13 lít × 30.050 ra 484.707 (trước là 484.706), dòng bù trừ −12,3 lít × 18.455 ra −226.997 như ROUND của Excel (trước là −226.996). Thống kê dầu hợp đồng cộng tiền đã làm tròn từng dòng.
- Test mới trong `fuel.offset.test.js` và `catalog.test.js`.

## [1.14.6] — 27/12/2026 — nhân chính xác trước khi làm tròn tiền

- Thành tiền, VAT, tiền thuê và tiền dầu nhân chính xác trên số thập phân rồi mới làm tròn. Trước đây kết quả rơi đúng nửa đồng có thể thiếu 1 đồng: 16.130 kg × 30.050 ra 484.706, đúng là 484.707. Kỳ đã lưu giữ nguyên số cho đến khi tính lại.
- Test mới `rounding.product.test.js`.
- Bài nghiệm thu Windows lấy Stable 1.14.5 làm nguồn cài đè, tự cập nhật và rollback; vẫn kiểm cài đè từ 1.14.4 trở về trước.

## [1.14.5] — Sửa nhập Excel, lưu trữ năm và cập nhật Windows

- Luồng Excel tự nhận diện và mẫu đã lưu dùng chung quy tắc đọc số. Chuỗi sai nhóm chữ số hoặc dạng số mũ trong ô văn bản bị chặn trước khi ghi phiếu.
- Lưu trữ năm kiểm số mục, dung lượng nén và dung lượng giải nén trước khi công bố ZIP và chuyển dữ liệu khỏi kho đang dùng.
- Trình tải bộ cài trả lỗi khi ổ đĩa đầy, dọn tệp tải dở và cho phép thử lại.
- Bộ cài dùng Electron 45.8.2 đã ghim. Bài nghiệm thu Windows lấy Stable 1.14.4 làm nguồn cài đè, tự cập nhật và rollback.

## [1.14.4] — 16/12/2026 — cột "Ngày nạp" theo giờ Việt Nam
- Màn hình thuê vận chuyển: cột "Ngày nạp" của đợt nạp hiện theo ngày Việt Nam (`window.HAKVN.vnDate`), không còn cắt chuỗi giờ UTC của `createdAt`. Đợt nạp từ 0h đến 7h sáng không còn hiện ngày hôm trước; khớp ngày trong cảnh báo "File này đã nạp ở đợt…".
- Test mới `ui.subcontract-ngay-nap.test.js` (TZ=UTC, nạp lúc 0h30 ngày 15/12/2026 giờ Việt Nam phải hiện 15/12/2026).
- Chưa xử lý: nút "Tháng này", "Tháng trước", "7 ngày" ở màn Dữ liệu, báo cáo thuê và Công việc vẫn theo giờ máy.

## [1.14.3] — 15/12/2026 — ngày theo giờ Việt Nam, Electron 45.7.0
- Ngày "hôm nay" lấy theo giờ Việt Nam (Asia/Ho_Chi_Minh) bằng tiện ích dùng chung `shared/vnDate.js` (main qua `main/util/vnDate.js`, giao diện qua `window.HAKVN`), thay cho `toISOString().slice(0, 10)` (ngày UTC) và giờ máy. Từ 0h đến 7h sáng không còn lùi về hôm trước ở: lọc xe theo hiệu lực hợp đồng và dòng "Mẫu tạo ngày" của mẫu bảng kê dầu, "lập ngày" trên báo cáo đối chiếu và báo cáo thuê vận chuyển, giá đang áp dụng khi không truyền ngày, tên tệp xuất mặc định, mã lô `SCB-yyyymmdd`, ngày đóng xe khi bỏ khỏi hợp đồng, ngày và tên tệp sao lưu tự động, ngày mặc định trên các màn hình.
- Electron 45.3.3 → 45.7.0. Giữ nguyên bộ `overrides`; `npm audit` 0 lỗ hổng.
- Test mới `vn-date.utc.test.js` (TZ=UTC, đồng hồ 00:30 ngày 15/12/2026 giờ Việt Nam) và `ui.vn-date.e2e.test.js`.

## [1.14.2] — Ứng viên phát hành (nhánh `codex/1.14.2`; SHA-256 bộ cài chính thức ghi vào GitHub Release sau khi phát hành)
- Logic:
  - Mở màn Mã giá không còn ghi dữ liệu: `pricecodes.list` chỉ đọc, bổ sung mã mặc định thành một giao dịch riêng có chờ xong.
  - Thầu phụ: đơn giá thuê/dầu sai (chữ, âm, > 1 tỷ) báo `VALIDATION_FAILED` kèm tên ô, không còn âm thầm thành 0.
  - Đồng hồ km: đọc `125.430` = 125430, `1.234,5` = 1234,5; ngày không có thật (31/02) bị từ chối.
  - Sửa phiếu cân: tính lại cờ lệch cân / khối lượng bất thường / qua đêm, đổi cờ thì bỏ xác nhận cờ cũ. Chỉ kỳ NHÁP bị đánh dấu tính lại.
  - Sửa dòng dầu: chặn trùng nội dung với dòng khác cùng hợp đồng (`DUPLICATE`), đổi cờ thì bỏ xác nhận cờ cũ (chỉ đổi kho nhận thì giữ nguyên cờ; cờ trùng trong file nhập được giữ). Chỉ kỳ NHÁP bị đánh dấu tính lại.
  - Kỳ có cả dòng tấn và dòng m³: tổng không còn cộng lẫn, hiện "x tấn + y m³" ở màn hình, BKVC, hóa đơn, Excel, PDF. Kỳ chỉ có tấn hoặc chỉ có m³ không đổi.
  - Đối chiếu: bảng II cộng kg/m³ rồi mới đổi tấn, khớp mục I. Xếp hạng chuyến có thứ tự phụ (biển số, mã tuyến). Làm tròn tiền thuê HALF_UP.
  - Dòng (8) đổi tên "TỔNG TIỀN DẦU DIESEL CẤN TRỪ VÀO CƯỚC (theo đơn giá chưa VAT)".
- Phân quyền: sửa mô tả dòng dầu ở kỳ đã xác nhận phải có lý do; ở kỳ đã khóa chỉ ADMIN hoặc người có quyền mở khóa (kiểm cả trong giao dịch). Giao diện ẩn Xóa khi kỳ đã xác nhận/khóa, kho nhận dầu chỉ đọc kèm dòng giải thích khi không có quyền, ô số lít / đơn giá có trần.
- An toàn file:
  - File đối tác (.json/.dgvc ≤ 64 MB, Excel ≤ 100 MB) kiểm dung lượng trước khi đọc; giải nén gzip ≤ 128 MB, vượt trần báo `INTEGRITY_ERROR`.
  - File lưu trữ năm: ≤ 512 MB, ≤ 5.000 mục, giải nén ≤ 1 GB, đếm byte thực đọc ra từng mục; manifest hỏng báo `INTEGRITY_ERROR`; nạp lại xong dọn thư mục `.old-*`.
  - Sao lưu đếm byte thực đọc ra từng mục (không chỉ tin kích thước khai trong header).
  - Mở tệp: chặn đường dẫn mạng UNC, xét đuôi tệp trên đường dẫn thật (liên kết `.pdf` trỏ tới `.exe` bị chặn).
  - Phiên xem trước gói `.dgvc` tự dọn (60 phút, tối đa 10). Ghi gói `.dgvc`, danh sách đợt thầu phụ và chi tiết đợt bằng tệp tạm duy nhất rồi đổi tên, thử lại khi Windows báo EPERM/EBUSY.
- Giao diện: form có thay đổi chưa lưu (thêm/sửa danh mục, nhập tay dầu, sửa dòng dầu, chi tiết phiếu cân, sửa mô tả nhiều phiếu, đợt thầu phụ) hỏi "Bỏ thay đổi chưa lưu?" trong app thay cho hộp confirm của trình duyệt. Style nội tuyến tĩnh còn lại ở `app.js` (8 chỗ), `gate.js`, `pricecodes.js` chuyển thành class; giữ style tính theo dữ liệu (độ rộng cột, chiều cao bảng).
- Phát hành: `release.yml` tải và xác minh bộ cài 1.14.1, kiểm cài đè thật 1.14.1 → bản mới (cùng 1.3.2, 1.12.0, 1.13.0, 1.13.1); `previousStable` trong BUILD_INFO = 1.14.1.
- Test mới: `v1142.logic`, `v1142.security`, `ui.v1142-draft`; cập nhật `ui.modal`, `ui.g3-forms`, `ui.vn-number-1141` theo hộp hỏi lại mới.
- Không đổi: `PRODUCT`, `appId`, khóa công khai HAK V4, HAK4–HAKA4, HAKR1/HAKRA1 production OFF (`VCNB-D05`), cấu trúc dữ liệu, cấu trúc gói `.dgvc`. `verify:seed` vẫn TẤT CẢ KHỚP EXCEL.

## [1.14.1] — Stable nội bộ (13/12/2026)
- Phát hành: commit `659f87a`, Release run `49061512250`, `DGVC-Setup-1.14.1.exe` 111.752.686 byte, SHA-256 `f2a73a3d5f26ff330312cea35de94036c843f1ed7a56b6fb28570e51ef0749c1`, https://github.com/saoluucvhak-pixel/HAK_VC_NB/releases/tag/v1.14.1 (chưa ký Authenticode).
- Nhập số kiểu Việt: ô đơn giá dầu, đơn giá thuê/dầu (đối chiếu, thầu phụ), ngưỡng cảnh báo, cân lần 1/2, KL hàng gõ từng phím "19.500" lưu đúng 19500 (trước đây ô thập phân đổi thành 19,5 trong lúc gõ); ô đồng hồ km đọc "125.430" là 125430 và ô trống không còn xóa âm thầm lần chốt đã lưu; nhập Excel đọc "0.500" là 0,5 (trước đây 500), "0,500" vẫn hỏi lại như cũ.
- Khóa kỳ: sửa/xóa phiếu cân, xóa nhiều phiếu, sửa/xóa dòng dầu kiểm lại kỳ đã xác nhận/khóa ngay trong giao dịch, nên thao tác chạy song song với Xác nhận kỳ bị chặn đúng (`E_TICKET_LOCKED`); `tickets.update` chặn KL hàng ≤ 0, giờ cân 2 trước cân 1 và đơn vị chủ hàng không có trong danh mục (cùng luật nhập Excel).
- Quyền và danh mục: dòng dầu mở từ Kiểm tra dữ liệu chỉ cho xem với tài khoản XEM hoặc hợp đồng mà bản cài không phải bên vận chuyển; tuyến đã ngừng dùng được giữ nguyên trên phiếu cân, dòng dầu và đợt tính, ghi rõ "(không còn trong danh mục đang dùng)".
- Bảng: sắp xếp để ô trống luôn cuối, số theo giá trị, chữ theo thứ tự tiếng Việt (`aria-sort`); dòng tổng định dạng theo cột.
- Giao diện đồng bộ: thang bo góc chung (`--r-xs`…`--r-pill`), màu nhãn trạng thái / bước / dùng thử theo theme Sáng/Tối, kiểu cho khung lỗi, thẻ KPI đạt/cảnh báo, ô trống, `.stack`, `h3`; nút Xóa đợt thầu phụ đúng kiểu nguy hiểm; định dạng số vi-VN ở Đối chiếu, Điều độ, Thầu phụ, Trao đổi dữ liệu.
- Test: `race.confirm-vs-edit`, `ui.vn-number-1141`, bổ sung `import.number` và `ui.vehicle-log`; `previousStable` trong BUILD_INFO = 1.14.0.
- Không đổi: công thức giá, cấu trúc dữ liệu, `PRODUCT`, `appId`, khóa công khai HAK V4, cấu trúc gói `.dgvc`.

## [1.14.0] — Stable nội bộ (13/12/2026)
- Phát hành: commit `39d085f`, Release run `49053994057`, SHA-256 `4c5ee7abb07f63a0e5b326f21573c115724dffefc5f9b002a21c990d12c7d44a`, https://github.com/saoluucvhak-pixel/HAK_VC_NB/releases/tag/v1.14.0 (chưa ký Authenticode).
- Giao diện: cửa sổ kích hoạt và cửa sổ chọn công ty dùng chung hệ thiết kế với app chính (font offline Be Vietnam Pro / IBM Plex Mono, biến màu luxe, theme Sáng/Tối, CSP cho font); `ui.contrast-scan` quét thêm hai cửa sổ này (0 lỗi trên 4 skin × Sáng/Tối); 167 style nội tuyến tĩnh chuyển thành class, views không còn mã màu hex cứng; sửa tiêu đề dài bị cắt (1093 px), cột "Xuất" ở Báo cáo bị bóp, thanh bên thu gọn khi cửa sổ ≤ 1100 px; `ui.layout-pro` kiểm không tràn ngang, bảng số canh phải + tabular-nums + tiêu đề cố định ở 1366/1093/910.
- Nhập liệu: Giao nhận dầu cảnh báo chi tiết trước khi ghi (`acceptWarnings:false` rồi xác nhận), sửa dòng dầu có Mã tuyến, kỳ đang dùng, xác nhận cờ cảnh báo, khóa số liệu khi kỳ đã xác nhận/khóa; màn Kiểm tra dữ liệu mở được dòng dầu; lỗi nội tuyến dưới từng ô nhập (aria-invalid, focus ô lỗi đầu), cảnh báo lệch cân trong phiếu cân; ô số đọc kiểu Việt/quốc tế (xem lưu ý trong `docs/PHAT_HANH_1.14.0.md`); ADMIN chỉnh 3 ngưỡng cảnh báo nhập trong Cài đặt → Tham số tính; staging xem trước nhập Excel có TTL 60 phút và tối đa 10 lô; tự khóa màn hình sau `SESSION_IDLE_MINUTES` không thao tác (không áp dụng chế độ SINGLE).
- Công thức (chỉ ca biên, ca thường giữ từng đồng — `verify:seed` khớp): BKVC theo biển số tách dòng khi một biển số chạy ≥ 2 tuyến khác đơn giá/ĐVT; chênh lệch làm tròn VAT (`TOTAL`) dồn vào dòng cuối có tiền; tổng tấn làm tròn 2 số lẻ khi có dòng m³; giá dầu bình quân gia quyền không chia cho 0.
- Lưu trữ: chặn chuyển kho SQLite vào thư mục đồng bộ đám mây/ổ mạng; kiểm quyền ghi thư mục đích trước khi sao lưu an toàn; checkpoint WAL khi tệp `-wal` > 16 MB; API `storage.stats` + gợi ý lưu trữ theo năm ở Cài đặt; trần kích thước gói trao đổi (64 MB, gzip giải nén ≤ 128 MB), sao lưu .zip (512 MB, 5.000 mục, giải nén ≤ 1 GB), Excel nhập (100 MB); RestoreJournal kiểm PID và gọi PowerShell bằng đường dẫn tuyệt đối.
- Bảo mật/bộ cài: tự cập nhật Windows dùng PowerShell tuyệt đối chờ đúng PID (không nội suy đường dẫn vào lệnh); in/xuất PDF qua tệp tạm và luôn dọn cửa sổ; chống CSV Formula Injection; khóa mọi yêu cầu quyền của phiên mặc định và chặn `webview`; băm mật khẩu bất đồng bộ ở các đường còn lại; tách helper khỏi `main.js`.
- Quy trình: gộp PR #94 (cổng `candidate-ci` cho `release.yml`); `.gitattributes` giữ nguyên byte fixture; `license-center.rc1` hết chập chờn khi chạy song song (6 lượt song song 11/11); `release.yml` kiểm cài đè từ 1.3.2, 1.12.0, 1.13.0 và 1.13.1; `previousStable` trong BUILD_INFO = 1.13.1.
- Không đổi: `PRODUCT`, `appId`, khóa công khai HAK V4, giao thức HAK4–HAKA4; HAKR1/HAKRA1 production OFF (`VCNB-D05`); cấu trúc gói `.dgvc`.

## [1.13.1] — Stable nội bộ (09/12/2026)
- Phát hành: commit `b624ed1`, Release run `48242454226`, SHA-256 `0ced563b0ff4161b91f765b55cb6cda238930d162cbf51300da9034d1a592e0a`, https://github.com/saoluucvhak-pixel/HAK_VC_NB/releases/tag/v1.13.1 (chưa ký Authenticode).
- Giao diện: lệnh ghi qua `D.api` không còn bị nuốt khi gặp STALE_CONTEXT (có thông báo và làm mới); bỏ nội suy chuỗi lỗi vào `innerHTML` (reconcile, work, reports).
- Hợp đồng: kiểm trùng mã không phân biệt hoa/thường khi tạo hoặc đổi mã; bản ghi cũ giữ nguyên mã vẫn sửa được.
- `setup.init`: băm mật khẩu scrypt bất đồng bộ, ghi nhật ký thời gian từng bước.
- Spec: mô tả E_QTY_INVALID/E_PRICE_NEGATIVE đồng bộ code; 3 ngưỡng cảnh báo nhập (`IMPORT_REVIEW_KG_ABOVE`, `IMPORT_REVIEW_FUEL_QTY_ABOVE`, `IMPORT_REVIEW_FUEL_PRICE_ABOVE`) chuyển vào CONFIG (dự phòng 100000).
- Giao diện: mọi lệnh của router được phân loại ghi/đọc bằng test; bổ sung `subcontract.importBatch/delete/updateTerms` và `archive.mount/unmount` vào danh sách lệnh ghi (trước đây kết quả có thể bị nuốt khi đổi màn).
- Test License Center (`license-center.rc1`, LC-25/29/30/31) giảm mạnh chập chờn khi máy bận: bỏ các mốc chờ cố định, thăm dò có giới hạn trạng thái localStorage. Chạy tuần tự 20/20 lượt không lỗi (40 lượt một tệp; test này không dùng `AppContext` nên `DGVC_STORAGE` không ảnh hưởng). Khi 6 trình duyệt chạy song song trên 4 lõi vẫn còn ~4% lượt lỗi (5/120); nguyên nhân gốc chưa xác định đầy đủ (khóa trong localStorage mất sau reload, fixture không có lệnh xóa) — thuộc công cụ License Center, ngoài ứng dụng.
- Quy trình: gỡ `publish-prerelease.yml`; `audit` là cổng bắt buộc (CI và cổng phát hành); `release.yml` kiểm nâng cấp cài đè thật từ cả 1.12.0 và 1.13.0 (xác minh SHA-256 từng bộ cài), `BUILD_INFO.json` ghi bản Stable liền trước.
- Hồ sơ: thêm `HAK_ACCEPTANCE.md` (30 tiêu chí V4.0) và `docs/PHAT_HANH_1.13.1.md`; gắn nhãn LỊCH SỬ cho tài liệu V3.3/EXE #6/#10.
- Tái cấu trúc không đổi hành vi: `AppContext.js`, `views/system.js`, `CatalogService.js` tách thành mô-đun. Không đổi công thức giá, khóa công khai HAK, `PRODUCT`, `appId`, chính sách cấp phép.

## [1.13.0] — Stable nội bộ (08/12/2026, chính sách nghiệm thu tinh gọn V4.0)
- Phát hành Stable nội bộ theo chỉ đạo chủ sở hữu 08/12/2026 (V4.0): không yêu cầu máy Windows QA riêng, SmartScreen Desktop, ký Authenticode OV/EV, Attestation hay giấy phép production làm điều kiện; ghi nhận trạng thái thật (chưa ký, SmartScreen chưa kiểm).
- Bộ cài dựng lại bằng Release `publish=true` trên GitHub-hosted Windows Runner từ main sau PR #89; mã sản phẩm trùng EXE #10 (diff `app/main|renderer|shared|resources|installer` + package/lock giữa `51d9be0` và `fe5aeed` rỗng). Commit phát hành `3c738033b9974046605d0f951050ab29286e3e96`; Release run `48076388224` (job `147512445627`); CI main xanh 5/5; SHA-256 `DGVC-Setup-1.13.0.exe` = `99e0aba480679c431ff9c477e6632fce041b7adbe4b7739ecdea3bc59bd505bc` (khớp tệp `.sha256` của bản phát hành); tải: https://github.com/saoluucvhak-pixel/HAK_VC_NB/releases/tag/v1.13.0.
- Sửa tài liệu: đường dẫn đúng `app/main/licensing` (không phải `app/main/license`); bỏ phương án phân phối "repo riêng" (repo công khai); tiêu chuẩn V3.3/V1.0/V1.1 đã tìm thấy tại `HAK_APP_FSC@203ea17`.
- (Lịch sử, không còn áp dụng) workflow `publish-prerelease.yml` của PR #89: không chạy, không dùng.
- Thêm workflow `publish-prerelease.yml` (PR #89) tạo Pre-release `v1.13.0` từ artifact run `48054486986` (SHA-256 `bcc1788c8f35acbe25af71252e6cacefdf7f9f17e2501c1d6d0143bdab83b8bf`), không Latest, không build lại; Latest giữ `v1.12.0`.
- Thêm test Auto Updater: Pre-release không được đề xuất cho máy 1.12.0.
- Ứng viên #10 (commit 51d9be0, SHA-256 bcc1788c…b8bf, run 48054486986): mã hợp đồng cũ không bị chặn/ghi đè khi sửa trường khác; bỏ khối 'Ghi chú' kỹ thuật khỏi Excel căn cứ giá; ngưỡng dữ liệu 1.000.000 kg/lít/đ/lít và 2.000 ký tự chuyển từ chặn sang chặn kỹ thuật + cảnh báo; sửa STALE_CONTEXT ở giao diện (test chập chờn).
- Ứng viên #9 đã THAY bởi #10 (SHA-256 `5628cffceb5bc66ad29c22fdd8d5a2cd2ef3cd95fdbbf9363f4c32fcf30423fb`, run 48037330386): sửa 4 lỗi dữ liệu không hợp lệ + 6 lỗi bố cục mẫu in + Excel 'lần tính'; 8 advisory dependency → 0; Artifact Attestation; test License Center RC1.
- Bộ cài chưa ký số Authenticode — chỉ sử dụng nội bộ.

## [1.13.0] — Candidate (PR #87, `publish=false`)

### Sửa theo KCS cuối (PR #87)
- `localStorage` renderer tách theo công ty (installId); khóa chung cũ chuyển một lần cho công ty đầu tiên.
- Trạng thái nâng cấp kho JSON→SQLite theo từng công ty (không còn cờ toàn cục làm công ty khác bị bỏ qua).
- `setFirstPassword`: kiểm lại ngoại lệ "ADMIN đầu tiên" trong giao dịch, chặn race hai yêu cầu đồng thời.
- Phục hồi cấu hình từ `.lkg` có hộp thoại xác nhận nêu rõ công ty/thư mục, giữ tệp hỏng.
- Khôi phục dữ liệu: định danh tiến trình chủ nhật ký (thời điểm bắt đầu), không dựa riêng PID.
- Harness nâng cấp: so tiền tố băm từng dòng `AUDIT_LOG`.

### Bảo mật & Cấp phép
- Siết kiểm tra quyền quản trị bản cài (`installAdmin.js` + `InstallAuth.cs` `public static CheckLogon`) cho các tác vụ nhạy cảm (`company.remove`, `data.changeFolder`, `data.restore`, `archive.manage`, `storage.migrate`, `period.lock`, `license.renew`, `auth.manage`).
- Whitelist rõ trường đầu vào `data.restore` tại `router.js`, loại bỏ khả năng truyền tham số `fault` từ renderer.
- Triển khai đồng hồ đơn điệu mã hóa dùng chung cấp máy `clock.hakclk` (phát hiện lùi đồng hồ chéo công ty và fail-closed khi tệp hỏng) cùng giao dịch hoàn nguyên `licenseUpdate.js` khi `afterImport` (`ctx.bindCompany()`) lỗi.
- Hoàn thiện Recovery QA O04-A với `.recovery-clock.bin` độc lập và giữ **HAKR1/HAKRA1 production OFF**.

### Lưu trữ, Ownership & Khôi phục
- Bổ sung cấu hình dự phòng `dgvc-config.json.lkg`, preflight thư mục chỉ đọc (`VOLUME_OFFLINE`, `READ_ONLY`, `NOT_FOUND`), chặn khởi tạo kho trắng khi thiếu ổ dữ liệu, và vòng đời tombstone `removeCompany` (`Gỡ hồ sơ`) + gắn lại `ATTACH`.
- Bổ sung `SqliteStore.checkpoint()`, hoàn nguyên `changeFolder` / `migrateStorage` khi ghi cấu hình lỗi, ghi nguyên tử `manifest.json` trong `_restore()` và dọn tệp `.part` khi sao lưu gặp `ENOSPC`.

### Giao diện & Electron E2E
- Thêm `D.navEpoch` / `STALE_CONTEXT` triệt tiêu toast/thông báo trễ sau khi chuyển màn hình hoặc đổi công ty; khóa bấm lặp trên menu `Đổi công ty…` và đưa `autoUpgradeStorage` + `updateFlow` vào `TaskDrain`.
- Khắc phục tương phản `--hero` trên `classic/light`, `champagne/light`, `champagne/dark` và `.gate .gl .install`, đạt 100% tiêu chí `ui.contrast-scan.e2e.test.js`.

### Bộ cài Windows & Phát hành
- Tăng phiên bản đóng gói từ `1.12.0` lên `1.13.0` (`DGVC-Setup-1.13.0.exe`).
- Hardening `app/installer/dgvc.nsi`: kiểm tra tiến trình `DGVC.exe` đang chạy ở cả `.onInit` và `un.onInit` trước khi ghi đè hoặc gỡ cài đặt.
- Cập nhật `.github/workflows/release.yml` sinh thêm `SHA256SUMS.txt` và `BUILD_INFO.json` (giữ nguyên baseline nâng cấp `1.12.0` và `publish=false`).

## [1.12.0] — Baseline Production (`v1.12.0`)
- Đa công ty theo MST trên một máy, đồng bộ đổi/nhập/xuất danh sách công ty, kiểm tra quyền ghi thư mục cài đặt và tự cập nhật kiểm SHA-256. Chi tiết tại [PHAT_HANH_1.12.0.md](docs/PHAT_HANH_1.12.0.md).
