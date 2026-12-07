# Xử lý 6 phát hiện KCS còn mở — DGVC 1.13.0 (PR #87)

Mỗi mục: tái hiện → đường mã gây lỗi → sửa → kiểm thử. Kết quả "đã xử lý" nghĩa là có test đỏ trước/xanh sau hoặc có test bảo vệ mới.

| # | Phát hiện | Kết luận | Sửa chính | Kiểm thử |
|---|---|---|---|---|
| 1 | `localStorage` renderer dùng chung giữa các công ty | **Đã xử lý** | `app/renderer/lsScope.js` (mới): mọi khóa nhạy cảm (`dgvc.lastUser`, `dgvc.sf.last.*`, `hak.sf.presets*`, `hak.rf.presets`) gắn `@<installId>`; chưa biết công ty thì không đọc/ghi; khóa chung cũ được chuyển một lần cho công ty đầu tiên mở sau nâng cấp rồi xóa. `gate.js`, `data.js`, `rentreport.js`, bộ lọc thông minh dùng `D.ls` / `D.scopedStorage()`. theme/skin/nav là tùy chọn máy, giữ dùng chung. | `renderer.ls-scope.test.js` (A→B→C→A, mở lại ứng dụng, khóa cũ, localStorage bị chặn, làm sạch id); `ui.login-mode.e2e.test.js` (khóa theo công ty trong Chromium) |
| 2 | Cờ `storageUpgrade` toàn cục | **Đã xử lý** | `AppContext._storageUpgradeRecord`: trạng thái JSON→SQLite ghi theo công ty (`companies[mst].storageUpgrade`); bản cài cũ chưa có MST ghi kèm `folder`; cờ toàn cục cũ của công ty có MST bị bỏ qua. Trước đây A "failed" làm B bị bỏ qua nâng cấp. | `company.registry.test.js` (2 test mới; đỏ trên mã cũ, xanh sau sửa), `storage.default.test.js` |
| 3 | Race `firstAdminOpen` | **Đã xử lý** | `AuthService.setFirstPassword`: điều kiện ngoại lệ "ADMIN đầu tiên không cần mã" được kiểm LẠI trong giao dịch tuần tự (`guard`). Trước đây hai yêu cầu đồng thời cùng thấy "bản cài mới" và cả hai đặt được mật khẩu không mã. Nhiều tiến trình: đã chặn bởi `requestSingleInstanceLock` và khóa thư mục `.lock`. | `auth.first-admin-race.test.js` (đỏ: 2 ADMIN cùng lọt; xanh sau sửa) + `auth.*` hiện có |
| 4 | UI phục hồi `.lkg` | **Đã xử lý** (trước đây KHÔNG có giao diện: chỉ có hàm, cấu hình hỏng → app thoát) | `main/electron/configRecovery.js` + nối vào `main.js`: cấu hình hỏng và có `.lkg` hợp lệ → hộp thoại nêu từng công ty (tên, MST, thư mục, có dữ liệu không), công ty đang mở, thời điểm sao lưu; chỉ khôi phục khi đồng ý; tệp hỏng được giữ (`.corrupt-<thời gian>`); `.lkg` hỏng/sai định dạng/không có thì không đưa lựa chọn; công ty đã gỡ không liệt kê; giấy phép và đối chiếu MST vẫn chạy sau đó. `inspectLkgConfig` trả `AppError` thay vì ném lỗi thô. | `config.lkg-recovery.test.js` (5 test) |
| 5 | Tiền tố băm `AUDIT_LOG` (harness nâng cấp) | **Đã xử lý** (phát hiện nằm ở harness, không phải mã sản phẩm: trước đây chỉ so số dòng) | `fingerprint-compare.cjs`: `auditRowHashes` + `compareAuditPrefix` — phần đầu nhật ký sau nâng cấp phải trùng từng dòng, đúng thứ tự; ghi đè đầu + thêm dòng, cắt đầu, đảo thứ tự đều bị bắt. Dùng trong `production-upgrade.cjs`. Sản phẩm không có tính năng "xác thực chuỗi nhật ký"; `AUDIT_LOG` chỉ ghi thêm qua `tx.audit`. | `hak-channel.test.js` |
| 6 | Tái sử dụng PID khi restore | **Đã xử lý** | `RestoreJournal.restoreOwnerAlive`: PID đơn thuần không còn là bằng chứng. Khi PID tồn tại phải đối chiếu thời điểm bắt đầu tiến trình (Linux `/proc`, Windows `Get-Process`, macOS `ps`): tiến trình sinh ra SAU khi nhật ký được tạo (dung sai 5 giây) = PID bị dùng lại, chủ cũ đã chết (trước đây kẹt `DATA_LOCKED` mãi). Không so với `uptime` của chính chủ (KCS 🟡: lệch đồng hồ có thể coi nhầm chủ còn sống là đã chết). Không xác minh được → coi còn sống (an toàn). Chủ thật là tiến trình khác vẫn bị chặn; khóa thư mục `.lock` vẫn là cơ chế chính. | `restore.pid-reuse.test.js` (8 test, gồm tiến trình thật); `backup.restore-journal`, `restore.windows-phases`, `backup.restorefile` |

Ghi chú phạm vi: không đổi khóa công khai, Product ID, App ID, HAK V4, chính sách giấy phép; HAKR1/HAKRA1 production vẫn TẮT; không đổi phiên bản mục tiêu 1.13.0.

## KCS độc lập trên `d2cb383` (6/6 ĐÓNG, không 🔴) và ghi chú 🟡 đã xử lý
- Bỏ so sánh `startedAtMs` ở `restoreOwnerAlive` (rủi ro coi nhầm chủ còn sống là đã chết); chỉ giữ điều kiện tiến trình sinh sau nhật ký.
- `gate.js` màn đăng nhập gọi `D.setLsScope(st.installId)` (phòng thủ).
- `offerConfigRecovery` bỏ qua khi `ENROLL_INSTALL` (cài đặt im lặng không bị treo ở hộp thoại; thoát như trước).
- Còn ghi nhận (không sửa, có chủ đích): `processStartMs` có thể trả `null` (AppLocker/PowerShell chậm) → giữ nhật ký, an toàn nhưng cần xử lý tay; di trú khóa localStorage cũ gán cho công ty đầu tiên sau nâng cấp (chỉ tên đăng nhập gần nhất + bộ lọc đã lưu, không phải dữ liệu nghiệp vụ).

## KCS độc lập — TC-30 / TC-71 trên EXE chính thức (run 47784591473, HEAD 32a4224)
- **TC-30:** đủ bằng chứng cho dữ liệu 3 công ty và chính sách kích hoạt lại; PASS có điều kiện. Chữ "gỡ cài đặt chính thức" đã sửa: run dùng chế độ ACCEPTANCE (bỏ xóa registry/lối tắt), và `--enroll-install` do harness tự gọi vì NSIS bỏ qua khi `/S`.
- **TC-71:** chưa đủ để PASS. **KCS-F1 (trung bình):** mất `clock.hakclk` trên máy đã neo mốc ⇒ nạp giấy phép mới cũng bị `LICENSE_CLOCK_INVALID` (`manager._openPending` gọi `_verifyMonotonicClock` trước khi mở tệp; `store.readClock` ném lỗi); màn hình hướng dẫn "kích hoạt lại theo policy HAK" nhưng không có đường kích hoạt lại. KCS tái hiện bằng test thăm dò (đã xóa, repo không đổi). **KCS-F2:** assertion TC-71 yếu (chỉ kiểm cửa sổ kích hoạt, không kiểm mã lỗi; không có ca "không tạo trạng thái cho phép quá hạn"). **KCS-F3 (thấp):** neo mốc ở `machine-state.json` dạng JSON thường; xóa cả hai tệp ⇒ như lần đầu; chưa thử.
- Giới hạn công bố: không chống snapshot toàn đĩa VM/OS; không có nguồn thời gian bên ngoài (`Date.now()`, lệch cho phép 120 giây).
- Lỗi không được sửa trong phiên này: mã sản phẩm đóng băng ở `92852eb`; sửa KCS-F1 đổi mã sản phẩm và SHA-256 EXE, cần quyết định của chủ sở hữu.

## KCS độc lập — đóng KCS-F1 (HEAD c49857c, mã sản phẩm 23c4c0f)
- Người thực hiện: tác tử KCS độc lập (dgvc-reviewer, chỉ đọc + chạy test). Phương pháp: chép `licensing.clock-recovery.test.js` vào worktree 92852eb (RED: 9/15 đỏ, 6 ca fail-closed vẫn xanh) rồi chạy trên 23c4c0f (GREEN: 15/15; `licensing*.test.js` 63/63).
- Kết luận: **KCS-F1 ĐÓNG** (khôi phục chỉ bằng giấy phép HAK mới đã xác minh; không lùi mốc; rollback/future-clock không khôi phục được; giấy phép cũ phát lại bị từ chối; `check()`/preview/verify không ghi; ngắt giữa chừng không để máy ở trạng thái mở khi thiếu mốc).
- Phát hiện nhỏ (không chặn): nhật ký kiểm toán nuốt lỗi ghi; EACCES khi cách ly machine-state.json cho lỗi thô (vẫn fail-closed); log chứa MST/hạn.
- KHÔNG đủ bằng chứng: Windows thật (antivirus khóa tệp, DPAPI ACL), Electron thật cho nhánh `clockAnchor.reset`, phía HAK kiểm ngày cấp. Cần chạy owner-mode trên EXE mới để đóng.

## KCS độc lập — lỗ hổng "xóa cả hai tệp trạng thái" (mã sản phẩm 5a2da76 → sửa thêm 55175d6)
- Phát hiện (nội bộ khi rà TC-71): ở 23c4c0f xóa `clock.hakclk` + `machine-state.json` được coi như lần đầu ⇒ lùi đồng hồ để kéo dài thời hạn. Sửa: mốc nhúng `clockFloor` trong `license.haklic`.
- KCS độc lập: RED trên mã trước sửa (#8, #8b, #8c đỏ), GREEN sau sửa (17/17; `licensing*` + `recovery*` 80/80). Kết luận **ĐÓNG** cho kịch bản đã công bố. Phát hiện 🟡: ghi mốc nhúng lỗi (EPERM/đĩa đầy) làm `check()` trả lỗi ⇒ **đã sửa** ở 55175d6 (best-effort, test #16); lỗi cách ly `machine-state.json` (EACCES) nay báo rõ.
- Giới hạn còn lại (KCS xác nhận là giới hạn offline, không phải lỗ hổng mới): chép lại đồng thời bản cũ license.haklic + clock.hakclk; cửa sổ hẹp ngay sau nâng cấp 1.12.0; hành vi HAK phát giấy phép mới chưa kiểm.
- KHÔNG đủ bằng chứng: Windows thật (DPAPI, antivirus giữ tệp), khóa single-instance giữa `_bumpLicenseFloor` và `save`. Cần owner-mode trên EXE #4.

## KCS độc lập — owner-mode trên EXE #4 (run 47833822446, check-run 146686081699)
- Người thực hiện: tác tử KCS độc lập (dgvc-reviewer, chỉ đọc). Phạm vi: đối chiếu 80/80 kết quả với harness `exe-acceptance.cjs` và compare 55175d6…81a0991 (9 tệp, không có app/main|renderer|shared). Không tải/băm lại artifact (chỉ đọc hash do harness ghi).
- **Kết luận: TC-71 ĐỦ BẰNG CHỨNG → PASS CÓ ĐIỀU KIỆN; TC-30 PASS CÓ ĐIỀU KIỆN.**
- Mục yếu cần ghi nhận: (1) "chỉ xóa machine-state.json" chỉ kiểm cửa sổ hiện, không kiểm nội dung mốc; (2) "clock mới + clock-recovery.log" chỉ kiểm tồn tại; (3) "mở lại sau khôi phục/cài lại" chỉ kiểm cửa sổ; (4) "giấy phép cũ bị từ chối" là do sai mã yêu cầu; (5) sau TC-71 chỉ kiểm lại dữ liệu công ty A.
- Khoảng trống: gỡ cài đặt chế độ thường; giấy phép hết hạn/sai công ty trên EXE thật; chỉnh đồng hồ hệ thống thật/nguồn thời gian ngoài; máy production; snapshot VM/OS.

