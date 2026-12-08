# HAK MASTER V4.0 — ĐÓNG BĂNG 08/12/2026
Chủ sở hữu đã phê duyệt. Áp dụng cho cả 7 ứng dụng đến khi hoàn thành phát hành. Thay thế các thủ tục nghiệm thu chồng chéo của Group Master V3.3, Development V1.0, License V1.1 và phụ lục liên quan; giữ tài liệu cũ để tham chiếu lịch sử, giữ yêu cầu nghiệp vụ và quyết định bảo mật đã phê duyệt. Không thêm tiêu chí hoặc nâng phiên bản trong đợt này.

## Ưu tiên thực hiện
Sửa lỗi, hoàn thiện chức năng, tính toán, giao diện, hồ sơ in, bảo vệ dữ liệu, kiểm thử hồi quy, build và phát hành. Agent tự quyết định kỹ thuật trong quyền được cấp; không đẩy việc kỹ thuật về chủ sở hữu. Không làm lại phần đã đạt, không mở rộng phạm vi, không phát sinh chi phí chưa duyệt. Không để một blocker đình trệ công việc độc lập. Gemini và điều phối nhiều Agent không phải điều kiện phát hành.

## 30 tiêu chí
- TC01: Đầy đủ chức năng nghiệp vụ đã thống nhất.
- TC02: Công thức tính toán chính xác.
- TC03: Nhập, sửa, xóa đúng nghiệp vụ.
- TC04: Kiểm soát dữ liệu sai và trùng.
- TC05: Tổng hợp, báo cáo, đối chiếu chính xác.
- TC06: Nhập xuất đúng định dạng.
- TC07: Hồ sơ in đầy đủ, chính xác.
- TC08: Bố cục, phân trang, chữ ký đúng quy cách.
- TC09: Lưu trữ ổn định.
- TC10: Cách ly dữ liệu giữa công ty.
- TC11: Phân quyền và bảo vệ tài khoản.
- TC12: Sao lưu hoạt động.
- TC13: Khôi phục hoạt động.
- TC14: Không mất dữ liệu khi nâng cấp.
- TC15: Phục hồi khi nâng cấp lỗi.
- TC16: Không còn rủi ro bảo mật nghiêm trọng chưa kiểm soát.
- TC17: Cấp phép offline thống nhất.
- TC18: Kích hoạt giấy phép hợp lệ.
- TC19: Từ chối giấy phép sai, giả mạo, hết hạn.
- TC20: Bảo toàn giấy phép hợp lệ khi nâng cấp.
- TC21: Bảo vệ khóa ký production của chủ sở hữu.
- TC22: Kiểm thử QA tự động, cách ly production.
- TC23: Tạo bộ cài Windows.
- TC24: Kiểm thử cài đặt, khởi động, gỡ cài đặt.
- TC25: Kiểm thử nâng cấp.
- TC26: Không còn lỗi nghiêm trọng ảnh hưởng vận hành.
- TC27: Giao diện thuận tiện.
- TC28: Kiểm thử bắt buộc đạt.
- TC29: Bộ cài có phiên bản, SHA-256, commit nguồn.
- TC30: Kiểm tra độc lập và bàn giao bộ cài.

## Loại bỏ thủ tục không cần thiết
Không bắt buộc máy Windows QA riêng, self-hosted runner, máy ảo Desktop riêng, Code Signing OV/EV, SmartScreen không cảnh báo, Artifact Attestation, giấy phép production trong CI, kiểm thử lặp lại toàn bộ 21 mục License Center tại từng repo, nhiều tầng phê duyệt hoặc báo cáo trùng lặp. Ưu tiên GitHub-hosted Windows Runner trong quyền và hạn mức hiện có. Không tự mua dịch vụ. Không giả mạo bằng chứng.

## Giấy phép
Giữ HAK4–HAKA4 nếu hoạt động đúng. Agent tự tạo giấy phép QA bằng khóa riêng; production tuyệt đối không chấp nhận khóa QA. Chủ sở hữu độc quyền cấp giấy phép production. Không đình trệ phát triển vì thiếu giấy phép thật. Không tự ý bật HAKR1 production; giữ quyết định riêng đã phê duyệt, gồm LU-D07, LU-D08 và TC-50 theo LU-D03.

## Nghiệm thu và phát hành
PASS: có bằng chứng đạt. FAIL: lỗi hoặc thiếu bằng chứng bắt buộc, phải xử lý. N/A: không áp dụng, có lý do. Kiểm thử tùy chọn chưa chạy ghi NOT_RUN trung thực, không mặc định chặn phát hành. Giữ ngoại lệ đã được chủ sở hữu phê duyệt, không tuyên bố đã đạt khi chưa kiểm thử. Tận dụng bằng chứng còn hiệu lực. Không bỏ qua lỗi nghiêm trọng nghiệp vụ, dữ liệu, bảo mật. Khi đủ điều kiện, merge và phát hành Stable nội bộ trong quyền được cấp.
Chỉ giữ ba tài liệu quản lý bắt buộc: HAK_MASTER_V4.0.md, HAK_ACCEPTANCE.md, CHANGELOG.md. Bằng chứng kỹ thuật tạo tự động. Báo cáo cuối: lỗi đã sửa, chức năng hoàn thiện, kết quả kiểm thử, phiên bản, commit SHA, CI Run ID, link bộ cài, SHA-256, giới hạn thực tế và kết luận.
Đánh giá bằng sản phẩm sử dụng được, không bằng số báo cáo, commit hoặc lượt CI.
