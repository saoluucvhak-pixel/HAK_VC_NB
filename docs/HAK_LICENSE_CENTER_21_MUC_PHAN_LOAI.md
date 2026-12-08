# 21 mục License Center — phân loại, đầu mối và bằng chứng bắt buộc

**Cập nhật 08/12/2026:** tìm thấy bản sao `HAK_LICENSE_CENTER_V2.0_RC1.html` (SHA-256 `6d93ce29e4be6c5af5ca5ca3daee42f744b4da84daa7279d7de3eff1df94edd9`) trong `saoluucvhak-pixel/HAK_LUONG_OFFLINE` (commit 48b9020, `LuongHAK_Offline/tests/fixtures/hak-capphep/`); đã chạy 11 test trong Chromium thật (`app/tests/license-center.rc1.test.js`). Kết quả: 18 mục PARTIAL, `LC-27/37/38` BLOCKED (RC1 không có chức năng). **Chưa PASS** vì bản sao chưa được chủ License Center xác nhận chính thức và chưa chạy Edge/Windows.

Nguồn: `docs/HAK_GAP_PACKET_LICENSE_CENTER.md`, `HAK_ACCEPTANCE_MATRIX.md`. Không đổi định nghĩa tiêu chí; **NOT_RUN không được hiểu là đã miễn**. Chỉ chuyển PASS khi có bằng chứng khớp (repo, SHA, tên test) từ đầu mối có thẩm quyền.

Đầu mối trách nhiệm: **chủ repo License Center (`HAK-CapPhep` / `HAK_LICENSE_CENTER_V2.0_RC1.html`)** — repo này không nằm trong phạm vi truy cập của phiên nghiệm thu VC_NB nên VC_NB không chạy lại và không đọc mã. Phần tích hợp ở phía VC_NB (app xác minh giấy phép do CapPhep cấp) do VC_NB chịu trách nhiệm và được tách riêng ở cột "Phía VC_NB".

| ID | Yêu cầu gốc | Thuộc | Bằng chứng/môi trường bắt buộc | Phía VC_NB (tích hợp) | Trạng thái |
|---|---|---|---|---|---|
| LC-06 | Migration v1 trùng MST khác tên: không mất dữ liệu | License Center | CI/test repo License Center + SHA (danh mục v1→v2) | — | PARTIAL — đã kiểm bằng `tests/license-center.rc1.test.js` trên bản sao RC1 (chưa xác nhận chính thức, Chromium) |
| LC-07 | MST sai/thiếu/xung đột: cách ly, xử lý thủ công | License Center | như trên | App từ chối giấy phép thiếu MST hợp lệ (`licensing.company.test.js`) — chỉ là phía verifier | PARTIAL — đã kiểm bằng `tests/license-center.rc1.test.js` trên bản sao RC1 (chưa xác nhận chính thức, Chromium) |
| LC-08 | Đổi tên cùng MST giữ lịch sử | License Center | như trên | VC_NB: đồng bộ tên theo giấy phép có `AUDIT_LOG` (`company.profile.test.js`) | PARTIAL — đã kiểm bằng `tests/license-center.rc1.test.js` trên bản sao RC1 (chưa xác nhận chính thức, Chromium) |
| LC-09 | Import lại không nhân bản; hỏng/oversize không ghi đè | License Center | như trên | VC_NB giới hạn kích thước file nạp (`MAX_FILE_BYTES`, `licensing.protocol`) | PARTIAL — đã kiểm bằng `tests/license-center.rc1.test.js` trên bản sao RC1 (chưa xác nhận chính thức, Chromium) |
| LC-25 | Tự khóa, khóa tay, reload: cần xác thực lại | License Center (vault trình duyệt) | test E2E trên Chrome/Edge | — | PARTIAL — đã kiểm bằng `tests/license-center.rc1.test.js` trên bản sao RC1 (chưa xác nhận chính thức, Chromium) |
| LC-26 | Re-auth cho reset/export vault/đổi password/batch | License Center | như trên | — | PARTIAL — đã kiểm bằng `tests/license-center.rc1.test.js` trên bản sao RC1 (chưa xác nhận chính thức, Chromium) |
| LC-27 | Đổi mật khẩu vault giữ fingerprint, password cũ không mở vault mới | License Center | như trên | — | **BLOCKED** — RC1 không có chức năng (test hiện trạng); chờ quyết định chủ License Center |
| LC-28 | Restore .hakkey cũ hợp lệ; sai pass/key/file lỗi bị chặn | License Center | như trên | — | PARTIAL — đã kiểm bằng `tests/license-center.rc1.test.js` trên bản sao RC1 (chưa xác nhận chính thức, Chromium) |
| LC-29 | Không sinh key mới âm thầm khi mất browser storage | License Center | như trên | — | PARTIAL — đã kiểm bằng `tests/license-center.rc1.test.js` trên bản sao RC1 (chưa xác nhận chính thức, Chromium) |
| LC-30 | Sổ phát hành có journal; lỗi ghi sổ không báo thành công | License Center | như trên | — | PARTIAL — đã kiểm bằng `tests/license-center.rc1.test.js` trên bản sao RC1 (chưa xác nhận chính thức, Chromium) |
| LC-31 | Nhiều tab/thao tác ký đồng thời không ghi đè lịch sử | License Center | như trên | — | PARTIAL — đã kiểm bằng `tests/license-center.rc1.test.js` trên bản sao RC1 (chưa xác nhận chính thức, Chromium) |
| LC-32 | Backup/restore danh mục không đổi key, không mất lịch sử | License Center | như trên | — | PARTIAL — đã kiểm bằng `tests/license-center.rc1.test.js` trên bản sao RC1 (chưa xác nhận chính thức, Chromium) |
| LC-33 | Log/export không lộ private material/token; CSV an toàn | License Center | như trên | — | PARTIAL — đã kiểm bằng `tests/license-center.rc1.test.js` trên bản sao RC1 (chưa xác nhận chính thức, Chromium) |
| LC-34 | UI không thực thi nội dung nhập, không tải script mạng | License Center | như trên | — | PARTIAL — đã kiểm bằng `tests/license-center.rc1.test.js` trên bản sao RC1 (chưa xác nhận chính thức, Chromium) |
| LC-37 | Thu hồi offline hiển thị đúng giới hạn (nếu hỗ trợ) | License Center + verifier | Quyết định "có hỗ trợ/không áp dụng" của chủ License Center; nếu có: test verifier | App offline không có kênh thu hồi: giới hạn nêu trong `docs/HAK_PHAM_VI_NGHIEM_THU_1.13.0.md` | **BLOCKED** — RC1 không có chức năng (test hiện trạng); chờ quyết định chủ License Center |
| LC-38 | Revision/key rotation được verifier thực thi (nếu được duyệt) | License Center + verifier | Quyết định "được duyệt/không" của chủ License Center; nếu được duyệt: test verifier ở VC_NB | Khóa công khai/issuer cố định `loadOfficialIssuerKey` — chưa có xoay khóa | **BLOCKED** — RC1 không có chức năng (test hiện trạng); chờ quyết định chủ License Center |
| LC-39 | E2E CapPhep ↔ từng app bằng test key; reset và kích hoạt tách biệt | **Tích hợp** | Phía VC_NB: giấy phép THẬT do CapPhep cấp được chấp nhận bởi EXE phát hành (run owner-mode); reset (`auth.resetByLicense`) tách khỏi kích hoạt (`licensing.electron.js`, `licensing.hak-admin.test.js`). Phía CapPhep: E2E với các app khác | Đã có phần VC_NB (xem ma trận LC-39/LC-16); phần CapPhep cần báo cáo | PARTIAL toàn cục. Phía VC_NB đã có bằng chứng: run owner-mode 47784591473 (EXE chính thức SHA-256 `f8c1230a…207b620`, check-run 146542791890) nhận giấy phép HAK thật cho 3 công ty + kích hoạt lại sau cài lại; còn chờ License Center xác nhận phiên bản CapPhep đã cấp |
| LC-40 | Chrome/Edge hỗ trợ Web Crypto, reload/mất storage/bản cài Windows | License Center | test trình duyệt + Windows | — | PARTIAL — đã kiểm bằng `tests/license-center.rc1.test.js` trên bản sao RC1 (chưa xác nhận chính thức, Chromium) |
| LC-41 | Máy cũ offline sau chuyển thiết bị: không tuyên bố vô hiệu tức thì | License Center + app | Tài liệu/UX của License Center; phía app: giấy phép gắn máy, hết hạn theo thời hạn | App không tuyên bố vô hiệu tức thì (không có kênh thu hồi) | PARTIAL — đã kiểm bằng `tests/license-center.rc1.test.js` trên bản sao RC1 (chưa xác nhận chính thức, Chromium) |
| RC-53 | Vault chưa xác thực lại → Không phát hành | License Center | test `#recovery` (VCNB-D05: HAKR1 production OFF) | Xác nhận Recovery production OFF trong EXE (`BUILD_INFO.hakr1Production=false`, `tools/assert-no-qa-policy.js`) | PARTIAL — đã kiểm bằng `tests/license-center.rc1.test.js` trên bản sao RC1 (chưa xác nhận chính thức, Chromium) |
| RC-54 | Lỗi ghi sổ phát hành → Không báo thành công | License Center | như trên | như trên | PARTIAL — đã kiểm bằng `tests/license-center.rc1.test.js` trên bản sao RC1 (chưa xác nhận chính thức, Chromium) |

## Yêu cầu một lần gửi đầu mối License Center
1. Một phiên bản License Center cụ thể: tag/SHA + SHA-256 của `HAK_LICENSE_CENTER_V2.0_RC1.html`.
2. Báo cáo test (tên test, kết quả, SHA) cho từng ID có "License Center" ở trên.
3. LC-37, LC-38, RC-53, RC-54: ghi rõ "áp dụng/không áp dụng/ngoài phạm vi RC1" kèm căn cứ.
4. LC-39: xác nhận phiên bản CapPhep đã cấp các giấy phép dùng cho EXE 1.13.0.
VC_NB sẽ ghi trích dẫn vào cột "Bằng chứng" của ma trận; không có bằng chứng thì giữ NOT_RUN.
