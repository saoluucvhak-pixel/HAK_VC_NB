# Hồ sơ trình quyết định O07/O08 — DGVC 1.13.0

Trạng thái: **CHỜ PHÊ DUYỆT CỦA CHỦ SỞ HỮU**. Chưa merge, tag, ký, phát hành; chưa đổi phiên bản; HAKR1/HAKRA1 production TẮT (VCNB-D05).

## 1. Ứng viên và bằng chứng
| Hạng mục | Giá trị |
|---|---|
| PR / Issue | PR #87 (`task/86-v113-checkpoint`) / Issue #86 |
| SHA mã sản phẩm ứng viên (#4) | `55175d6e2d59a2839371c8a948d69b012fd15d25` (sửa KCS-F1 + chặn "xóa cả hai tệp trạng thái"; commit sau chỉ là test/CI/QA/tài liệu). Các ứng viên trước (`92852eb` EXE f8c1230a…, `23c4c0f` EXE ca5c1dee…, `5a2da76` EXE 01fe785e…) **bị thay thế**, không phát hành |
| Release run (Setup, publish=false) | `47819464187`, artifact `16061955555` |
| Preflight run | `47732415563` |
| EXE SHA-256 (chưa ký) | `0e2718029305492a6b4929bfee8a0b6bc13c0dec5d13c588b710ccb0999cf981` (111358020 byte) |
| BUILD_INFO | gitSha 55175d6 · signed=false · hakr1Production=false |
| Hồi quy mã đóng gói (Windows) | run `47738077455`, check-run "QA Final Regression (shipped code)" = success (HEAD `f20c2bc`) |

## 2. Kết quả
- SHA-256 EXE khớp; cài silent cô lập; phiên bản 1.13.0; main/renderer/shared trong app.asar trùng từng tệp với mã nguồn đã kiểm thử.
- Hồi quy trên mã đóng gói: 27 tệp, 143 test đạt, 0 lỗi (localStorage A→B→C→A, admin đầu tiên/race, `.lkg`, RestoreJournal + PID reuse, rollback gián đoạn, bảo toàn databaseId/tài khoản/dữ liệu/giấy phép).
- Giao diện Windows cách ly: mã đóng gói — cài lần đầu → tạo tài khoản → Tổng quan → mở lại → đăng nhập đúng công ty/dữ liệu (cấu hình ổn định, cùng databaseId) → khóa localStorage theo installId → đăng xuất/đăng nhập lại → không lỗi JS (A1–A7). `DGVC.exe` đã cài: khởi động, hiện trang "Kích hoạt phần mềm", không lỗi JS, không sập (B1–B2).
- Nâng cấp production owner-mode (TC-66/LC-16/RC-59/TC-08 PASS) chạy trên 42be968 — bằng chứng lịch sử, không coi là đã kiểm toàn bộ 92852eb.
- KCS độc lập: 6/6 phát hiện đã đóng (`docs/KCS_SAU_PHAT_HIEN_1.13.0.md`).

## 2b. Nghiệm thu giao diện trên `DGVC.exe` chính thức (giấy phép HAK thật, Windows cách ly)
- Run 47784591473, commit harness `8d30d45` (mã sản phẩm vẫn `92852eb`), check-run 146542791890: **ĐẠT 64/64**. Setup SHA-256 `f8c1230a6b87169b8b936f9732a71e9c2bbbfff90ff2ce1cde561d347207b620` được xác minh trước khi cài.
- Giấy phép HAK thật cho 3 công ty (DH, HAKQN, HAK) và 1 lần kích hoạt lại sau cài lại; HAKA4/`.haksetup` chuyển qua kênh niêm phong HAKSEAL1, không đăng dạng văn bản thường.
- Kích hoạt → khởi tạo dữ liệu riêng từng công ty → đăng nhập → nghiệp vụ trên giao diện (import phiếu cân/giao nhận dầu, tính giá, bảng xác nhận khối lượng, xuất PDF, xác nhận + khóa kỳ) cho cả 3 công ty.
- Chuyển công ty B→C→A: mở đúng dữ liệu/installId, `localStorage` và bản nháp không rò rỉ giữa công ty, đăng xuất/đăng nhập lại và đóng/mở lại giữ nguyên dữ liệu, databaseId, tài khoản.
- TC-71 và TC-30: xem `HAK_ACCEPTANCE_MATRIX.md`. KCS độc lập lưu ý: bước "gỡ cài đặt" ở run này là chế độ ACCEPTANCE (không phải đường gỡ thông thường); các assertion TC-71 chỉ kiểm "có cửa sổ kích hoạt", không kiểm mã lỗi.
- Lịch sử trung thực: hai lần chạy trước (47778136575, 47780716163) dừng do lỗi harness thử nghiệm (chọn thẻ công ty; chờ bước 1 trình hướng dẫn), không phát hiện lỗi sản phẩm; mỗi lần phải cấp lại giấy phép do giấy phép gắn máy runner.

## 2c. Ứng viên #4 (55175d6) — kết quả đến nay
- CI trên HEAD `fa78931`: test, test-sqlite, electron, quality, audit, QA Final Regression (mã đóng gói), QA Production Upgrade (preflight cài/nâng cấp/rollback từ 1.12.0, "neutral" = chưa chạy cổng owner), rehearsal Windows đóng gói **81/81** — đều thành công. Ghi chú trung thực: job `electron` trên 55175d6 lỗi một lần ở `electron.smoke.js` (toast import hết thời gian chờ, không liên quan giấy phép), chạy lại thành công.
- **Lỗ hổng thực chất đã sửa:** ở 23c4c0f, xóa đồng thời `clock.hakclk` + `machine-state.json` bị coi như lần đầu ⇒ lùi đồng hồ hệ thống kéo dài được thời hạn. Nay mốc tối thiểu được NHÚNG trong `license.haklic` (bảo vệ DPAPI, chỉ tăng, ghi lại khi chênh ≥ 1 giờ, best-effort). Xóa cả hai tệp ⇒ `LICENSE_CLOCK_INVALID` (khôi phục chỉ bằng giấy phép HAK mới, đồng hồ lùi ⇒ `LICENSE_CLOCK_ROLLBACK`). Nâng cấp từ 1.12.0 (chưa có mốc nhúng) khởi tạo bình thường.
- Test đơn vị: `licensing.clock-recovery.test.js` 18 ca; `npm test` 716 test, 0 lỗi, 5 skipped.
- KCS độc lập (đọc mã + chạy test + RED/GREEN): KCS-F1 **ĐÓNG**; lỗ hổng "xóa cả hai" **ĐÓNG** (RED trên mã cũ 3 ca đỏ #8/#8b/#8c, GREEN 17/17); phát hiện 🟡 "ghi mốc nhúng lỗi chặn người dùng" đã sửa (test #16). Không có phát hiện 🔴/🟠.
## 2d. Nghiệm thu owner-mode trên EXE #4 (giấy phép HAK thật)
- Run 47833822446 (workflow_dispatch mode=owner), check-run 146686081699, head `81a0991` (mã sản phẩm vẫn `55175d6`; KCS xác nhận compare 55175d6…81a0991 không đổi app/main, renderer, shared). Setup SHA-256 `0e2718029305492a6b4929bfee8a0b6bc13c0dec5d13c588b710ccb0999cf981` được harness xác minh trước khi cài. **ĐẠT 80/80**, 7 giấy phép HAK thật qua kênh niêm phong HAKSEAL1 (không đăng văn bản thường).
- Nội dung: kích hoạt 3 công ty, khởi tạo dữ liệu riêng, nghiệp vụ trên giao diện (import, tính giá, PDF, xác nhận + khóa kỳ), chuyển công ty A→B→C→A cô lập localStorage/bản nháp; TC-71: xóa clock / clock hỏng / machine-state hỏng / chỉ xóa machine-state / xóa cả hai ⇒ fail-closed + khôi phục bằng giấy phép mới, giấy phép cũ bị từ chối; TC-30 gỡ/cài lại, dữ liệu 3 công ty nguyên vẹn (databaseId, tài khoản, fingerprint), cài lại buộc xin HAK4 mới.
- Lịch sử trung thực: lượt owner-mode trước (run 47828319577) dừng ở công ty C vì giấy phép được cấp khi đó (`_52`) nhiều khả năng mang hồ sơ công ty B (độ dài mã hóa khác `_53`); suy đoán, chưa giải mã được. Lượt này C được cấp đúng và qua. Nếu lỗi lặp lại, harness đã có chẩn đoán setup.status/cấu hình công ty. Các lần dừng ở C ở lượt trước nữa (47780716163) chưa xác định nguyên nhân.
- KCS độc lập (xem `docs/KCS_SAU_PHAT_HIEN_1.13.0.md`): **TC-71 PASS CÓ ĐIỀU KIỆN**, **TC-30 PASS CÓ ĐIỀU KIỆN**.
- **Chưa có:** ký Authenticode (cần chứng chỉ + người ký + phê duyệt riêng); 21 mục License Center (đầu mối chưa trả lời, NOT_RUN); gỡ cài đặt chế độ thường (xóa registry/lối tắt) trên EXE thật; giấy phép hết hạn/sai công ty trên EXE thật; chỉnh đồng hồ hệ thống thật.

## 3. Giới hạn công bố
- TC-30: PASS có điều kiện (KCS độc lập đã rà, xác nhận lại trên EXE #4) — gỡ/cài chạy ở chế độ ACCEPTANCE (không xóa registry/lối tắt), kích hoạt lại chỉ kiểm cho DH, máy QA cách ly.
- TC-71: **PASS CÓ ĐIỀU KIỆN** (owner-mode EXE #4 + KCS độc lập). Giới hạn công bố: (1) không chống snapshot toàn đĩa VM/OS; chép lại đồng thời bản cũ của `clock.hakclk` và `license.haklic` đưa mốc về thời điểm snapshot; (2) không có nguồn thời gian bên ngoài; (3) mốc nhúng chỉ nâng khi chênh ≥ 1 giờ ⇒ sau khi xóa hai tệp, lùi thêm tối đa ~1 giờ + dung sai 120 giây; (4) từ lúc nâng cấp 1.12.0 đến lần mở đầu tiên chưa có mốc nhúng; (5) xóa cả `license.haklic` buộc phải có giấy phép HAK mới; việc HAK ràng `issuedAt` với đồng hồ thật nằm phía HAK, chưa kiểm; (6) `machine-state.json` hỏng được cách ly, cờ firstAdmin mất (AuthService chặn khi kho đã có tài khoản).
- Giới hạn môi trường kiểm thử: runner Windows đặt mật khẩu bằng `net user` để tự động hóa hộp thoại xác thực bản cài; bước này làm dữ liệu DPAPI không đọc lại được nếu không gọi `LogonUser` một lần trước khi chạy (lỗi môi trường kiểm thử, không phải lỗi sản phẩm — bản dựng không đổi).
- 21 mục License Center NOT_RUN: `docs/HAK_GAP_PACKET_LICENSE_CENTER.md`.
- Chưa ký số (signed=false); HAKR1/HAKRA1 production OFF.

## 4. Quyết định cần có
- **O07:** phê duyệt merge PR #87 vào nhánh chính.
- **O08:** phê duyệt tag/ký/publish 1.13.0 cho đúng EXE SHA-256 ở mục 1. Chỉ sau phê duyệt mới thực hiện; không dựng lại, không tăng phiên bản.
