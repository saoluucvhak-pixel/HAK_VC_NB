# HAK_ACCEPTANCE — DGVC 1.14.0 · PR #95

**DGVC 1.14.0 đã phát hành sau khi chủ sở hữu duyệt.**

## Phạm vi và bằng chứng

- Áp dụng [HAK Master V4.0](HAK_MASTER_V4.0.md). SHA mã được kiểm là `d1c849054ca7cc210941778fcc84b88241f89d02`. Hồ sơ này là thay đổi tài liệu sau khi đã chạy nghiệm thu. [PR #95](https://github.com/saoluucvhak-pixel/HAK_VC_NB/pull/95)
- Kiểm độc lập trước vòng sửa đã xác nhận lỗi phân bổ VAT, nhập số và sao lưu. Hồ sơ trước sửa ghi 19 PASS, 8 FAIL và 3 NOT_RUN. [Hồ sơ KCS trước sửa](https://github.com/saoluucvhak-pixel/HAK_VC_NB/blob/6d5246faaca3ac58b1b7244391646523cccdf8a3/HAK_ACCEPTANCE.md)
- CI trên đúng SHA đạt 5/5 job. JSON đạt 817/817, SQLite đạt 814 với 3 bài chỉ áp dụng kho JSON. Electron và ngưỡng chất lượng đạt. Hai lượt audit báo 0 lỗ hổng. [CI](https://github.com/saoluucvhak-pixel/HAK_VC_NB/actions/runs/49051183992)
- Bộ kiểm thử trên Linux đạt 46/46 bài ở JSON và 46/46 ở SQLite, gồm VAT, giữ kỳ golden, giới hạn sao lưu, journal khôi phục, kiểm cập nhật và Chromium cho ô số. Kiểm làm tròn 5.160 giá trị Python Decimal đạt. `npm run verify:seed` ghi **TẤT CẢ KHỚP EXCEL** cho HAKQN, ĐH và HAK.
- Kiểm định License Center RC1 với 6 tiến trình Chromium chạy song song đạt 66/66. Đối chiếu VAT bằng bảng giá trị độc lập đạt 68.921 tổ hợp có tiền dương, âm và bằng 0.
- Định danh `com.hakgroup.dgvc`, `vn.hakgroup.dgvc`, khóa công khai chính thức, HAK4–HAKA4 và HAKR1/HAKRA1 production tiếp tục theo hồ sơ V4.0. Đối chiếu bản Windows và tệp build ở mục dưới.

## Ma trận 30 tiêu chí

**29 PASS**, **0 FAIL**, **1 NOT_RUN**, **0 N/A**

| Tiêu chí | Trạng thái | Điều kiện và bằng chứng |
|---|---|---|
| TC01 · Đầy đủ chức năng | PASS | Luồng nhập phiếu cân, giao nhận dầu, tính và chốt kỳ hoàn tất trên fixture trong `app.e2e`, `acceptance.slice-business` và Chromium. |
| TC02 · Công thức tính chính xác | PASS | Ca giảm VAT trừ lần lượt các dòng còn VAT, tổng giữ nguyên và không tạo VAT âm trên dòng tiền dương. `engine.edgecases`, `rounding`, kỳ golden và seed đều đạt. |
| TC03 · Nhập, sửa, xóa | PASS | `ui.g3-forms` bảo toàn chuỗi sai để báo lỗi và kiểm ghi đúng số sau khi sửa. Các bài nhập, sửa, xóa nghiệp vụ trên CI đạt. |
| TC04 · Dữ liệu sai và trùng | PASS | Từ chối `75kg2`, `1e3`, hậu tố tiền và khoảng trắng sai nhóm. Luồng số âm bù trừ, nhập kiểu Việt/quốc tế, cảnh báo dầu và kiểm trùng đạt. |
| TC05 · Báo cáo, đối chiếu | PASS | BKVC đúng cả chi tiết lẫn tổng ở ca VAT hồi quy. Báo cáo fixture và `compare.excel`, `reconcile.*` trong CI đạt. |
| TC06 · Định dạng nhập/xuất | PASS | Kiểm Excel, CSV, PDF và gói `.dgvc` trong `excel.roundtrip`, `import.*`, `exchange.*` và bài smoke. |
| TC07 · Hồ sơ in | PASS | `print.layout` và Electron xuất PDF. Ca HTML trên 2,5 MB kiểm lớp dựng tài liệu; máy in vật lý ngoài phạm vi lần này. |
| TC08 · Bố cục, phân trang, chữ ký | PASS | Mẫu HTML/PDF có bố cục, ngắt trang và vùng ký đúng trong `print.layout`. |
| TC09 · Lưu trữ ổn định | PASS | `storage.parity`, kiểm WAL và di chuyển kho, journal và kỳ đã chốt đạt trên dữ liệu thử. |
| TC10 · Cách ly công ty | PASS | Electron ĐH → HAKQN → HAK → ĐH xác minh kho và tài khoản riêng, phiên cũ bị từ chối. |
| TC11 · Phân quyền, bảo vệ tài khoản | PASS | `acceptance.slice-business`, `auth.*` và khóa màn hình xác minh các vai trò, ADMIN cuối và phiên trên fixture. |
| TC12 · Sao lưu | PASS | Cùng giới hạn số mục và dung lượng khi tạo/mở ZIP. Bản vượt trần bị từ chối trước khi ghi, mirror hoặc xoay vòng. Test JSON và SQLite giữ nguyên nguồn và bản tốt. |
| TC13 · Khôi phục | PASS | ZIP được chấp nhận vẫn mở lại được. `backup.lifecycle`, `backup.restorefile` và `backup.restore-journal` kiểm khôi phục và journal trên dữ liệu thử. |
| TC14 · Bảo toàn dữ liệu khi nâng cấp | PASS | QA nâng cấp có dữ liệu từ 1.3.2 giữ nguyên nghiệp vụ, sau đó cài đè các bản production 1.12.0, 1.13.0 và 1.13.1. Bài tự cập nhật và phục hồi cũng giữ cùng SHA-256 dữ liệu nghiệp vụ của kỳ đã khóa. |
| TC15 · Phục hồi khi nâng cấp lỗi | PASS | Mô phỏng cài dở chương trình rồi cài lại thủ công bản Stable 1.13.1. Mở được DGVC, ASAR về đúng hash cũ và dữ liệu kỳ khóa giữ nguyên. |
| TC16 · Rủi ro bảo mật | PASS | Audit CI, khóa quyền Electron, kiểm tệp và các giới hạn đã chạy. Kiểm thử tập trung vào các kiểm soát của ứng viên. |
| TC17 · Cấp phép offline | PASS | Golden vector HAK4–HAKA4 và Electron cấp phép chạy qua verifier thật. |
| TC18 · Kích hoạt hợp lệ | PASS | Electron chấp nhận giấy phép đúng máy và yêu cầu trong môi trường khóa QA. |
| TC19 · Từ chối giấy phép sai | PASS | Từ chối sai MST, máy, chữ ký, hết hạn và lỗi đồng hồ trong `licensing.company`, `licensing.clock-and-renewal` và Electron. |
| TC20 · Bảo toàn giấy phép khi nâng cấp | PASS | Các bài tương thích và nâng cấp trong phạm vi QA/legacy đạt. Bản đã kích hoạt bằng giấy phép production thật ngoài phạm vi bằng chứng hiện có. |
| TC21 · Bảo vệ khóa production | PASS | Bản production xác minh khóa công khai chính thức, quy trình chỉ sinh khóa thử cho QA. |
| TC22 · Cách ly QA và production | PASS | Dựng QA riêng, xóa chính sách QA và kết quả build thử trước khi dựng lại production. ASAR của bản cài kiểm sạch chính sách thử. |
| TC23 · Dựng bộ cài Windows | PASS | Dựng bản QA và ứng viên Windows x64 bằng NSIS /WX, kiểm phiên bản trên bộ cài. |
| TC24 · Cài, khởi động và gỡ | PASS | Cài mới, khởi động EXE, gỡ và cài lại; thư mục dữ liệu được giữ. |
| TC25 · Kiểm thử nâng cấp | PASS | Kiểm bộ cài production ba bản nguồn, sai SHA-256, hết 45 giây chưa thoát, cài bản 1.14.0 sau khi bản cũ thoát và tự mở lại. |
| TC26 · Không còn lỗi nghiêm trọng | PASS | Ba lỗi có test hồi quy đạt. Các đường cài mới, nâng cấp và phục hồi đã kiểm đều đạt. |
| TC27 · Giao diện thuận tiện | PASS | Chromium xác nhận hiển thị lỗi nội tuyến với dữ liệu sai. Bài tương phản và bố cục CI đạt, gồm kích thước quy đổi DPI cho các màn chính. |
| TC28 · Kiểm thử bắt buộc | PASS | JSON, SQLite, Electron, Chromium, seed, kiểm song song RC1, audit và các bài nghiệm thu Windows đều đạt trong phạm vi hồ sơ. |
| TC29 · Phiên bản, SHA-256 và nguồn | PASS | SHA-256 tính từ EXE và ASAR giải nén khớp BUILD_INFO.json và SHA256SUMS.txt. Kiểm phiên bản, số byte và SHA commit. |
| TC30 · Kiểm độc lập và bàn giao | NOT_RUN | Ba phát hiện của kiểm độc lập trước sửa có test hồi quy. Chưa có lượt đánh giá độc lập sau sửa. Bộ cài đã bàn giao theo phê duyệt của chủ sở hữu. |

## Đóng các phát hiện trước sửa

1. **VAT âm trên dòng BKVC.** `engine.edgecases.test.js` kiểm ca trừ vào một và nhiều dòng, giữ đúng tổng và giữ nguyên dòng không có VAT. Seed ba nhà máy và các ca làm tròn đối chiếu vẫn khớp.
2. **Ô số làm biến dạng dữ liệu sai.** `ui.g3-forms.e2e.test.js` kiểm chuỗi sai ngay ở trường số lượng, lỗi nội tuyến, số âm, dấu phân cách hợp lệ và lưu giá trị hợp lệ.
3. **Backup tạo thành công nhưng tự từ chối phục hồi.** `storage.limits.test.js` dùng chính BackupService ở cả hai kho với hơn 5.000 tệp thử nhỏ. Sao lưu vượt trần báo lỗi trước khi thay bản tốt; vẫn kiểm lại được bản tốt đã tạo.

## Windows và artifact ứng viên

Lượt chạy trước phát hiện quá trình tải cần chờ đóng tệp trước khi đổi tên và PowerShell có thể thoát trước khi chạy kịch bản với cờ `DETACHED_PROCESS`. Mã sửa đóng tệp trước khi ghi nhận tải xong và mở một phiên PowerShell ẩn riêng để phiên cập nhật tiếp tục chạy sau khi ứng dụng thoát. Lượt chạy cô lập kiểm mô-đun ở SHA cuối với hai bộ cài đã xác minh từ trước. [Luồng kiểm Windows cô lập](https://github.com/saoluucvhak-pixel/HAK_VC_NB/actions/runs/49051186967)

- [Windows `publish=false`](https://github.com/saoluucvhak-pixel/HAK_VC_NB/actions/runs/49051182010) và [artifact ứng viên](https://github.com/saoluucvhak-pixel/HAK_VC_NB/actions/runs/49051182010/artifacts/16651055022).
- `DGVC-Setup-1.14.0.exe` có 111,744,248 byte và SHA-256 `1df9c77cc46765a1ad5ffd0b7e1e525c952bb7c73a5dcaacd22c75d26d9e8849`. `app.asar` giải nén từ bộ cài có SHA-256 `7dbd7c7afcf9a891b6610e3ce1b4ea333f781a9f532cf12551e1a0bf75291195`.
- Đối chiếu sáu tệp đã sửa trong ASAR với mã nguồn và xác minh ASAR sạch chính sách QA. SHA nguồn, SHA-256 EXE và ID chạy cũng khớp bản ghi nguồn gốc trên GitHub.
- Dùng mô-đun tải/cài của mã ứng viên với phản hồi GitHub giả lập, bộ cài NSIS thật và DGVC 1.13.1 thật. Ca rollback cài lại Stable thủ công sau khi mô phỏng bản cài dở. Đối chiếu cùng kỳ đã khóa trước và sau hai bước.

## Bộ cài Stable đã phát hành

- Phát hành lúc 09:20 ngày 13/12/2026 giờ Việt Nam từ commit `39d085f0de2ac148fb2fe52f1d9d6ce3aee36292` của `main`. [GitHub Release](https://github.com/saoluucvhak-pixel/HAK_VC_NB/releases/tag/v1.14.0)
- CI trên commit phát hành và nghiệm thu Windows đều đạt. [CI `49053982873`](https://github.com/saoluucvhak-pixel/HAK_VC_NB/actions/runs/49053982873) · [Release Windows `49053994057`](https://github.com/saoluucvhak-pixel/HAK_VC_NB/actions/runs/49053994057)
- `DGVC-Setup-1.14.0.exe` có 111,775,360 byte. SHA-256 tính lại từ bộ cài đã công bố là `4c5ee7abb07f63a0e5b326f21573c115724dffefc5f9b002a21c990d12c7d44a` và khớp tệp `.sha256`. [Tải bộ cài](https://github.com/saoluucvhak-pixel/HAK_VC_NB/releases/download/v1.14.0/DGVC-Setup-1.14.0.exe)

## Giới hạn đã kiểm

- Bộ cài chưa ký Authenticode. Chưa có thử SmartScreen trên Desktop riêng hay bộ dữ liệu production đã kích hoạt bằng giấy phép thật.
