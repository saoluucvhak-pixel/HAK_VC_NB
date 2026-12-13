# HAK_ACCEPTANCE — DGVC 1.14.2 · PR #99

**Ứng viên đã qua nghiệm thu kỹ thuật và kiểm độc lập. Chờ chủ sở hữu duyệt gộp và phát hành Stable.**

## Phạm vi và bằng chứng

- Áp dụng [HAK Master V4.0](HAK_MASTER_V4.0.md). SHA mã được kiểm là `1f284b9fd68225af33b735e1e79a74f748c37e2c`. Hồ sơ này là thay đổi tài liệu sau khi đã chạy nghiệm thu; tài liệu ở gốc repo không nằm trong ASAR. [PR #99](https://github.com/saoluucvhak-pixel/HAK_VC_NB/pull/99)
- CI trên đúng SHA đạt 5/5 job (test, test-sqlite, electron, quality, audit). JSON 840/840, không bỏ qua bài nào; SQLite 837 đạt, 3 bài chỉ áp dụng kho JSON. Electron (PDF, cấp phép, SQLite, tự nâng cấp, bản nháp) đạt. Hai lượt audit báo 0 lỗ hổng. [CI](https://github.com/saoluucvhak-pixel/HAK_VC_NB/actions/runs/49068386715)
- Bài mới của 1.14.2: `v1142.logic` (11 nhóm ca: mã giá chỉ đọc, đơn giá thầu phụ, km, cờ phiếu cân, dầu trùng và cờ, quyền sửa mô tả dầu, tấn + m³, đối chiếu bảng II = mục I), `v1142.security` (8 ca tấn công: file quá lớn, gzip bomb, zip > 5.000 mục, manifest hỏng, dọn `.old-*`, phiên xem trước tự dọn, ghi tạm không để rác, UNC và liên kết `.pdf` → `.exe`), `ui.v1142-draft` (hộp "Bỏ thay đổi chưa lưu?", dòng dầu ở kỳ đã khóa / đã xác nhận).
- `npm run verify:seed` ghi **TẤT CẢ KHỚP EXCEL** cho HAKQN, ĐH và HAK.
- Định danh `com.hakgroup.dgvc`, `vn.hakgroup.dgvc`, khóa công khai chính thức, HAK4–HAKA4 và HAKR1/HAKRA1 production OFF (`VCNB-D05`) không đổi: diff không chạm `app/main/licensing`.

## Ma trận 30 tiêu chí

**30 PASS**, **0 FAIL**, **0 NOT_RUN**, **0 N/A**

| Tiêu chí | Trạng thái | Điều kiện và bằng chứng |
|---|---|---|
| TC01 · Đầy đủ chức năng | PASS | Luồng nhập phiếu cân, giao nhận dầu, tính và chốt kỳ, thầu phụ, đối chiếu đạt trong `app.e2e`, `acceptance.slice-business`, `subcontract.*`, `reconcile.*` và Chromium. |
| TC02 · Công thức tính chính xác | PASS | Seed khớp Excel ba nhà máy. Kỳ có cả tấn và m³ không còn cộng lẫn hai đơn vị; kỳ chỉ tấn hoặc chỉ m³ giữ nguyên kết quả. Tiền thuê làm tròn HALF_UP có test. |
| TC03 · Nhập, sửa, xóa | PASS | Sửa phiếu cân / dòng dầu tính lại cờ, đổi cờ thì bỏ "đã xem"; chỉ đổi kho nhận giữ nguyên cờ; chỉ kỳ NHÁP bị đánh dấu tính lại (`v1142.logic`). |
| TC04 · Dữ liệu sai và trùng | PASS | Đơn giá thầu phụ sai báo lỗi tại ô; km `125.430` = 125430, ngày 31/02 bị từ chối; sửa dầu thành bản trùng bị chặn `DUPLICATE`. |
| TC05 · Báo cáo, đối chiếu | PASS | BKVC, hóa đơn, Excel, PDF hiện "x tấn + y m³" khi kỳ hỗn hợp; bảng II đối chiếu cộng kg/m³ rồi đổi tấn, khớp mục I kể cả xe chỉ có dầu và số phải trả âm. |
| TC06 · Định dạng nhập/xuất | PASS | `excel.roundtrip`, `import.*`, `exchange.*`; gói `.dgvc` ghi bằng tệp tạm rồi đổi tên, đọc lại được. |
| TC07 · Hồ sơ in | PASS | `print.layout` và Electron xuất PDF (`ELECTRON OK`). Máy in vật lý ngoài phạm vi. |
| TC08 · Bố cục, phân trang, chữ ký | PASS | Mẫu HTML/PDF giữ bố cục, ngắt trang, vùng ký; dòng (8) đổi nhãn "theo đơn giá chưa VAT". |
| TC09 · Lưu trữ ổn định | PASS | `storage.parity`, WAL, journal đạt; danh sách và chi tiết đợt thầu phụ ghi nguyên tử, thử lại khi Windows báo EPERM/EBUSY. |
| TC10 · Cách ly công ty | PASS | Electron chuyển ĐH → HAKQN → HAK → ĐH giữ kho và tài khoản riêng. |
| TC11 · Phân quyền, bảo vệ tài khoản | PASS | Sửa mô tả dầu ở kỳ đã xác nhận cần lý do, kỳ đã khóa cần ADMIN / quyền mở khóa, kiểm cả trong giao dịch; giao diện ẩn Xóa / Lưu tương ứng (`v1142.logic` 2.1, `ui.v1142-draft`). |
| TC12 · Sao lưu | PASS | Trần 512 MB / 5.000 mục / 1 GB như 1.14.x; thêm đếm byte thực đọc ra từng mục. |
| TC13 · Khôi phục | PASS | `backup.*`, `archive.year`, `zip.adversarial` đạt; nạp lại năm lưu trữ có trần, manifest hỏng báo `INTEGRITY_ERROR`, dọn thư mục `.old-*`. |
| TC14 · Bảo toàn dữ liệu khi nâng cấp | PASS | Nâng cấp có dữ liệu từ 1.3.2; cài đè thật các bản production 1.12.0, 1.13.0, 1.13.1 và 1.14.1 (mới) đều ĐẠT. |
| TC15 · Phục hồi khi nâng cấp lỗi | PASS | `WINDOWS MANUAL ROLLBACK OK`: mô phỏng cài dở rồi cài lại Stable, dữ liệu kỳ khóa giữ nguyên (nguồn 1.13.1). |
| TC16 · Rủi ro bảo mật | PASS | File đối tác ≤ 64 MB (.json/.dgvc) / 100 MB (Excel), gzip ≤ 128 MB; mở tệp chặn UNC và xét đuôi trên đường dẫn thật; `renderer.no-unsafe-html`, audit 0 lỗ hổng. |
| TC17 · Cấp phép offline | PASS | Golden vector HAK4–HAKA4, `LICENSING ELECTRON OK`. |
| TC18 · Kích hoạt hợp lệ | PASS | Electron chấp nhận giấy phép đúng máy trong môi trường khóa QA. |
| TC19 · Từ chối giấy phép sai | PASS | `licensing.company`, `licensing.clock-and-renewal` và Electron đạt. |
| TC20 · Bảo toàn giấy phép khi nâng cấp | PASS | Bài tương thích và cài đè trong phạm vi QA/legacy đạt. Dữ liệu đã kích hoạt production thật ngoài phạm vi bằng chứng. |
| TC21 · Bảo vệ khóa production | PASS | Cài đè từ bốn bản nguồn kiểm khóa chính thức trong ASAR; quy trình chỉ sinh khóa thử cho bản QA. |
| TC22 · Cách ly QA và production | PASS | Xóa `qa-policy.json`, `assert-no-qa-policy` báo "Không có chính sách QA", dựng lại production; thứ tự bước được `licensing.release` kiểm. |
| TC23 · Dựng bộ cài Windows | PASS | NSIS /WX dựng bản QA và ứng viên x64; phiên bản 1.14.2 khớp `package.json` và `dgvc.nsi`. |
| TC24 · Cài, khởi động và gỡ | PASS | Cài mới, khởi động EXE, Excel/PDF, sao lưu/khôi phục, gỡ và cài lại giữ thư mục dữ liệu: ĐẠT. |
| TC25 · Kiểm thử nâng cấp | PASS | Từ chối sai SHA-256, chờ 45 giây không cài khi DGVC chưa thoát, tự cập nhật xong và mở lại (`WINDOWS AUTO-UPDATE OK`). |
| TC26 · Không còn lỗi nghiêm trọng | PASS | Kiểm độc lập không có lỗi chặn; điểm nên sửa duy nhất đã sửa ở `1f284b9` kèm test. |
| TC27 · Giao diện thuận tiện | PASS | Hộp "Bỏ thay đổi chưa lưu?" trong app thay hộp confirm trình duyệt ở 6 form; `ui.contrast-scan` và `ui.layout-pro` đạt (style tĩnh còn lại đã thành class). |
| TC28 · Kiểm thử bắt buộc | PASS | JSON, SQLite, Electron, Chromium, seed, audit, quality và nghiệm thu Windows đều đạt trên đúng SHA. |
| TC29 · Phiên bản, SHA-256 và nguồn | PASS | Bộ cài dựng từ `1f284b9`, có Artifact Attestation trỏ đúng run và commit; SHA-256 và số byte ở mục dưới. |
| TC30 · Kiểm độc lập và bàn giao | PASS | Lượt soát độc lập (đọc diff, chạy test, kiểm bất biến định danh/khóa/phiên bản/workflow) kết luận "đạt kèm ghi chú", không lỗi chặn; điểm nên sửa đã sửa. ASAR được kiểm qua bước production của workflow, không giải nén riêng (xem giới hạn). Bàn giao Stable chờ chủ sở hữu duyệt. |

## Kết quả kiểm độc lập

1. **Nên sửa (đã sửa ở `1f284b9`):** chỉ đổi kho nhận dầu từng xóa dấu "đã xem" vì cờ trùng-trong-file (chỉ có lúc nhập) bị mất khi kiểm lại một dòng. Nay chỉ đổi kho nhận giữ nguyên cờ; sửa số giữ cờ `W_POSSIBLE_DUPLICATE`. Có test trong `v1142.logic`.
2. **Ghi chú (đã sửa):** thầu phụ từ chối đuôi tệp không hỗ trợ trước khi đọc tệp; lỗi gieo mã giá mặc định không chặn phần suy hình thức.
3. **Ghi chú (giữ nguyên, đúng thiết kế):** bộ đếm byte thực của zip chỉ chạy lúc giải nén, nhưng trần khai báo (1 GB, 5.000 mục, 512 MB) đã kiểm trước mọi thao tác giải nén; bài tự cập nhật/phục hồi vẫn dùng nguồn 1.13.1.

## Windows và artifact ứng viên

- [Release (Windows) `publish=false`](https://github.com/saoluucvhak-pixel/HAK_VC_NB/actions/runs/49068413203): cổng CI 5/5, cài đè 1.3.2 / 1.12.0 / 1.13.0 / 1.13.1 / 1.14.1, tự cập nhật và phục hồi đều ĐẠT; không tạo GitHub Release.
- `DGVC-Setup-1.14.2.exe` có 111.762.062 byte và SHA-256 `8698dcb2126c82e6a2cce020c2e7c6585522965b681e2d72a28e1161ba61c35b`. Artifact ID `16658265439`.
- `release.yml` đặt bản Stable trước là 1.14.1, SHA-256 `f2a73a3d5f26ff330312cea35de94036c843f1ed7a56b6fb28570e51ef0749c1`, khớp tệp đã phát hành.

## Giới hạn và duyệt

- Bộ cài chưa ký Authenticode, chưa thử SmartScreen trên Desktop thật, chưa có bộ dữ liệu production đã kích hoạt bằng giấy phép thật.
- Môi trường soát không tải được artifact từ kho lưu trữ của GitHub Actions, nên chưa ghi được SHA-256 của `app.asar` và chưa giải nén để đối chiếu từng tệp; nội dung ASAR được kiểm bằng bước production của workflow (khóa chính thức, không có chính sách QA) và đối chiếu danh sách tệp đóng gói với mã nguồn.
- Bàn giao Stable cần chủ sở hữu duyệt: gộp PR #99, đóng PR #96, chạy Release `publish=true`.
