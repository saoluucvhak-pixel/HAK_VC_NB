# Truy xuất tiêu chuẩn HAK — kết quả ngày 08/12/2026

Phạm vi tìm: repo HAK được cấp quyền đọc (HAK_VC_NB, HAK_AI_SKILLS, HAK_ACCOUNTING_REPORT_STANDARD, HAK_CODE_QUALITY_TEST, HAK_OCR_ENGINE, HAK_SMART_FILTER, HAK-Enterprise-Design-System) và repo đính kèm đọc thêm (HAK_LUONG_OFFLINE, MAIN_HAK, HAK_AI_AGENT_CONTROL_CENTER, HAK_BAOCAONGAY); tìm mã (`search/code`) trên toàn bộ repo của chủ sở hữu; tên tệp chứa `MASTER`, `LICENSE_CENTER`, `ADDENDUM`.

| Tài liệu | Tìm thấy | Nguồn / SHA | Kết luận |
|---|---|---|---|
| HAK Group Master V3.3 (bản gốc) | **Không** (chỉ có tham chiếu trong docs HAK_LUONG_OFFLINE) | — | Chưa truy xuất được. Chỉ có Phụ lục Agent-First (`HAK_GROUP_MASTER_V3.3_AGENT_FIRST_ADDENDUM.md`, trên `main` VC_NB, commit cb71b1d, do chủ sở hữu duyệt) |
| Development Master V1.0 | **Không** (chỉ tham chiếu) | — | Chưa truy xuất được |
| License Master V1.1 | **Không** (chỉ tham chiếu) | — | Chưa truy xuất được |
| License Center V2.0 RC1 (HTML) | **Có bản sao** | `HAK_LUONG_OFFLINE@48b9020: LuongHAK_Offline/tests/fixtures/hak-capphep/HAK_LICENSE_CENTER_V2.0_RC1.html`, SHA-256 `6d93ce29e4be6c5af5ca5ca3daee42f744b4da84daa7279d7de3eff1df94edd9`, 36538 byte | Nguồn gốc: fixture trong repo khác; **chưa xác nhận bản chính thức**. Dùng làm đối tượng kiểm thử, ghi rõ giới hạn |
| HAK-CapPhep.html (MoiApp_1) | Có | `app/tests/fixtures/hak-admin/` trùng SHA `c6137861…4713` với bản trong HAK_LUONG_OFFLINE; bản trong HAK_BAOCAONGAY (`dfc6bc3b…9880`) khác bản | Đã dùng ở `licensing.hak-admin.test.js` |

Không có tài liệu nào được viết thay thế. Các tiêu chí đối chiếu tiêu chuẩn gốc (điều khoản Authenticode, định nghĩa chính thức `TC-66/LC-16/RC-59`, LC-27/37/38) vẫn **chờ bản gốc** — các nhiệm vụ không phụ thuộc tài liệu được tiếp tục.


## Cập nhật 08/12/2026 (muộn)
Group Master V3.3, Development Master V1.0, License Master V1.1 và License Center V2.0 RC1 đã tìm thấy tại `HAK_APP_FSC@203ea17ff50e43312d45e9d649f4e8a1c0915dd8` (docs/standards); bản RC1 gốc trùng byte với fixture (SHA-256 `6d93ce29…94edd9`). Bảng trên là lịch sử trước khi tìm thấy.
