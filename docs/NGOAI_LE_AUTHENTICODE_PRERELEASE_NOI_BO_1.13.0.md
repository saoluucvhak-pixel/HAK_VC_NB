# Phiếu ngoại lệ giới hạn — Authenticode, Pre-release NỘI BỘ DGVC 1.13.0

Trạng thái: **căn cứ = quyết định của chủ sở hữu** (thẩm quyền phê duyệt O08). Agent không tự phê duyệt ngoại lệ.

## 1. Tra cứu tiêu chuẩn (kết quả trung thực)
| Nguồn | Kết quả |
|---|---|
| Group Master V3.3, Development Master V1.0, License Master V1.1 | **Không có trong các kho agent truy cập được** (HAK_VC_NB, HAK_AI_SKILLS, HAK_CODE_QUALITY_TEST, HAK_ACCOUNTING_REPORT_STANDARD, hak-enterprise-design-system, HAK_SMART_FILTER, HAK_OCR_ENGINE). Không xác định được số điều khoản về Authenticode. |
| Tài liệu trong HAK_VC_NB | `HAK_ACCEPTANCE_MATRIX.md` (210 tiêu chí): không có tiêu chí ký Authenticode; `HAK_CONFORMANCE_REPORT.md` (O08): "ký số theo policy"; `release.yml`: `signed = $false`; mọi bản 1.3.x–1.12.0 phát hành chưa ký số. |
| `HAK_CODE_QUALITY_TEST/docs/RELEASE_CHECKLIST_V11.md`, `HAK_AI_SKILLS/skills/hak-release-builder` | Không có yêu cầu ký mã. |
| Tìm kiếm mã GitHub (`Authenticode`, `code signing`, `Master V3.3`, …) | Không ra điều khoản; chỉ số mục của chỉ mục tìm kiếm có thể chưa đầy đủ. |

**Kết luận:** agent **không thể trích số điều khoản** từ tiêu chuẩn gốc. Vì vậy không tuyên bố "tiêu chuẩn không bắt buộc"; thay vào đó ghi nhận ngoại lệ theo quyết định của người có thẩm quyền (mục 2). Nếu chủ sở hữu hoặc KCS cung cấp được điều khoản gốc quy định khác, phiếu này phải được rà lại trước khi chuyển Stable.

## 2. Phạm vi ngoại lệ (giới hạn)
- **Chỉ** GitHub **Pre-release** `v1.13.0` (không `latest`), triển khai thử trên nhóm máy do chủ sở hữu/quản trị viên cho phép; bộ cài `DGVC-Setup-1.13.0.exe` SHA-256 `356e3f16c71af7c04e47b96e5bb95680907a9582d639b6abb9518d89ad2c4ee0`.
- **Không** áp dụng cho bản Stable hay phát hành rộng rãi; chuyển Stable cần quyết định riêng của chủ sở hữu và rà soát Authenticode lại.
- Bắt buộc ghi: **"Bộ cài chưa ký số Authenticode — chỉ sử dụng nội bộ."** Không hướng dẫn tắt hoặc vượt Windows Defender/SmartScreen.
- Tiêu chí Authenticode/SmartScreen: **NOT_RUN** (không ghi PASS).

## 3. Căn cứ phê duyệt (chủ sở hữu)
1. Điều chỉnh chỉ đạo O08 (08/12/2026): DGVC là phần mềm quản lý nghiệp vụ, lập/xuất/in hồ sơ dùng nội bộ; không coi Authenticode OV/EV hay USB Token là điều kiện bắt buộc của phát hành nội bộ nếu chính sách ATTT đơn vị không yêu cầu; cho phép chuẩn bị phát hành nội bộ EXE #6 chưa ký.
2. Chỉ đạo chính thức P0 (08/12/2026): chọn phương án **Pre-release triển khai thử nội bộ có kiểm soát**; cho phép tạo Pre-release khi hồ sơ đã đồng bộ vào `main`, CI đạt, KCS xác nhận, EXE #6 khớp SHA-256.

## 4. Rủi ro còn lại và kiểm soát
- Người dùng có thể gặp cảnh báo của Windows với bộ cài chưa ký → chỉ cài bộ cài nhận từ kênh nội bộ, đối chiếu SHA-256; nghi ngờ thì dừng và báo quản trị.
- Bộ tự cập nhật chỉ đọc `/releases/latest` và bỏ qua pre-release (`app/main/update/updater.js:35,49`) → máy 1.12.0 **không** tự nâng cấp; kiểm lại sau khi tạo release.
- Rollback: cài lại 1.12.0 (SHA-256 `918c6cb0…08e6`), khôi phục từ sao lưu; xem `docs/PHAT_HANH_NOI_BO_1.13.0.md` mục 4.

## 5. Phê duyệt
| Vai trò | Người | Ngày | Ghi chú |
|---|---|---|---|
| Chủ sở hữu (thẩm quyền O08) | _(đã ra quyết định bằng chỉ đạo P0 08/12/2026; chữ ký chính thức do chủ sở hữu bổ sung nếu quy trình yêu cầu)_ | 08/12/2026 | căn cứ mục 3 |
| KCS độc lập | _(sub-agent `dgvc-reviewer` đối chiếu; biên bản ký chính thức do người có thẩm quyền ký)_ | 08/12/2026 | `docs/KCS_SAU_PHAT_HIEN_1.13.0.md` |
