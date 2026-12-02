# HAK_VC_NB — Bộ bàn giao hợp nhất V3.3 (02/12/2026)

Đọc đầu tiên [Prompt hợp nhất](HAK_AGENT_MASTER_PROMPT_CONSOLIDATED.md), [Execution Master](11_ACCEPTANCE_EXECUTION/HAK_EXECUTION_MASTER_V3.3_CONSOLIDATED.md), [O04](11_ACCEPTANCE_EXECUTION/HAK_O04_RECOVERY_IMPLEMENTATION_DIRECTIVE.md). Issue [#86](https://github.com/saoluucvhak-pixel/HAK_VC_NB/issues/86). Master gốc, Recovery DRAFT, RC1 giữ để truy vết. Phụ lục 06_VC_NB, checkpoint lịch sử phải refresh. Không checkout nhánh tài liệu thay code. Giữ com.hakgroup.dgvc, vn.hakgroup.dgvc, ADMIN/KE_TOAN/XEM và canUnlock theo policy hiện hữu. Giữ .dgvc trao đổi đối tác khác MST hợp lệ, không nhầm với restore backup khác MST. Bảo toàn công thức vận chuyển, giá, nhiên liệu, MISA nếu có, kỳ chốt và dữ liệu lịch sử. Windows NSIS.

---
## README lịch sử

# Bàn giao Agent VC_NB — V3.3 — Issue #86

Đọc toàn bộ 01_MASTER, 04_RECOVERY_DRAFT, 06_VC_NB, 10_LICENSE_CENTER. 11 file nguồn chung khớp blob SHA với FSC commit 203ea17ff50e43312d45e9d649f4e8a1c0915dd8; 4 phụ lục VC_NB kiểm đọc lại nội dung. Inventory evidence/SOURCE_TREE_SNAPSHOTS.json gồm 643 tracked file tại main 8e5339ed0a2e30d87811e92b44e6aa4b5f61a928, không phải audit nội dung hoặc test. Production 1.12.0, không PR mở tại checkpoint; refresh remote. Target 1.13.0 chỉ đề xuất, không tự tăng version.

## Bất biến riêng
Giữ com.hakgroup.dgvc, vn.hakgroup.dgvc, Electron/SQLite dgvc.sqlite/JsonStore legacy, NSIS, HAK V4/public key/DPAPI, ADMIN/KE_TOAN/XEM và canUnlock theo policy hiện hữu. Không dùng định danh hoặc phụ lục VC_HHH. Xung đột quyền chốt/mở kỳ phải BLOCKED chờ quyết định, không tự tước hoặc mở quyền. Gói trao đổi .dgvc (DANH_MUC/PHIEU_CAN/KY_TINH) khác MST đối tác hợp lệ theo hợp đồng/bên gửi/nhận vẫn phải hoạt động; không nhầm với restore backup khác MST (phải từ chối). Giữ preview/commit, conflict/dedup, nguồn gốc, kỳ IMPORTED chỉ xem/in. Checksum không phải chữ ký xác thực. Không thay công thức, giá, nhiên liệu, khấu trừ, kỳ chốt, MISA nếu có, mẫu in và lịch sử. Không sửa repo khác.

## Gate và hồ sơ
- G0 baseline, inventory SHA, audit toàn code/từng PR, quyền, mapping TC72/LC48/VCNB30/RC60 DRAFT = 210 lượt đối chiếu. Không phải PASS.
- G1 trusted AppContext/registry/full MST/databaseId/path/lock/journal, pre-open binding chỉ đọc, LKG/tombstone; không fallback kho trắng. Native read/write auth/router, session/revoke, lockout bền, step-up, last admin, Install Admin độc lập; giữ role. License/clock/renewal, backup VACUUM INTO/manifest/hash/schema/legacy provenance/staging/rollback/fault injection; không tự gán owner; giữ auth/license/clock.
- G2 E2E app thật A→B→C→A, drain/relaunch, golden 30 VCNB (xe, tuyến, hợp đồng, phiếu cân, giá, dầu, tiền, trao đổi .dgvc, MISA nếu có, Excel/PDF, JSON→SQLite, kỳ chốt). RC1 HTML thật ↔ verifier thật bằng test key, activation/renewal/sai product/máy/MST/key/signature/expiry/vault cũ. HAKR1 production BLOCKED; giữ V4, không tự thay wire/key hoặc phá đường recovery legacy hợp lệ.
- G3 Windows NSIS, upgrade thực tế từ production liền trước (1.12.0 tại checkpoint), install/repair/uninstall/reinstall, bảo toàn account/license/data. BUILD_INFO/SHA256SUMS hoặc tương đương, QA/production separation, scan artifact. Chỉ chạy workflow candidate nếu kiểm điều kiện publish an toàn và có quyền; không phát hành main.
- G4 full CI đúng HEAD, không P0/P1 áp dụng chưa đạt. PASS có SHA, OS, lệnh, fixture, expected/actual, log/run/job/artifact; mock/skip/CI cũ không thay E2E. N/A giải trình, DEFERRED cần duyệt. Thiếu evidence ghi PARTIAL/BLOCKED/NOT_RUN.
- G5 chỉ báo SẴN SÀNG KIỂM khi G0–G4 đủ; kiểm độc lập/chủ repo phê duyệt đúng SHA; merge/tag/release/sign/publish quyền riêng. Không sửa gate/force-push/tăng version để vượt kiểm.

Duy trì HAK_PROGRESS.md, HAK_IMPLEMENTATION_MANIFEST.json, HAK_CONFORMANCE_REPORT.md, HAK_ACCEPTANCE_MATRIX.md hoặc tương đương, inventory toàn cây, review code, từng PR/base/head/merge SHA/diff/CI/dependency, migration/rollback, bảo mật, nghiệp vụ, RC1, Windows installer, gap list, nghiệm thu, user guide, CHANGELOG Unreleased. Kế thừa hồ sơ hiện hữu. Không đưa key thật/vault/password/token/dữ liệu thật lên Git. Thiếu gh CLI thì gửi checkpoint để đăng issue, tiếp tục phần độc lập. Nhánh này chỉ tài liệu, không thay code hoặc chứng nhận nghiệm thu.

## Revision chung 02/12/2026 — chống tắc nghẽn
Áp dụng 01_MASTER đã cập nhật và mục 8 Execution Master. O01/O02/O04/O06 chỉ chặn đúng phần phụ thuộc; chủ động xử lý phần độc lập, Windows CI, QA khóa thử, fault injection, kiểm thử và cập nhật bằng chứng đúng SHA. Không tự thêm gate hoặc yêu cầu duyệt từng việc kỹ thuật đã được giao quyền. Authenticode chỉ bắt buộc theo policy áp dụng. Không coi tự rà soát là KCS độc lập, QA là production, hay fault injection là mất điện vật lý. Giữ nguyên quyền merge/release và phê duyệt wire/trust/production. Hoàn thiện draft đến mức có thể, không treo toàn dự án. Nguồn chung: https://github.com/saoluucvhak-pixel/HAK_APP_FSC/tree/cdeefe804464283d5982b0a02530e4d671cd50f2 .
