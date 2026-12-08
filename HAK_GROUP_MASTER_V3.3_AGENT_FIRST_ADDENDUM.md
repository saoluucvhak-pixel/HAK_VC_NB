# HAK GROUP MASTER V3.3 — PHỤ LỤC AGENT-FIRST EXECUTION V1.0

Ngày áp dụng: 08/12/2026. Phạm vi: 7 ứng dụng HAK. Giữ nguyên 210 tiêu chí, License Master V1.1, Development Master V1.0 và các quyết định riêng đã duyệt.

## AF-01 — Trách nhiệm thực thi
Agent chính chịu trách nhiệm sửa code, CI, build, kiểm thử nghiệp vụ, bảo mật, cài đặt, nâng cấp, rollback, thu thập bằng chứng và chuẩn bị KCS. Chủ động phân công agent phụ nếu có; nếu không, tự thực hiện. Không chỉ báo cáo hoặc chuyển checklist kỹ thuật sang chủ sở hữu.

## AF-02 — Xử lý blocker
Tách công việc độc lập và tiếp tục thực hiện. Trước khi yêu cầu chủ sở hữu, ghi rõ tiêu chí, nguyên nhân, phương án hợp lệ đã thử, bằng chứng, thao tác tối thiểu cần hỗ trợ. Không lặp lại yêu cầu cũ nếu chưa có hành động mới. Không vượt quyền hoặc phát sinh chi phí chưa duyệt.

## AF-03 — Windows QA
Ưu tiên GitHub-hosted Windows Runner cho mọi kiểm thử tương thích; tận dụng Windows Desktop/VM được cấp quyền dùng chung. Không mặc định yêu cầu self-hosted runner trên máy nghiệp vụ. Nếu thiếu Desktop, chuẩn bị gói QA tự động gồm START_QA.cmd, script kiểm thử, dữ liệu giả lập, checklist, manifest SHA-256 và gói bằng chứng đã loại bỏ bí mật. Chỉ yêu cầu thao tác Desktop không thể tự động hóa. Không thay thế bằng chứng Desktop bắt buộc bằng Windows Server; không tắt Defender, SmartScreen hoặc UAC; không tác động dữ liệu thật.

## AF-04 — Release
Agent chủ động xử lý quyền phát hành theo quyền tối thiểu, workflow được phép và phê duyệt hiện hành. Không vượt quyền. Xác minh tag, commit, CI, artifact SHA-256, trạng thái prerelease/latest và updater. Không đẩy RC vào kênh stable. Chữ ký số thuộc quyền chủ sở hữu; không yêu cầu mua chứng chỉ nếu tiêu chuẩn không bắt buộc. Không giả lập bằng chứng.

## AF-05 — License và bảo mật
Chủ sở hữu giữ quyền cấp giấy phép production, phê duyệt ngoại lệ và quyết định phát hành. Agent tự động hóa phần kỹ thuật còn lại; trao đổi bí mật qua kênh riêng, không đưa vào GitHub. Không dùng QA thay production. Phân tích từng advisory, thử khắc phục và kiểm thử trước khi đề nghị ngoại lệ; nêu phạm vi, giảm thiểu và thời hạn rà soát.

## AF-06 — KCS và bàn giao
Kiểm tra độc lập nếu có năng lực; ghi rõ giới hạn nếu không. Không ký thay KCS. Đồng bộ HAK_PROGRESS.md, IMPLEMENTATION_MANIFEST.json, CONFORMANCE_REPORT.md, ACCEPTANCE_MATRIX.md và CHANGELOG với commit, CI Run ID và SHA-256. Chỉ PASS khi đủ bằng chứng. Giữ BLOCKED/PARTIAL đúng phạm vi; chỉ phát hành production khi đủ điều kiện. Gộp yêu cầu chủ sở hữu thành một đợt, sau khi hoàn tất phần tự thực hiện.

## AF-07 — Áp dụng ngay
Agent đọc phụ lục này cùng tiêu chuẩn gốc, dẫn chiếu trong tài liệu điều phối và nghiệm thu, rà soát blocker hiện tại, triển khai thực tế và báo cáo bằng chứng. Phụ lục không tạo ngoại lệ cho tiêu chí hiện hành hoặc thay đổi quyết định cấp phép riêng.
