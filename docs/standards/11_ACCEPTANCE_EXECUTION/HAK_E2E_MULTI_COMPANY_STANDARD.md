# E2E đa công ty thật — V1.0
Căn cứ Group V3.3 lifecycle và Development G2. Dùng Electron/native helper thật với fixture tổng hợp, test key được cách ly. Không thay thế bằng mock Store/IPC/issuer hoặc chỉ unit test.

Fixture: A/B/C có MST hợp lệ khác nhau (bao gồm cặp 10 và 10-3 nếu app hỗ trợ), companyId/databaseId riêng, ID nghiệp vụ trùng có chủ ý, tài khoản khác, file đánh dấu riêng, số liệu golden khác nhau. Kiểm binding trước mở store. XH chỉ áp ngoại lệ B1 đã duyệt và kiểm owner ở trusted layer; không gọi đó là cô lập vật lý. Giữ engine và quy trình từng app.

| ID | Kịch bản | Expected |
|---|---|---|
| E01 | Launcher mở A, login và đọc/ghi quyền hợp lệ | Chỉ A, đúng MST/context |
| E02 | A có draft và task import/export/backup/sync; yêu cầu switch B | Lưu/Bỏ/Hủy, drain theo chuẩn riêng |
| E03 | Mở B, kiểm PID/relaunch theo kiến trúc | Không đọc A; session/IPC cũ bị chặn |
| E04 | Cùng ID nghiệp vụ ở B, nhập dữ liệu và backup | Chỉ B mutation; A hash/số liệu không đổi |
| E05 | B→C, role khác, thử quyền đọc/ghi cấm và restore sai MST/product | Default deny, không side effect |
| E06 | C→A, đăng nhập và đối chiếu dữ liệu, draft, file, báo cáo | A đúng golden; B/C không thay đổi |
| E07 | Gia hạn đúng MST, thử sai MST/device/product, expiry | Policy giữ nguyên, không cấp quyền sai |
| E08 | Mất ổ, crash/timeout khi drain, restore, migration; mở lại | Journal rollback/roll-forward an toàn, không fallback DB trắng |
| E09 | Hai tiến trình/đổi công ty đồng thời, callback cũ | Lock/context fence, chỉ một transaction hợp lệ |
| E10 | Issuer RC1 thật với verifier thật và test key | V4 compatibility; wrong signature/key/binding/expiry bị chặn |

Chạy full app trên Windows CI/desktop harness; đối chiếu kết quả trước/sau từng ID/quan hệ/tổng và hash file bất biến. Ghi PID, context ID (fixture), role, event sequence, timestamp UTC, lệnh, exact SHA, OS, run/job/artifact, expected/actual. Không ghi secret. Test recovery chưa duyệt chỉ prototype và BLOCKED production. Mọi E2E áp dụng phải đạt để G2 PASS; test thật chưa chạy thì PARTIAL/NOT_RUN, không DONE vì module tồn tại.
