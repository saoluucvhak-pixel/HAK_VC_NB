# HAK — Quy trình tháo gỡ blocker V1.0 (hướng dẫn bổ sung)
Ngày 01/12/2026. Căn cứ Development Master V1.0 §1–5, Group V3.3, License V1.1, Recovery DRAFT §21–22. Không sửa các Master hoặc cấp quyền phát hành. Áp dụng bảy repo; phụ lục riêng và quyết định đã duyệt vẫn có hiệu lực.

| Blocker | Agent phải hoàn thành trước khi chuyển chủ sở hữu | Điều kiện tháo gỡ |
|---|---|---|
| B01 thiếu production license | Xác minh installer nguồn/candidate, fixture, dựng QA, kiểm production không nhận test key, tạo yêu cầu kích hoạt hợp lệ trên máy thử được phép; chuẩn bị phiếu yêu cầu ký, hướng dẫn nhập license | Chủ sở hữu cấp đúng giấy phép thử bằng issuer chính thức; chạy upgrade production thật, đối chiếu dữ liệu/hash, G3 |
| B02 thiếu Windows tương tác | Chạy Windows CI và UI automation tối đa; chuẩn bị bộ cài/hash, kịch bản còn thiếu, báo cáo expected/actual, phiếu kiểm tay | Người kiểm trên máy Windows thật xác nhận mục chưa tự động hóa; không gửi password |
| B03 thiếu E2E | Viết test khởi động ứng dụng thật, ba fixture A/B/C, ghi bằng chứng PID/context/quyền/data và chạy CI | A→B→C→A và negative/fault tests đạt đúng SHA |
| B04 thiếu task drain | Kiểm kê đường chạy nền, implement theo HAK_TASK_DRAIN_STANDARD; test race/crash/timeout | Không ghi chéo, không mất dữ liệu, switch an toàn |
| B05 Recovery | Lập inventory legacy, đặc tả/threat model/vectors/migration đề xuất, prototype test key; không bật production | Phê duyệt riêng wire/trust/migration, R0–R6 và G áp dụng có evidence |
| B06 thiếu kiểm độc lập | Đóng gói diff, manifest, test/log/installer hash, gap list, rollback; đề nghị KCS được chỉ định | KCS độc lập kiểm đúng SHA; chủ repo phê duyệt riêng |
| B07 xung đột quyền/phiên bản | Ghi quyền baseline, điều khoản xung đột, test bảo toàn, phương án và ảnh hưởng | Quyết định riêng; không tự thay quyền/bump |
| B08 thiếu công cụ/CI | Xác minh công cụ thực có, dùng workflow candidate hoặc PR draft nếu được phép; cung cấp lệnh/checkpoint khi thiếu quyền | Run/log thật; không giả chạy hoặc sửa gate |

Mỗi blocker có ID, tiêu chí, SHA, nguyên nhân, bước đã thử, evidence, người chịu trách nhiệm theo vai trò, phụ thuộc chính xác, hành động tiếp theo, điều kiện đóng. Ghi BLOCKED chỉ phần phụ thuộc, phần chưa chạy NOT_RUN hoặc NOT_STARTED; không biến BLOCKED thành PASS/N/A. Tiếp tục phần độc lập. Không hỏi lại thông tin đã có, không đẩy việc viết code/test cho chủ sở hữu. Không hứa chạy nền. Đọc bảy tài liệu còn lại và phụ lục riêng app.
