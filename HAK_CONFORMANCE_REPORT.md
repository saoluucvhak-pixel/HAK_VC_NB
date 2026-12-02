# Hồ sơ nghiệm thu checkpoint DGVC

## Môi trường và bằng chứng

Đối chiếu với [bộ tiêu chuẩn HAK ghim tại dea73f55](https://github.com/saoluucvhak-pixel/HAK_VC_NB/tree/dea73f55c73e47409db50e122d91e8c1b8482fdb/docs/standards). Các lần chạy cục bộ ngày 02/12/2026 trên worktree trước commit, Linux, Node 24.22.3, Electron 45.3.3, Chromium và Xvfb. Dùng SHA và log CI của PR khi xác nhận candidate.

- **Registry và storage.** `node --test tests/company.registry.test.js tests/licensing.company.test.js tests/storage.default.test.js tests/storage.appcontext.test.js` đạt 35/35. Fixture kho tạm ATTACH với MST khác, schema lạ và registry lỗi. Nghiệm thu đầy đủ còn cần thử lỗi ghi qua từng pha, databaseId, canonical path và rút ổ.
- **IPC và task drain.** `node --test tests/electron.lifecycle.test.js tests/auth.reset-by-license.test.js tests/spec.roles-sync.test.js` đạt 14/14. Thử từ chối khung/cửa sổ sai, đợi cả backup do yêu cầu đang chạy tạo, timeout giữ tác vụ và thử lại. Chưa đo đủ điều kiện trên vòng đời Windows thực.
- **Backup, restore và migration.** `node tests/electron.autoupgrade.js` xác nhận SQLite hoạt động và chuyển JSON→SQLite thành công trên fixture. Kho cũ và gói backup còn cần kiểm ownership, lỗi giữa các pha và rollback theo chuẩn mới.
- **License và recovery hiện hữu.** Bộ smoke licensing Electron dùng khóa fixture. Kích hoạt, mở lại, phát hiện file bị sửa, hết hạn giữa phiên, từ chối cập nhật khác MST và reset quản trị theo luồng hiện hữu đã chạy. Luồng hiện hữu có thêm kiểm thử giữ ticket khi chưa commit, chặn hai yêu cầu đồng thời và tiêu thụ ticket ở commit. Bộ tương thích O04 License Center RC1 ↔ app, journal và hai phạm vi quản trị vẫn cần bằng chứng riêng. Bản production giữ trust hiện hành.
- **Nghiệp vụ.** `node --test tests/calc.knownanswer.test.js tests/period.golden.test.js tests/compare.excel.test.js tests/rent.report.test.js tests/misa.invoice.test.js` đạt 29/29 cho mỗi chế độ JSON và SQLite. Các fixture kiểm cước, làm tròn, kỳ tính, đối chiếu Excel, báo cáo thuê, MISA và quyền liên quan. Chênh lệch do quy tắc làm tròn VAT theo dòng của fixture HAKQN được giữ theo kỳ vọng hiện hành.
- **Windows.** Bộ cài nguồn v1.12.0 tại `ad730af4a01cec33b10b06ad482c2e9933db7e75` có SHA-256 `918c6cb01c04b4cfaa969efaf3b31fa5725374d4186ef4ec5e9a1b6f6ff708e6`. Đã xác minh tệp và ASAR nguồn. Workflow kiểm riêng khóa thử bằng build QA, artifact cuối bằng khóa production, ASAR khớp sau cài đè, kích hoạt và giữ tệp thử sau gỡ. Windows và auto-update có dữ liệu đã kích hoạt cần giấy phép thử issuer cấp cho máy cô lập.
- **KCS và quyền phát hành.** Cần kiểm tra độc lập và quyết định chủ repo trước bump, merge, tag hoặc phát hành. Checkpoint chỉ dùng cấu hình candidate `publish=false`.

## Kiểm kê ownership

Đối chiếu danh mục với [schema ứng dụng](app/shared/schema.json). Bảng dưới mô tả vị trí lưu và phạm vi cần kiểm khi đổi công ty/download/restore. Nghiệm thu isolation toàn bộ là PARTIAL.

| Phạm vi | Thành phần | Cần kiểm |
|---|---|---|
| Bản cài | `dgvc-config.json`, registry các kho và lựa chọn công ty | Dữ liệu nghiệp vụ và bí mật cấp phép không đi qua export registry. Lock cạnh kho và các đường dẫn ngoài cần kiểm khi đổi kho. |
| Nghiệp vụ theo kho | DON_VI, XE, TUYEN_VC, PRICE_HISTORY, MA_DON_GIA, HINH_THUC_GIA, HOP_DONG, HOP_DONG_XE, PHIEU_CAN, GIAO_NHAN_DAU, XE_KM | MST đối tác trong giao dịch không đồng nghĩa MST chủ kho. Kiểm tính nhất quán dữ liệu lịch sử và phiếu đến muộn. |
| Import, tích hợp theo kho | IMPORT_PROFILE, IMPORT_BATCH, EXCHANGE_LOG, SYNC_REMINDER | Kiểm template, xem trước, dữ liệu tạm, file trao đổi và cấu hình nguồn riêng từng hồ sơ. |
| Kỳ tính theo kho | KY_TINH, TRANSPORT_CALCULATION, TRANSPORT_DETAIL, FUEL_DETAIL, BKVC_LINE, CALC_RUN | Kiểm snapshot đã chốt, số liệu, liên kết và xuất báo cáo trước/sau migration. |
| Bảo mật/cấu hình theo kho | USERS, AUDIT_LOG, CONFIG, license từng công ty và trạng thái phiên | Kiểm reset, cache, lockout và clock. Phân biệt backup cấp quản trị với gói nghiệp vụ. |
| Đầu ra và trạng thái thực thi | Backup, archive, file xuất, browser storage, cache, draft, phiên và hàng đợi tác vụ | Cần E2E A→B→C→A, kiểm scope file và dữ liệu còn lại sau restart. |
