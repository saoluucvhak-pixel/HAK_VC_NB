# CHANGELOG — DGVC (Đơn giá vận chuyển dăm)

Tất cả thay đổi đáng chú ý của dự án được ghi nhận tại đây. Phiên bản production baseline là **1.12.0**.

## [1.13.0] — Pre-release nội bộ (chưa tạo — chờ phê duyệt)
- Thêm workflow `publish-prerelease.yml` (PR #89) tạo Pre-release `v1.13.0` từ artifact run `47979781922` (SHA-256 `356e3f16c71af7c04e47b96e5bb95680907a9582d639b6abb9518d89ad2c4ee0`), không Latest, không build lại; Latest giữ `v1.12.0`.
- Thêm test Auto Updater: Pre-release không được đề xuất cho máy 1.12.0.
- Ứng viên #8 (SHA-256 `94e1f8c304f1fd96c372789313c8025ff072b04cac7963c96702f588bf6a1c19`, run 48030830900): sửa 4 lỗi dữ liệu không hợp lệ + 6 lỗi bố cục mẫu in + Excel 'lần tính'; 8 advisory dependency → 0; Artifact Attestation; test License Center RC1.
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
