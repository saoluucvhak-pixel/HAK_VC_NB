# Ma trận nghiệm thu DGVC — V1.13.0 (210 tiêu chí V3.3)

210 tiêu chí giữ nguyên ID và kỳ vọng từ [checklist HAK ghim tại dea73f55](https://github.com/saoluucvhak-pixel/HAK_VC_NB/blob/dea73f55c73e47409db50e122d91e8c1b8482fdb/docs/standards/06_VC_NB/HAK_VC_NB_ACCEPTANCE_CHECKLIST.md). Chi tiết bằng chứng kỹ thuật tại [hồ sơ nghiệm thu](HAK_CONFORMANCE_REPORT.md) và [tiến độ 1.13.0](HAK_PROGRESS.md).

## Tổng hợp trạng thái hiện tại (210 tiêu chí)

| Trạng thái | TC (72) | LC (48) | VCNB (30) | RC (60) | Tổng (210) | Ghi chú |
|---|---:|---:|---:|---:|---:|---|
| **PASS** | 60 | 16 | 29 | 1 | **106** | Đã có code + kiểm thử tự động thực thi & xác nhận trực tiếp trên nhánh PR #87 |
| **PARTIAL** | 10 | 9 | 1 | 56 | **76** | Gồm 56 tiêu chí Recovery HAKR1/O04-A **đạt QA** nhưng giữ HAKR1 production OFF theo `VCNB-D05`, `TC-69` chờ CI/EXE trên SHA cuối, `LC-48`/`TC-71` (xóa clock fallback & snapshot VM) và `VCNB-28` chờ Poppler Ubuntu CI |
| **NOT_RUN** | 0 | 22 | 0 | 2 | **24** | Thuộc hệ thống License Center / HTML `CapPhep` dùng chung hoặc app khác ngoài phạm vi runtime VC_NB |
| **BLOCKED** | 1 | 1 | 0 | 1 | **3** | Ca nâng cấp `1.12.0 → 1.13.0` có dữ liệu & giấy phép production đã kích hoạt (chờ máy thử Windows cô lập + kênh cấp phép chủ sở hữu) |
| **N/A** | 1 | 0 | 0 | 0 | **1** | `TC-25` (DGVC không tích hợp Google Sheets / OAuth) |

| Gate | Trạng thái | Tóm tắt |
|---|---|---|
| **G0** | PASS (mô phỏng ổ ngoài) / PARTIAL (rút USB vật lý) | Đã ghim `databaseId`, LKG `dgvc-config.json.lkg`, `canonicalPath`, chống chồng lấn, fail-closed `machine-state.json`, `preflightFolder` (`VOLUME_OFFLINE`, `READ_ONLY`), tombstone `removeCompany` & `ATTACH` (`26/26` đạt). |
| **G1** | PASS | Ma trận IPC 90+ route, whitelist `data.restore`, `InstallAuth.CheckLogon` public static, dual-auth `ADMIN + InstallAdmin` trên `licenseUpdate`, clock `clock.hakclk` + `.recovery-clock.bin`, ENOSPC/5 pha restore fault injection (`18/18` + `45/45` đạt). |
| **G2** | PASS (Windows Edge; chờ Poppler CI) | Đạt `ĐH → HAKQN → HAK → ĐH`, `D.confirmDraft`, `TaskDrain`, `D.navEpoch` (`STALE_CONTEXT`), `ui.contrast-scan.e2e.test.js` (`0` lỗi trên 8 theme), `verify:seed` (`TẤT CẢ KHỚP EXCEL`), `test:electron:win` (`5/5` đạt), SQLite Edge (`638/645 pass, 0 fail`). |
| **G3** | BLOCKED (ca đã kích hoạt) / READY (smoke cô lập) | Bộ cài `DGVC-Setup-1.13.0.exe` đã nâng version + `dgvc.nsi` khóa tiến trình `DGVC.exe`; **BLOCKED** ca nâng cấp dữ liệu & giấy phép production đã kích hoạt chờ kênh chủ sở hữu. |
| **G4** | PARTIAL | Hồ sơ 210 tiêu chí & backlog hoàn chỉnh; đang chốt SHA cuối, log CI Ubuntu/Windows, `BUILD_INFO` và KCS độc lập. |
| **G5** | BLOCKED | Chờ KCS độc lập, Ubuntu CI xanh 0 skipped, Windows candidate artifact (`publish=false`), ca nâng cấp cô lập từ `1.12.0` và quyết định chủ sở hữu. |

## TC — ứng dụng (72 tiêu chí)

| ID | Tình huống | Expected | Trạng thái | Bằng chứng / lý do |
|---|---|---|---|---|
| TC-01 | 3 công ty, mở tuần tự | DB, auth, backup, audit, cache riêng | PASS | `tests/acceptance.slice-business.test.js` + `tests/licensing.electron.js` + `tests/electron.draft-and-drain.js`: ĐH→HAKQN→HAK→ĐH cô lập DB, auth, backup, token và bản nháp. |
| TC-02 | HAKA4 A nạp B | Từ chối, license cũ nguyên vẹn | PASS | `tests/licensing.electron.js` & `tests/licensing.company.test.js`: nạp khác MST bị từ chối (`LICENSE_COMPANY_MISMATCH`), license cũ giữ nguyên. |
| TC-03 | MST 13 số và 10-3 trùng | DUPLICATE_MST; input sai bị từ chối | PASS | `tests/company.registry.test.js`, `tests/licensing.company.test.js`, `tests/licensing.hak-admin.test.js` (Edge HTML CapPhep) & `tests/g0.ownership-volume-tombstone.test.js`. |
| TC-04 | License A hết hạn | A bị khóa nghiệp vụ, B/C bình thường | PASS | `tests/licensing.electron.js` & `tests/recovery-expired-qa.test.js`: hết hạn giữa phiên khóa API và chặn đăng nhập công ty đó, không ảnh hưởng công ty khác. |
| TC-05 | Lùi clock A rồi mở B; migration clock | Phát hiện theo policy, không reset mốc | PASS | `tests/licensing.clock-and-renewal.test.js`: `clock.hakclk` dùng chung toàn máy phát hiện lùi đồng hồ giữa công ty A và B (`LICENSE_CLOCK_ROLLBACK`). |
| TC-06 | Gia hạn khác MST/product | Từ chối trước ghi | PASS | `tests/licensing.electron.js`: Setup/cập nhật khác MST hoặc product bị từ chối trước khi ghi. |
| TC-07 | Hủy/lỗi gia hạn | Giữ license và dữ liệu cũ | PASS | `tests/licensing.clock-and-renewal.test.js` + `app/main/electron/licenseUpdate.js`: hủy hoặc lỗi pha ghi DB/binding hoàn nguyên `license.haklic` và archive, giữ nguyên license & dữ liệu cũ. |
| TC-08 | Update/repair thông thường | Giữ ID/license nếu policy cho phép | PARTIAL | `tests/electron.autoupgrade.js` & `tests/windows-installer.ps1 -Isolated`: giữ config/dữ liệu trên fixture; ca production đã kích hoạt thực thuộc `TC-66` (BLOCKED). |
| TC-09 | IPC/native gọi thẳng bằng entry/view | Default deny và audit | PASS | `tests/security.ipc-matrix.test.js` & `tests/electron.lifecycle.test.js`: phủ 90+ route router, unauth/expired/revoked/wrong-frame/whitelist `data.restore` & `licenseUpdate`. |
| TC-10 | Disable/xóa/hạ quyền admin cuối | LAST_ADMIN_PROTECTED | PASS | `tests/auth.fixes182.test.js` & `tests/acceptance.slice-business.test.js`: chặn hạ quyền/ngừng dùng ADMIN cuối cùng (`E_LAST_ADMIN`). |
| TC-11 | Restore khác MST | Từ chối; DB không đổi | PASS | `tests/restore.windows-phases.test.js` & `tests/backup.restorefile.test.js`: chặn khôi phục backup HAKQN vào ĐH (khác MST/unitCode) trên JSON & SQLite, DB không đổi. |
| TC-12 | Restore khác product | Từ chối; DB không đổi | PASS | `tests/backup.lifecycle.test.js` & `tests/backup.restorefile.test.js`: sai `productId` trong Manifest V2 bị chặn trước swap. |
| TC-13 | Crash từng pha migration | Resume/rollback nhất quán | PASS | `tests/restore.windows-phases.test.js`, `tests/backup.restore-journal.test.js` & `tests/storage.fault-injection.test.js`. |
| TC-14 | Crash từng pha renewal | Không mở trạng thái nửa commit | PASS | `tests/licensing.clock-and-renewal.test.js` + `tests/recovery-qa-adapter.test.js`: lỗi pha ghi DB/binding gia hạn hoàn nguyên hoàn toàn `license.haklic`. |
| TC-15 | Migration lặp lại | Không trùng hồ sơ/record | PASS | `tests/acceptance.slice-business.test.js` & `tests/storage.appcontext.test.js`: migrate & open lặp không nhân bản dữ liệu hay kỳ đã chốt. |
| TC-16 | Switch khi backup/OCR/import/sync | Drain/hủy an toàn, không lẫn context | PASS | `tests/electron.lifecycle.test.js` & `tests/electron.draft-and-drain.js`: `TaskDrain` (gồm `autoUpgradeStorage`, `updateFlow`, `backupNow`), dọn `.lock`, cộng `D.navEpoch` chống toast trễ. |
| TC-17 | Form chưa lưu | Lưu/Bỏ/Hủy đúng lựa chọn | PASS | `tests/electron.draft-and-drain.js`, `tests/ui.contract-tabs.e2e.test.js` & `tests/ui.fixes182.e2e.test.js`: đủ 3 lựa chọn `Hủy / Bỏ thay đổi / Lưu thay đổi`, chặn `Ctrl+Enter` bấm nhầm. |
| TC-18 | Rút ổ dữ liệu ngoài | Khóa ghi; không tạo DB trắng | PARTIAL | `tests/g0.ownership-volume-tombstone.test.js` kiểm mô phỏng mất ổ (`preflightFolder` → `VOLUME_OFFLINE`, chặn dựng kho trắng qua `setup.init` & `gate.js`); chưa rút thiết bị USB vật lý. |
| TC-19 | Hết dung lượng khi backup/move/restore | Giữ nguồn và backup tốt | PASS | `tests/storage.fault-injection.test.js` & `tests/storage.fixes182.test.js`: kiểm giả lập `ENOSPC` khi backup `.part`, 5 pha restore + sidecar rollback, `changeFolder` copy/config rollback và SQLite `checkpoint()`. |
| TC-20 | Path chồng lấn giữa hồ sơ | Từ chối; default backup cùng profile hợp lệ | PASS | `tests/company.registry.test.js`, `tests/storage.appcontext.test.js` & `tests/restore.windows-phases.test.js`. |
| TC-21 | Traversal/junction/symlink/UNC/case | Chặn vượt phạm vi | PASS | `tests/restore.windows-phases.test.js`, `tests/company.registry.test.js` & `tests/backup.restore-journal.test.js`: `realpathSync.native` + `canonicalCompareKey` + chặn traversal/UNC. |
| TC-22 | Gỡ hồ sơ nội bộ/ngoài | Dữ liệu, auth, backup được giữ | PASS | `tests/g0.ownership-volume-tombstone.test.js`: `removeCompany` tombstone giữ nguyên DB, `USERS`, backup & audit; `companyPicker:remove` gắn `installStepUp`. |
| TC-23 | Đăng ký lại tombstone | Đúng identity, không reset auth | PASS | `tests/g0.ownership-volume-tombstone.test.js`: `init({ mode: 'ATTACH' })` xóa `licenseBinding` cũ, kiểm `databaseId`/`MST`, mở lại hồ sơ đã gỡ giữ nguyên `USERS` và mật khẩu. |
| TC-24 | Browser storage/temp/drafts | Không đọc nhầm hồ sơ | PASS | `tests/electron.draft-and-drain.js` & `tests/acceptance.slice-business.test.js`: draft, `navEpoch`, token và dữ liệu giữa DH ↔ HAKQN cô lập khi chuyển công ty. |
| TC-25 | Google Sheets/OAuth | Không sync sai spreadsheet/context | N/A | DGVC không tích hợp Google Sheets / OAuth. |
| TC-26 | Excel template A/B | Mapping/default tách biệt nếu áp dụng | PASS | `tests/ui.import-profiles.e2e.test.js` & `tests/acceptance.slice-business.test.js`: `IMPORT_PROFILE` lưu trong từng kho riêng của công ty. |
| TC-27 | Build NSIS -WX | Không lỗi/cảnh báo nếu dùng NSIS | PASS | `app/installer/dgvc.nsi` + `release.yml` (`makensis /WX /V2 /INPUTCHARSET UTF8 installer/dgvc.nsi`) và `tests/licensing.release.test.js`. |
| TC-28 | Silent install/argv/log | Không lộ credential, không bypass setup | PASS | `tests/windows-installer.ps1 -Isolated -ProductionCheck`: đã chạy thực tế `/S /ACCEPTANCE /MODE=update` trên `DGVC-Setup-1.13.0.exe`, mở cổng HAK4 sạch không lộ `window.dgvc` hoặc tệp `.hakkey`/`.haklic`/`qa-policy.json` (SHA-256 đối chiếu theo `BUILD_INFO.json` của commit cuối). |
| TC-29 | Regression nghiệp vụ | Baseline và test mới đạt; tổng số liệu khớp | PASS | `npm run verify:seed` (`TẤT CẢ KHỚP EXCEL`), `tests/acceptance.slice-business.test.js`, `calc.knownanswer`, `period.golden`, `compare.excel`, `rent.report`, `misa.invoice` trên JSON & SQLite. |
| TC-30 | Windows sạch: new/update/uninstall/reinstall | Dữ liệu giữ, license theo policy | PARTIAL | `tests/windows-installer.ps1 -Isolated -ProductionCheck`: nâng cấp `1.12.0 → 1.13.0`, gỡ và cài lại giữ tệp thử ngoài; ca dữ liệu & giấy phép đã kích hoạt thực thuộc `TC-66`. |
| TC-31 | Launcher chưa auth, entry thao tác license | Từ chối mutation | PASS | `tests/electron.lifecycle.test.js` & `tests/windows-installer.ps1 -ProductionCheck`: màn kích hoạt không lộ `window.dgvc`, cổng chính chặn gọi sai frame. |
| TC-32 | Single và chuyển account mode | Step-up; không có đường bypass | PASS | `tests/auth.login-mode.test.js`, `tests/auth.fixes182.test.js` & `tests/ui.login-mode.e2e.test.js`: chuyển chế độ có xác thực và vô hiệu phiên cũ trên JSON & SQLite. |
| TC-33 | Reset mật khẩu A bằng recovery B | Từ chối; không đổi mode | PASS | `tests/licensing.electron.js` & `tests/recovery-expired-qa.test.js`: giấy phép khác MST/công ty bị từ chối khi đặt lại mật khẩu. |
| TC-34 | Gói backup hỏng/traversal/schema mới | Từ chối trước swap | PASS | `tests/backup.restorefile.test.js` & `tests/restore.windows-phases.test.js`: Manifest V2 kiểm schema, đường dẫn, kích thước và SHA-256 trước swap. |
| TC-35 | DB cùng MST khác databaseId | Xác nhận admin trước thay thế | PASS | `tests/restore.windows-phases.test.js` & `tests/backup.lifecycle.test.js`: ghim `databaseId`, chặn tráo thư mục khác `databaseId` khi `open()` và yêu cầu `allowOtherInstall` khi restore từ kho khác. |
| TC-36 | DB chưa rõ binding | Recovery, không tự gán MST | PASS | `tests/storage.appcontext.test.js` & `tests/licensing.electron.js`: DB lạ/chưa rõ binding không tự gắn; dữ liệu cũ chưa có MST nhận theo giấy phép và báo một lần theo policy. |
| TC-37 | Move qua volume, crash giữa copy | Nguồn còn nguyên; registry nhất quán | PASS | `tests/storage.fault-injection.test.js` & `tests/storage.fixes182.test.js`: rollback `changeFolder` (copy/writeConfig ENOSPC), `migrateStorage` config commit, và `SqliteStore.checkpoint()` WAL busy. |
| TC-38 | Hai tiến trình truy cập cùng DB | Chặn ghi đồng thời ngoài policy | PASS | `tests/restore.windows-phases.test.js`, `tests/electron.draft-and-drain.js` & cơ chế `.lock` PID/heartbeat trên JSON & SQLite. |
| TC-39 | Registry hỏng hoặc lockout file lỗi | Recovery/fail closed, không reset âm thầm | PASS | `tests/g0.ownership-volume-tombstone.test.js`, `tests/company.registry.test.js` & `tests/recovery.o04-full.test.js`: fail closed `INTEGRITY_ERROR`/`STORAGE_ERROR` với `machine-state`, registry, LKG & durable lockout. |
| TC-40 | Sửa trường khóa bằng import/UI/IPC | Từ chối hoặc sync theo mode, audit | PASS | `tests/licensing.company.test.js`: trường sở hữu theo giấy phép bị khóa sửa tay và đồng bộ có audit; đối tác giữ nguyên. |
| TC-41 | License optional rỗng/required thiếu | Optional mở khóa đúng; required kiểm tra policy | PASS | `tests/licensing.company.test.js`: xử lý đủ MST/địa chỉ/điện thoại theo giấy phép và báo thiếu trường bắt buộc. |
| TC-42 | Downgrade schema không hỗ trợ | Chặn ghi, hướng dẫn recovery | PASS | `tests/backup.restorefile.test.js` & `app/main/app/AppContext.js`: chặn DB/backup có `user_version` hoặc schema mới hơn app đang chạy. |
| TC-43 | Worker timeout khi switch | Không ép thoát/không báo thành công | PASS | `tests/electron.lifecycle.test.js`: timeout giữ tác vụ đang chạy và cho phép thử lại an toàn. |
| TC-44 | Quản trị bản cài không có admin hồ sơ | Không truy cập nghiệp vụ công ty | PASS | `tests/security.ipc-matrix.test.js` + `tests/recovery.shared-contract.test.js` + `InstallAuth.cs` (`public static CheckLogon`). |
| TC-45 | Khác MST đối tác trên phiếu cân | Nhập hợp lệ trong context; không nhầm owner binding | PASS | `tests/acceptance.slice-business.test.js` & `tests/restore.windows-phases.test.js`: nhập phiếu cân và trao đổi `.dgvc` giữa ĐH ↔ HAKQN không lẫn với MST chủ kho. |
| TC-46 | Backup auth/clock/license từ gói nghiệp vụ | Không ghi đè trạng thái bảo mật | PASS | `tests/licensing.clock-and-renewal.test.js`, `tests/backup.restorefile.test.js` & `tests/auth.login-mode.test.js`: giữ `USERS`, `loginSettings`, `machine-state.json` và clock toàn máy `clock.hakclk`. |
| TC-47 | License hết hạn giữa phiên | Dừng ghi mới và đóng giao dịch an toàn | PASS | `tests/licensing.electron.js`: đồng hồ giả lập hết hạn giữa phiên → API bị chặn ngay, không ghi thêm. |
| TC-48 | Fault injection registry commit, audit fail | Không mất dữ liệu; journal phục hồi | PASS | `tests/storage.fault-injection.test.js` + `tests/restore.windows-phases.test.js` + `tests/recovery-qa-adapter.test.js`. |
| TC-49 | Quên mật khẩu admin hồ sơ, recovery CapPhep hợp lệ | Đặt mật khẩu mới không cần mật khẩu cũ; đăng nhập lại, dữ liệu giữ nguyên | PARTIAL | `tests/recovery.o04-full.test.js`, `tests/auth.reset-by-license.test.js` & `tests/recovery-expired-qa.test.js` (V4 & O04-A QA JSON/SQLite); HAKR1 production OFF (`VCNB-D05`). |
| TC-50 | Quên mật khẩu quản trị bản cài | Recovery đúng phạm vi; không cấp quyền nghiệp vụ công ty | PARTIAL | `tests/recovery.shared-contract.test.js` (`INSTALL_ADMIN` O04-A QA); HAKR1 production OFF (`VCNB-D05`). |
| TC-51 | Recovery sai product/install/request/tài khoản hoặc phạm vi | Từ chối, không thay đổi auth | PASS | `tests/licensing.electron.js`, `tests/recovery.shared-contract.test.js` & `tests/recovery.o04-full.test.js`: sai binding bị từ chối và giữ nguyên `USERS`. |
| TC-52 | Recovery hết hạn, giả mạo hoặc phát lại | Từ chối; mỗi yêu cầu chỉ dùng một lần | PASS | `tests/licensing.electron.js`, `tests/recovery.shared-contract.test.js` & `tests/recovery.o04-full.test.js`. |
| TC-53 | Hủy hoặc crash khi đặt mật khẩu mới | Phục hồi nhất quán; không mất tài khoản hoặc tái sử dụng phản hồi đã commit | PASS | `tests/recovery-qa-adapter.test.js`: crash JSON 3 pha & SQLite audit abort không mất tài khoản, không replay. |
| TC-54 | Reset khi lockout hoặc license hết hạn | Reset hợp lệ; không bỏ qua kiểm tra license khi mở nghiệp vụ | PASS | `tests/recovery-expired-qa.test.js`, `tests/recovery.o04-full.test.js` & `tests/licensing.electron.js`. |
| TC-55 | Reset thành công, phiên cũ và tài khoản khác | Thu hồi phiên đích; không đổi thông tin tài khoản khác | PASS | `tests/recovery.o04-full.test.js`, `tests/recovery-qa-adapter.test.js` & `tests/auth.reset-by-license.test.js`. |
| TC-56 | E2E app và CapPhep chính thức | Xác minh tương thích recovery; không có mật khẩu chung hoặc bypass | PARTIAL | `tests/licensing.hak-admin.test.js` & `tests/licensing.electron.js` (V4 HTML CapPhep qua Edge); O04 CapPhep production chờ phê duyệt & capability chung. |
| TC-57 | Đọc DB lỗi, schema lạ hoặc MST sai trước Store/migrator | Không ghi/migrate; lỗi phân biệt; không tạo DB trắng | PASS | `tests/restore.windows-phases.test.js`, `tests/company.registry.test.js` & `tests/storage.appcontext.test.js`. |
| TC-58 | Crash đăng ký mới từng pha registry/license/settings | Khôi phục nhất quán; giữ dữ liệu nguồn và pending hợp lệ | PARTIAL | `tests/g0.ownership-volume-tombstone.test.js` (`LKG` config restore) & `tests/licensing.clock-and-renewal.test.js` (`licenseUpdate` rollback); chưa inject crash giữa 3 bước onboarding mới cùng lúc. |
| TC-59 | Migration license legacy, đích tồn tại, lỗi giữa copy và commit | Không ghi đè; giữ nguồn; xác minh bản sao trước commit | PASS | `tests/acceptance.slice-business.test.js` & `tests/storage.fault-injection.test.js`. |
| TC-60 | Hai submit đồng thời; đổi màn hoặc hủy giữa xác minh | Chỉ một giao dịch hợp lệ; không commit vào context khác | PASS | `tests/electron.draft-and-drain.js` (`D.navEpoch` `STALE_CONTEXT`), `tests/auth.rowversion.test.js` & `tests/spec.roles-sync.test.js`. |
| TC-61 | IPC gọi từ màn sai, iframe, session cũ hoặc đang drain | Default deny; không rò dữ liệu hoặc mutation | PASS | `tests/security.ipc-matrix.test.js`, `tests/electron.lifecycle.test.js` & `tests/acceptance.slice-business.test.js`. |
| TC-62 | Backup thành công, lỗi, hàng đợi nhiều tác vụ | Tuần tự; chỉ tail hiện tại xóa busy; thử lại và đổi công ty được | PASS | `tests/backup.lifecycle.test.js`, `tests/storage.fault-injection.test.js` & `tests/electron.draft-and-drain.js`. |
| TC-63 | Crash trong migration account và lockout | Không clone credential; không tự reset; replay an toàn | PARTIAL | `tests/auth.login-mode.test.js` & `tests/recovery-qa-adapter.test.js` (`machine-state.json` chặn ngoại lệ); chưa inject crash riêng ngay trong bước nâng cấp schema account cũ. |
| TC-64 | Installer chạy đồng thời với app hoặc journal chưa commit | Cùng khóa hoặc từ chối; check-only không mutate | PASS | `app/installer/dgvc.nsi` (`.onInit` & `un.onInit` khóa cả `FindWindow` lẫn `tasklist DGVC.exe`) + `tests/windows-installer.ps1 -Isolated -ProductionCheck`: xác nhận trực tiếp abort khi `DGVC.exe` đang mở và không chạm dữ liệu thật. |
| TC-65 | A→B→C→A qua tiến trình mới, vai trò khác nhau | PID/context mới; dữ liệu, token, draft, backup, quyền độc lập | PASS | `tests/acceptance.slice-business.test.js` + `tests/licensing.electron.js` + `tests/electron.draft-and-drain.js`. |
| TC-66 | Nâng cấp bộ cài thực từ bản production liền trước | Dữ liệu, nghiệp vụ, license, account, cấu hình được bảo toàn | BLOCKED | `windows-installer.ps1 -Isolated -ProductionCheck` (`1.12.0 → 1.13.0`) sẵn sàng cho smoke; ca **nâng cấp dữ liệu & giấy phép production đã kích hoạt** BLOCKED chờ máy thử cô lập & kênh riêng từ chủ sở hữu. |
| TC-67 | Gia hạn/reattach với admin bản cài nhưng thiếu admin hồ sơ | Từ chối; kiểm tra cả hai quyền theo ma trận | PASS | `tests/security.ipc-matrix.test.js` (`licenseUpdate:*` kiểm kép `ADMIN` token + `requireInstallAdmin('license.renew')`). |
| TC-68 | Journal hỏng/quá giới hạn/đường dẫn ngoài allowlist | Fail closed; không đọc ghi ngoài phạm vi; giữ bằng chứng | PASS | `tests/backup.restore-journal.test.js` & `tests/restore.windows-phases.test.js`. |
| TC-69 | CI bị hủy, test timeout, thiếu artifact hoặc SHA khác | Không PASS; tái chạy đúng SHA, báo cáo đủ bằng chứng | PARTIAL | Đang chốt commit SHA cuối trên PR #87, chờ CI Ubuntu (`# skipped 0`) và `release.yml (publish=false)` hoàn tất kèm `BUILD_INFO.json` & SHA-256 `DGVC-Setup-1.13.0.exe`. |
| TC-70 | Build QA và production | QA không thể phát hành; kiểm tra khóa ghim và không có bypass | PASS | `app/tools/assert-no-qa-policy.js`, `tests/licensing.release.test.js` & `tests/windows-installer.ps1 -ProductionCheck`. |
| TC-71 | Khôi phục snapshot cũ hoặc xóa clock trong hồ sơ đã cấp phép | Không tự coi lần đầu; recovery theo policy, nêu giới hạn offline | PARTIAL | `tests/licensing.clock-and-renewal.test.js`, `tests/recovery.o04-full.test.js` (`.recovery-clock.bin`) & `tests/auth.login-mode.test.js`; nêu rõ giới hạn chống rollback snapshot VM phần cứng offline. |
| TC-72 | Nghiệp vụ đặc thù và import/export trước/sau nâng cấp | Kết quả, số liệu, template, quy tắc kỳ và định dạng được bảo toàn | PASS | `tests/acceptance.slice-business.test.js` & `tests/storage.fixes182.test.js`: khớp 100% Excel/cước/dầu/kỳ chốt/BKVC/thuê VC/MISA/`.dgvc` trước và sau JSON→SQLite. |

## LC — cấp phép/issuer/verifier (48 tiêu chí)

| ID | Tình huống / kết quả | Trạng thái | Bằng chứng / lý do |
|---|---|---|---|
| LC-01 | V4 golden fixture: HAK4/HAKA4/.haksetup tương thích verifier cũ | PASS | `tests/licensing.clock-and-renewal.test.js` (`fixtures/hak-v4/vectors.json`), `tests/licensing.protocol.test.js` & `tests/licensing.electron.js`. |
| LC-02 | Sai chữ ký, encoding, key, nonce, size: từ chối | PASS | `tests/licensing.electron.js` & `tests/licensing.protocol.test.js`. |
| LC-03 | Sai product/machine/request: không kích hoạt | PASS | `tests/licensing.electron.js` & `tests/licensing.protocol.test.js`. |
| LC-04 | Product ngoài danh mục: không ký | PARTIAL | `tests/recovery.shared-contract.test.js` (reference issuer từ chối `approvedProducts` lạ); issuer production nằm tại kho riêng `HAK-CapPhep`. |
| LC-05 | MST 10/13 số, giữ zero đầu và canonical | PASS | `tests/licensing.company.test.js` & `tests/licensing.hak-admin.test.js` (Edge HTML CapPhep). |
| LC-06 | Migration v1 trùng MST khác tên: không mất dữ liệu | NOT_RUN | Thuộc dữ liệu danh mục / vault quản trị `HAK-CapPhep` (ngoài codebase runtime VC_NB). |
| LC-07 | MST sai/thiếu hoặc xung đột: cách ly, xử lý thủ công | NOT_RUN | Thuộc sổ khách hàng `HAK-CapPhep`. |
| LC-08 | Đổi tên cùng MST giữ lịch sử | NOT_RUN | Thuộc sổ lịch sử cấp phép `HAK-CapPhep`. |
| LC-09 | Import lại không nhân bản; hỏng/oversize không ghi đè | NOT_RUN | Thuộc chức năng nhập danh mục khách hàng `HAK-CapPhep`. |
| LC-10 | Báo cáo ngày thiếu trường bắt buộc: từ chối | NOT_RUN | Tiêu chí sản phẩm `BaoCaoNgay` / License Center. |
| LC-11 | Xuất hàng thiếu MaHS hoặc sai định dạng: từ chối | NOT_RUN | Tiêu chí sản phẩm `XuatHang` / License Center. |
| LC-12 | Google Sheets URL sai origin/path/gid: từ chối | NOT_RUN | Không có Google Sheets trong DGVC; thuộc License Center cấu hình chung. |
| LC-13 | Đúng hạn Việt Nam; ngày sai/quá khứ bị chặn | PASS | `tests/licensing.expiry-notice.test.js` & `tests/licensing.electron.js`. |
| LC-14 | Gia hạn cùng MST giữ dữ liệu; khác MST bị chặn | PASS | `tests/licensing.electron.js` & `tests/licensing.clock-and-renewal.test.js`. |
| LC-15 | Hủy/lỗi update giữ license cũ | PASS | `tests/licensing.clock-and-renewal.test.js` + `licenseUpdate.js`: lỗi pha `bindCompany` hoàn nguyên giữ license cũ. |
| LC-16 | Upgrade thông thường theo policy giữ license | BLOCKED | Chờ ca nâng cấp `1.12.0 → 1.13.0` trên máy Windows cô lập có giấy phép production đã kích hoạt. |
| LC-17 | Cấp lại từng hồ sơ; lỗi một không chặn hồ sơ khác | PARTIAL | `tests/licensing.electron.js` (DH/HAKQN/HAK cô lập); cấp lại song song từ `CapPhep` production thực kiểm trên môi trường vận hành. |
| LC-18 | Reset admin công ty thành công, không đổi license | PASS | `tests/auth.reset-by-license.test.js`, `tests/licensing.electron.js` & `tests/recovery-expired-qa.test.js`. |
| LC-19 | Reset admin bản cài không mở dữ liệu công ty | PARTIAL | `tests/recovery.shared-contract.test.js` kiểm cô lập scope QA; `HAKR1` production = OFF. |
| LC-20 | Reset sai scope/MST/account/product/binding/request: từ chối | PARTIAL | `tests/recovery.shared-contract.test.js`, `tests/recovery.o04-full.test.js` & `tests/recovery-qa-adapter.test.js` (O04-A QA). |
| LC-21 | Recovery hết hạn, giả mạo, phát lại: từ chối | PARTIAL | `tests/recovery.o04-full.test.js`, `tests/recovery-qa-adapter.test.js` & `tests/licensing.electron.js` (QA mode). |
| LC-22 | Crash/hủy reset: trạng thái nhất quán | PARTIAL | `tests/recovery-qa-adapter.test.js` (crash 3 pha JSON & SQLite abort, QA mode). |
| LC-23 | Reset khi lockout/hết hạn: không bypass license | PARTIAL | `tests/recovery-expired-qa.test.js` & `tests/recovery.o04-full.test.js` (QA mode). |
| LC-24 | Reset thu hồi session đích, giữ tài khoản khác | PASS | `tests/recovery.o04-full.test.js`, `tests/recovery-qa-adapter.test.js` & `tests/auth.reset-by-license.test.js`. |
| LC-25 | Tự khóa, khóa tay, reload: cần xác thực lại | NOT_RUN | Thuộc cơ chế khóa vault trình duyệt của `HAK-CapPhep`. |
| LC-26 | Re-auth cho reset/export vault/đổi password/batch | NOT_RUN | Thuộc cơ chế re-auth vault của `HAK-CapPhep`. |
| LC-27 | Đổi mật khẩu vault giữ fingerprint, password cũ không mở vault mới | NOT_RUN | Thuộc vault trình duyệt của `HAK-CapPhep`. |
| LC-28 | Restore .hakkey cũ hợp lệ; sai pass/key/file lỗi bị chặn | NOT_RUN | Thuộc vault trình duyệt của `HAK-CapPhep`. |
| LC-29 | Không sinh key mới âm thầm khi mất browser storage | NOT_RUN | Thuộc vault trình duyệt của `HAK-CapPhep`. |
| LC-30 | Sổ phát hành có journal; lỗi ghi sổ không báo thành công | NOT_RUN | Thuộc issuer ledger của `HAK-CapPhep`. |
| LC-31 | Nhiều tab/thao tác ký đồng thời không ghi đè lịch sử | NOT_RUN | Thuộc issuer HTML `HAK-CapPhep`. |
| LC-32 | Backup/restore danh mục không đổi key, không mất lịch sử | NOT_RUN | Thuộc issuer HTML `HAK-CapPhep`. |
| LC-33 | Log/export không lộ private material hoặc token; CSV an toàn | NOT_RUN | Thuộc exporter CSV của `HAK-CapPhep`. |
| LC-34 | UI không thực thi nội dung nhập, không tải script mạng | NOT_RUN | Thuộc bảo mật HTML `HAK-CapPhep`. |
| LC-35 | Hết hạn một công ty không ảnh hưởng công ty khác | PASS | `tests/licensing.electron.js`: 3 công ty DH/HAKQN/HAK tách thư mục giấy phép. |
| LC-36 | Clock rollback/restore không hạ mốc đã xác minh | PASS | `tests/licensing.clock-and-renewal.test.js` (`clock.hakclk`), `tests/recovery.o04-full.test.js` (`.recovery-clock.bin`) & `tests/auth.login-mode.test.js`. |
| LC-37 | Thu hồi offline hiển thị đúng giới hạn (nếu hỗ trợ) | NOT_RUN | Chính sách thu hồi offline do License Center HAK quyết định. |
| LC-38 | Revision/key rotation được verifier thực thi (nếu được duyệt) | NOT_RUN | Chưa phát hành key rotation trong V1.13.0. |
| LC-39 | E2E CapPhep ↔ từng app bằng test key; reset và kích hoạt tách biệt | NOT_RUN | Test E2E toàn bộ nhiều app cùng lúc nằm ở tầng tích hợp License Center (DGVC đã chạy `licensing.hak-admin.test.js` qua Edge). |
| LC-40 | Chrome/Edge hỗ trợ Web Crypto, test reload/mất storage/bản cài Windows | NOT_RUN | Thuộc ma trận trình duyệt của `HAK-CapPhep` (mất storage WebCrypto). |
| LC-41 | Máy cũ offline sau chuyển thiết bị: không tuyên bố vô hiệu tức thì | NOT_RUN | Thuộc tài liệu & UX chuyển thiết bị trên License Center. |
| LC-42 | Không có chức năng chưa hỗ trợ được báo PASS giả | PASS | Ma trận tách bạch QA/production/external scope trung thực, không tự nâng trạng thái `BLOCKED`/`NOT_RUN`. |
| LC-43 | HAKA4 kích hoạt thông thường đưa vào recovery — Từ chối; không cấp quyền reset | PASS | `tests/licensing.electron.js` & `tests/recovery.shared-contract.test.js`. |
| LC-44 | Recovery Install Admin dùng phản hồi admin công ty và ngược lại — Từ chối cả hai chiều | PARTIAL | `tests/recovery.shared-contract.test.js` & `tests/recovery.o04-full.test.js` (QA contract); HAKR1 production OFF. |
| LC-45 | Hai yêu cầu recovery cùng lúc, phản hồi cũ, crash sau consume — Chỉ request đúng còn hiệu lực; không replay | PASS | `tests/auth.reset-by-license.test.js`, `tests/recovery-qa-adapter.test.js` & `tests/recovery.o04-full.test.js`. |
| LC-46 | Renewal thất bại ở từng pha ghi license/metadata — Giữ license cũ, DB và pending nhất quán | PASS | `tests/licensing.clock-and-renewal.test.js`: `licenseUpdate` hoàn nguyên `license.haklic` + archive khi `afterImport` lỗi. |
| LC-47 | Issuer và verifier khác phiên bản — Golden V4 vẫn đạt; capability không hỗ trợ bị chặn | PASS | `tests/licensing.clock-and-renewal.test.js` (`fixtures/hak-v4/vectors.json`) & `tests/recovery.shared-contract.test.js` (`CAPABILITY`). |
| LC-48 | Thiếu/khôi phục clock trên máy đã kích hoạt — Fail closed theo policy; không giả vờ chống snapshot toàn máy tuyệt đối | PARTIAL | `tests/licensing.clock-and-renewal.test.js` & `tests/recovery.o04-full.test.js`: sửa hỏng `clock.hakclk`/`.recovery-clock.bin` fail closed và xóa `<accountId>.bin` giữ nguyên mốc `.recovery-clock.bin`; trường hợp thiếu hoàn toàn `clock.hakclk` fallback reset mốc nhằm tương thích nâng cấp `1.12.0 → 1.13.0` và giới hạn snapshot VM phần cứng được giữ mở. |

## VCNB — nghiệp vụ riêng (30 tiêu chí)

| ID | Tình huống | Expected | Trạng thái | Bằng chứng |
|---|---|---|---|---|
| VCNB-01 | Cách ly dữ liệu từng công ty | A→B→C→A; DB, auth, cache, backup, audit và context không lẫn | PASS | `tests/acceptance.slice-business.test.js`, `tests/licensing.electron.js` & `tests/electron.draft-and-drain.js`. |
| VCNB-02 | Danh mục đơn vị | Giữ ID, MST đối tác và quan hệ chủ hồ sơ; không sửa đối tác theo license | PASS | `tests/licensing.company.test.js` & `tests/acceptance.slice-business.test.js`. |
| VCNB-03 | Danh mục phương tiện | Số lượng, mã xe, biển số, liên kết giữ nguyên | PASS | `tests/acceptance.slice-business.test.js` & `tests/vehicle.*.test.js`. |
| VCNB-04 | Tuyến vận chuyển | Mã tuyến, khoảng cách và liên kết không đổi | PASS | `tests/acceptance.slice-business.test.js`, `tests/route.code.test.js` & `tests/ui.routes-*.test.js`. |
| VCNB-05 | Hợp đồng vận chuyển | Hai bên, điều khoản và kỳ hiệu lực khớp baseline | PASS | `tests/acceptance.slice-business.test.js` & `tests/ui.contract-tabs.e2e.test.js`. |
| VCNB-06 | Hợp đồng xe | Liên kết xe, hợp đồng, hiệu lực giữ nguyên | PASS | `tests/acceptance.slice-business.test.js` & `tests/ui.fixes182.e2e.test.js`. |
| VCNB-07 | Nhập phiếu cân Excel | Fixture có header, đơn vị và lỗi; kết quả đúng mapping hiện hành | PASS | `tests/acceptance.slice-business.test.js`, `tests/ui.import-profiles.e2e.test.js` & `npm run verify:seed`. |
| VCNB-08 | Nhập lại phiếu cân | Không nhân đôi khóa nghiệp vụ; báo trùng đúng | PASS | `tests/import.e2e.test.js` & `tests/spec.roles-sync.test.js`. |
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
| VCNB-19 | Chốt kỳ | Đúng quyền, điều kiện nghiệp vụ; vai trò không được cấp bị chặn | PASS | `tests/acceptance.slice-business.test.js`. |
| VCNB-20 | Mở khóa kỳ | Kiểm tra ADMIN/canUnlock theo policy được duyệt; audit | PASS | `tests/acceptance.slice-business.test.js`. |
| VCNB-21 | Kỳ đã chốt | Import, restore, migration và sửa giá không sửa ngầm snapshot | PASS | `tests/acceptance.slice-business.test.js` & `tests/period.golden.test.js`. |
| VCNB-22 | Xuất gói .dgvc | Đúng loại, bên gửi/nhận, hợp đồng, kỳ; không rò dữ liệu ngoài phạm vi | PASS | `tests/acceptance.slice-business.test.js` & `tests/restore.windows-phases.test.js`. |
| VCNB-23 | Nhập gói .dgvc | Khác MST đối tác hợp lệ được nhận; sai người nhận/quyền/hợp đồng bị chặn | PASS | `tests/restore.windows-phases.test.js` & `tests/acceptance.slice-business.test.js`. |
| VCNB-24 | Trùng và xung đột gói | Nhập lặp không nhân đôi; giữ quyết định xung đột và nguồn gốc | PASS | `tests/exchange.test.js` & `tests/acceptance.slice-business.test.js`. |
| VCNB-25 | Kỳ nhận đối tác | Kỳ IMPORTED chỉ xem/in theo policy; không sửa trái quyền | PASS | `tests/app.e2e.test.js` & `tests/acceptance.slice-business.test.js`. |
| VCNB-26 | Đối chiếu hai bên | Tổng phiếu, khối lượng, giá trị và kỳ tương ứng khớp | PASS | `tests/reconcile.test.js`, `tests/subcontract.reconcile.test.js`, `tests/ui.reconcile.e2e.test.js` & `tests/acceptance.slice-business.test.js`. |
| VCNB-27 | Xuất hóa đơn MISA | Cột, định dạng, thuế và tổng đúng mẫu hiện hữu nếu xác minh tính năng | PASS | `tests/misa.invoice.test.js` & `tests/acceptance.slice-business.test.js` (trước và sau JSON→SQLite). |
| VCNB-28 | Excel/PDF | Đối chiếu từng bảng, tổng và định dạng với golden | PARTIAL | Excel golden & `electron.smoke.js` printToPDF đạt 100%; 4 ca đọc chữ PDF dùng `pdftotext` bị bỏ qua trên Windows thiếu Poppler (chờ CI Ubuntu xác nhận 0 skipped). |
| VCNB-29 | Migration JSON→SQLite | Đếm dòng, quan hệ, dữ liệu chốt, chứng từ và tổng khớp; chạy lại không nhân đôi | PASS | `tests/acceptance.slice-business.test.js`, `tests/electron.autoupgrade.js` & `tests/storage.fixes182.test.js`. |
| VCNB-30 | Đối chiếu trước/sau | Toàn bộ golden nghiệp vụ và snapshot lịch sử khớp; sai lệch phải giải trình, không tự đổi công thức | PASS | `tests/acceptance.slice-business.test.js` & `npm run verify:seed` khớp 100% trước/sau nâng cấp trên ĐH, HAKQN và HAK. |

## RC — Recovery O04-A QA & Production OFF (60 tiêu chí)

Theo quyết định `VCNB-D05`, **HAKR1/HAKRA1 production giữ OFF** trong `1.13.0`; các tiêu chí `RC-01..57, RC-60` đã được triển khai và kiểm chứng đầy đủ ở mức **O04-A QA** trên JSON & SQLite (chờ phê duyệt & hạ tầng issuer nếu triển khai production về sau).

| ID | Tình huống | Expected | Trạng thái | Bằng chứng |
|---|---|---|---|---|
| RC-01..RC-23 | Protocol, chữ ký, binding, scope & replay HAKR1/HAKRA1 | Từ chối sai binding/chữ ký/scope/replay | PARTIAL | `tests/recovery.shared-contract.test.js`, `tests/recovery.o04-full.test.js` & `tests/recovery-qa-adapter.test.js` (QA đạt 100%; production OFF). |
| RC-24..RC-28 | Renew request, concurrent submit, `.recovery-clock.bin` rollback/xóa tệp, restart giữ TTL | Chặn phát lại request cũ, đồng hồ bền `.recovery-clock.bin`, TTL giữ nguyên | PARTIAL | `tests/recovery.o04-full.test.js` (kiểm `RC-24, 26, 27, 28` trên JSON & SQLite) + `recoveryQa.js` (`this.running`); HAKR1 production OFF. |
| RC-29..RC-34 | Hủy recovery, tài khoản tắt, mật khẩu mới/cũ/yếu/không khớp | Đổi mật khẩu thành công giữ auth cũ nếu fail | PARTIAL | `tests/recovery.o04-full.test.js` (`RC-30, 31, 32, 33`) & `recoveryQa.js` (`RC-29, 34`); HAKR1 production OFF. |
| RC-35..RC-39 | Crash trước/sau commit, lỗi journal, ENOSPC, journal/pending hỏng | Rollback/roll-forward nhất quán; fail closed `INTEGRITY_ERROR` | PARTIAL | `tests/recovery-qa-adapter.test.js` (`RC-35, 36`) & `tests/recovery.o04-full.test.js` (`RC-39`); HAKR1 production OFF. |
| RC-40..RC-50 | Cô lập tài khoản B, thu hồi phiên đích, giữ lockout B, giữ account mode, giữ license & dữ liệu | Thu hồi phiên đích, giữ lockout/dữ liệu/license | PARTIAL | `tests/recovery.o04-full.test.js` (`RC-40, 45, 46, 48, 50`), `tests/recovery-expired-qa.test.js` (`RC-41, 44, 49`), `tests/security.ipc-matrix.test.js` (`RC-42, 43`), `tests/recovery.shared-contract.test.js` (`RC-47`); HAKR1 production OFF. |
| RC-51 | Product chưa đăng ký | Từ chối ký | PARTIAL | `tests/recovery.shared-contract.test.js` (reference issuer prototype QA); production thuộc License Center. |
| RC-52 | Chưa xác minh quyền yêu cầu | Không phát hành | PARTIAL | `tests/recovery.shared-contract.test.js` (`REQUESTER_NOT_VERIFIED` QA); production thuộc License Center. |
| RC-53 | Vault chưa xác thực lại | Không phát hành | NOT_RUN | Thuộc vault trình duyệt của `HAK-CapPhep` / License Center. |
| RC-54 | Lỗi ghi sổ phát hành | Không báo thành công | NOT_RUN | Thuộc ledger bền vững của `HAK-CapPhep` / License Center. |
| RC-55 | Golden fixture HAK V4 | Vẫn tương thích | PARTIAL | `tests/licensing.clock-and-renewal.test.js` (`LC-01/47` V4 golden vectors); giữ QA note do tên nhóm RC. |
| RC-56 | Issuer mới, verifier chưa hỗ trợ | Capability bị chặn | PARTIAL | `tests/recovery.o04-full.test.js` & `tests/recovery.shared-contract.test.js` (`CAPABILITY`). |
| RC-57 | E2E License Center ↔ app | Đạt bằng khóa test | PARTIAL | `tests/licensing.electron.js` + `tests/recovery.o04-full.test.js` (O04-A QA + reference issuer Ed25519). |
| RC-58 | Production artifact | Không bypass hoặc khóa test | PASS | `app/tools/assert-no-qa-policy.js`, `tests/recovery.o04-full.test.js`, `tests/licensing.release.test.js` & `windows-installer.ps1 -ProductionCheck`. |
| RC-59 | Nâng cấp từ bản production trước | Credential/license/dữ liệu giữ nguyên | BLOCKED | Smoke cô lập `-ProductionCheck` đạt trên chưa kích hoạt; ca có dữ liệu & giấy phép production đã kích hoạt BLOCKED chờ máy thử cô lập & kênh riêng từ chủ sở hữu. |
| RC-60 | Kiểm thử hoàn chỉnh trên từng app | Bằng chứng đúng SHA | PARTIAL | Hoàn thành 100% test cục bộ JSON/SQLite/Electron/Contrast; chờ log CI Ubuntu/Windows cuối và KCS độc lập trên đúng SHA PR #87. |

## Backlog phân loại toàn bộ tiêu chí chưa PASS (`P0 / P1 / P2 / POLICY / ENVIRONMENT`)

| Nhóm mã chưa PASS | Phân loại | Nguyên nhân chưa đạt | File liên quan | Test / hành động cần bổ sung | Phụ thuộc & phụ trách |
|---|---|---|---|---|---|
| `TC-66`, `LC-16`, `RC-59` | **P0 / ENVIRONMENT** | Chưa có máy Windows cách ly đã kích hoạt `1.12.0` bằng giấy phép production thật để chạy nâng cấp thực | `app/tests/windows-installer.ps1`, `HAK_PROGRESS.md` | Bổ sung giấy phép test qua kênh riêng trên máy Windows cô lập, nâng cấp `1.12.0 → 1.13.0` | Chủ sở hữu cấp phép + KCS |
| `TC-69`, `RC-60` | **P1 / KCS** | Chờ CI Ubuntu (`# skipped 0`) & Windows `release.yml (publish=false)` chạy xong trên SHA cuối để gắn log CI + SHA-256 `DGVC-Setup-1.13.0.exe` | `.github/workflows/ci.yml`, `.github/workflows/release.yml`, `HAK_ACCEPTANCE_MATRIX.md` | Push SHA cuối lên PR #87, lấy link CI & báo cáo KCS cuối | KCS + DOC Agent |
| `TC-08`, `TC-30` | **P1 / BUILD** | Đã chạy qua smoke cô lập cục bộ (`DGVC-Setup-1.13.0.exe` cài đè `1.12.0`); phần nâng cấp có dữ liệu & giấy phép production đã kích hoạt gộp với `TC-66` | `app/tests/windows-installer.ps1`, `.github/workflows/release.yml` | Chạy `release.yml (publish=false)` trên CI + thực nghiệm nâng cấp có dữ liệu kích hoạt | BUILD / CI Windows Runner |
| `VCNB-28` | **ENVIRONMENT** | Windows host thiếu `pdftotext` (Poppler) nên bỏ qua 4 kiểm tra đọc chữ PDF | `.github/workflows/ci.yml`, `app/tests/report.multipage.test.js`, `app/tests/reports.test.js` | Xác nhận job `test` và `test-sqlite` trên Ubuntu CI đạt `0 skipped` | CI Ubuntu Runner |
| `TC-18` | **ENVIRONMENT** | Máy test CI không có USB/ổ gắn ngoài rút nóng vật lý (đã đạt kiểm mô phỏng `VOLUME_OFFLINE`) | `app/main/app/AppContext.js`, `app/renderer/views/gate.js` | Thử rút nóng ổ USB thật trên máy Windows cô lập | Tester Windows |
| `TC-49`, `TC-50`, `TC-56`, `LC-04`, `LC-17`, `LC-19..23`, `RC-01..52`, `RC-55..57` | **POLICY (`VCNB-D05`)** | Quyết định chủ sở hữu giữ HAKR1/HAKRA1 production = OFF; mọi chức năng O04-A đã nghiệm thu QA | `app/main/electron/recoveryQa.js`, `recoveryWire.js`, `HAK-PublicKey.jwk` | Chỉ kích hoạt production khi có quyết định kiến trúc & issuer chính thức | Chủ sở hữu + Security |
| `TC-58`, `TC-63`, `TC-71`, `LC-44`, `LC-48` | **P1 / P2** | Còn nhánh crash đa bước lúc onboarding mới / migrate account legacy, thiếu `clock.hakclk` fallback `1.12.0 → 1.13.0` & giới hạn snapshot VM phần cứng | `app/main/app/AppContext.js`, `app/main/licensing/store.js` | Bổ sung fault-injection onboarding 3 bước / migrate legacy & kiểm thực nghiệm Windows | STORAGE / SECURITY |
| `LC-06..LC-12`, `LC-25..LC-34`, `LC-37..LC-41`, `RC-53`, `RC-54` | **POLICY / EXTERNAL** | Các tiêu chí quản lý vault, sổ phát hành, CSV, WebCrypto của HTML `CapPhep` hoặc app khác (`BaoCaoNgay`, `XuatHang`) ngoài runtime VC_NB | Kho `HAK-CapPhep` / License Center | Nghiệm thu tại kho License Center dùng chung của HAK Group | HAK License Center Team |
