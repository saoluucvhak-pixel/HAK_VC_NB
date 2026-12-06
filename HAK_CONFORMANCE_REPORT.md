# Hồ sơ nghiệm thu DGVC V1.13.0 (PR #87)

Đối chiếu toàn bộ bộ tiêu chuẩn HAK ghim tại [dea73f55](https://github.com/saoluucvhak-pixel/HAK_VC_NB/tree/dea73f55c73e47409db50e122d91e8c1b8482fdb/docs/standards) và chỉ đạo hoàn thiện **V1.13.0** (`VCNB-D01..D06`).

## 1. Bảng kiểm kê cấu trúc dữ liệu & Ownership (G0)

| Phạm vi | Vị trí / Tệp thực tế | Chủ sở hữu | Chính sách bảo vệ & tách bạch |
|---|---|---|---|
| Cấu hình & Registry bản cài | `userData/dgvc-config.json`, `dgvc-config.lkg.json` | Bản cài Windows | Lưu bản LKG mỗi lần ghi thành công; từ chối khởi tạo hoặc ghi đè khi lỗi; lưu `status`/`removedAt` cho tombstone; không mang bí mật khi xuất danh sách công ty. |
| Trạng thái máy & khóa ADMIN đầu tiên | `userData/dgvc-machine-state.json` | Bản cài Windows | Fail closed (`INTEGRITY_ERROR`/`STORAGE_ERROR`) nếu tệp hỏng/không đọc ghi được; chặn mở lại ngoại lệ ADMIN đầu tiên khi restore kho cũ. |
| Install Admin & Recovery QA | `userData/install-admin.bin`, `userData/recovery-qa/.recovery-clock.bin`, `<accountId>.bin` | Windows user / DPAPI | Bảo vệ bằng DPAPI (`safeStorage`); `InstallAuth.cs` đối chiếu Windows SID + `public static CheckLogon`; xóa tệp pending không reset `.recovery-clock.bin`. |
| Kho giấy phép & đồng hồ HAK V4 | `%LOCALAPPDATA%\HAK\DGVC\` (`license.haklic`, `clock.hakclk`, `pending-request`, `licenses/<mst>/`) | Theo máy + MST | Ngăn cách theo từng MST công ty; đồng hồ đơn điệu `clock.hakclk` dùng chung toàn máy phát hiện lùi giờ giữa các công ty và fail closed khi hỏng. |
| Kho dữ liệu công ty | `<dataFolder>/dgvc.sqlite` hoặc `tables/` + `manifest.json` + `.lock` | Công ty (`databaseId` UUID + `MST` + `unitCode`) | `preflightFolder()` kiểm read-only / mất ổ (`VOLUME_OFFLINE`) trước khi mở; chặn đường dẫn trùng/lồng/UNC; kiểm `databaseId`/`MST` khi `open`, `ATTACH`, `relinkCompany`. |
| Bảng danh mục & giao dịch | `DON_VI`, `XE`, `TUYEN_VC`, `PRICE_HISTORY`, `MA_DON_GIA`, `HINH_THUC_GIA`, `HOP_DONG`, `HOP_DONG_XE`, `PHIEU_CAN`, `GIAO_NHAN_DAU`, `XE_KM` | Theo kho công ty | MST đối tác trong `DON_VI` hoặc `PHIEU_CAN` không bao giờ thay đổi MST chủ kho; trường pháp lý chủ kho đồng bộ từ giấy phép có audit. |
| Tích hợp & kỳ chốt | `IMPORT_PROFILE`, `IMPORT_BATCH`, `EXCHANGE_LOG`, `SYNC_REMINDER`, `KY_TINH`, `TRANSPORT_CALCULATION`, `TRANSPORT_DETAIL`, `FUEL_DETAIL`, `BKVC_LINE`, `CALC_RUN` | Theo kho công ty | Gói trao đổi `.dgvc` hợp lệ giữa đối tác (ĐH ↔ HAKQN) được chấp nhận; khôi phục `backup.restore` khác MST/product bị từ chối trước swap. |
| Nhật ký & dữ liệu ngoài kho | `USERS`, `AUDIT_LOG`, `CONFIG`, `backups/`, `.dgvc-restore-journal/`, `subcontract/`, `archive/<year>/` | Theo kho công ty | `RestoreJournal` + `BackupService` sao lưu và hoàn nguyên nguyên tử cả DB lẫn sidecar (`subcontract/`, `archive/`) khi crash ở 5 pha cắt. |
| Trạng thái phiên & trình duyệt | `localStorage` (`dgvc.theme`, `dgvc.skin`, `dgvc.navClosed`, `dgvc.lastUser`), `D.leaveGuard`, `D.navEpoch`, `TaskDrain` | Cửa sổ làm việc | Đóng sạch `.lock` và đợi `autoUpgradeStorage`, `updateFlow`, `backup` trước thoát/đổi công ty; `D.navEpoch` triệt tiêu toast/thông báo trễ sau đổi màn/công ty. |

## 2. Kết quả kỹ thuật & kiểm thử trên nhánh PR #87 (V1.13.0)

### 2.1. Tổng hợp thay đổi hoàn thiện V1.13.0
- **G0 (`app/main/app/AppContext.js`, `app/main/electron/companyPicker.js`, `app/main/electron/main.js`, `app/renderer/views/gate.js`):**
  - Bổ sung LKG (`dgvc-config.lkg.json`), `preflightFolder` (`VOLUME_OFFLINE`/`READ_ONLY`/`NOT_FOUND`), chặn khởi tạo kho trắng khi ổ dữ liệu mất kết nối, vòng đời `removeCompany` tombstone + `init(ATTACH)` xóa binding cũ không nhân bản hồ sơ và bảo toàn `USERS`.
- **G1 (`app/main/electron/installAdmin.js`, `app/main/native/InstallAuth.cs`, `app/main/api/router.js`, `app/main/electron/licenseUpdate.js`):**
  - Chuẩn hóa ma trận mục đích Install Admin (8 action nhạy cảm), mở `public static CheckLogon`, whitelist trường đầu vào `data.restore` (loại bỏ `fault` từ renderer), yêu cầu kép `ADMIN` + `fromMainFrame` + `requireInstallAdmin('license.renew')` khi gia hạn giấy phép.
- **License V1.1 & Recovery QA O04-A (`app/main/licensing/manager.js`, `store.js`, `recoveryWire.js`, `licenseGate.js`, `recoveryQa.js`, `expiredRecoveryQa.js`):**
  - Đồng hồ đơn điệu `clock.hakclk` dùng chung toàn máy (ghi nhận cả khi `LICENSE_EXPIRED`), `.recovery-clock.bin` độc lập cho Recovery QA, hoàn nguyên giao dịch gia hạn nếu `bindCompany()` thất bại, bổ sung golden vector tĩnh V4 (`app/tests/fixtures/hak-v4/vectors.json`) và giữ **HAKR1/HAKRA1 production OFF**.
- **Storage & Fault Injection (`app/main/repo/SqliteStore.js`, `app/main/services/BackupService.js`):**
  - Bổ sung `SqliteStore.checkpoint()` phát hiện WAL busy (`busy > 0`), hoàn nguyên `changeFolder` & `migrateStorage` khi `writeConfig` lỗi, ghi nguyên tử `manifest.json` trong `_restore()` và dọn `.part` khi sao lưu gặp `ENOSPC`.
- **G2 & Giao diện (`app/renderer/app.js`, `app/renderer/luxe.css`, `app/renderer/styles.css`, `app/main/electron/main.js`):**
  - Thêm `D.navEpoch` (`STALE_CONTEXT`), khóa bấm lặp `Đổi công ty…`, đưa `autoUpgradeStorage` và `updateFlow` vào `TaskDrain`; sửa tương phản `--hero` (`classic/light`, `champagne/light`, `champagne/dark`, `.gate .gl .install`) đạt 0 lỗi tương phản trên toàn bộ 8 biến thể bảng màu × sáng/tối.
- **G3 Windows Installer (`app/package.json`, `app/package-lock.json`, `app/installer/dgvc.nsi`, `app/tests/windows-installer.ps1`, `.github/workflows/release.yml`):**
  - Tăng phiên bản `1.13.0`, siết `.onInit` và `un.onInit` kiểm tra `DGVC.exe` đang chạy qua `FindWindow` + `tasklist`, bổ sung kiểm tra `TC-64`/`TC-28` trong `windows-installer.ps1` và xuất `BUILD_INFO.json` + `SHA256SUMS.txt` với `publish=false`.

### 2.2. Kết quả chạy kiểm thử đã quan sát trực tiếp

| Lệnh kiểm thử | Kết quả quan sát | Ghi chú môi trường |
|---|---|---|
| `node --test tests/g0.ownership-volume-tombstone.test.js tests/company.registry.test.js tests/storage.appcontext.test.js tests/auth.login-mode.test.js` | **26/26 PASS, 0 FAIL** | JSON & SQLite (G0 LKG, `VOLUME_OFFLINE`, tombstone, `ATTACH`) |
| `node --test tests/security.ipc-matrix.test.js tests/electron.lifecycle.test.js tests/auth.reset-by-license.test.js tests/spec.roles-sync.test.js` | **18/18 PASS, 0 FAIL** | IPC matrix 90+ routes, native `InstallAuth.cs`, step-up |
| `node --test tests/licensing.clock-and-renewal.test.js tests/recovery.o04-full.test.js tests/recovery.shared-contract.test.js tests/recovery-qa-adapter.test.js tests/recovery-expired-qa.test.js tests/licensing.hak-admin.test.js tests/licensing.protocol.test.js tests/licensing.release.test.js tests/storage.fault-injection.test.js` | **45/45 PASS, 0 FAIL** | Bao gồm HTML CapPhep qua Edge, V4 golden vector, clock rollback, O04-A `.recovery-clock.bin`, ENOSPC/5 pha restore fault injection |
| `node --test tests/ui.contrast-scan.e2e.test.js` | **1/1 PASS, 0 FAIL** | Microsoft Edge Chromium Windows, toàn bộ 4 bảng màu × sáng/tối |
| `npm run verify:seed` + `node tools/assert-no-qa-policy.js` | **PASS** | `TẤT CẢ KHỚP EXCEL`; không có `qa-policy.json` |
| `npm run test:electron:win` (`electron.smoke`, `licensing.electron` 23 ca, `electron.sqlite.main`, `electron.autoupgrade`, `electron.draft-and-drain`) | **5/5 suite PASS, 0 FAIL** | Electron 45.3.3 Windows; gồm `D.navEpoch` `STALE_CONTEXT` |
| `makensis /WX installer/dgvc.nsi` + `windows-installer.ps1 -ProductionCheck -Isolated` (`1.12.0 → 1.13.0`) | **PASS, 0 FAIL** | `DGVC-Setup-1.13.0.exe` (SHA-256 cục bộ `AE0A68E27E9FE63DD41594464163DF65B12567E6A37C5B154E50585C0E897473`), `TC-28` & `TC-64` đạt trực tiếp |
| `node --test --test-concurrency=2 tests/*.test.js` (JSON) | **645 tests: 603 PASS, 0 FAIL, 42 SKIPPED** | Skipped do không truyền `CHROMIUM_PATH` & thiếu Poppler |
| `DGVC_STORAGE=sqlite CHROMIUM_PATH=...msedge.exe node --test --test-concurrency=2 tests/*.test.js` (SQLite) | **645 tests: 638 PASS, 0 FAIL, 7 SKIPPED** | 3 test định dạng JSON cũ + 4 test `pdftotext` thiếu Poppler trên Windows |

## 3. Giới hạn trung thực & Blockers (G3 / G5 / O04 Production)

1. **Ca nâng cấp Windows `1.12.0 → 1.13.0` với dữ liệu & giấy phép production đã kích hoạt (`TC-08, TC-30, TC-66, LC-16, RC-59`): BLOCKED** cho tới khi có máy thử Windows cách ly gắn giấy phép production và kênh cấp phép riêng từ chủ sở hữu (không dùng CI xanh hay QA thay thế).
2. **HAKR1/HAKRA1 Production (`VCNB-D05`, `TC-49, TC-50, TC-56, RC-01..57`):** Tiếp tục để **OFF** ở bản phát hành theo đúng chỉ đạo chủ sở hữu; mọi kịch bản O04-A mới nghiệm thu ở phạm vi **QA**.
3. **PDF `pdftotext` (`VCNB-28`) & Ubuntu full Chromium (`0 skipped`):** Xác nhận qua GitHub Actions Ubuntu CI trên cùng SHA PR #87.
4. **Rút thiết bị USB/ổ gắn ngoài vật lý (`TC-18`):** Logic `preflightFolder` / `VOLUME_OFFLINE` / chặn dựng kho trắng đã kiểm thử đầy đủ bằng mô phỏng lỗi thư mục ngoại tuyến; rút nóng phần cứng vật lý cần thực hiện thêm khi có thiết bị ngoài.
