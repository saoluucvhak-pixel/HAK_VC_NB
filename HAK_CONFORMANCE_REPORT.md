# Hồ sơ nghiệm thu DGVC V1.13.0 (PR #87)

> **[LỊCH SỬ — ĐÃ THAY BỞI `HAK_ACCEPTANCE.md` VÀ `docs/PHAT_HANH_1.13.1.md`]** Tài liệu này thuộc các đợt V3.3 / ứng viên EXE #6, #10 và chỉ giữ để tham chiếu. Không dùng SHA-256 hoặc kết luận trong đây để triển khai; số hiệu hiện hành nằm ở `HAK_ACCEPTANCE.md`, `CHANGELOG.md` và Release của GitHub.

Đối chiếu toàn bộ bộ tiêu chuẩn HAK ghim tại [dea73f55](https://github.com/saoluucvhak-pixel/HAK_VC_NB/tree/dea73f55c73e47409db50e122d91e8c1b8482fdb/docs/standards) và chỉ đạo hoàn thiện **V1.13.0** (`VCNB-D01..D06`).

## 1. Bảng kiểm kê cấu trúc dữ liệu & Ownership (G0)

| Phạm vi | Vị trí / Tệp thực tế | Chủ sở hữu | Chính sách bảo vệ & tách bạch |
|---|---|---|---|
| Cấu hình & Registry bản cài | `userData/dgvc-config.json`, `dgvc-config.json.lkg` | Bản cài Windows | Lưu bản LKG mỗi lần ghi thành công; từ chối khởi tạo hoặc ghi đè khi lỗi; lưu `status`/`removedAt` cho tombstone; không mang bí mật khi xuất danh sách công ty. |
| Trạng thái máy & khóa ADMIN đầu tiên | `userData/machine-state.json` | Bản cài Windows | Fail closed (`INTEGRITY_ERROR`/`STORAGE_ERROR`) nếu tệp hỏng/không đọc ghi được; chặn mở lại ngoại lệ ADMIN đầu tiên khi restore kho cũ. |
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
  - Bổ sung LKG (`dgvc-config.json.lkg`), `preflightFolder` (`VOLUME_OFFLINE`/`READ_ONLY`/`NOT_FOUND`), chặn khởi tạo kho trắng khi ổ dữ liệu mất kết nối, khóa ghi `JsonStore`/`SqliteStore` khi mất đường dẫn giữa phiên + kiểm tra ngắt ổ ảo OS `subst` trên Windows (`TC-18`), tombstone `removeCompany` + `init(ATTACH)` xóa binding cũ không nhân bản hồ sơ (`TC-22/23`), và rollback nguyên tử `AppContext.init()` qua mọi pha `NEW`/`ATTACH` (`TC-58`).
- **Auth Migration & Lockout (`app/main/services/AuthService.js`):**
  - Tự đồng bộ lại `firstAdminInstalls` trong `machine-state.json` khi mở lại sau crash giữa commit `_setPassword` và ghi `machine-state.json`; giữ bền `failed_attempts`/`locked_until` và rollback `setLoginMode` không làm rò credential (`TC-63`).
- **G1 (`app/main/electron/installAdmin.js`, `app/main/native/InstallAuth.cs`, `app/main/api/router.js`, `app/main/electron/licenseUpdate.js`):**
  - Chuẩn hóa ma trận mục đích Install Admin (8 action nhạy cảm), mở `public static CheckLogon`, whitelist trường đầu vào `data.restore`, yêu cầu kép `ADMIN` + `fromMainFrame` + `requireInstallAdmin('license.renew')` khi gia hạn giấy phép.
- **License V1.1 & Recovery QA O04-A (`app/main/licensing/manager.js`, `store.js`, `recoveryWire.js`, `licenseGate.js`, `main.js`, `recoveryQa.js`, `expiredRecoveryQa.js`):**
  - Đồng hồ đơn điệu `clock.hakclk` dùng chung toàn máy + **neo mốc `licenseClockMaxSec` trong `machine-state.json`** (`clockAnchor`): nâng cấp mượt `1.12.0 → 1.13.0` (từ bản chưa có clock) và **fail closed `LICENSE_CLOCK_INVALID`** nếu `clock.hakclk` bị xóa sau khi bản `1.13.0` đã neo mốc (`TC-71`, `LC-48`); hoàn nguyên gia hạn `licenseUpdate` nếu `bindCompany` thất bại; cô lập từng hồ sơ `archiveStore` across 3 công ty (`LC-17`); `.recovery-clock.bin` độc lập cho O04-A QA; golden vector V4 (`RC-55`, `LC-01`, `LC-47`); giữ **HAKR1/HAKRA1 production OFF (`VCNB-D05`)**.
- **Storage & Fault Injection (`app/main/repo/SqliteStore.js`, `app/main/services/BackupService.js`):**
  - Bổ sung `SqliteStore.checkpoint()`, rollback `changeFolder` & `migrateStorage` khi `writeConfig` lỗi, ghi nguyên tử `manifest.json` trong `_restore()` và dọn `.part` khi sao lưu gặp `ENOSPC`.
- **G2 & Giao diện (`app/renderer/app.js`, `app/renderer/luxe.css`, `app/renderer/styles.css`, `app/main/electron/main.js`):**
  - Thêm `D.navEpoch` (`STALE_CONTEXT`), khóa bấm lặp `Đổi công ty…`, đưa `autoUpgradeStorage` & `updateFlow` vào `TaskDrain`; sửa tương phản `--hero` (`0` lỗi trên 8 theme).
- **G3 Windows Installer & Harness Production Upgrade (`app/installer/dgvc.nsi`, `app/tests/windows-installer.ps1`, `.github/workflows/release.yml`, `.github/workflows/qa-production-upgrade.yml`, `app/tests/e2e/hak-channel.cjs`, `app/tests/e2e/production-upgrade.cjs`):**
  - `DGVC-Setup-1.13.0.exe` (`publish=false`), `BUILD_INFO.json` + `SHA256SUMS.txt`; harness kênh niêm phong `HAKSEAL1` (RSA-OAEP-256 + AES-256-GCM) nâng cấp cô lập `1.12.0 → 1.13.0` với `owner_gate=false` (preflight tự động + xác minh SHA-256 EXE từ artifact CI) và `owner_gate=true` (chờ phản hồi HAKA4 + `.haksetup` niêm phong từ chủ sở hữu).

### 2.2. Bằng chứng CI mốc & quy trình phê duyệt O07 / O08 / Rollback

- **Mốc CI đã xác minh trên commit `d3b7a93a9ca083e860cc6213f6cfe2ef08bcce83`:**
  - Ubuntu CI (`5/5 success`, `# skipped 0` với Poppler `pdftotext` & Chromium): [Run 47605893148](https://github.com/saoluucvhak-pixel/HAK_VC_NB/actions/runs/47605893148)
  - Windows Candidate (`6/6 success`, `publish=false`): [Run 47605890229](https://github.com/saoluucvhak-pixel/HAK_VC_NB/actions/runs/47605890229) · [Artifact 15970115241](https://github.com/saoluucvhak-pixel/HAK_VC_NB/actions/runs/47605890229/artifacts/15970115241)
  - Sau khi hoàn thiện `TC-18`/`TC-58`/`TC-63`/`TC-71`/`LC-17` và harness `qa-production-upgrade.yml`, toàn bộ suite phải chạy lại và đối chiếu đúng **exact HEAD SHA cuối**.

| Cổng quyết định chủ sở hữu | Nội dung & điều kiện mở cổng | Baseline hoàn nguyên (`Rollback`) |
|---|---|---|
| **`O07` (Merge `main`)** | Chỉ thực hiện khi có phê duyệt `O07` từ chủ sở hữu **sau khi** CI Ubuntu + Windows `publish=false` + `TC-66/LC-16/RC-59` (`owner_gate=true`) & KCS độc lập đạt trên exact HEAD SHA cuối. | `main` giữ nguyên baseline **`v1.12.0`** (`ad730af4a01cec33b10b06ad482c2e9933db7e75`), `DGVC-Setup-1.12.0.exe` (`SHA-256: 918c6cb01c04b4cfaa969efaf3b31fa5725374d4186ef4ec5e9a1b6f6ff708e6`). |
| **`O08` (Tag / Sign / Release / Publish)** | Tách biệt hoàn toàn với `O07`; chỉ dựng release khi chủ sở hữu phê duyệt `v1.13.0` (`G5`) và gắn `publish=true` / ký số theo policy. **[Cập nhật 08/12/2026]** Chủ sở hữu chọn Pre-release nội bộ chưa ký số cho EXE #6 (`356e3f16…4ee0`), tạo từ đúng artifact đã nghiệm thu (không `publish=true`, không dựng lại); xem `docs/PHAT_HANH_NOI_BO_1.13.0.md` và `docs/NGOAI_LE_AUTHENTICODE_PRERELEASE_NOI_BO_1.13.0.md`. | Nếu phát hiện lỗi sau cài `1.13.0`, cài lại `DGVC-Setup-1.12.0.exe` (giữ nguyên dữ liệu, `license.haklic` và backup đã tạo). |

## 3. Giới hạn trung thực & Blockers (G1 / G3 / G4 / G5)

1. **Ca nâng cấp Windows `1.12.0 → 1.13.0` với dữ liệu & giấy phép production đã kích hoạt (`TC-66, LC-16, RC-59`): BLOCKED** chờ chủ sở hữu phản hồi kênh niêm phong `HAKSEAL1` qua workflow `.github/workflows/qa-production-upgrade.yml` (`owner_gate=true`).
2. **HAKR1/HAKRA1 Production (`VCNB-D05`, `TC-49, TC-50, TC-56, RC-01..52, RC-56..57`):** Tiếp tục để **OFF** ở bản phát hành theo đúng chỉ đạo chủ sở hữu; mọi kịch bản O04-A đã nghiệm thu ở phạm vi **QA**.
3. **Ngoài runtime VC_NB (`LC-06..09, LC-25..34, LC-37..41, RC-53..54`):** Thuộc kho dùng chung License Center (`HAK-CapPhep` / `HAK_LICENSE_CENTER_V2.0_RC1.html`); `TC-25, LC-10, LC-11, LC-12` là **N/A** theo phạm vi sản phẩm `com.hakgroup.dgvc`.
4. **Giới hạn phần cứng & môi trường offline (`TC-18`, `TC-71`, `LC-48`):** Đã chứng minh ngắt ổ ảo OS `subst` và neo mốc phát hiện xóa `clock.hakclk` trong `1.13.0`, nhưng rút USB vật lý và chống snapshot toàn đĩa hệ điều hành offline vẫn là giới hạn bất biến của môi trường không mạng.

## Cập nhật Pre-release nội bộ v1.13.0 (08/12/2026)
Release chưa tạo (phiên cloud HTTP 403); workflow `publish-prerelease.yml` (PR #89) chờ phê duyệt. Auto Updater: PASS (test 4/4, Latest=v1.12.0). Authenticode/SmartScreen, 21 mục License Center: NOT_RUN (không đổi). Bằng chứng: commit 1a644fe8, run 47979781922, SHA-256 356e3f16…4ee0.
