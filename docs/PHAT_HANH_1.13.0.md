## DGVC 1.13.0

> **Bản Stable nội bộ (chính sách nghiệm thu tinh gọn V4.0). Bộ cài chưa ký số Authenticode, chưa kiểm SmartScreen trên Windows Desktop.** SHA-256 của `DGVC-Setup-1.13.0.exe` xem trong tệp `.sha256` kèm bản phát hành và [`HAK_ACCEPTANCE_MATRIX.md`](../HAK_ACCEPTANCE_MATRIX.md) (lịch sử) và [`HAK_ACCEPTANCE.md`](../HAK_ACCEPTANCE.md). Đối chiếu trước khi cài; không tắt cơ chế bảo vệ của Windows. Giới hạn kiểm chứng: nâng cấp/giữ giấy phép được kiểm trong môi trường QA (khóa QA), **chưa chạy với giấy phép production thật**; 21 mục License Center thuộc phạm vi License Center, không thuộc ứng dụng. Cài đặt, rollback: `docs/PHAT_HANH_NOI_BO_1.13.0.md`.

Bản ứng viên phát hành V1.13.0 nâng cấp trực tiếp từ baseline production `1.12.0` (`ad730af4a01cec33b10b06ad482c2e9933db7e75`, `DGVC-Setup-1.12.0.exe`, SHA-256 `918c6cb01c04b4cfaa969efaf3b31fa5725374d4186ef4ec5e9a1b6f6ff708e6`), giữ nguyên công thức nghiệp vụ vận chuyển, `PRODUCT = 'com.hakgroup.dgvc'`, `appId = 'vn.hakgroup.dgvc'`, khóa công khai V4 chính thức và giữ **HAKR1/HAKRA1 production = OFF**.

### Trọng tâm hoàn thiện trong 1.13.0

1. **G0 — Ownership, LKG, Preflight, Tombstone & ổ ngoài:**
   - Lưu bản sao dự phòng cấu hình đã xác minh (`dgvc-config.json.lkg`), fail closed với trạng thái máy hỏng (`INTEGRITY_ERROR`/`STORAGE_ERROR`), bổ sung preflight chỉ đọc (`preflightFolder`), chặn dựng kho trắng khi ổ dữ liệu ngoại tuyến (`VOLUME_OFFLINE`), và vòng đời hồ sơ tombstone (`removeCompany` / `Gỡ hồ sơ` + gắn lại `ATTACH` bảo toàn `USERS`, backup và danh tính kho).
2. **G1 — Bảo mật IPC, Install Admin & Recovery QA (O04-A):**
   - Chuẩn hóa ma trận mục đích Install Admin (`company.remove`, `data.changeFolder`, `data.restore`, `archive.manage`, `storage.migrate`, `period.lock`, `license.renew`, `auth.manage`), ép `InstallAuth.CheckLogon` `public static` và whitelist payload cho `data.restore` (loại bỏ khóa `fault` qua IPC).
   - Bổ sung khóa thời gian đơn điệu mã hóa (`clock.hakclk` dùng chung toàn máy cho V4 và `.recovery-clock.bin` cho Recovery QA), hoàn nguyên giao dịch gia hạn giấy phép (`licenseUpdate.js`) và xác minh golden vector tĩnh HAK V4 + contract HAKR1/HAKRA1 QA.
3. **Storage & Sao lưu/Khôi phục an toàn:**
   - Siết `SqliteStore.checkpoint()` phát hiện `PRAGMA wal_checkpoint(TRUNCATE)` bận (`busy > 0`), hoàn nguyên `changeFolder` & `migrateStorage` khi `writeConfig` hoặc mở kho mới lỗi, ghi nguyên tử `manifest.json` trong `_restore()` và dọn tệp `.part` khi sao lưu gặp lỗi ghi/đổi tên.
4. **G2 & Giao diện người dùng:**
   - Ngăn phản hồi IPC đến trễ sau khi chuyển màn hình hoặc đổi công ty bật toast/lỗi nhầm (`D.navEpoch` / `STALE_CONTEXT`), khóa bấm lặp trên menu `Đổi công ty…`, đưa `autoUpgradeStorage` và `checkForUpdate`/`downloadUpdate` vào `TaskDrain`.
   - Khắc phục hoàn toàn lỗi tương phản trên theme `--hero` (Sáng/Tối ở cả 4 bảng màu `luxe`, `classic`, `neutral`, `champagne` và khối `.gate .gl .install`), đạt **0 lỗi** trong `ui.contrast-scan.e2e.test.js`.
5. **G3 — Bộ cài Windows & hồ sơ nghiệm thu:**
   - Tăng phiên bản lên `1.13.0` (`DGVC-Setup-1.13.0.exe`), bổ sung kiểm tra tiến trình `DGVC.exe` đang chạy trong cả `.onInit` (cài đặt) lẫn `un.onInit` (gỡ cài đặt) của `dgvc.nsi`, và sinh `BUILD_INFO.json` + `SHA256SUMS.txt` cùng tệp `.sha256` trong `.github/workflows/release.yml` (`publish=false`).
