# Phân tích số giấy phép tối thiểu cho owner-mode và TC-66 / LC-16 / RC-59 — DGVC 1.13.0

Phạm vi: chỉ phân tích ca bắt buộc và dữ liệu QA dùng lại được. **Không chứa mã HAK4/HAKA4, `.haksetup`, khóa hay dữ liệu thật.** Chưa gửi yêu cầu nào tới chủ sở hữu.

## 1. Tách phạm vi bằng chứng
- Bằng chứng 113/113 owner-mode của EXE #6 **chỉ thuộc EXE #6**. EXE #10 (SHA-256 `bcc1788c…b8bf`) chưa có owner-mode; không được viện dẫn #6 cho #10.
- TC-66 / LC-16 / RC-59: PASS lịch sử thuộc commit `42be968`; trên EXE #10 giữ **BLOCKED**.
- Đã chạy không cần giấy phép thật trên EXE #10: rehearsal EXE (run 48058770426), hồi quy mã đóng gói (48058494697), chữ ký/attestation (48058402858), CI (48058517758).

## 2. Ca bắt buộc và số giấy phép (mỗi lần kích hoạt = một yêu cầu HAK4 riêng, không dùng lại được)
| Nhóm ca | Cần giấy phép | Dùng lại được |
|---|---|---|
| TC-66 / LC-16 / RC-59 (nâng cấp 1.12.0 → 1.13.0 giữ giấy phép, dữ liệu, tài khoản, cấu hình) | **1** — công ty đã kích hoạt trên 1.12.0 thật | Cùng hồ sơ này dùng cho TC-08 sau nâng cấp |
| Owner-mode đa công ty A→B→C→A (đúng 3 công ty mẫu DH, HAKQN, HAK) | **3** — mỗi công ty một giấy phép | Dữ liệu mẫu Excel của repo; TC-30 (gỡ/cài lại) dùng lại 3 hồ sơ này, **không** cần thêm |
| TC-71 khôi phục có ủy quyền sau mất/hỏng trạng thái đồng hồ/máy | **1 giấy phép mới cho mỗi kiểu lỗi khôi phục** (script hiện gọi `recoverVia` theo từng kiểu; đếm theo mã nguồn `exe-acceptance.cjs`) | Ca "giấy phép cũ bị từ chối" dùng lại giấy phép đã cấp trước đó, không tốn thêm |

Kết luận tạm: tối thiểu = 1 (nâng cấp) + 3 (đa công ty) + số kiểu khôi phục TC-71 (4 theo cấu hình hiện tại ⇒ tổng **8** nếu chạy cả TC-71 trên EXE #10; **4** nếu chỉ chạy nâng cấp + đa công ty). Con số 7 trước đây không phải mặc định bắt buộc: giá trị cuối cùng phụ thuộc quyết định có chạy lại TC-71 trên EXE mới hay giữ bằng chứng #6 cho TC-71 (TC-71 thuộc mã `app/main/license`, không đổi giữa #6 và #10 — cần KCS xác nhận bằng diff).

Điều kiện trước khi xin: (1) máy Windows cô lập sẵn sàng; (2) ca ghi rõ ở trên được chốt; (3) gộp **một** yêu cầu qua kênh riêng đã duyệt; chủ sở hữu chỉ trả mã phản hồi, Agent nạp và chạy (`seal-reply.cjs`).

## 3. Mục chờ tra cứu duy nhất
Ba tài liệu gốc (Group Master V3.3, Development Master V1.0, License Master V1.1) và bản gốc License Center RC1 chưa lấy được → định nghĩa chính thức TC-66/LC-16/RC-59, LC-27/37/38 và điều khoản Authenticode chờ một lần cung cấp. Giữ 21 mục License Center = 18 PARTIAL / 3 BLOCKED; không ghi PASS.
