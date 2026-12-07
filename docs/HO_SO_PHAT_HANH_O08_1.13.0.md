# Hồ sơ trình quyết định O07/O08 — DGVC 1.13.0

Trạng thái: **CHỜ PHÊ DUYỆT CỦA CHỦ SỞ HỮU**. Chưa merge, tag, ký, phát hành; chưa đổi phiên bản; HAKR1/HAKRA1 production TẮT (VCNB-D05).

## 1. Ứng viên và bằng chứng
| Hạng mục | Giá trị |
|---|---|
| PR / Issue | PR #87 (`task/86-v113-checkpoint`) / Issue #86 |
| SHA mã sản phẩm ứng viên MỚI | `23c4c0fdac2d9d0da7ddc24e662b6fd69f00c2d0` (sửa KCS-F1 theo chỉ đạo chủ sở hữu; commit sau chỉ là test/CI/tài liệu). Ứng viên cũ `92852eb` (EXE f8c1230a…) **bị thay thế**, không dùng để phát hành |
| Release run (Setup, publish=false) | `47797619986` (CI 5/5 xanh), artifact `16051530617` |
| Preflight run | `47732415563` |
| EXE SHA-256 (chưa ký) | `ca5c1dee0f8fd6add8286d65c638249b8d6234c9748a976d547ec0a713178b3d` (111310171 byte). Cũ, bị thay thế: `f8c1230a…` |
| BUILD_INFO | gitSha 23c4c0f · signed=false · hakr1Production=false |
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

## 2c. Ứng viên MỚI (23c4c0f) — kết quả đến nay
- CI trên 23c4c0f: test, test-sqlite, electron, quality, audit đều thành công. Hồi quy mã đóng gói trên EXE mới (check "QA Final Regression") = success; preflight cài đặt/nâng cấp/rollback từ 1.12.0 trên EXE mới: success (kết luận "neutral" = chưa chạy cổng owner).
- Test đơn vị mới `licensing.clock-recovery.test.js` 15 ca + kịch bản Electron 14; rehearsal Windows trên bản QA đóng gói: 71/71 (gồm khôi phục bằng giấy phép mới, từ chối giấy phép cũ, nhật ký khôi phục).
- KCS độc lập (đọc mã + chạy test): trên mã cũ 92852eb 9/15 ca ĐỎ (không có đường khôi phục), trên 23c4c0f 15/15 XANH, `licensing*.test.js` 63/63. Kết luận **KCS-F1: ĐÓNG** trong phạm vi module. Ghi chú nhỏ: nhật ký kiểm toán nuốt lỗi ghi; lỗi thô nếu đổi tên machine-state.json bị EACCES (vẫn fail-closed); log chứa MST/hạn giấy phép.
- **CHƯA có**: chạy owner-mode TC-71/TC-30 trên chính EXE mới `ca5c1dee…` với giấy phép HAK thật (cần cấp lại giấy phép do giấy phép gắn máy runner); KCS đối với EXE cuối; ký Authenticode.

## 3. Giới hạn công bố
- TC-30: PASS có điều kiện (KCS độc lập đã rà) — gỡ/cài chạy ở chế độ ACCEPTANCE (không xóa registry/lối tắt), kích hoạt lại chỉ kiểm cho DH, máy QA cách ly.
- TC-71: **PARTIAL (chờ owner-mode trên EXE mới)** — KCS-F1 đã sửa và KCS độc lập đóng ở mức module; còn thiếu bằng chứng EXE đóng gói + giấy phép thật. Giới hạn công bố: không chống snapshot toàn đĩa VM/OS; không có nguồn thời gian ngoài; xóa cả `clock.hakclk` lẫn `machine-state.json` ≡ lần đầu/nâng cấp từ 1.12.0; `machine-state.json` hỏng được cách ly và mất cờ firstAdmin (đã được AuthService chặn khi kho đã có tài khoản).
- Giới hạn môi trường kiểm thử: runner Windows đặt mật khẩu bằng `net user` để tự động hóa hộp thoại xác thực bản cài; bước này làm dữ liệu DPAPI không đọc lại được nếu không gọi `LogonUser` một lần trước khi chạy (lỗi môi trường kiểm thử, không phải lỗi sản phẩm — bản dựng không đổi).
- 21 mục License Center NOT_RUN: `docs/HAK_GAP_PACKET_LICENSE_CENTER.md`.
- Chưa ký số (signed=false); HAKR1/HAKRA1 production OFF.

## 4. Quyết định cần có
- **O07:** phê duyệt merge PR #87 vào nhánh chính.
- **O08:** phê duyệt tag/ký/publish 1.13.0 cho đúng EXE SHA-256 ở mục 1. Chỉ sau phê duyệt mới thực hiện; không dựng lại, không tăng phiên bản.
