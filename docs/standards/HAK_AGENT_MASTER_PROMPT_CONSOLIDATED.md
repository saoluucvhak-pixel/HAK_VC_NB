# MASTER PROMPT HỢP NHẤT — HAK_VC_NB — 02/12/2026
Repo https://github.com/saoluucvhak-pixel/HAK_VC_NB, Issue #86. Đọc README, Execution Master và phụ lục 06_VC_NB; refresh HEAD/PR/CI/release/quyền, kế thừa code/test, không ghi đè Agent khác.

Giữ com.hakgroup.dgvc, vn.hakgroup.dgvc, ADMIN/KE_TOAN/XEM và canUnlock theo policy hiện hữu. Giữ .dgvc trao đổi đối tác khác MST hợp lệ, không nhầm với restore backup khác MST. Bảo toàn công thức vận chuyển, giá, nhiên liệu, MISA nếu có, kỳ chốt và dữ liệu lịch sử. Windows NSIS.

1. Critical path P0/P1: baseline, native auth/session/context/owner, database identity/path. Không bắt buộc company_id mọi bảng; unknown deny, giữ dữ liệu. Chủ động schema/migration/refactor an toàn.
2. Tích hợp backup manifest V2, provenance/step-up/journal/rollback, clock/license, drain, E2E A→B→C→A thật theo stack. Không chỉ module rời.
3. O04 development/QA ngay: HAKR1/HAKRA1, 24h/15p/5p/60s, Ed25519 domain riêng, credential/session/journal/UI, cutover QA, contract/vectors/issuer chung. Production OFF đến review wire/trust/cutover, R0–R6/G và quyền phát hành; giữ V4, đường recovery hợp lệ đến khi thay thế đạt.
4. Focused tests, fix, commit theo quyền, scoped review từng lát cắt, full CI checkpoint. Audit toàn cây/PR song song. TECHNICAL tự xử lý; ENVIRONMENT chuẩn bị runner/fixture; POLICY chỉ hỏi quyết định thật. Chuẩn bị installer/request hợp lệ cho owner ký riêng, không giao key/vault/password; Windows manual chỉ case không tự động được.
5. Giữ 72 TC + 48 LC + 30 VCNB + 60 RC draft = 210; ownership/E/D/W/B map evidence, không đếm trùng. Progress/manifest/conformance/matrix/ownership/evidence đúng SHA, golden nghiệp vụ, Windows upgrade. Không đổi version/key/Product ID/công thức/quyền/HAK V4. Không merge main khi thiếu G0–G4/quyền/KCS; G5 và release riêng. Tiếp tục phần độc lập.

## Revision chung 02/12/2026 — chống tắc nghẽn
Áp dụng 01_MASTER đã cập nhật và mục 8 Execution Master. O01/O02/O04/O06 chỉ chặn đúng phần phụ thuộc; chủ động xử lý phần độc lập, Windows CI, QA khóa thử, fault injection, kiểm thử và cập nhật bằng chứng đúng SHA. Không tự thêm gate hoặc yêu cầu duyệt từng việc kỹ thuật đã được giao quyền. Authenticode chỉ bắt buộc theo policy áp dụng. Không coi tự rà soát là KCS độc lập, QA là production, hay fault injection là mất điện vật lý. Giữ nguyên quyền merge/release và phê duyệt wire/trust/production. Hoàn thiện draft đến mức có thể, không treo toàn dự án. Nguồn chung: https://github.com/saoluucvhak-pixel/HAK_APP_FSC/tree/cdeefe804464283d5982b0a02530e4d671cd50f2 .

## UX-01 — quyết định chủ dự án 02/12/2026
Áp dụng Group Master mục 20: đơn giản hóa thao tác, không xác thực Install Admin khi mở/đổi công ty; single không mật khẩu, account đăng nhập công ty. Tạo/gỡ/đăng ký lại/gia hạn/restore xác thực đúng phạm vi. Update giữ license hợp lệ theo binding policy. Nghiệm thu E2E giao diện thật, map TC/LC/app hiện có; không thêm gate. Giữ trusted guards, quyền nghiệp vụ và giới hạn production.

## AUTO-ENV — chỉ đạo chung 02/12/2026
Áp dụng Development Master mục 7: tự thiết lập dependency/runtime đúng lockfile; chuyển test không chạy được trong sandbox sang runner phù hợp; chủ động CI trong quyền hạn, không publish ngoài ý muốn. Không dừng vì thiếu Playwright/Electron; không coi đóng gói/hash là nghiệm thu; kiểm artifact cuối và upgrade thực tế, ghi đúng SHA. Chỉ giữ blocker ngoài quyền sau khi thử phương án khả thi, tiếp tục phần độc lập. Giữ UX-01 và mọi gate bảo mật/phát hành.
