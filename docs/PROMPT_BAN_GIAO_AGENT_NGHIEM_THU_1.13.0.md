# Prompt bàn giao — Hoàn thiện nghiệm thu HAK_VC_NB / DGVC 1.13.0 (PR #87)

Bạn là agent tiếp quản. Repo: `saoluucvhak-pixel/HAK_VC_NB`, nhánh `task/86-v113-checkpoint`, PR #87, Issue #86. Mã nguồn Electron ở `app/`. Ngôn ngữ làm việc: tiếng Việt. GitHub chỉ qua `gh api` REST (GraphQL, `gh pr`, `gh issue` bị chặn). Nhánh phát triển được phép commit/push; mọi bình luận/PR/commit do agent đăng đều bị hệ thống tự gắn chân trang.

## 1. Trạng thái hiện tại (tại thời điểm bàn giao)
- HEAD nhánh: `aa6eba4` (commit trước đó: `c61e6e3` công cụ HAKSEAL1 v2; `1f99a71`, `bd69306`, `fc1ac68` sửa harness). Kiểm lại bằng `git fetch` — HEAD có thể đã đổi.
- Ứng viên đã dựng gần nhất: Release (Windows) `publish=false` run `47637106224` (SHA `bd69306`, artifact `15982593118`, EXE SHA-256 `cb0737cc…ea74`), trước đó run `47610787493` (SHA `7cda7e1`, artifact `15971234250`, SHA-256 `2432bf14…7536`). **Không còn khớp HEAD**: phải dựng lại trên SHA cuối trước khi nghiệm thu.
- Run Release `47640890588` (trên `c61e6e3`) đang queued/chạy lúc bàn giao; CI trên `aa6eba4` queued. Chờ kết quả, không coi là ứng viên cuối.
- QA Production Upgrade **preflight** đã đạt trên `bd69306` (install 1.12.0 → upgrade 1.13.0 → repair → rollback). **Owner-mode chưa chạy thành công** (xem mục 4). Check-run preflight giờ chỉ ra `neutral` ("PREFLIGHT ONLY").
- Ma trận `HAK_ACCEPTANCE_MATRIX.md`: 210 tiêu chí = 116 PASS, 69 PARTIAL, 21 NOT_RUN, 0 BLOCKED, 4 N/A (TC-66/LC-16/RC-59/TC-08 đã PASS bằng run production 47727928882). Không giao lại 30 tiêu chí nghiệp vụ đã đạt.
- v1.12.0 đã phát hành (SHA-256 `918c6cb0…08e6`); không đụng.

## 2. Chỉ đạo của chủ sở hữu (bắt buộc tuân thủ)
1. **Tách ba phạm vi:** A SOURCE (mã nguồn, bảo mật, nghiệp vụ, migration, backup/restore/rollback, không cần giấy phép), B QA (khóa QA duyệt, cách ly, bộ cài QA; khóa QA không vào bản production), C PRODUCTION (chỉ tiêu chí bắt buộc chứng minh trên EXE production). Chi tiết: `docs/HAK_PHAM_VI_NGHIEM_THU_1.13.0.md`.
2. **Chốt ứng viên trước khi xin cấp phép:** sửa xong, SHA chốt, full CI xanh, dựng `publish=false`, đối chiếu `BUILD_INFO`/`SHA256SUMS`/EXE, KCS độc lập kiểm, viết sẵn kịch bản production. **Chỉ sau đó** mới tạo phiên yêu cầu `HAK4`. Không tạo phiên cấp phép khi ứng viên còn đổi; **không lặp vòng build → cấp phép → sửa code → cấp phép lại.**
3. **Cấp phép đúng một lần, đợt cuối:** một phiên Windows cách ly ổn định, đủ thời gian cho toàn bộ kịch bản (kích hoạt 1.12.0 production → tạo dữ liệu → nâng cấp 1.13.0 → kiểm giấy phép/clock/databaseId/tài khoản/dữ liệu → repair → reinstall → rollback → hết hạn giữa phiên). Không sao chép định danh thiết bị, không vô hiệu kiểm tra giấy phép. Chủ sở hữu chỉ: nhận `HAK4` → cấp giấy phép bằng License Center → chuyển `HAKA4` + `.haksetup` qua kênh riêng (phiên chat). **Agent làm hết phần còn lại** (dispatch, lấy mã, niêm phong, đăng, theo dõi, hết hạn, báo kết quả). Không bắt chủ sở hữu mã hóa/niêm phong/đăng bình luận/canh runner/xử lý lỗi định dạng.
4. Chưa có giấy phép production: hoàn thành SOURCE + QA, ghi đúng tiêu chí thiếu bằng chứng production, **không tự PASS**, không dừng dự án, trình một lần khi sẵn sàng.
5. Được tự sửa code/test/harness/workflow, commit, push, chạy CI trên nhánh ứng viên, không xin duyệt từng thao tác.
6. **Giới hạn cứng:** không đổi public key, Product ID (`com.hakgroup.dgvc`), App ID (`vn.hakgroup.dgvc`), HAK V4, chính sách cấp phép. Giữ HAKR1/HAKRA1 production **OFF** (`VCNB-D05`). Không tự tăng version (1.13.0 đã đủ, căn cứ `VCNB-D01` — xác minh có trong candidate, không bump thêm), không merge (`O07`), tag/sign/release/publish (`O08`) — các việc này cần chủ sở hữu duyệt riêng. Không bao giờ đăng `HAKA4`/`.haksetup`/khóa riêng/`.hakkey` dạng rõ vào Issue, PR, repo, artifact, log. Xóa bình luận không phải biện pháp bảo mật.

## 3. Việc cần làm (theo thứ tự)
1. `git fetch`, xác nhận HEAD, trạng thái CI (`gh api repos/saoluucvhak-pixel/HAK_VC_NB/commits/<sha>/check-runs`). Sửa bất kỳ CI đỏ nào là lỗi gốc, không skip/disable test.
2. **Hoàn thiện ma trận 210 tiêu chí** (`HAK_ACCEPTANCE_MATRIX.md`, `HAK_PROGRESS.md`, `HAK_CONFORMANCE_REPORT.md`): cập nhật cột "Phần còn thiếu"/phạm vi theo bảng phân loại trong `docs/HAK_PHAM_VI_NGHIEM_THU_1.13.0.md`; không đổi trạng thái thành PASS khi thiếu bằng chứng:
   - Production bắt buộc (một phiên cuối): `TC-66`, `LC-16`, `RC-59`, `TC-08`, `TC-30`, `TC-71`.
   - HAKR1 production OFF theo D05 (`TC-49/50/56`, `LC-19..23`, `LC-44`, `RC-01..52`, `RC-56/57/60`): giữ PARTIAL, ghi rõ lý do.
   - `TC-18`: ghi giới hạn USB vật lý. `TC-69`: đóng bằng KCS độc lập trên SHA cuối.
3. **Gap packet License Center dùng chung** cho 21 NOT_RUN (`LC-06..09`, `LC-25..34`, `LC-37..41`, và `LC-04`): lập một tài liệu đề nghị chủ repo License Center cung cấp CI/SHA; không kiểm tay trong VC_NB.
4. Hoàn thiện hồ sơ **G0–G5** theo trạng thái trung thực (G3 BLOCKED ở TC-66/LC-16/RC-59; G5 chờ O07/O08).
5. **Kiểm thử SOURCE/QA** còn mở: bảo mật (IPC, quyền), nghiệp vụ (giữ nguyên công thức và `.dgvc` đối tác), backup/restore/rollback JSON & SQLite, migration; bộ cài + checksum (NSIS `/WX`, `-ProductionCheck -Isolated`). Chạy `cd app && npm test` và e2e (`xvfb-run`).
6. **Mời KCS độc lập** rà delta và 210 ID đúng SHA cuối (không tự nghiệm thu mình). Dùng `dgvc-reviewer` hoặc người khác, chỉ đọc.
7. Khi toàn bộ điều kiện mục 2.2 đạt: dựng `Release (Windows) publish=false` trên SHA cuối (`gh api -X POST repos/<repo>/actions/workflows/release.yml/dispatches -f ref=task/86-v113-checkpoint -F 'inputs[publish]=false'`), đối chiếu `BUILD_INFO.gitSha`, `appAsarSha256`, `SHA256SUMS`, EXE; rồi mới làm bước 8.
8. **Phiên production cuối (một lần):** dispatch `qa-production-upgrade.yml` với `owner_gate=true`, `run_id`, `artifact_id` của bản dựng trên SHA cuối, `issue_number=86` (workflow dispatch từ chối nếu `run.head_sha` ≠ HEAD và harness từ chối nếu `BUILD_INFO.gitSha` ≠ SHA). Lấy `[HAK-SEAL-REQUEST]` trên Issue #86 (chứa `HAK4`, session, hạn, khóa SPKI một lần), gửi mã `HAK4` cho chủ sở hữu **trong chat**. Nhận `HAKA4` + `.haksetup` qua chat, niêm phong và đăng:
   `HAK_REPLY_CODE=HAKA4.… node app/tests/e2e/seal-reply.cjs --session <id> --pub <SPKI> --setup <file> --post 86`
   (token được harness chấp nhận kể cả khi GitHub thêm chân trang; envelope có AAD theo phiên + `session/reqHash/exp/nonce`). Theo dõi đến khi kết thúc, ghi bằng chứng đúng SHA. Check-run chỉ `success` khi owner-mode hoàn tất; preflight chỉ `neutral`. Thiết lập `ownerGate: true` trong `.github/qa/production-upgrade.json` **không** cần thiết khi dùng dispatch.
9. Báo cáo **một lần** trên Issue #86 kèm gói phê duyệt `O07/O08` (SHA ứng viên, SHA-256, kết quả CI/QA, ma trận, rollback về 1.12.0). Không merge/tag/publish.

## 4. Bài học đã gặp — đừng lặp lại
- `app.asar` đã bị electron-builder bỏ khóa `build` trong `package.json`; so `appId` với `app/package.json`, không với asar. `@electron/asar` cache header theo đường dẫn → gọi `asar.uncacheAll()` trước khi đọc sau nâng cấp.
- Selector kích hoạt trong owner-mode: `#check`, `#import` (không phải nút "Xác nhận"/"Nạp file"); sau import cửa sổ kích hoạt tự đóng → chờ cửa sổ chính/`company-picker`. **Các bước owner-mode sau kích hoạt (kiểm `clock.hakclk`, `licenseClockMaxSec`, tài khoản, databaseId) chưa từng chạy thật** — rà kỹ trước phiên cuối vì mỗi lần hỏng là một lần cấp phép lại.
- Footer tự gắn khiến bình luận niêm phong bị bỏ qua (phiên `kY7HrgbFQLhBKtYK` hỏng vì lý do này). Đã sửa bằng regex tìm token; **chưa kiểm trên runner thật**, nên nên chạy thử bằng một self-test trong preflight (đăng phong bì giả bằng khóa tạm của chính phiên, nhưng không dùng giấy phép thật) trước phiên cuối.
- Mã `HAK4` gắn với runner; runner mới = mã mới = phải cấp lại. Vì vậy chỉ một phiên cuối.
- Tránh `sleep` dài trong lệnh; dùng chạy nền hoặc để subscribe PR đánh thức (`subscribe_pr_activity` PR #87).

## 5. Tệp tham chiếu
`docs/HAK_PHAM_VI_NGHIEM_THU_1.13.0.md` · `docs/HAK_QA_OWNER_CHANNEL.md` (đặc tả kênh dùng chung 7 repo, chưa triển khai sang repo khác khi chưa kiểm định tương thích) · `app/tests/e2e/{production-upgrade,hak-channel,seal-reply}.cjs` · `app/tests/hak-channel.test.js` · `.github/workflows/{qa-production-upgrade,release,ci}.yml` · `.github/qa/production-upgrade.json` · `HAK_ACCEPTANCE_MATRIX.md`, `HAK_PROGRESS.md`.
