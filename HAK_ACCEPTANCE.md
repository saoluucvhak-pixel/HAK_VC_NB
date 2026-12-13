# HAK_ACCEPTANCE — DGVC 1.14.0 · PR #95

**Kết luận nghiệm thu ứng viên: CHƯA ĐẠT.** Hồ sơ trình chủ sở hữu xem xét. Áp dụng [HAK Master V4.0](HAK_MASTER_V4.0.md), 30 tiêu chí TC01–TC30. Hồ sơ 1.13.1 nằm trong lịch sử Git.

## Phạm vi và bằng chứng

- PR #95, nhánh `codex/1.14.0`, commit mã được kiểm `63f7e1996ab825412c10891a70d175a0a759855f`, đối chiếu `main` tại `c65f21dad85e1efc29c8b7accfb3b4345a7e6e1a`. Commit tài liệu này chỉ cập nhật hồ sơ nghiệm thu. [Diff ứng viên](https://github.com/saoluucvhak-pixel/HAK_VC_NB/compare/c65f21dad85e1efc29c8b7accfb3b4345a7e6e1a...63f7e1996ab825412c10891a70d175a0a759855f)
- CI Linux của ứng viên đạt 5/5. JSON 814 đạt, 0 lỗi, 0 bỏ qua. SQLite 811 đạt, 0 lỗi, 3 bài chỉ áp dụng JSON. Hai lệnh audit ghi nhận 0 lỗ hổng. Electron ghi nhận mở lần lượt ĐH → HAKQN → HAK → ĐH, xuất PDF, tự nâng cấp kho và chờ tác vụ đang chạy. [CI #48993784047](https://github.com/saoluucvhak-pixel/HAK_VC_NB/actions/runs/48993784047)
- Chạy lại `npm run verify:seed` với Node 24 trên Linux và fixture lưu trong repo. Kết quả **TẤT CẢ KHỚP EXCEL** cho HAKQN, ĐH và HAK. KCS chạy bộ ca biên, làm tròn 5.160 giá trị, known answer, kỳ golden và m³: 23/23 trên mỗi kho JSON và SQLite. Bố cục 1366/1093/910 đạt.
- Rà lại bằng Chromium 153.0.8010.12 của Playwright trên Linux: `ui.contrast-scan.e2e.test.js` và `ui.layout-pro.e2e.test.js` đạt 4/4. KCS chạy `node --test tests/license-center.rc1.test.js` trong sáu tiến trình đồng thời: **66/66 đạt, 0 lỗi, 0 bỏ qua**. Chromium hệ thống của máy rà soát chặn `file:` ở lượt đầu. [CI SQLite và Chromium](https://github.com/saoluucvhak-pixel/HAK_VC_NB/actions/runs/48993784047/job/150694122737)
- Khóa công khai HAK V4 trong ứng viên trùng byte với `main` (`1e600f3ae894fab8275aaa294a49ddc461b5ad29934c8083c7ef7ce940e692d1`). Diff không đổi mã nguồn dưới `app/main/licensing/`. Điều kiện nghiệm thu giữ `com.hakgroup.dgvc`, `vn.hakgroup.dgvc` và HAKR1/HAKRA1 production tắt.

## Ma trận nghiệm thu

19 PASS · 8 FAIL · 3 NOT_RUN.

| Tiêu chí | Trạng thái | Expected → Actual và giới hạn |
|---|---|---|
| TC01 · Đầy đủ chức năng | PASS | Luồng vận chuyển, giao nhận dầu, kỳ tính và nhập dữ liệu chạy hết các bước → `app.e2e`, `acceptance.slice-business` và Chromium đạt trên fixture. Các lỗi cụ thể ghi ở TC02–TC05. |
| TC02 · Công thức tính chính xác | FAIL | VAT từng dòng không âm và tổng VAT khớp quy tắc → fixture chuẩn và làm tròn đạt, ca điều chỉnh giảm cho VAT âm trên một dòng (KCS-01). |
| TC03 · Nhập, sửa, xóa | FAIL | Dữ liệu nhập đúng giá trị người dùng cung cấp hoặc báo lỗi → luồng nhập sửa đạt trong CI, nhưng bộ lọc ô số thay đổi chuỗi sai trước khi kiểm (KCS-02). |
| TC04 · Dữ liệu sai và trùng | FAIL | Cảnh báo nghiệp vụ và từ chối số sai định dạng → test `business.legacy-and-thresholds`, `ui.g3-fuel`, `ui.g3-forms` đạt. KCS-02 xác nhận một nhóm chuỗi sai vẫn được chấp nhận. |
| TC05 · Báo cáo, đối chiếu | FAIL | Chi tiết BKVC và tổng báo cáo phản ánh đúng số liệu → đối chiếu fixture và tổng đạt, chi tiết có VAT âm ở KCS-01. |
| TC06 · Định dạng nhập/xuất | PASS | Excel, CSV, PDF và gói `.dgvc` đúng định dạng trong các ca thử → `excel.roundtrip`, `import.*`, `exchange.*`, `electron.hardening` và smoke đạt. |
| TC07 · Hồ sơ in | PASS | Báo cáo xuất PDF có nội dung cần thiết → `print.layout`, smoke BKVC và bài HTML >2,5 MB đạt. Giấy in vật lý chưa thử. |
| TC08 · Bố cục, phân trang, chữ ký | PASS | Mẫu hồ sơ có cấu trúc, ngắt trang và khu vực ký đúng trên mẫu thử → `print.layout` đạt. Phạm vi bằng chứng là HTML/PDF. |
| TC09 · Lưu trữ ổn định | PASS | Kho mở lại và bảo toàn giao dịch khi chuyển đổi → `storage.parity`, `storage.hardening`, `storage.migrate`, fault injection và chạy lại kỳ chốt trong CI đạt. Lỗi sao lưu đánh riêng ở TC12–TC13. |
| TC10 · Cách ly công ty | PASS | Kho và tài khoản tách biệt, phiên cũ hết hiệu lực → `company.registry` và Electron ĐH → HAKQN → HAK → ĐH đạt. |
| TC11 · Phân quyền, bảo vệ tài khoản | PASS | Quyền ADMIN/KE_TOAN/XEM, bảo vệ ADMIN cuối và khóa màn hình theo phiên → `acceptance.slice-business`, `auth.*`, `ui.g3-idle-lock` đạt với tài khoản thử. |
| TC12 · Sao lưu | FAIL | Gói được báo sao lưu thành công phải mở được bằng trình kiểm tra cùng phiên bản → `backup.lifecycle` đạt với dữ liệu chuẩn. KCS-03 xác nhận app báo thành công với gói vượt trần. |
| TC13 · Khôi phục | FAIL | Có thể phục hồi từ bản sao hợp lệ do app tạo → `backup.restorefile`, `backup.restore-journal` đạt với gói nhỏ. KCS-03 xác nhận chính gói do app vừa tạo bị từ chối. |
| TC14 · Bảo toàn dữ liệu khi nâng cấp | PASS | Windows nâng cấp từ 1.3.2 có dữ liệu thử và đối chiếu sau mở app, backup và báo cáo. Luồng cài đè các bản Stable mới hơn kiểm tệp đánh dấu và cổng kích hoạt. Dữ liệu của một bản production đã kích hoạt chưa được kiểm trong CI. |
| TC15 · Phục hồi khi nâng cấp lỗi | NOT_RUN | Có bằng chứng lỗi di chuyển kho/khôi phục (`storage.migrate.crash`, `backup.restore-journal`). Chưa có bài làm lỗi giữa quá trình tự cập nhật Windows rồi xác minh quay lại phiên bản và dữ liệu trước đó. |
| TC16 · Rủi ro bảo mật | PASS | Quét phụ thuộc ghi 0, bài Electron/CSV và giới hạn tệp đạt trong CI. Rà soát mã khóa quyền cửa sổ và cổng HAK. Phạm vi là những kiểm soát và các ca đã chạy. |
| TC17 · Cấp phép offline | PASS | Đọc HAK4–HAKA4 offline bằng verifier thật → `licensing.clock-and-renewal` với golden vector và `licensing.electron` đạt. |
| TC18 · Kích hoạt hợp lệ | PASS | Bản QA chấp nhận phản hồi hợp lệ đúng máy và yêu cầu → Electron cấp phép đạt. Phạm vi khóa QA. |
| TC19 · Từ chối giấy phép sai | PASS | Sai máy/MST/chữ ký, hết hạn hoặc lỗi đồng hồ bị từ chối → `licensing.company`, `licensing.clock-and-renewal`, Electron đạt. |
| TC20 · Bảo toàn giấy phép khi nâng cấp | PASS | Quy tắc tương thích và dữ liệu cấp phép QA → `licensing.clock-and-renewal` và `electron.autoupgrade` đạt. Bằng chứng production kích hoạt được ghi riêng trong phần giới hạn. |
| TC21 · Bảo vệ khóa production | PASS | Khóa công khai khớp với main. Bước Windows kiểm ASAR production sau cài, từ chối policy QA và tệp cấp phép thử. Không có khóa riêng trong artifact ứng viên. |
| TC22 · Cách ly QA và production | PASS | Bản QA có khóa thử chạy riêng. Runner xóa policy QA, dựng lại production và kiểm ASAR cài từ đúng EXE ứng viên. |
| TC23 · Dựng bộ cài Windows | PASS | Chạy reusable CI trước khi dựng. NSIS `/WX` đạt cho QA và ứng viên production, upload thành công với `publish=false`. |
| TC24 · Cài, khởi động và gỡ | PASS | Job Windows đã cài, khởi động và gỡ bản QA. Ba lượt production đã cài, cài đè, gỡ và cài lại, giữ tệp thử và mở cổng kích hoạt. |
| TC25 · Kiểm thử nâng cấp | NOT_RUN | Bằng chứng cài đè trình bày ở phần Windows. Chưa chứng minh updater PowerShell chạy đầu-cuối và xử lý trường hợp quá 45 giây (KCS-04). |
| TC26 · Không còn lỗi nghiêm trọng | FAIL | Kiểm độc lập phát hiện lỗi tính tiền và nhập số. CI tổng thể xanh không loại trừ các lỗi này. |
| TC27 · Giao diện thuận tiện | FAIL | CI xác nhận tương phản và bố cục ở kích thước tương đương DPI. KCS-02 cho thấy trường số phản hồi sai khi dán chuỗi không hợp lệ. |
| TC28 · Kiểm thử bắt buộc | PASS | CI 5/5, Electron, seed, kiểm tương phản và RC1 66/66 đều đạt. Reusable CI chạy trước Windows đã xanh. SQLite bỏ qua đúng ba bài dành riêng JSON, cả ba đã chạy trong job JSON. |
| TC29 · Phiên bản, SHA-256 và nguồn | PASS | Tải artifact, tính lại SHA-256 của ZIP và EXE, kiểm `BUILD_INFO.json`, `SHA256SUMS.txt` và sidecar. Hash ASAR khớp giữa hai tệp metadata. Windows đã kiểm ASAR sau cài byte-for-byte với ASAR đóng gói. |
| TC30 · Kiểm độc lập và bàn giao | NOT_RUN | KCS đã kiểm độc lập trên SHA ứng viên. Bàn giao bản Stable chờ đóng lỗi, chạy lại nghiệm thu và duyệt. |

## Phát hiện của KCS độc lập

1. **KCS-01 · VAT âm khi làm tròn trên tổng.** Với fixture ba dòng có thành tiền 7, 7 và 1 đồng, VAT 8%, `HALF_EVEN`, chế độ `TOTAL`, nhận VAT 1, 1 và −1 đồng. Tổng đúng 1 đồng nhưng chi tiết dòng cuối sai. Kiểm bằng `buildConfirmation` trên đúng SHA. Điều kiện đóng: thêm ca giảm VAT, giữ tổng và quy tắc làm tròn hiện hành, không phát sinh VAT âm và đối chiếu lại fixture chính thức. [period.js](https://github.com/saoluucvhak-pixel/HAK_VC_NB/blob/63f7e1996ab825412c10891a70d175a0a759855f/app/main/engine/period.js#L387-L402)
2. **KCS-02 · Ký tự sai trong ô số bị bỏ trước khi kiểm.** Rà lại hàm nhập số trên đúng SHA, chuỗi `75kg2` được chuyển thành `752`, `1e3` thành `13`. Giá trị sau khi chuyển đi qua parser như số hợp lệ. Điều kiện đóng: báo lỗi nội tuyến với chuỗi sai thay vì sửa thành giá trị khác, kiểm bằng thao tác dán trong Chromium và giữ các định dạng Việt/quốc tế đã hỗ trợ. [app.js](https://github.com/saoluucvhak-pixel/HAK_VC_NB/blob/63f7e1996ab825412c10891a70d175a0a759855f/app/renderer/app.js#L275-L317)
3. **KCS-03 · Giới hạn phục hồi chưa đồng nhất với bước tạo sao lưu.** KCS dùng kho DH và 5.001 tệp JSON thử. App báo sao lưu thành công, ZIP 781.044 byte. Gọi kiểm tra trên chính tệp này bị từ chối vì 5.024 mục vượt trần 5.000. Điều kiện đóng: kiểm trần trước khi công bố sao lưu thành công, đồng bộ điều kiện kiểm tra khi tạo và khi mở, bổ sung bài round-trip ở biên. [BackupService.js](https://github.com/saoluucvhak-pixel/HAK_VC_NB/blob/63f7e1996ab825412c10891a70d175a0a759855f/app/main/services/BackupService.js#L145-L177)
4. **KCS-04 · Đường tự cập nhật khi app chưa thoát.** Helper bỏ qua lỗi từ lệnh chờ và tiếp tục gọi Setup khi hết thời gian. Setup có kiểm tiến trình đang mở, nên rà mã chưa xác nhận mất dữ liệu. Cần bài Windows cho trường hợp quá 45 giây, lỗi gọi trình cài và hành vi quay lại/hiển thị lỗi. [selfUpdate.js](https://github.com/saoluucvhak-pixel/HAK_VC_NB/blob/63f7e1996ab825412c10891a70d175a0a759855f/app/main/electron/selfUpdate.js#L9-L15)

## Windows và ứng viên bộ cài

- [Windows run 49041149282](https://github.com/saoluucvhak-pixel/HAK_VC_NB/actions/runs/49041149282), [job Windows 150849525997](https://github.com/saoluucvhak-pixel/HAK_VC_NB/actions/runs/49041149282/job/150849525997) · **SUCCESS** và bước tạo GitHub Release được bỏ qua.
- QA: cài mới và nâng cấp từ 1.3.2 có dữ liệu thử, kiểm HAK V4, Excel/PDF, backup/restore và gỡ giữ dữ liệu. Ứng viên production: kiểm cài đè từ 1.12.0, 1.13.0 và 1.13.1, kiểm khóa công khai chính thức, ASAR cài đặt, gỡ/cài lại và chặn Setup khi tiến trình đang mở. Ba lượt production chỉ mở tới cổng kích hoạt và kiểm giữ tệp đánh dấu.
- [Artifact ứng viên 16645373400](https://github.com/saoluucvhak-pixel/HAK_VC_NB/actions/runs/49041149282/artifacts/16645373400) gồm EXE, tệp `.sha256`, `BUILD_INFO.json` và `SHA256SUMS.txt`. Tải qua trình kết nối GitHub và tính lại SHA-256 trên Linux. ZIP `b0ce79515ee20e9ed318fb403ab483279119b8037a921e434a83f4f3a01c23af` khớp digest GitHub. EXE **111.767.411 byte**, SHA-256 `e799995a5ac66a76e768559b637eb627df939cc6c45ded33dcbbfdb71f794601`; khớp hai tệp checksum, metadata và chứng thực nguồn gốc theo đúng SHA mã.
- `appAsarSha256` là `d6e0250db289de36c61f7490a75583e9a803a8567544d261fdb06145fa15e87d` trong BUILD_INFO và SHA256SUMS. Kiểm ASAR trong bài Windows so tệp đã cài với đúng ASAR đầu vào khi dựng. Artifact tải về chứa EXE, hai tệp checksum và BUILD_INFO, không có ASAR rời.

## Giới hạn và duyệt

- Authenticode, SmartScreen trên Windows Desktop riêng và giấy phép production thật trong CI chưa được kiểm. Chạy ở độ rộng tương đương 125%/150% không thay cho kiểm DPI hệ điều hành.
- Các mục đang FAIL hoặc thiếu bằng chứng được giữ theo trạng thái thực tế. Phạm vi hiện tại dừng ở nghiệm thu ứng viên và báo cáo để chủ sở hữu duyệt.
