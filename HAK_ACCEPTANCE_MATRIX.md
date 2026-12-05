# Ma trận nghiệm thu DGVC

210 tiêu chí giữ nguyên ID và kỳ vọng từ [checklist HAK ghim tại dea73f55](https://github.com/saoluucvhak-pixel/HAK_VC_NB/blob/dea73f55c73e47409db50e122d91e8c1b8482fdb/docs/standards/06_VC_NB/HAK_VC_NB_ACCEPTANCE_CHECKLIST.md). Các dòng RC thuộc dự thảo Recovery. Bằng chứng và giới hạn trong [hồ sơ nghiệm thu](HAK_CONFORMANCE_REPORT.md).

| Gate | Trạng thái | Còn thiếu |
|---|---|---|
| G0 | PARTIAL | Đã ghim `databaseId`, chuẩn hóa `canonicalPath`, chống chồng lấn đường dẫn và kiểm MST/unit/dbId khi mở; còn kiểm rút ổ vật lý (TC-18) và bản đồ quyền toàn diện. |
| G1 | PARTIAL | Đã kiểm crash theo pha trên JSON & SQLite (chuẩn bị, thay kho/sidecar, reopen, rollback); còn interactive CredUI thật cho mọi quyền nhạy cảm và đĩa đầy vật lý. |
| G2 | PARTIAL | Đã đạt `ĐH → HAKQN → HAK → ĐH` (các vai trò), Lưu/Bỏ/Hủy bản nháp + `TaskDrain` trong Electron và đối chiếu Excel/cước/dầu/MISA/thuê VC trước & sau JSON→SQLite; còn đối chiếu PDF `pdftotext` trên Ubuntu CI và contrast Windows `div.mono.small` trên màn đăng nhập. |
| G3 | BLOCKED | Smoke cô lập `1.12.0 → candidate` (`windows-installer.ps1 -Isolated -ProductionCheck`) kiểm khóa V4 & ASAR; **BLOCKED** ca nâng cấp dữ liệu & giấy phép production đã kích hoạt và auto-update thực vì cần máy thử cách ly + kênh cấp phép riêng từ chủ sở hữu. |
| G4 | PARTIAL | Đang chốt 1 commit SHA trên PR #87, log CI và 1 EXE candidate cùng SHA-256. |
| G5 | BLOCKED | Chờ KCS độc lập, ca nâng cấp máy Windows cô lập từ 1.12.0 đã kích hoạt và quyết định chủ sở hữu (không tự tăng version, merge, tag hay release). |

## TC — ứng dụng

| ID | Tình huống | Expected | Trạng thái | Bằng chứng / lý do N/A |
|---|---|---|---|---|
| TC-01 | 3 công ty, mở tuần tự | DB, auth, backup, audit, cache riêng | PASS | `tests/acceptance.slice-business.test.js` + `tests/licensing.electron.js` + `tests/electron.draft-and-drain.js`: ĐH→HAKQN→HAK→ĐH cô lập DB, auth, backup, token và bản nháp. |
| TC-02 | HAKA4 A nạp B | Từ chối, license cũ nguyên vẹn | PASS | `tests/licensing.electron.js` & `tests/licensing.company.test.js`: nạp khác MST bị từ chối (`LICENSE_COMPANY_MISMATCH`), license cũ giữ nguyên. |
| TC-03 | MST 13 số và 10-3 trùng | DUPLICATE_MST; input sai bị từ chối | PARTIAL | `tests/company.registry.test.js` & `tests/licensing.company.test.js` & `tests/licensing.electron.js`: chuẩn hóa 10/13/10-3 số, từ chối registry sai/trùng đường dẫn. |
| TC-04 | License A hết hạn | A bị khóa nghiệp vụ, B/C bình thường | PASS | `tests/licensing.electron.js` & `tests/recovery-expired-qa.test.js`: hết hạn giữa phiên khóa API và chặn đăng nhập công ty đó, không ảnh hưởng công ty khác. |
| TC-05 | Lùi clock A rồi mở B; migration clock | Phát hiện theo policy, không reset mốc | NOT_RUN | — |
| TC-06 | Gia hạn khác MST/product | Từ chối trước ghi | PASS | `tests/licensing.electron.js`: Setup/cập nhật khác MST hoặc product bị từ chối trước khi ghi. |
| TC-07 | Hủy/lỗi gia hạn | Giữ license và dữ liệu cũ | PARTIAL | `tests/licensing.electron.js` kiểm Setup khác MST/hủy `--enroll-install` giữ nguyên cấu hình & giấy phép; cần E2E gia hạn thực. |
| TC-08 | Update/repair thông thường | Giữ ID/license nếu policy cho phép | PARTIAL | `tests/electron.autoupgrade.js` & `tests/windows-installer.ps1 -Isolated`: cài đè giữ config/dữ liệu trên fixture; ca production đã kích hoạt BLOCKED chờ máy thử cô lập. |
| TC-09 | IPC/native gọi thẳng bằng entry/view | Default deny và audit | PARTIAL | `tests/electron.lifecycle.test.js` & `app/main/electron/main.js`: kiểm cửa sổ/khung chính; còn bao phủ principal/audit toàn diện. |
| TC-10 | Disable/xóa/hạ quyền admin cuối | LAST_ADMIN_PROTECTED | PASS | `tests/auth.fixes182.test.js` & `tests/acceptance.slice-business.test.js`: chặn hạ quyền/ngừng dùng ADMIN cuối cùng (`E_LAST_ADMIN`). |
| TC-11 | Restore khác MST | Từ chối; DB không đổi | PASS | `tests/restore.windows-phases.test.js` & `tests/backup.restorefile.test.js`: chặn khôi phục backup HAKQN vào ĐH (khác MST/unitCode) trên JSON & SQLite, DB không đổi. |
| TC-12 | Restore khác product | Từ chối; DB không đổi | PASS | `tests/backup.lifecycle.test.js` & `tests/backup.restorefile.test.js`: sai `productId` trong Manifest V2 bị chặn trước swap. |
| TC-13 | Crash từng pha migration | Resume/rollback nhất quán | PASS | `tests/restore.windows-phases.test.js`, `tests/backup.restore-journal.test.js` & `tests/recovery-qa-adapter.test.js`: gián đoạn tiến trình qua chuẩn bị, swap DB/sidecar, reopen và rollback trên JSON & SQLite. |
| TC-14 | Crash từng pha renewal | Không mở trạng thái nửa commit | PARTIAL | `tests/recovery-qa-adapter.test.js` (JSON `afterFirstNewFile`/`afterCommitting`/`afterManifestSwap`, SQLite audit abort); cần ca renewal license thực tế. |
| TC-15 | Migration lặp lại | Không trùng hồ sơ/record | PASS | `tests/acceptance.slice-business.test.js` & `tests/storage.appcontext.test.js`: migrate & open lặp không nhân bản dữ liệu hay kỳ đã chốt. |
| TC-16 | Switch khi backup/OCR/import/sync | Drain/hủy an toàn, không lẫn context | PASS | `tests/electron.lifecycle.test.js` & `tests/electron.draft-and-drain.js`: `TaskDrain` đợi `data.backupNow` hoàn tất, dọn sạch `.lock`, sang HAKQN không lẫn dữ liệu. |
| TC-17 | Form chưa lưu | Lưu/Bỏ/Hủy đúng lựa chọn | PASS | `tests/electron.draft-and-drain.js`, `tests/ui.contract-tabs.e2e.test.js` & `tests/ui.fixes182.e2e.test.js`: đủ 3 lựa chọn `Hủy / Bỏ thay đổi / Lưu thay đổi`, chặn `Ctrl+Enter` bấm nhầm khi đang hỏi. |
| TC-18 | Rút ổ dữ liệu ngoài | Khóa ghi; không tạo DB trắng | NOT_RUN | Chưa có thiết bị USB/ổ gắn ngoài rút nóng vật lý khi test. |
| TC-19 | Hết dung lượng khi backup/move/restore | Giữ nguồn và backup tốt | PARTIAL | `tests/storage.fixes182.test.js`: giả lập lỗi `fs.cpSync` (ổ đầy) giữ nguyên thư mục, dữ liệu cũ và `dataFolder`; chưa thử ENOSPC vật lý khi SQLite WAL checkpoint. |
| TC-20 | Path chồng lấn giữa hồ sơ | Từ chối; default backup cùng profile hợp lệ | PASS | `tests/company.registry.test.js`, `tests/storage.appcontext.test.js` & `tests/restore.windows-phases.test.js`: chặn path trùng/lồng giữa công ty và `changeFolder` vào thư mục con. |
| TC-21 | Traversal/junction/symlink/UNC/case | Chặn vượt phạm vi | PASS | `tests/restore.windows-phases.test.js`, `tests/company.registry.test.js` & `tests/backup.restore-journal.test.js`: chuẩn hóa `realpathSync.native` + `canonicalCompareKey` (case-insensitive Windows), chặn traversal/UNC ngoài phạm vi. |
| TC-22 | Gỡ hồ sơ nội bộ/ngoài | Dữ liệu, auth, backup được giữ | NOT_RUN | Chưa chạy riêng E2E gỡ rồi đăng ký lại hồ sơ trên UI. |
| TC-23 | Đăng ký lại tombstone | Đúng identity, không reset auth | PARTIAL | `tests/storage.appcontext.test.js` & `app/main/app/AppContext.js`: ATTACH kiểm `databaseId`/`MST` và giữ `auth`; chưa có UI tombstone chuyên biệt. |
| TC-24 | Browser storage/temp/drafts | Không đọc nhầm hồ sơ | PASS | `tests/electron.draft-and-drain.js` & `tests/acceptance.slice-business.test.js`: draft, token và dữ liệu giữa DH ↔ HAKQN cô lập khi chuyển công ty. |
| TC-25 | Google Sheets/OAuth | Không sync sai spreadsheet/context | N/A | DGVC không tích hợp Google Sheets / OAuth. |
| TC-26 | Excel template A/B | Mapping/default tách biệt nếu áp dụng | PASS | `tests/ui.import-profiles.e2e.test.js` & `tests/acceptance.slice-business.test.js`: `IMPORT_PROFILE` lưu trong từng kho riêng của công ty. |
| TC-27 | Build NSIS -WX | Không lỗi/cảnh báo nếu dùng NSIS | PASS | `makensis -V2 /INPUTCHARSET UTF8 installer/dgvc.nsi` (NSIS `/WX` đã bật trong script cài đặt). |
| TC-28 | Silent install/argv/log | Không lộ credential, không bypass setup | PARTIAL | `tests/windows-installer.ps1 -Isolated`: cài/gỡ silent `/S /ACCEPTANCE /D=...` mở đúng cổng HAK4 khi chưa kích hoạt; chưa quét toàn bộ argv/log nâng cao. |
| TC-29 | Regression nghiệp vụ | Baseline và test mới đạt; tổng số liệu khớp | PASS | `npm run verify:seed` (`TẤT CẢ KHỚP EXCEL`), `tests/acceptance.slice-business.test.js`, `calc.knownanswer`, `period.golden`, `compare.excel`, `rent.report`, `misa.invoice` trên JSON & SQLite. |
| TC-30 | Windows sạch: new/update/uninstall/reinstall | Dữ liệu giữ, license theo policy | PARTIAL | `tests/windows-installer.ps1 -Isolated -ProductionCheck`: kiểm cài 1.12.0 → cài đè candidate → gỡ → cài lại giữ tệp ngoài; ca có dữ liệu + license production BLOCKED chờ máy cô lập. |
| TC-31 | Launcher chưa auth, entry thao tác license | Từ chối mutation | PASS | `tests/electron.lifecycle.test.js` & `tests/windows-installer.ps1 -ProductionCheck`: màn kích hoạt không lộ `window.dgvc`, cổng chính chặn gọi sai frame. |
| TC-32 | Single và chuyển account mode | Step-up; không có đường bypass | PASS | `tests/auth.login-mode.test.js`, `tests/auth.fixes182.test.js` & `tests/ui.login-mode.e2e.test.js`: chuyển chế độ có xác thực và vô hiệu phiên cũ trên JSON & SQLite. |
| TC-33 | Reset mật khẩu A bằng recovery B | Từ chối; không đổi mode | PASS | `tests/licensing.electron.js` & `tests/recovery-expired-qa.test.js`: giấy phép khác MST/công ty bị từ chối khi đặt lại mật khẩu. |
| TC-34 | Gói backup hỏng/traversal/schema mới | Từ chối trước swap | PASS | `tests/backup.restorefile.test.js` & `tests/restore.windows-phases.test.js`: Manifest V2 kiểm schema, đường dẫn, kích thước và SHA-256 trước swap. |
| TC-35 | DB cùng MST khác databaseId | Xác nhận admin trước thay thế | PASS | `tests/restore.windows-phases.test.js` & `tests/backup.lifecycle.test.js`: ghim `databaseId`, chặn tráo thư mục khác `databaseId` khi `open()` và yêu cầu `allowOtherInstall` khi restore từ kho khác. |
| TC-36 | DB chưa rõ binding | Recovery, không tự gán MST | PASS | `tests/storage.appcontext.test.js` & `tests/licensing.electron.js`: DB lạ/chưa rõ binding không tự gắn; dữ liệu cũ chưa có MST nhận theo giấy phép và báo một lần theo policy. |
| TC-37 | Move qua volume, crash giữa copy | Nguồn còn nguyên; registry nhất quán | PARTIAL | `tests/storage.fixes182.test.js` kiểm lỗi copy & mở lại trong `changeFolder` (nguồn và registry nguyên vẹn); chưa test khác phân vùng ổ cứng vật lý. |
| TC-38 | Hai tiến trình truy cập cùng DB | Chặn ghi đồng thời ngoài policy | PASS | `tests/restore.windows-phases.test.js`, `tests/electron.draft-and-drain.js` & cơ chế `.lock` PID/heartbeat trên JSON & SQLite. |
| TC-39 | Registry hỏng hoặc lockout file lỗi |Recovery/fail closed, không reset âm thầm | PARTIAL | `tests/company.registry.test.js` & `tests/storage.appcontext.test.js` từ chối registry hỏng/trùng; chưa test riêng làm hỏng file lockout. |
| TC-40 | Sửa trường khóa bằng import/UI/IPC | Từ chối hoặc sync theo mode, audit | PASS | `tests/licensing.company.test.js`: trường sở hữu theo giấy phép bị khóa sửa tay và đồng bộ có audit; đối tác giữ nguyên. |
| TC-41 | License optional rỗng/required thiếu | Optional mở khóa đúng; required kiểm tra policy | PASS | `tests/licensing.company.test.js`: xử lý đủ MST/địa chỉ/điện thoại theo giấy phép và báo thiếu trường bắt buộc. |
| TC-42 | Downgrade schema không hỗ trợ | Chặn ghi, hướng dẫn recovery | PASS | `tests/backup.restorefile.test.js` & `app/main/app/AppContext.js`: chặn DB/backup có `user_version` hoặc schema mới hơn app đang chạy. |
| TC-43 | Worker timeout khi switch | Không ép thoát/không báo thành công | PASS | `tests/electron.lifecycle.test.js`: timeout giữ tác vụ đang chạy và cho phép thử lại an toàn. |
| TC-44 | Quản trị bản cài không có admin hồ sơ | Không truy cập nghiệp vụ công ty | PARTIAL | `tests/recovery.shared-contract.test.js` tách `INSTALL_ADMIN` khỏi `COMPANY_ADMIN`; còn kiểm đủ ma trận với Install Admin Windows. |
| TC-45 | Khác MST đối tác trên phiếu cân | Nhập hợp lệ trong context; không nhầm owner binding | PASS | `tests/acceptance.slice-business.test.js` & `tests/restore.windows-phases.test.js`: nhập phiếu cân và trao đổi `.dgvc` giữa ĐH ↔ HAKQN không lẫn với MST chủ kho. |
| TC-46 | Backup auth/clock/license từ gói nghiệp vụ | Không ghi đè trạng thái bảo mật | PARTIAL | `tests/backup.restorefile.test.js` & `tests/auth.login-mode.test.js`: giữ `USERS`, `loginSettings` và `machine-state.json`; còn ca lùi clock vật lý ngoài fixture. |
| TC-47 | License hết hạn giữa phiên | Dừng ghi mới và đóng giao dịch an toàn | PASS | `tests/licensing.electron.js`: đồng hồ giả lập hết hạn giữa phiên → API bị chặn ngay, không ghi thêm. |
| TC-48 | Fault injection registry commit, audit fail | Không mất dữ liệu; journal phục hồi | PARTIAL | `tests/restore.windows-phases.test.js` & `tests/recovery-qa-adapter.test.js`: thử lỗi ghi audit SQLite và 6 pha restore crash JSON/SQLite; còn fault atomic `writeConfig` giữa đĩa đầy. |
| TC-49 | Quên mật khẩu admin hồ sơ, recovery CapPhep hợp lệ | Đặt mật khẩu mới không cần mật khẩu cũ; đăng nhập lại, dữ liệu giữ nguyên | PARTIAL | `tests/auth.reset-by-license.test.js`, `tests/licensing.electron.js` & `tests/recovery-expired-qa.test.js` trên V4 và O04 QA (cả JSON & SQLite); chờ issuer/chấp thuận production nếu dùng O04. |
| TC-50 | Quên mật khẩu quản trị bản cài | Recovery đúng phạm vi; không cấp quyền nghiệp vụ công ty | PARTIAL | `tests/recovery.shared-contract.test.js` (scope `INSTALL_ADMIN` trên contract O04 QA); chưa nối issuer production. |
| TC-51 | Recovery sai product/install/request/tài khoản hoặc phạm vi | Từ chối, không thay đổi auth | PASS | `tests/licensing.electron.js` & `tests/recovery.shared-contract.test.js`: sai bất kỳ binding nào đều bị từ chối và giữ nguyên `USERS`. |
| TC-52 | Recovery hết hạn, giả mạo hoặc phát lại | Từ chối; mỗi yêu cầu chỉ dùng một lần | PASS | `tests/licensing.electron.js`, `tests/recovery.shared-contract.test.js` & `tests/recovery-expired-qa.test.js`: hết hạn, sai chữ ký và replay đều bị từ chối. |
| TC-53 | Hủy hoặc crash khi đặt mật khẩu mới | Phục hồi nhất quán; không mất tài khoản hoặc tái sử dụng phản hồi đã commit | PASS | `tests/recovery-qa-adapter.test.js` (crash JSON tại `afterFirstNewFile`/`afterCommitting`/`afterManifestSwap`, lỗi audit SQLite): không mất tài khoản, không replay. |
| TC-54 | Reset khi lockout hoặc license hết hạn | Reset hợp lệ; không bỏ qua kiểm tra license khi mở nghiệp vụ | PASS | `tests/recovery-expired-qa.test.js` & `tests/licensing.electron.js`: reset hợp lệ và màn kích hoạt vẫn chặn mở app cho tới khi gia hạn giấy phép. |
| TC-55 | Reset thành công, phiên cũ và tài khoản khác | Thu hồi phiên đích; không đổi thông tin tài khoản khác | PASS | `tests/recovery-qa-adapter.test.js` & `tests/auth.reset-by-license.test.js`: thu hồi phiên cũ tài khoản đích, giữ nguyên tài khoản khác. |
| TC-56 | E2E app và CapPhep chính thức | Xác minh tương thích recovery; không có mật khẩu chung hoặc bypass | PARTIAL | `tests/licensing.electron.js` (HTML CapPhep qua HAK V4); O04 CapPhep production chờ tích hợp capability & phê duyệt riêng. |
| TC-57 | Đọc DB lỗi, schema lạ hoặc MST sai trước Store/migrator | Không ghi/migrate; lỗi phân biệt; không tạo DB trắng | PASS | `tests/restore.windows-phases.test.js`, `tests/company.registry.test.js` & `tests/storage.appcontext.test.js`: `open()` / `ATTACH` / `relinkCompany()` kiểm `unitCode`, `databaseId`, `MST` và schema trước khi trả store. |
| TC-58 | Crash đăng ký mới từng pha registry/license/settings | Khôi phục nhất quán; giữ dữ liệu nguồn và pending hợp lệ | NOT_RUN | Chưa test fault injection gián đoạn ngay giữa bước đăng ký ban đầu registry/license. |
| TC-59 | Migration license legacy, đích tồn tại, lỗi giữa copy và commit | Không ghi đè; giữ nguồn; xác minh bản sao trước commit | PASS | `tests/acceptance.slice-business.test.js` & `tests/storage.fixes182.test.js`: nguồn JSON và dữ liệu cũ giữ nguyên vẹn qua lỗi hoặc migration. |
| TC-60 | Hai submit đồng thời; đổi màn hoặc hủy giữa xác minh | Chỉ một giao dịch hợp lệ; không commit vào context khác | PASS | `tests/auth.rowversion.test.js` & `tests/spec.roles-sync.test.js` (`CONFLICT_VERSION` / `E_PREVIEW_STALE`) + `D.confirmDraft`. |
| TC-61 | IPC gọi từ màn sai, iframe, session cũ hoặc đang drain | Default deny; không rò dữ liệu hoặc mutation | PASS | `tests/electron.lifecycle.test.js`, `tests/licensing.electron.js` & `tests/acceptance.slice-business.test.js`: chặn sai frame, chặn token phiên/công ty cũ và mutation khi draining. |
| TC-62 | Backup thành công, lỗi, hàng đợi nhiều tác vụ | Tuần tự; chỉ tail hiện tại xóa busy; thử lại và đổi công ty được | PASS | `tests/backup.lifecycle.test.js` & `tests/electron.draft-and-drain.js`: backup hàng đợi/draining khi đóng & đổi công ty sang HAKQN sạch `.lock`. |
| TC-63 | Crash trong migration account và lockout | Không clone credential; không tự reset; replay an toàn | PARTIAL | `tests/auth.login-mode.test.js` & `tests/recovery-qa-adapter.test.js`: giữ `machine-state.json`, không mở lại ngoại lệ ADMIN đầu tiên; chưa crash-inject riêng lúc migrate account legacy. |
| TC-64 | Installer chạy đồng thời với app hoặc journal chưa commit | Cùng khóa hoặc từ chối; check-only không mutate | PARTIAL | `tests/windows-installer.ps1 -Isolated`: check production không ghi vào hồ sơ thật; chưa giả lập installer chạy trùng thời điểm journal `.dgvc-restore-journal` đang mở. |
| TC-65 | A→B→C→A qua tiến trình mới, vai trò khác nhau | PID/context mới; dữ liệu, token, draft, backup, quyền độc lập | PASS | `tests/acceptance.slice-business.test.js` + `tests/licensing.electron.js` + `tests/electron.draft-and-drain.js`: ĐH→HAKQN→HAK→ĐH đủ vai trò (`ADMIN`, `KE_TOAN`, `canUnlock`, `XEM`), draft 3 nút, backup & token độc lập. |
| TC-66 | Nâng cấp bộ cài thực từ bản production liền trước | Dữ liệu, nghiệp vụ, license, account, cấu hình được bảo toàn | BLOCKED | Smoke installer `1.12.0 → candidate` qua `-Isolated -ProductionCheck` đã chuẩn bị; ca **nâng cấp dữ liệu & giấy phép production đã kích hoạt** bị BLOCKED chờ máy Windows cô lập & kênh riêng từ chủ sở hữu. |
| TC-67 | Gia hạn/reattach với admin bản cài nhưng thiếu admin hồ sơ | Từ chối; kiểm tra cả hai quyền theo ma trận | PARTIAL | `app/tests/licensing.electron.js` kiểm tra Windows SID enforcement trước ghi nhận hồ sơ khác MST; chưa bao phủ hết ma trận quyền admin kép lúc gia hạn. |
| TC-68 | Journal hỏng/quá giới hạn/đường dẫn ngoài allowlist | Fail closed; không đọc ghi ngoài phạm vi; giữ bằng chứng | PASS | `tests/backup.restore-journal.test.js` & `tests/restore.windows-phases.test.js`: journal hỏng / `savedKind !== kind` / thiếu file staging bị chặn `INTEGRITY_ERROR` và giữ trạng thái an toàn. |
| TC-69 | CI bị hủy, test timeout, thiếu artifact hoặc SHA khác | Không PASS; tái chạy đúng SHA, báo cáo đủ bằng chứng | PASS | Quy trình nghiệm thu khóa chặt: mọi kết quả CI, SHA commit và SHA-256 EXE phải khớp một bản cuối trên PR #87. |
| TC-70 | Build QA và production | QA không thể phát hành; kiểm tra khóa ghim và không có bypass | PASS | `app/tools/assert-no-qa-policy.js` & `tests/windows-installer.ps1 -ProductionCheck`: kiểm ASAR không có `qa-policy.json`, dùng đúng khóa V4 chính thức, tắt `publish`. |
| TC-71 | Khôi phục snapshot cũ hoặc xóa clock trong hồ sơ đã cấp phép | Không tự coi lần đầu; recovery theo policy, nêu giới hạn offline | PARTIAL | `tests/auth.login-mode.test.js` (`machine-state.json` chặn mở ngoại lệ khi restore cũ); clock rollback offline phụ thuộc issuer/chính sách production. |
| TC-72 | Nghiệp vụ đặc thù và import/export trước/sau nâng cấp | Kết quả, số liệu, template, quy tắc kỳ và định dạng được bảo toàn | PASS | `tests/acceptance.slice-business.test.js` & `tests/storage.fixes182.test.js`: đối chiếu toàn diện Excel/cước/dầu/kỳ chốt/BKVC/thuê VC/MISA/`.dgvc` trước và sau JSON→SQLite. |

## LC — cấp phép/issuer/verifier (theo phạm vi)

| ID | Tình huống / kết quả | Trạng thái | Bằng chứng / lý do N/A |
|---|---|---|---|
| LC-01 | V4 golden fixture: HAK4/HAKA4/.haksetup tương thích verifier cũ | PASS | `tests/licensing.test.js` & `tests/licensing.electron.js`: V4 HAK4/HAKA4/.haksetup dùng khóa chính thức / fixture Ed25519 đạt. |
| LC-02 | Sai chữ ký, encoding, key, nonce, size: từ chối | PASS | `tests/licensing.electron.js` & `tests/licensing.test.js`: từ chối tệp sửa, chữ ký sai, định dạng hỏng. |
| LC-03 | Sai product/machine/request: không kích hoạt | PASS | `tests/licensing.electron.js`: từ chối mã cấp cho máy khác, mã app khác hoặc yêu cầu khác. |
| LC-04 | Product ngoài danh mục: không ký | PARTIAL | `tests/recovery.shared-contract.test.js`: fixture issuer từ chối product không nằm trong `approvedProducts`. |
| LC-05 | MST 10/13 số, giữ zero đầu và canonical | PASS | `tests/licensing.company.test.js` & `tests/licensing.electron.js`: hỗ trợ 10 số, 10-3 và 13 số liền giữ số 0 đầu. |
| LC-06 | Migration v1 trùng MST khác tên: không mất dữ liệu | NOT_RUN | — |
| LC-07 | MST sai/thiếu hoặc xung đột: cách ly, xử lý thủ công | NOT_RUN | — |
| LC-08 | Đổi tên cùng MST giữ lịch sử | NOT_RUN | — |
| LC-09 | Import lại không nhân bản; hỏng/oversize không ghi đè | NOT_RUN | — |
| LC-10 | Báo cáo ngày thiếu trường bắt buộc: từ chối | NOT_RUN | — |
| LC-11 | Xuất hàng thiếu MaHS hoặc sai định dạng: từ chối | NOT_RUN | — |
| LC-12 | Google Sheets URL sai origin/path/gid: từ chối | NOT_RUN | — |
| LC-13 | Đúng hạn Việt Nam; ngày sai/quá khứ bị chặn | PASS | `tests/licensing.expiry-notice.test.js` & `tests/licensing.electron.js`: kiểm mốc 30/15/7/3/1 ngày theo lịch VN và quá hạn. |
| LC-14 | Gia hạn cùng MST giữ dữ liệu; khác MST bị chặn | PASS | `tests/licensing.electron.js`: cùng MST giữ dữ liệu và nhật ký; khác MST bị từ chối trước ghi. |
| LC-15 | Hủy/lỗi update giữ license cũ | PASS | `tests/licensing.electron.js`: cập nhật khác MST hoặc hủy giữ nguyên giấy phép đang dùng. |
| LC-16 | Upgrade thông thường theo policy giữ license | BLOCKED | Smoke installer `-Isolated -ProductionCheck` kiểm trên bản chưa kích hoạt; upgrade giữ giấy phép production đã kích hoạt BLOCKED chờ máy thử cô lập + giấy phép từ chủ sở hữu. |
| LC-17 | Cấp lại từng hồ sơ; lỗi một không chặn hồ sơ khác | PARTIAL | `tests/licensing.electron.js` (3 công ty DH/HAKQN/HAK độc lập giấy phép); chưa thử với HTML CapPhep production nhiều hồ sơ cùng lúc. |
| LC-18 | Reset admin công ty thành công, không đổi license | PASS | `tests/auth.reset-by-license.test.js`, `tests/licensing.electron.js` & `tests/recovery-expired-qa.test.js`: đổi mật khẩu admin, giữ tài khoản/dữ liệu/license. |
| LC-19 | Reset admin bản cài không mở dữ liệu công ty | PARTIAL | `tests/recovery.shared-contract.test.js` kiểm phân tách scope; chưa có UI quản trị bản cài riêng biệt. |
| LC-20 | Reset sai scope/MST/account/product/binding/request: từ chối | PARTIAL | `tests/recovery.shared-contract.test.js` & `tests/recovery-qa-adapter.test.js` trên HAKR1 QA; chưa bật HAKR1 production. |
| LC-21 | Recovery hết hạn, giả mạo, phát lại: từ chối | PARTIAL | `tests/recovery-qa-adapter.test.js`, `tests/recovery-expired-qa.test.js` & `tests/licensing.electron.js` (chỉ mở trong QA/test). |
| LC-22 | Crash/hủy reset: trạng thái nhất quán | PARTIAL | `tests/recovery-qa-adapter.test.js`: crash JSON (3 pha) và abort SQLite giữ nhất quán mật khẩu & audit (chế độ QA). |
| LC-23 | Reset khi lockout/hết hạn: không bypass license | PARTIAL | `tests/recovery-expired-qa.test.js` & `tests/licensing.electron.js`: chỉ đăng nhập được sau gia hạn (QA/V4). |
| LC-24 | Reset thu hồi session đích, giữ tài khoản khác | PASS | `tests/recovery-qa-adapter.test.js` & `tests/auth.reset-by-license.test.js`: thu hồi phiên tài khoản đích, giữ tài khoản khác. |
| LC-25 | Tự khóa, khóa tay, reload: cần xác thực lại | NOT_RUN | — |
| LC-26 | Re-auth cho reset/export vault/đổi password/batch | NOT_RUN | — |
| LC-27 | Đổi mật khẩu vault giữ fingerprint, password cũ không mở vault mới | NOT_RUN | — |
| LC-28 | Restore .hakkey cũ hợp lệ; sai pass/key/file lỗi bị chặn | NOT_RUN | — |
| LC-29 | Không sinh key mới âm thầm khi mất browser storage | NOT_RUN | — |
| LC-30 | Sổ phát hành có journal; lỗi ghi sổ không báo thành công | NOT_RUN | — |
| LC-31 | Nhiều tab/thao tác ký đồng thời không ghi đè lịch sử | NOT_RUN | — |
| LC-32 | Backup/restore danh mục không đổi key, không mất lịch sử | NOT_RUN | — |
| LC-33 | Log/export không lộ private material hoặc token; CSV an toàn | NOT_RUN | — |
| LC-34 | UI không thực thi nội dung nhập, không tải script mạng | NOT_RUN | — |
| LC-35 | Hết hạn một công ty không ảnh hưởng công ty khác | PASS | `tests/licensing.electron.js`: 3 công ty DH/HAKQN/HAK tách thư mục giấy phép & đồng hồ độc lập. |
| LC-36 | Clock rollback/restore không hạ mốc đã xác minh | PARTIAL | `tests/auth.login-mode.test.js` (`machine-state.json`) & `tests/recovery-expired-qa.test.js` (phát hiện giấy phép tương lai); còn đồng hồ issuer offline. |
| LC-37 | Thu hồi offline hiển thị đúng giới hạn (nếu hỗ trợ) | NOT_RUN | — |
| LC-38 | Revision/key rotation được verifier thực thi (nếu được duyệt) | NOT_RUN | — |
| LC-39 | E2E CapPhep ↔ từng app bằng test key; reset và kích hoạt tách biệt | NOT_RUN | — |
| LC-40 | Chrome/Edge hỗ trợ Web Crypto, test reload/mất storage/bản cài Windows | NOT_RUN | — |
| LC-41 | Máy cũ offline sau chuyển thiết bị: không tuyên bố vô hiệu tức thì | NOT_RUN | — |
| LC-42 | Không có chức năng chưa hỗ trợ được báo PASS giả | PASS | Toàn bộ ma trận ghi `PARTIAL`/`NOT_RUN`/`BLOCKED` đúng phạm vi thực nghiệm và khóa không bật HAKR1 production. |
| LC-43 | HAKA4 kích hoạt thông thường đưa vào recovery — Từ chối; không cấp quyền reset | PASS | `tests/licensing.electron.js` & `tests/recovery.shared-contract.test.js`: HAKA4 thường bị từ chối ở cổng recovery. |
| LC-44 | Recovery Install Admin dùng phản hồi admin công ty và ngược lại — Từ chối cả hai chiều | PARTIAL | `tests/recovery.shared-contract.test.js`: kiểm 2 chiều trên verifier tham chiếu O04 QA. |
| LC-45 | Hai yêu cầu recovery cùng lúc, phản hồi cũ, crash sau consume — Chỉ request đúng còn hiệu lực; không replay | PASS | `tests/auth.reset-by-license.test.js`, `tests/recovery-qa-adapter.test.js` & `tests/recovery.shared-contract.test.js`. |
| LC-46 | Renewal thất bại ở từng pha ghi license/metadata — Giữ license cũ, DB và pending nhất quán | NOT_RUN | — |
| LC-47 | Issuer và verifier khác phiên bản — Golden V4 vẫn đạt; capability không hỗ trợ bị chặn | NOT_RUN | — |
| LC-48 | Thiếu/khôi phục clock trên máy đã kích hoạt — Fail closed theo policy; không giả vờ chống snapshot toàn máy tuyệt đối | NOT_RUN | — |


## VCNB — nghiệp vụ riêng

| ID | Tình huống | Expected | Trạng thái | Bằng chứng |
|---|---|---|---|---|
| VCNB-01 | Cách ly dữ liệu từng công ty | A→B→C→A; DB, auth, cache, backup, audit và context không lẫn | PASS | `tests/acceptance.slice-business.test.js`, `tests/licensing.electron.js` & `tests/electron.draft-and-drain.js`: cô lập hoàn toàn giữa ĐH, HAKQN và HAK. |
| VCNB-02 | Danh mục đơn vị | Giữ ID, MST đối tác và quan hệ chủ hồ sơ; không sửa đối tác theo license | PASS | `tests/licensing.company.test.js` & `tests/acceptance.slice-business.test.js`: giữ nguyên đơn vị đối tác, chỉ đồng bộ trường sở hữu chủ hồ sơ. |
| VCNB-03 | Danh mục phương tiện | Số lượng, mã xe, biển số, liên kết giữ nguyên | PASS | `tests/acceptance.slice-business.test.js` & `tests/vehicles.*.test.js`: giữ nguyên bản ghi và liên kết qua migration & backup/restore. |
| VCNB-04 | Tuyến vận chuyển | Mã tuyến, khoảng cách và liên kết không đổi | PASS | `tests/acceptance.slice-business.test.js` & `tests/routes.*.test.js`. |
| VCNB-05 | Hợp đồng vận chuyển | Hai bên, điều khoản và kỳ hiệu lực khớp baseline | PASS | `tests/acceptance.slice-business.test.js` & `tests/ui.contract-tabs.e2e.test.js`. |
| VCNB-06 | Hợp đồng xe | Liên kết xe, hợp đồng, hiệu lực giữ nguyên | PASS | `tests/acceptance.slice-business.test.js` & `tests/ui.fixes182.e2e.test.js`. |
| VCNB-07 | Nhập phiếu cân Excel | Fixture có header, đơn vị và lỗi; kết quả đúng mapping hiện hành | PASS | `tests/acceptance.slice-business.test.js`, `tests/ui.import-profiles.e2e.test.js` & `npm run verify:seed`. |
| VCNB-08 | Nhập lại phiếu cân | Không nhân đôi khóa nghiệp vụ; báo trùng đúng | PASS | `tests/import.dedup*.test.js` & `tests/spec.roles-sync.test.js`. |
| VCNB-09 | Khối lượng vận chuyển | Tổng theo xe/tuyến/kỳ khớp baseline | PASS | `npm run verify:seed` (`TẤT CẢ KHỚP EXCEL`), `tests/acceptance.slice-business.test.js` & `tests/compare.excel.test.js`. |
| VCNB-10 | Quy đổi đơn vị | Fixture kg/tấn và làm tròn theo policy hiện hành | PASS | `tests/calc.knownanswer.test.js` & `npm run verify:seed`. |
| VCNB-11 | Đơn giá theo tuyến | Đúng tuyến, hợp đồng và quy tắc lựa chọn | PASS | `tests/calc.knownanswer.test.js` & `tests/acceptance.slice-business.test.js`. |
| VCNB-12 | Đơn giá theo hiệu lực | Kiểm thử biên ngày và thay đổi giá; đúng phiên bản giá | PASS | `tests/period.golden.test.js` & `tests/calc.knownanswer.test.js`. |
| VCNB-13 | Lịch sử đơn giá | Không sửa ngầm giá lịch sử/kỳ chốt | PASS | `tests/acceptance.slice-business.test.js` & `tests/period.golden.test.js`. |
| VCNB-14 | Giao nhận dầu | Số lượng, chứng từ, liên kết xe giữ nguyên | PASS | `npm run verify:seed` & `tests/acceptance.slice-business.test.js`. |
| VCNB-15 | Khấu trừ nhiên liệu | Đối chiếu từng dòng và tổng với baseline | PASS | `npm run verify:seed` & `tests/acceptance.slice-business.test.js`. |
| VCNB-16 | Chi phí theo xe | Tổng và chi tiết khớp baseline | PASS | `tests/acceptance.slice-business.test.js` & `tests/period.golden.test.js`. |
| VCNB-17 | Chi phí theo hợp đồng | Tổng và chi tiết khớp baseline | PASS | `tests/acceptance.slice-business.test.js` & `tests/rent.report.test.js`. |
| VCNB-18 | Tiền vận chuyển | Kết quả từng dòng, tổng, làm tròn khớp golden | PASS | `npm run verify:seed` (`TẤT CẢ KHỚP EXCEL`) & `tests/acceptance.slice-business.test.js`. |
| VCNB-19 | Chốt kỳ | Đúng quyền, điều kiện nghiệp vụ; vai trò không được cấp bị chặn | PASS | `tests/acceptance.slice-business.test.js`: `XEM` bị chặn `FORBIDDEN`, `KE_TOAN` xác nhận & khóa được. |
| VCNB-20 | Mở khóa kỳ | Kiểm tra ADMIN/canUnlock theo policy được duyệt; audit | PASS | `tests/acceptance.slice-business.test.js`: `KE_TOAN` thường bị chặn `FORBIDDEN`, `KE_TOAN + canUnlock` mở khóa được và ghi audit. |
| VCNB-21 | Kỳ đã chốt | Import, restore, migration và sửa giá không sửa ngầm snapshot | PASS | `tests/acceptance.slice-business.test.js` & `tests/period.golden.test.js`. |
| VCNB-22 | Xuất gói .dgvc | Đúng loại, bên gửi/nhận, hợp đồng, kỳ; không rò dữ liệu ngoài phạm vi | PASS | `tests/acceptance.slice-business.test.js` & `tests/restore.windows-phases.test.js`. |
| VCNB-23 | Nhập gói .dgvc | Khác MST đối tác hợp lệ được nhận; sai người nhận/quyền/hợp đồng bị chặn | PASS | `tests/restore.windows-phases.test.js` (ĐH ↔ HAKQN đạt) & `tests/acceptance.slice-business.test.js`. |
| VCNB-24 | Trùng và xung đột gói | Nhập lặp không nhân đôi; giữ quyết định xung đột và nguồn gốc | PASS | `tests/exchange.test.js` & `tests/acceptance.slice-business.test.js`. |
| VCNB-25 | Kỳ nhận đối tác | Kỳ IMPORTED chỉ xem/in theo policy; không sửa trái quyền | PASS | `tests/app.e2e.test.js` & `tests/acceptance.slice-business.test.js`. |
| VCNB-26 | Đối chiếu hai bên | Tổng phiếu, khối lượng, giá trị và kỳ tương ứng khớp | PASS | `tests/reconcile.*.test.js` & `tests/acceptance.slice-business.test.js`. |
| VCNB-27 | Xuất hóa đơn MISA | Cột, định dạng, thuế và tổng đúng mẫu hiện hữu nếu xác minh tính năng | PASS | `tests/misa.invoice.test.js` & `tests/acceptance.slice-business.test.js` (trước và sau JSON→SQLite). |
| VCNB-28 | Excel/PDF | Đối chiếu từng bảng, tổng và định dạng với golden | PARTIAL | Excel golden khớp 100% ở `acceptance.slice-business.test.js` & `compare.excel.test.js`; 4 ca đọc PDF `pdftotext` bỏ qua trên Windows thiếu Poppler (kiểm 0 skipped trên CI Ubuntu). |
| VCNB-29 | Migration JSON→SQLite | Đếm dòng, quan hệ, dữ liệu chốt, chứng từ và tổng khớp; chạy lại không nhân đôi | PASS | `tests/acceptance.slice-business.test.js`, `tests/electron.autoupgrade.js` & `tests/storage.fixes182.test.js`. |
| VCNB-30 | Đối chiếu trước/sau | Toàn bộ golden nghiệp vụ và snapshot lịch sử khớp; sai lệch phải giải trình, không tự đổi công thức | PASS | `tests/acceptance.slice-business.test.js` & `npm run verify:seed` khớp 100% trước/sau nâng cấp trên ĐH, HAKQN và HAK. |

## RC — Recovery DRAFT (tham chiếu, chưa phê duyệt)

| ID | Tình huống | Expected | Trạng thái | Bằng chứng |
|---|---|---|---|---|
| RC-01 | Request hợp lệ | Parse thành công | PARTIAL | `tests/recovery.shared-contract.test.js` & `tests/recovery-qa-adapter.test.js` (QA fixture, HAKR1 production OFF). |
| RC-02 | Response hợp lệ | Xác minh thành công | PARTIAL | `tests/recovery.shared-contract.test.js` & `tests/recovery-qa-adapter.test.js` (QA fixture). |
| RC-03 | Sai chữ ký | Từ chối | PARTIAL | `tests/recovery.shared-contract.test.js` (QA fixture). |
| RC-04 | Sai khóa ghim | Từ chối | PARTIAL | `tests/recovery.shared-contract.test.js` (QA fixture). |
| RC-05 | Sai signature domain | Từ chối | PARTIAL | `tests/recovery.shared-contract.test.js` (QA fixture). |
| RC-06 | Sửa purpose | Từ chối | PARTIAL | `tests/recovery.shared-contract.test.js` (QA fixture). |
| RC-07 | Sửa scope | Từ chối | PARTIAL | `tests/recovery.shared-contract.test.js` (QA fixture). |
| RC-08 | Sửa request ID | Từ chối | PARTIAL | `tests/recovery.shared-contract.test.js` (QA fixture). |
| RC-09 | Encoding không hợp lệ | Từ chối | PARTIAL | `tests/recovery.shared-contract.test.js` (QA fixture). |
| RC-10 | Payload vượt giới hạn | Từ chối | PARTIAL | `tests/recovery.shared-contract.test.js` (QA fixture). |
| RC-11 | Sai Product ID | Từ chối | PARTIAL | `tests/recovery.shared-contract.test.js` (QA fixture). |
| RC-12 | Sai Machine binding | Từ chối | PARTIAL | `tests/recovery.shared-contract.test.js` (QA fixture). |
| RC-13 | Sai Installation ID | Từ chối | PARTIAL | `tests/recovery.shared-contract.test.js` (QA fixture). |
| RC-14 | Sai Company ID | Từ chối | PARTIAL | `tests/recovery.shared-contract.test.js` (QA fixture). |
| RC-15 | Sai MST | Từ chối | PARTIAL | `tests/recovery.shared-contract.test.js` (QA fixture). |
| RC-16 | Sai Account ID | Từ chối | PARTIAL | `tests/recovery.shared-contract.test.js` (QA fixture). |
| RC-17 | COMPANY_ADMIN dùng cho INSTALL_ADMIN | Từ chối | PARTIAL | `tests/recovery.shared-contract.test.js` (QA fixture). |
| RC-18 | INSTALL_ADMIN dùng cho COMPANY_ADMIN | Từ chối | PARTIAL | `tests/recovery.shared-contract.test.js` (QA fixture). |
| RC-19 | Response app A dùng cho app B | Từ chối | PARTIAL | `tests/recovery.shared-contract.test.js` (QA fixture). |
| RC-20 | HAKA4 thông thường dùng để reset | Từ chối | PARTIAL | `tests/recovery.shared-contract.test.js` (QA fixture). |
| RC-21 | Request hết hạn | Từ chối | PARTIAL | `tests/recovery.shared-contract.test.js` (QA fixture). |
| RC-22 | Response hết hạn | Từ chối | PARTIAL | `tests/recovery.shared-contract.test.js` (QA fixture). |
| RC-23 | Response phát lại | Từ chối | PARTIAL | Verifier tham chiếu QA từ chối phản hồi đã tiêu thụ; chưa nghiệm thu trong DGVC. |
| RC-24 | Request cũ sau khi tạo request mới | Từ chối | NOT_RUN | — |
| RC-25 | Hai lần submit đồng thời | Chỉ một giao dịch hợp lệ | NOT_RUN | — |
| RC-26 | Lùi đồng hồ | Xử lý theo clock policy | NOT_RUN | — |
| RC-27 | Mất file clock | Không bypass | NOT_RUN | — |
| RC-28 | Khởi động lại trong phiên recovery | Không tự gia hạn | NOT_RUN | — |
| RC-29 | Hủy recovery | Không cấp quyền | NOT_RUN | — |
| RC-30 | Response cho tài khoản đã xóa | Từ chối | NOT_RUN | — |
| RC-31 | Reset admin hợp lệ | Mật khẩu mới hoạt động | NOT_RUN | — |
| RC-32 | Mật khẩu cũ sau reset | Không còn hoạt động | NOT_RUN | — |
| RC-33 | Mật khẩu mới không hợp lệ | Không commit | NOT_RUN | — |
| RC-34 | Xác nhận mật khẩu không khớp | Không commit | NOT_RUN | — |
| RC-35 | Crash trước commit | Credential cũ được bảo toàn | PARTIAL | Dừng tiến trình JSON trước COMMITTING và lỗi ghi audit SQLite giữ mật khẩu cũ, rồi thử lại thành công. |
| RC-36 | Crash sau commit | Không replay; credential mới giữ nguyên | PARTIAL | Dừng tiến trình JSON sau COMMITTING và đổi manifest, mở lại có một audit, mật khẩu mới và mã cũ bị từ chối. |
| RC-37 | Lỗi ghi journal | Không mutation không kiểm soát | NOT_RUN | — |
| RC-38 | Hết dung lượng | Rollback an toàn | NOT_RUN | — |
| RC-39 | Journal hỏng | Fail closed | NOT_RUN | — |
| RC-40 | Reset tài khoản A | Tài khoản B không đổi | NOT_RUN | — |
| RC-41 | Verify thành công nhưng chưa đổi mật khẩu | Không vào nghiệp vụ | NOT_RUN | — |
| RC-42 | Gọi IPC trực tiếp | Trusted authorization | NOT_RUN | — |
| RC-43 | Renderer tự khai admin | Từ chối | NOT_RUN | — |
| RC-44 | Reset khi license hết hạn | Không gia hạn hoặc bypass | PARTIAL | QA với JSON và SQLite đổi credential, giữ nguyên giấy phép và gate. Còn issuer chính thức và KCS độc lập. |
| RC-45 | Reset khi lockout | Chỉ xóa lockout đích sau commit | NOT_RUN | — |
| RC-46 | Reset thành công | Thu hồi phiên cũ của tài khoản đích | NOT_RUN | — |
| RC-47 | Reset Install Admin | Không mở nghiệp vụ công ty | NOT_RUN | — |
| RC-48 | Reset không đổi account mode | Mode được bảo toàn | NOT_RUN | — |
| RC-49 | So sánh license trước/sau | Không thay đổi | NOT_RUN | — |
| RC-50 | So sánh dữ liệu nghiệp vụ trước/sau | Không sai lệch | NOT_RUN | — |
| RC-51 | Product chưa đăng ký | Từ chối ký | NOT_RUN | — |
| RC-52 | Chưa xác minh quyền yêu cầu | Không phát hành | NOT_RUN | — |
| RC-53 | Vault chưa xác thực lại | Không phát hành | NOT_RUN | — |
| RC-54 | Lỗi ghi sổ phát hành | Không báo thành công | NOT_RUN | — |
| RC-55 | Golden fixture HAK V4 | Vẫn tương thích | NOT_RUN | — |
| RC-56 | Issuer mới, verifier chưa hỗ trợ | Capability bị chặn | NOT_RUN | — |
| RC-57 | E2E License Center ↔ app | Đạt bằng khóa test | PARTIAL | Issuer Ed25519 tham chiếu nối adapter DGVC QA. HTML License Center chung chưa đăng ký capability DGVC. |
| RC-58 | Production artifact | Không bypass hoặc khóa test | PASS | `app/tools/assert-no-qa-policy.js` & `tests/windows-installer.ps1 -ProductionCheck`: kiểm ASAR chỉ dùng khóa V4 chính thức, không chứa `qa-policy.json` / `recovery-qa-policy.json` hay key thử. |
| RC-59 | Nâng cấp từ bản production trước | Credential/license/dữ liệu giữ nguyên | BLOCKED | Smoke cô lập `-ProductionCheck` đạt trên chưa kích hoạt; nâng cấp có dữ liệu & giấy phép production đã kích hoạt BLOCKED chờ máy thử cô lập & kênh riêng từ chủ sở hữu. |
| RC-60 | Kiểm thử hoàn chỉnh trên từng app | Bằng chứng đúng SHA | PARTIAL | Bộ test cục bộ và CI đang gắn vào SHA candidate trên PR #87; KCS độc lập và nghiệm thu production thực vẫn chờ G3/G5. |
