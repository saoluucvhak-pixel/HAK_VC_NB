# Gap packet — License Center dùng chung (`HAK-CapPhep` / `HAK_LICENSE_CENTER_V2.0_RC1.html`)

**Gửi:** chủ repo License Center. **Từ:** nghiệm thu DGVC 1.13.0 (PR #87, Issue #86). **Mục đích:** 21 tiêu chí `NOT_RUN` thuộc hệ thống License Center dùng chung, không có trong runtime VC_NB, nên VC_NB không tự kiểm và **không tự đánh PASS**.

## Đề nghị (một lần)
Cung cấp, cho **một phiên bản License Center cụ thể** (tag/SHA + SHA-256 của `HAK_LICENSE_CENTER_V2.0_RC1.html`):
1. Báo cáo CI/test của chính repo License Center chứng minh từng tiêu chí dưới đây (tên test, kết quả, SHA commit).
2. Với tiêu chí `LC-39` (E2E CapPhep ↔ từng app): xác nhận phiên bản nào đã ký bộ cài DGVC 1.13.0 production.
3. Với `RC-53`, `RC-54`: trạng thái theo chính sách `VCNB-D05` (HAKR1 production OFF) — nêu rõ nằm trong hay ngoài phạm vi RC1.
4. Nếu tiêu chí không áp dụng hoặc không hỗ trợ (ví dụ `LC-37`, `LC-38` "nếu hỗ trợ/được duyệt"), ghi rõ "không áp dụng" kèm căn cứ thay vì bỏ trống.

## Danh sách tiêu chí cần bằng chứng
| ID | Yêu cầu |
|---|---|
| `LC-06` | Migration v1 trùng MST khác tên: không mất dữ liệu |
| `LC-07` | MST sai/thiếu hoặc xung đột: cách ly, xử lý thủ công |
| `LC-08` | Đổi tên cùng MST giữ lịch sử |
| `LC-09` | Import lại không nhân bản; hỏng/oversize không ghi đè |
| `LC-25` | Tự khóa, khóa tay, reload: cần xác thực lại |
| `LC-26` | Re-auth cho reset/export vault/đổi password/batch |
| `LC-27` | Đổi mật khẩu vault giữ fingerprint, password cũ không mở vault mới |
| `LC-28` | Restore .hakkey cũ hợp lệ; sai pass/key/file lỗi bị chặn |
| `LC-29` | Không sinh key mới âm thầm khi mất browser storage |
| `LC-30` | Sổ phát hành có journal; lỗi ghi sổ không báo thành công |
| `LC-31` | Nhiều tab/thao tác ký đồng thời không ghi đè lịch sử |
| `LC-32` | Backup/restore danh mục không đổi key, không mất lịch sử |
| `LC-33` | Log/export không lộ private material hoặc token; CSV an toàn |
| `LC-34` | UI không thực thi nội dung nhập, không tải script mạng |
| `LC-37` | Thu hồi offline hiển thị đúng giới hạn (nếu hỗ trợ) |
| `LC-38` | Revision/key rotation được verifier thực thi (nếu được duyệt) |
| `LC-39` | E2E CapPhep ↔ từng app bằng test key; reset và kích hoạt tách biệt |
| `LC-40` | Chrome/Edge hỗ trợ Web Crypto, test reload/mất storage/bản cài Windows |
| `LC-41` | Máy cũ offline sau chuyển thiết bị: không tuyên bố vô hiệu tức thì |
| `RC-53` | Vault chưa xác thực lại → Không phát hành |
| `RC-54` | Lỗi ghi sổ phát hành → Không báo thành công |

## Cách VC_NB sẽ dùng bằng chứng
Khi nhận báo cáo, VC_NB ghi trích dẫn (repo, SHA, tên test) vào cột "Bằng chứng" của `HAK_ACCEPTANCE_MATRIX.md` và chỉ chuyển `NOT_RUN` → `PASS` cho tiêu chí có bằng chứng khớp. Không có bằng chứng thì giữ nguyên trạng thái. VC_NB không sao chép hay chạy lại code License Center, không giữ private key hay vault của issuer.
