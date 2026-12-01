# Phiếu phê duyệt chủ sở hữu — V1.0
Agent điền trước từng trường, chỉ gửi mục cần quyết định thực sự; không gửi danh sách blocker chung chung. Không có ô mặc định đồng ý.

Repo/app: ___ | candidate SHA: ___ | PR: ___ | source release/hash: ___ | candidate installer/hash: ___ | KCS/review ID: ___

| ID | Quyết định hoặc thao tác cần chủ sở hữu | Agent phải cung cấp | Kết quả |
|---|---|---|---|
| O01 | Cấp giấy phép thử production | Product ID, môi trường được phép, request hợp lệ qua kênh riêng, MST thử/hạn và lý do; không yêu cầu khóa/vault/password | Chờ |
| O02 | Kiểm tay/ủy quyền người kiểm Windows | Installer hash, checklist đã tự động hóa, các case còn thiếu, fixture và hướng dẫn | Chờ |
| O03 | Xung đột quyền nghiệp vụ | Quyền baseline, điều khoản xung đột, lựa chọn giữ/đổi, ảnh hưởng và test | Chờ nếu áp dụng |
| O04-A | Recovery development/QA | Tích hợp, contract/vectors/issuer/verifier chung, M0–M4 QA theo chỉ đạo O04 | Đã giao thực hiện; không phải PASS |
| O04-B | Recovery wire/trust/cutover production | R0 spec/threat model/vectors, compatibility, cutover/rollback, hỗ trợ lockout, R0–R6/G áp dụng | Chờ review/phê duyệt riêng; production OFF |
| O05 | Phiên bản mục tiêu | Lý do bump, tác động installer/merge gate, version đề xuất, không tự đổi | Chờ nếu áp dụng |
| O06 | Chỉ định KCS độc lập | Review packet và người/role đề xuất, phạm vi và quyền | Chờ |
| O07 | Phê duyệt merge | G0–G4 PASS đúng SHA, KCS report, protection/checks, rollback | Chờ |
| O08 | Phê duyệt tag/sign/release/publish | Main SHA sau merge, CI, artifact hash/scan, version, changelog, rollout/rollback | Chờ riêng |

Mỗi quyết định ghi người thực tế, ngày UTC, SHA, lựa chọn cụ thể, phạm vi, bằng chứng/link; không ghi secret. Không coi yêu cầu tạo tài liệu là phê duyệt O01–O08. N/A có giải trình. Agent tự làm code/test/documentation trong quyền đã giao và chuẩn bị đầy đủ packet; chỉ chuyển chủ sở hữu phần không thể làm thay. Quyết định chưa có vẫn BLOCKED phần liên quan. Không merge/phát hành nếu gate thiếu.

Lưu ý 02/12/2026: O04-A không cấp quyền production. Không chờ O04-B để làm các phần development/QA độc lập.
