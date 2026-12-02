# HAK DEVELOPMENT MASTER STANDARD V1.0

Ban hành 01/12/2026 — quy chuẩn triển khai cho Coding Agent và lập trình viên. Dùng cùng Group V3.3, License V1.1. Không thay thế yêu cầu nghiệp vụ hoặc bảo mật.

## 1. Quyền hạn và phạm vi
- Mỗi nhiệm vụ xác định repo, base branch/SHA, target version, phạm vi, quyền write/push/PR/merge/release riêng. Mặc định chỉ khảo sát và build/test an toàn; không tự cấp quyền. Không đụng working tree chưa commit, repo ngoài phạm vi, production hay secret. Nếu được phép commit/push, dùng nhánh riêng; PR draft trong khi chưa đủ gate. Không force-push hoặc rewrite lịch sử không được phép.
- Agent chủ động quyết định các việc đã được quy định và triển khai trong quyền hạn; không hỏi lại chi tiết đã có. Nếu blocker thực sự (protocol, thiếu quyền, dữ liệu, môi trường, thay đổi nghiệp vụ), ghi rõ phần bị chặn, tác động, phương án, tiếp tục phần độc lập. Không giả lập thao tác hoặc cam kết nền không có công cụ.

## 2. Checkpoint và bằng chứng
- Tạo/cập nhật HAK_IMPLEMENTATION_MANIFEST.md hoặc JSON, HAK_CONFORMANCE_REPORT.md, HAK_PROGRESS.md, DATABASE_MIGRATION.md, USER_GUIDE.md, CHANGELOG.md và tài liệu license phù hợp. Tái sử dụng file hiện có. Không lưu dữ liệu thật, khóa, token, mật khẩu, log nhạy cảm.
- HAK_PROGRESS.md gồm mục tiêu, branch/base/head SHA đã xác minh, PR, phạm vi quyền, bảng yêu cầu và test, baseline, lỗi còn mở, CI run ID/SHA, artifact, quyết định kiến trúc, bước tiếp theo có thể thực hiện. Khi tiếp tục, đọc checkpoint và kiểm tra trạng thái remote/working tree; không đoán, không làm lại phần đã đạt. Nếu không có quyền ghi checkpoint vào repo, bàn giao bản ngoài với SHA.
- Trạng thái yêu cầu: NOT_STARTED, IMPLEMENTED, PARTIAL, BLOCKED, FAIL, PASS, N/A, DEFERRED. PASS chỉ có lệnh/fixture/expected/actual/môi trường/SHA/log hoặc artifact thật; N/A phải có lý do và bằng chứng; DEFERRED chỉ cho phạm vi được phê duyệt, không dùng để bỏ P0/P1. Không báo số commit là độ hoàn thành.

## 3. Trình tự thực thi
1. Khảo sát stack, entrypoints, schema, data roots, auth, license, helper, installer, scripts, workflow, test coverage; xác minh Product ID/app ID thật. Điền manifest, ma trận yêu cầu, phân loại rủi ro.
2. Baseline test trước thay đổi; ghi lỗi sẵn có và chứng cứ, không tự coi baseline lỗi là chấp nhận. Sao lưu fixture, không chạy migration trên production.
3. Triển khai theo dependency: context/registry/lock/journal → auth/permissions → license/clock → DB/backup/migration → Launcher/lifecycle → nghiệp vụ/UI → installer/acceptance. Giữ kiến trúc và mô hình nghiệp vụ bản địa; adapter chung theo semantics. Ưu tiên sửa root cause, tránh duplicate hệ thống.
4. Mỗi nhóm thay đổi có regression test, negative test, fault injection nếu liên quan transaction; chạy syntax/lint/unit và integration phù hợp trước commit. Review diff, bảo mật, secret, data loss, compatibility. Commit có nội dung rõ; push theo quyền. Không thay test cũ để che lỗi; nếu expectation đổi theo chuẩn, giữ invariant cũ, giải thích thay đổi.
5. Full CI theo SHA ổn định; gom commit có logic trước full run, không spam push/cancel. Chạy test trọng điểm trước; full matrix theo nền tảng thực. Tách job quality/unit/security, focused E2E, full E2E, installer/upgrade và production artifact. Có timeout từng test và job, báo cáo từng suite, upload log/artifact cả khi lỗi; không dùng continue-on-error cho gate bắt buộc. Không cắt suite chỉ để xanh. Runner/hạ tầng lỗi phân biệt code failure; retry có lý do và ghi ID.
6. Đọc kết quả thật; CI pending/in_progress/cancelled/skipped không phải PASS. Kiểm tra workflow/required checks trên exact head SHA; không dùng CI SHA cũ để nghiệm thu. Khi log chưa có, báo không truy cập được, không đoán. Khi CI chạy lâu, làm phần độc lập ngoài SHA đang kiểm thử hoặc chờ bằng công cụ hỗ trợ; không khẳng định làm nền nếu không có quyền/công cụ.

## 4. Gate bắt buộc
- G0: manifest và baseline đầy đủ; phạm vi/approvals rõ; mapping TC/LC và yêu cầu repo.
- G1: unit/integration security, permission, context, data integrity, crypto compatibility, negative test, concurrency/fault injection đạt.
- G2: E2E app thật ≥3 công ty, role, switch/relaunch, backup/restore, expiry/renew/recovery theo policy; test dữ liệu và mẫu in nghiệp vụ không hồi quy. Mock không thay E2E. CapPhep ↔ app dùng test key; recovery thiếu protocol là BLOCKED.
- G3: bộ cài production liền trước → candidate trên môi trường sạch và các bản nguồn còn hỗ trợ; kiểm tra install/update/repair/uninstall/reinstall theo policy, dữ liệu và license giữ đúng. QA và production phân tách; scan artifact, không bypass trong production; không ký/phát hành nếu chưa được phép.
- G4: full CI xanh đúng SHA, không còn P0/P1 áp dụng chưa đạt, không có lỗi bảo mật/dữ liệu nghiêm trọng, tài liệu rollback và acceptance đầy đủ. N/A có lý do; không coi skip là PASS.
- G5: merge chỉ nếu được chủ repo cấp quyền rõ ràng, G0–G4 đạt, branch bảo vệ/required reviews/checks đáp ứng. Kiểm tra merge base mới và chạy lại nếu SHA thay đổi theo policy; xác minh main sau merge. Release/tag/sign/publish là quyền riêng, không suy ra từ quyền merge. Không tự sửa branch protection để vượt gate.

## 5. Bàn giao
Báo cáo tiếng Việt: SHA/PR, những gì thực sự sửa, test đã chạy và kết quả, dữ liệu/crypto bất biến, blocker, rollback, bước tiếp theo. DONE chỉ khi gate áp dụng đều đạt; nếu chưa thì PARTIAL/BLOCKED. Không gọi release-ready nếu thiếu test installer hoặc recovery bắt buộc. Sử dụng Checklist và Manifest Template đi kèm.

## 6. Quy tắc thực thi chống tắc nghẽn — bổ sung 02/12/2026

- AUTO-CONTINUE / SCOPED-BLOCKER: cô lập blocker theo tiêu chí và phụ thuộc; tiếp tục mọi việc độc lập. Chỉ dừng khi không còn việc an toàn có thể làm.
- AUTO-FIX / AUTO-CI: sửa nguyên nhân gốc, chạy test trọng điểm, kiểm tra CI đúng SHA, xử lý lỗi và chạy hồi quy cuối cùng; không spam CI, không bỏ test để xanh.
- AUTO-DELEGATE: giao nhiệm vụ cụ thể, đầu ra và bằng chứng cho Agent khác nếu có; thiếu Agent không chặn phát triển. Tự rà soát không được gọi là KCS độc lập.
- MINIMUM-APPROVAL / NO-FAKE-GATE: không hỏi lại thông tin đã có, không xin duyệt từng giải pháp kỹ thuật trong quyền được giao, không tự thêm gate. Giữ nguyên phê duyệt wire/trust/production và quyền commit/push/merge/tag/sign/release riêng.
- EVIDENCE-BASED: cập nhật ma trận cuốn chiếu; mỗi blocker ghi tiêu chí, phụ thuộc, việc đã thử, bằng chứng, điều kiện thiếu, hành động cần người có quyền. Không lặp báo cáo cũ thay cho thực thi. Kế thừa bằng chứng hợp lệ, đánh giá ảnh hưởng thay đổi và xác minh lại trên SHA cuối theo gate.
- Windows: ưu tiên runner và tự động hóa; fault injection/kill/I/O/restart không đồng nghĩa mất điện vật lý. Thiếu môi trường thật chỉ chặn test cần môi trường đó.
- AUTO-RELEASE: chuẩn bị artifact, hash và hồ sơ phát hành; chỉ merge/tag/sign/release khi đủ quyền và gate áp dụng. Thiếu chứng chỉ Authenticode chỉ chặn bước bắt buộc ký theo policy. Không phát hành QA khóa thử.
- Báo cáo tách trạng thái triển khai, nghiệm thu kỹ thuật, KCS độc lập và quyền production. Không dùng trạng thái phụ để thay DONE/PASS; P0/P1 bắt buộc chưa đạt vẫn PARTIAL/BLOCKED. Không giữ draft vô thời hạn đối với phần kỹ thuật có thể hoàn thiện.

## 7. AUTO-ENV — Chủ động thiết lập môi trường kiểm thử (02/12/2026)

Áp dụng cả 7 APP HAK, bổ sung mục 6 và UX-01. Agent phải chủ động kiểm kê runtime, dependency, lockfile, công cụ build/test và workflow; cài theo phiên bản dự án (npm ci hoặc lệnh tương đương), không tự nâng phiên bản ngoài phạm vi. Thiếu Playwright, Electron, trình duyệt hoặc runtime: thiết lập đúng phiên bản nếu môi trường cho phép; nếu sandbox không hỗ trợ Windows/GUI, chuyển sang Windows Runner hoặc môi trường được cấp quyền. Chủ động commit/push và kích hoạt CI qua trigger phù hợp trong quyền hạn, kiểm tra không tự publish; sửa lỗi môi trường và lỗi code, chạy lại focused test rồi full CI đúng SHA. Bổ sung test mới vào suite/workflow để thực sự được chạy. Không vô hiệu hóa bảo mật, bỏ assertion hoặc lấy mock/skip thay E2E thật. Đóng gói thành công, dung lượng và checksum không đồng nghĩa nghiệm thu; phân biệt candidate, QA khóa thử và production, ghi provenance/BUILD_INFO, không ghi đè release cùng version. Nghiệm thu chính artifact cuối, nâng cấp tương tác và silent từ production liền trước, bảo toàn license theo binding policy và dữ liệu. Thiếu điều kiện ngoài quyền (runner, license thật, phần cứng, KCS) chỉ chặn tiêu chí phụ thuộc sau khi đã thử các phương án khả thi; ghi việc đã thử, log, điều kiện thiếu và hành động cụ thể, tiếp tục phần độc lập. Không yêu cầu chủ dự án thiết lập môi trường thay Agent nếu Agent có thể làm. Không thêm gate, không hạ chuẩn, không mở rộng quyền merge/tag/sign/publish hoặc kích hoạt Recovery production.
