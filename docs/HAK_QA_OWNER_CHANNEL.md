# Quy trình cấp phép kiểm thử production (HAKSEAL1 v2) — đặc tả dùng chung 7 repo HAK

Trạng thái: áp dụng cho HAK_VC_NB; **chưa** triển khai sang repo khác cho đến khi kiểm định tương thích (cần chạy lại bộ test `hak-channel` và một phiên owner-mode ở từng repo).

## Trách nhiệm
- **Chủ sở hữu (3 bước):** (1) nhận mã yêu cầu `HAK4.` do agent chuyển; (2) cấp giấy phép bằng License Center → `HAKA4.…` + `.haksetup`; (3) chuyển hai thứ đó cho agent qua kênh riêng đã duyệt (phiên chat riêng). Không phải mã hóa, đăng bình luận, canh giờ, xử lý định dạng.
- **Agent:** dispatch workflow, lấy mã yêu cầu, niêm phong, đăng, theo dõi, xử lý hết hạn và báo kết quả.

## Luồng
1. Agent build `Release (Windows) publish=false` trên đúng HEAD; dispatch `QA Production Upgrade` với `owner_gate=true`. Workflow dispatch **từ chối** nếu `run.head_sha` ≠ HEAD của ref, và harness từ chối nếu `BUILD_INFO.gitSha` ≠ SHA đó.
2. Runner cài 1.12.0 cô lập, sinh `HAK4.`, tạo cặp RSA-2048 tạm (khóa riêng chỉ trong bộ nhớ runner) và đăng `[HAK-SEAL-REQUEST]` (session, hạn, `reqHash`, khóa công khai SPKI).
3. Agent chạy `HAK_REPLY_CODE=HAKA4.… node app/tests/e2e/seal-reply.cjs --session <id> --pub <SPKI> --setup <file> --post 86`.
4. Runner nhận, xác thực, kích hoạt, nâng cấp, repair/rollback, dọn dẹp.

## Bảo mật phong bì
- RSA-OAEP-256 bọc khóa AES-256-GCM; **AAD = `HAKSEAL1|<session>`** nên phong bì không chuyển được sang phiên khác.
- Payload bắt buộc: `session`, `reqHash` (SHA-256 mã HAK4 yêu cầu), `exp` (epoch giây, ≤ 2 giờ), `nonce`, `replyCode` (HAKA4.), `setupBase64`. Runner loại bất kỳ payload sai phiên / sai mã yêu cầu / hết hạn / thiếu nonce.
- Chỉ nhận bình luận của tác giả trong `HAK_SEAL_AUTHORS`; chống phát lại bằng IV theo phiên và khóa tạm duy nhất mỗi phiên.
- Token được tìm trong bình luận, chịu được chân trang GitHub tự thêm (nguyên nhân lỗi phiên `kY7HrgbFQLhBKtYK`); bảo mật dựa vào AEAD + xác thực payload, **không** dựa vào định dạng hay việc xóa bình luận.
- Hết hạn: runner sửa bình luận yêu cầu thành "ĐÃ HẾT HẠN" và kết thúc lỗi; cần phiên mới.
- Dọn dẹp: `.haksetup` tạm ghi ở `RUNNER_TEMP` (quyền 0600 chỉ có tác dụng trên Linux/macOS; trên Windows dựa vào xóa trong `finally` và bước dọn) và xóa trong `finally`; bước workflow `if: always()` xóa `haksetup-*.haksetup` và `isolated-home`; không có `HAKA4`/`.haksetup` dạng rõ trong Issue, log (đã `add-mask`), artifact hay repo. Artifact chỉ gồm `results.json`, `manifest-check.json`, `preflight.txt`, `channel-request.json`.
- Phân trang bình luận Issue (tối đa 10 trang × 100).

## Kết luận check-run
Harness ghi `complete:true` vào `results.json` chỉ ở cuối; lỗi giữa chừng ghi mục `LỖI HARNESS` và `complete:false` → `failure`. `success` còn cần đủ các bước bắt buộc (kích hoạt thật, giữ kích hoạt sau nâng cấp, đối chiếu dữ liệu theo bảng, repair, rollback). Preflight mô phỏng đoạn tạo/đối chiếu dữ liệu (không cần giấy phép) để lộ lỗi sớm.
`QA Production Upgrade Verification`: `success` **chỉ** khi owner-mode chạy xong với "Kích hoạt production thật" đạt và mọi assertion đạt; preflight đạt → `neutral` ("PREFLIGHT ONLY"); có assertion lỗi → `failure`. Không dùng chuỗi `PASS` trong log để kết luận.

## Giới hạn
Không đổi public key, Product ID, App ID, HAK V4, chính sách cấp phép; `HAKR1/HAKRA1` production giữ OFF.
