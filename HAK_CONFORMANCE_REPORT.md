# Hồ sơ nghiệm thu checkpoint DGVC

## Môi trường và bằng chứng

Đối chiếu với [bộ tiêu chuẩn HAK ghim tại dea73f55](https://github.com/saoluucvhak-pixel/HAK_VC_NB/tree/dea73f55c73e47409db50e122d91e8c1b8482fdb/docs/standards). Các lần chạy cục bộ ngày 02/12/2026 trên worktree trước commit, Linux, Node 24.22.3, Electron 45.3.3, Chromium và Xvfb. Dùng SHA và log CI của PR khi xác nhận candidate.

- **Registry và storage.** `node --test tests/company.registry.test.js tests/licensing.company.test.js tests/storage.default.test.js tests/storage.appcontext.test.js` đạt 35/35. Fixture kho tạm ATTACH với MST khác, schema lạ và registry lỗi. Nghiệm thu đầy đủ còn cần thử lỗi ghi qua từng pha, databaseId, canonical path và rút ổ.
- **IPC và task drain.** `node --test tests/electron.lifecycle.test.js tests/auth.reset-by-license.test.js tests/spec.roles-sync.test.js` đạt 14/14. Thử từ chối khung/cửa sổ sai, đợi cả backup do yêu cầu đang chạy tạo, timeout giữ tác vụ và thử lại. Chưa đo đủ điều kiện trên vòng đời Windows thực.
- **Backup, restore và migration.** `node tests/electron.autoupgrade.js` xác nhận SQLite hoạt động và chuyển JSON→SQLite thành công trên fixture. Kho cũ và gói backup còn cần kiểm ownership, lỗi giữa các pha và rollback theo chuẩn mới.
- **License và recovery hiện hữu.** Bộ smoke licensing Electron dùng khóa fixture. Kích hoạt, mở lại, phát hiện file bị sửa, hết hạn giữa phiên, từ chối cập nhật khác MST và reset quản trị theo luồng hiện hữu đã chạy. Luồng hiện hữu có thêm kiểm thử giữ ticket khi chưa commit, chặn hai yêu cầu đồng thời và tiêu thụ ticket ở commit. Bộ tương thích O04 License Center RC1 ↔ app, journal và hai phạm vi quản trị vẫn cần bằng chứng riêng. Bản production giữ trust hiện hành.
- **Nghiệp vụ.** `node --test tests/calc.knownanswer.test.js tests/period.golden.test.js tests/compare.excel.test.js tests/rent.report.test.js tests/misa.invoice.test.js` đạt 29/29 cho mỗi chế độ JSON và SQLite. Các fixture kiểm cước, làm tròn, kỳ tính, đối chiếu Excel, báo cáo thuê, MISA và quyền liên quan. Chênh lệch do quy tắc làm tròn VAT theo dòng của fixture HAKQN được giữ theo kỳ vọng hiện hành.
- **Windows.** Bộ cài nguồn v1.12.0 tại `ad730af4a01cec33b10b06ad482c2e9933db7e75` có SHA-256 `918c6cb01c04b4cfaa969efaf3b31fa5725374d4186ef4ec5e9a1b6f6ff708e6`. Đã xác minh tệp và ASAR nguồn. Workflow kiểm riêng khóa thử bằng build QA, artifact cuối bằng khóa production, ASAR khớp sau cài đè, kích hoạt và giữ tệp thử sau gỡ. Windows và auto-update có dữ liệu đã kích hoạt cần giấy phép thử issuer cấp cho máy cô lập.
- **KCS và quyền phát hành.** Cần kiểm tra độc lập và quyết định chủ repo trước bump, merge, tag hoặc phát hành. Checkpoint chỉ dùng cấu hình candidate `publish=false`.

## Kiểm kê ownership

Đối chiếu danh mục với [schema ứng dụng](app/shared/schema.json). Bảng dưới mô tả vị trí lưu và phạm vi cần kiểm khi đổi công ty/download/restore. Nghiệm thu isolation toàn bộ là PARTIAL.

| Phạm vi | Thành phần | Cần kiểm |
|---|---|---|
| Bản cài | `dgvc-config.json`, registry các kho và lựa chọn công ty | Dữ liệu nghiệp vụ và bí mật cấp phép không đi qua export registry. Lock cạnh kho và các đường dẫn ngoài cần kiểm khi đổi kho. |
| Nghiệp vụ theo kho | DON_VI, XE, TUYEN_VC, PRICE_HISTORY, MA_DON_GIA, HINH_THUC_GIA, HOP_DONG, HOP_DONG_XE, PHIEU_CAN, GIAO_NHAN_DAU, XE_KM | MST đối tác trong giao dịch không đồng nghĩa MST chủ kho. Kiểm tính nhất quán dữ liệu lịch sử và phiếu đến muộn. |
| Import, tích hợp theo kho | IMPORT_PROFILE, IMPORT_BATCH, EXCHANGE_LOG, SYNC_REMINDER | Kiểm template, xem trước, dữ liệu tạm, file trao đổi và cấu hình nguồn riêng từng hồ sơ. |
| Kỳ tính theo kho | KY_TINH, TRANSPORT_CALCULATION, TRANSPORT_DETAIL, FUEL_DETAIL, BKVC_LINE, CALC_RUN | Kiểm snapshot đã chốt, số liệu, liên kết và xuất báo cáo trước/sau migration. |
| Bảo mật/cấu hình theo kho | USERS, AUDIT_LOG, CONFIG, license từng công ty và trạng thái phiên | Kiểm reset, cache, lockout và clock. Phân biệt backup cấp quản trị với gói nghiệp vụ. |
| Đầu ra và trạng thái thực thi | Backup, archive, file xuất, browser storage, cache, draft, phiên và hàng đợi tác vụ | Cần E2E A→B→C→A, kiểm scope file và dữ liệu còn lại sau restart. |

## Checkpoint tiếp theo ngày 02/12/2026

- Repo DGVC giữ Product ID `com.hakgroup.dgvc`, App ID `vn.hakgroup.dgvc`, bản production v1.12.0 và tài sản nâng cấp ghim theo SHA-256 nêu trên.
- CI tại `2541ef65a9d963d82def78ad0c727388fb1b48d3` đạt đủ 5 job. Windows [lần chạy đầu](https://github.com/saoluucvhak-pixel/HAK_VC_NB/actions/runs/46870809250) chặn đúng khi NSIS /WX phát hiện trùng chuỗi MUI. Đã đưa ghi đè chuỗi vào macro cho từng trang và kiểm biên dịch /WX cục bộ với payload giả.
- `node --test app/tests/backup.*.test.js app/tests/storage.*.test.js app/tests/spec.roles-sync.test.js app/tests/licensing.expiry-notice.test.js` đạt 79/79 ca trên Linux. Dùng kho tạm JSON/SQLite, giờ giả lập và tiến trình con dừng giữa lúc thay tệp. Đã đối chiếu MST/schema/product/databaseId, từ chối tệp sửa, mở lại kho trước restore và bảo toàn thông tin đăng nhập hiện hành. Chưa kiểm hết các pha crash hoặc đầy đĩa.
- Backup ZIP mới ghi Manifest V2 với hash, kích thước và nguồn gốc. Kho mới có UUID riêng. Kho cũ dùng định danh tương thích `legacy:<installId>`; gói khác kho cần xác nhận và MST không xác minh được bị chặn khi kho hiện hành có MST. Chỉ xoay vòng gói V2 thuộc đúng kho và MST.

- **O04 QA.** Đã tìm và ghim [contract HAKR1/HAKRA1 dùng chung tại 4f325235](https://github.com/saoluucvhak-pixel/HAK_BAOCAONGAY/blob/4f325235d16aa1427297f1dde9b67802e429d2a8/HAK_RECOVERY_PROTOCOL_SPEC_V1.0.md). `node --test app/tests/recovery.shared-contract.test.js` dùng prototype issuer/verifier tham chiếu với Ed25519 khóa thử để kiểm cả hai scope, TTL, replay, binding máy và hai nhánh rollback/roll-forward. Capability DGVC chỉ được cấp trong fixture. Còn adapter Electron/credential store thực, UI của License Center hỗ trợ capability DGVC và trust production.
- **Install Admin.** Chuẩn HAK quy định bản nâng cấp có tài khoản cần xác thực admin legacy để bootstrap và bản single cần tương tác xác thực Windows. Nguồn tham chiếu [InstallAuth.cs](https://github.com/saoluucvhak-pixel/HAK_BAOCAONGAY/blob/4f325235d16aa1427297f1dde9b67802e429d2a8/desktop-app/licensing/InstallAuth.cs) dùng CredUI và đối chiếu SID của người chạy. DGVC vẫn cần lưu SID đã đăng ký, xác thực lại đúng SID ở từng thao tác registry và nghiệm thu bằng tài khoản Windows tương tác.

- **Ba công ty trong Electron.** `node tests/licensing.electron.js` chạy trên Electron 45.3.3/Xvfb với các giấy phép QA tách theo MST. ĐH→HAKQN→HAK→ĐH mở tiến trình mới, kiểm thư mục đúng, đăng nhập tài khoản riêng và từ chối token của tiến trình vừa đóng. Còn kiểm vai trò khác nhau, draft, và thao tác chuyển khi có tác vụ nền.
- **Hồi quy sau thay đổi.** Nhóm tập trung backup/journal, cảnh báo, O04 tham chiếu và golden nghiệp vụ đạt 44/44 ở JSON và 44/44 ở SQLite. So sánh ba bản đặc tả API và kiểm restore từ nguồn cũ/mới đã đạt. Đã thêm cài lại production candidate vào bài test Windows.

## Install Admin và Recovery O04 QA

- Install Admin lưu SID được xác thực trong DPAPI theo tài khoản Windows. Đăng ký từ Cài đặt → Đăng nhập. Chế độ tài khoản cần xác thực lại mật khẩu quản trị hồ sơ; chế độ một người dùng Windows CredUI. Luồng thêm hồ sơ từ màn chọn công ty, nhập sổ công ty và tìm lại thư mục dùng xác thực Windows theo mục đích, tối đa 2 phút, một lần. Các luồng Setup và phần còn lại của ma trận thao tác nhạy cảm cần tích hợp và nghiệm thu tiếp. Test tự động dùng bộ xác thực giả để kiểm SID khác, hủy, hết hạn, dùng lại và dữ liệu hỏng. Windows Runner biên dịch helper và kiểm helper trong gói. Hộp thoại tương tác với đúng/sai mật khẩu Windows vẫn cần kiểm thủ công.
- O04 QA nối màn đăng nhập DGVC với verifier dùng khóa QA riêng. Issuer tham chiếu có thể ký yêu cầu đã gắn sản phẩm, máy, bản cài, databaseId UUID, MST và tài khoản. Pending giữ trong vùng DPAPI; giao dịch đổi hash và salt cùng audit làm mất hiệu lực yêu cầu cũ và thu hồi phiên đích. JSON/SQLite dùng dữ liệu thử, Ed25519 thật và issuer tham chiếu. Bản không có chính sách Recovery QA dùng luồng hiện hành. Còn cần DGVC trong capability thực của License Center, định danh legacy, recovery khi giấy phép hết hạn, thử lỗi tiến trình/đĩa, issuer production và KCS độc lập.
- Trong production (candidate đóng gói `app.asar`), O04/HAKR1 vẫn tắt (không đóng gói `qa-policy.json` / `recovery-qa-policy.json`, kiểm bởi `app/tools/assert-no-qa-policy.js`).

## Checkpoint nghiệm thu ngày 06/12/2026 (Windows cục bộ trên nhánh PR #87)

- **Định danh kho và khôi phục theo pha (`tests/restore.windows-phases.test.js`, `tests/company.registry.test.js`, `tests/storage.appcontext.test.js`, `tests/storage.fixes182.test.js`, `tests/recovery-expired-qa.test.js`):**
  - `AppContext` ghim `databaseId`, lưu thêm `canonicalPath` (trong khi giữ nguyên `dataFolder` gốc để tương thích đường dẫn ngắn Windows và adapter `verifyExpiredRecoveryProfile`), kiểm trùng/chồng lấn đường dẫn giữa các hồ sơ công ty, kiểm lại `unitCode`, `databaseId` và `MST` khi `open()` / `init(ATTACH)` / `relinkCompany()`.
  - `RestoreJournal` & `BackupService` bổ sung retry xóa tệp khóa ngắn trên Windows (`rmRetry`), ghi mốc pha (`pending.json`), đối chiếu SHA-256 từng mục khi rollback, dọn sạch rác journal dở khi khởi tạo lượt restore mới, và bảo đảm DB + sidecars (`subcontract/`, `archive/`) trở về trạng thái nhất quán trên **cả JSON và SQLite** khi kill tiến trình con ở cả 3 pha (chuẩn bị, thay kho/sidecar, reopen và giữa pha hoàn nguyên).
  - Xác minh gói trao đổi `.dgvc` hợp lệ giữa ĐH ↔ HAKQN (khác MST, khác `databaseId`), tách biệt hoàn toàn với `backup.restore` khác MST/đơn vị (bị chặn).
- **Nghiệp vụ theo luồng đã sửa, bản nháp & tác vụ nền (`tests/acceptance.slice-business.test.js`, `tests/electron.draft-and-drain.js`, `app/tools/verify-seed.js`):**
  - Đạt chuỗi `ĐH → HAKQN → HAK → ĐH` với phân quyền `ADMIN` / `KE_TOAN` / `KE_TOAN + canUnlock` / `XEM`, bảo vệ ADMIN cuối (`E_LAST_ADMIN`), vô hiệu token giữa các công ty/tiến trình và giữ `users.save` gỡ khỏi Router.
  - Đối chiếu Excel đầu vào, đơn giá, nhiên liệu, kỳ đã chốt, BKVC, báo cáo thuê vận chuyển, hóa đơn MISA và gói `.dgvc` **TRƯỚC và SAU** nâng cấp `JSON → SQLite` (0 sai lệch).
  - Hộp thoại 3 nút `Hủy / Bỏ thay đổi / Lưu thay đổi` (`D.confirmDraft`, gắn `window.DGVC.canLeave()` cho `Tệp → Đổi công ty…`, chặn `Ctrl+Enter` trong hộp thoại nháp để giữ an toàn 1.8.2) cùng `TaskDrain` đợi `data.backupNow` đang chạy trước khi đóng/đổi công ty và dọn sạch `.lock` đạt trong Electron thật (`tests/electron.draft-and-drain.js`, `tests/ui.contract-tabs.e2e.test.js`, `tests/ui.fixes182.e2e.test.js`).
- **Tình trạng kiểm thử cục bộ & giới hạn trung thực:**
  - `npm run test:electron:win` (`smoke`, `licensing.electron`, `electron.sqlite.main`, `electron.autoupgrade`, `electron.draft-and-drain`) đạt 100%.
  - `DGVC_STORAGE=sqlite` (`--test-concurrency=4`, loại trừ `ui.contrast-scan`): `618 pass, 0 fail, 7 skipped` (4 test `pdftotext` thiếu Poppler trên Windows + 3 test định dạng JSON cũ).
  - Chế độ JSON: khi chạy song song toàn bộ gây timeout CPU ở 2 test (`recovery-qa-adapter`, `ui.login-mode`), đã chạy xác minh lại ngay cả 2 test đó đạt `8/8`. Trên Windows với Edge, `ui.contrast-scan.e2e.test.js` báo 3 dòng tương phản ở nhãn đường dẫn tạm dài `div.mono.small` tại màn đăng nhập (`classic/light` 4.44, `champagne/light` & `champagne/dark` 3.93). Cần log CI Ubuntu để xác nhận toàn bộ 0 skipped trên Linux.
- **Chuẩn bị nâng cấp Windows cô lập từ 1.12.0 đã kích hoạt (BLOCKED G3/G5):**
  - Đã kiểm tra khóa/cổng `windows-installer.ps1 -Isolated -ProductionCheck` bằng cài đè từ bản `1.12.0` chính thức (`SHA-256: 918c6cb01c04b4cfaa969efaf3b31fa5725374d4186ef4ec5e9a1b6f6ff708e6`), không đụng `HKCU:\Software\DGVC`.
  - **BLOCKED:** Ca nâng cấp **có dữ liệu thực và giấy phép production đã kích hoạt** chưa thể tự chạy vì chưa có máy thử Windows cách ly gắn giấy phép production và kênh riêng từ chủ sở hữu (không dùng CI xanh hay QA fixture thay thế). Chưa tăng version, merge, tag hay publish.
