# HAK GROUP MASTER STANDARD V3.3

**Quy chuẩn kiến trúc đa công ty, đa giấy phép, bảo mật, dữ liệu và triển khai ứng dụng desktop/offline HAK Group**

**Ban hành nội bộ: 01/12/2026 | Phiên bản 3.3 | Trạng thái: tiêu chuẩn triển khai, không phải chứng nhận ứng dụng.**

Thay thế V3.0–V3.2 làm chuẩn áp dụng mới; giữ nguyên các điều khoản kế thừa, trừ phần bổ sung hoặc làm rõ được nêu tại mục 18. Tài liệu lịch sử vẫn được bảo tồn. Áp dụng cho từng repo desktop/offline được giao, không tự sửa repo khác. Bộ tài liệu đồng hành gồm License V1.1, Development V1.0, Upgrade Prompt V3.3, Acceptance Checklist và Manifest Template. Các tham chiếu phiên bản cũ trong phần lịch sử chỉ mang tính truy vết. Không tự phê duyệt thay đổi wire, trust policy, khóa, nghiệp vụ, quyền production hoặc phát hành. Khi xung đột, bảo toàn bất biến và ghi BLOCKED; không dùng điều khoản mới để hạ bảo mật cũ.


## Quy chuẩn cấp phép đi kèm (V3.3)

Đọc đồng thời `HAK_LICENSE_MASTER_STANDARD_V1.1.md` khi triển khai giấy phép, CapPhep, recovery hoặc bộ cài. Tài liệu này quy định phía ứng dụng; quy chuẩn License quy định phía issuer và hợp đồng liên thông. Hai tài liệu cùng bắt buộc trong phạm vi tương ứng. Giữ nguyên giao thức HAK4/HAKA4/.haksetup, khóa ghim, Product ID và chính sách bảo mật hiện hành; nếu có xung đột không tự chọn điều khoản làm suy yếu bảo mật, ghi BLOCKED và xin phê duyệt phần thay đổi protocol. Các metadata quản lý giấy phép nội bộ không mặc nhiên là quyền được verifier xác thực. Không triển khai HAK5 bắt buộc.

## 00. Mệnh lệnh thực thi dành cho Coding Agent

- Khảo sát repo, branch, commit, working tree, kiến trúc, phiên bản runtime, bộ cài, luồng dữ liệu, giấy phép, quyền, các test hiện có. Không ghi đè thay đổi chưa commit của người dùng. Điền manifest ở mục 01 bằng bằng chứng từ mã nguồn; không đoán đường dẫn hoặc Product ID.
- Lập bảng đối chiếu từng yêu cầu: Đạt / Một phần / Chưa đạt / Xung đột / Không áp dụng (nêu lý do), kèm file và test. Chạy baseline test trước khi sửa; ghi lỗi có sẵn.
- Thực hiện tuần tự các lớp ở mục 16, ưu tiên tái sử dụng module hiện hữu; không viết lại toàn bộ app hoặc tạo hai hệ thống cấp phép, tài khoản, DB song song. Tên API chuẩn là hợp đồng logic; adapter được phép ánh xạ sang API bản địa.
- Bảo toàn nghiệp vụ, báo cáo, công thức, mẫu in, số liệu lịch sử, cấu hình, Product ID, khóa công khai và giao thức cấp phép. Không sửa ngoài phạm vi; không đưa secret, dữ liệu thật hoặc giấy phép thật vào Git, test hay log.
- Chỉ kiểm thử phá hủy trên bản sao/fixture cô lập. Không chạy migration thử trên dữ liệu sản xuất. Không tự reset, xóa, ghi đè hoặc đổi MST để vượt qua lỗi.
- Các quyết định đã quy định trong chuẩn này được thực thi không cần hỏi lại. Nếu xung đột với giao thức cấp phép hiện hành, có nguy cơ mất dữ liệu, cần bí mật không có sẵn hoặc thay đổi nghiệp vụ, dừng riêng phần bị chặn, báo bằng chứng và tiếp tục phần độc lập an toàn. Không tự hạ chuẩn để hoàn thành.
- Không sửa test để che lỗi, không bỏ guard, không dùng mock thay cho bằng chứng E2E thật. Không tự push, merge, phát hành, ký bản cài hoặc sửa production. Được build/test cục bộ khi an toàn.
- Chỉ tuyên bố hoàn thành khi mọi điều kiện bắt buộc áp dụng đều PASS có bằng chứng; nếu không, bàn giao trạng thái PARTIAL/BLOCKED theo mục 17.

## 01. App Manifest và khảo sát repository

Sử dụng bảng manifest trong Phụ lục A làm cơ sở. Bổ sung các trường sau vào hồ sơ triển khai `HAK_IMPLEMENTATION_MANIFEST.md` (hoặc JSON schema tương đương):

| Nhóm | Thông tin phải xác minh |
|---|---|
| Định danh | Tên app, productId, appId, userData thực tế, phiên bản, branch/commit |
| Runtime | Electron/Node/.NET/hybrid, engine và phiên bản DB, native helper, browser storage |
| Dữ liệu | Tất cả DB, JSON, IndexedDB, localStorage, cache, temp, drafts, chứng từ, backup, export, token tích hợp; chủ sở hữu và vị trí |
| License | Giao thức, khóa công khai, install ID, hardware binding, clock, recovery/reset, required/optional fields |
| Bảo mật | Auth, KDF, IPC/native endpoints, permission map, process/DB lock, OS ACL |
| Migration | Các schema/phiên bản nguồn hỗ trợ, đường dẫn cũ, phương án snapshot/rollback |
| Build | Lệnh test, build, NSIS, helper, Fuses, môi trường Windows và điều kiện ký |

Không để placeholder chưa xử lý trong cấu hình chạy thật. Phụ lục là bản đồ tham chiếu V2.5, không phải bằng chứng hiện trạng repo.

## 02. Mục tiêu và phạm vi

Một bản cài ứng dụng hỗ trợ nhiều hồ sơ công ty, mỗi hồ sơ có giấy phép, dữ liệu, tài khoản, audit, cấu hình nghiệp vụ và backup riêng. Không giới hạn cứng số hồ sơ. Mỗi tiến trình nghiệp vụ chỉ hoạt động với một hồ sơ; đổi hồ sơ bằng đóng an toàn và khởi chạy lại. Khởi động bình thường luôn qua Launcher nếu có hồ sơ; lần tạo mới hoàn tất được mở thẳng hồ sơ vừa tạo sau đầy đủ kiểm tra và xác thực. Không cho nhiều tiến trình ghi cùng một vùng dữ liệu.

## 03. Nguyên tắc bất biến và thứ tự ưu tiên

Bảo toàn dữ liệu, bảo mật, tính hợp lệ giấy phép và cô lập công ty là các bất biến đồng thời, không được đánh đổi cho nhau. Tiếp theo là bảo toàn nghiệp vụ, hợp đồng tương thích, yêu cầu đặc thù, giao diện và hiệu năng. Nếu bất biến xung đột, không tự chọn bỏ một bất biến.

Giữ nguyên HAK4, HAKA4, .haksetup, issuer public key, Ed25519/X25519/AES-GCM, Product ID và khả năng tương thích công cụ HAK-CapPhep.html / HAK-CapPhep-MoiApp.html theo giao thức hiện hành đã xác minh. Không phát minh trường bắt buộc trong payload đã ký hoặc giao thức reset mới. Mọi bổ sung metadata nội bộ phải tách khỏi payload giấy phép.

Mô hình đe dọa: ngăn truy cập trái quyền qua app, IPC, helper, import và lỗi vận hành; không tuyên bố chống được người có toàn quyền quản trị OS hoặc sửa binary trên máy offline. Dùng ACL và bảo vệ bí mật theo nền tảng; không coi thư mục riêng hoặc MST là mã hóa dữ liệu.

## 04. HAK Core và hợp đồng kỹ thuật

Chuẩn hóa semantics, schema có version và bộ conformance test. Có thể dùng module chung `HAK_CORE_STANDARD` khi đã có quyền và hạ tầng; không bắt buộc tạo repo mới hoặc chuyển stack. Electron, .NET và hybrid dùng adapter tương thích. Một composition root được giữ session đang hoạt động; cấm singleton nghiệp vụ không gắn context.

`CompanyContext` bất biến gồm productId, companyId, mst, databaseId, canonical paths, sessionId và dịch vụ theo hồ sơ. Context chỉ do trusted main/native tạo; renderer không được tự chọn context cho từng lệnh. Worker/job nhận context cố định, không tra biến global có thể đổi.

Hợp đồng logic (kiểu tham số có thể ánh xạ nhưng hành vi và mã lỗi phải đồng nhất):

| API | Hành vi |
|---|---|
| normalizeMst(raw) | Chuẩn hóa hoặc INVALID_MST |
| getCompanyPaths(userData, companyId, options) | options chứa dataDir, backupDir; trả profileDir, licenseDir, dataDir, backupDir, dbFile, accountFile, lockFile, renewFlagFile, expiryWarnedFile, auditDir, cacheDir, tempDir |
| validateCompanyDataDir(target, registry, options) | Kiểm tra theo operation, identity, quyền, dung lượng, canonical path; không ghi dữ liệu nghiệp vụ |
| runCompaniesMigration(userData, options) | Idempotent, journal, snapshot, rollback/recovery |
| can(sessionUser, permission) | Default deny, kiểm tra session và quyền trong trusted layer |
| assertLockedFields(incoming, licensed, mode) | So sánh/kiểm tra MST, từ chối hoặc đồng bộ theo mode quy định mục 07; trả kết quả structured |
| getCompanyBinding(store) | Đọc metadata định danh, không ghi lại tự động |
| authorizeOperation(session, permission, context) | Guard bắt buộc trước tác vụ nhạy cảm |
| drainTasks(context, options) | Ngừng nhận việc mới, đợi hoặc hủy an toàn |
| recoverInterruptedOperation(journal) | Khôi phục nhất quán sau lỗi/crash |

Kết quả lỗi chuẩn gồm code, safeMessage, operationId, retryable; chi tiết kỹ thuật chỉ trong log đã lọc. Event audit nội bộ có schema version, không cho renderer tự phát sinh event có giá trị xác thực.

## 05. Định danh, registry và cô lập đường dẫn

MST là khóa hồ sơ duy nhất **trong một Product ID/bản cài**. Định dạng mục tiêu: 10 chữ số hoặc 10 chữ số + dấu gạch + 3 chữ số; trim khoảng trắng ngoài, chấp nhận 13 số liền và chuẩn hóa thành 10-3; từ chối ký tự khác, dấu gạch sai, path traversal, kiểu dữ liệu số làm mất số 0 đầu. Đối chiếu compatibility với license đang phát hành; hồ sơ legacy không phù hợp phải vào recovery, không sửa âm thầm. Không xác minh pháp lý MST chỉ bằng regex.

Metadata dữ liệu gồm productId, mst, databaseId (UUID ổn định), schemaVersion. databaseId giữ nguyên khi move/restore cùng dòng dữ liệu; restore cùng MST nhưng khác databaseId yêu cầu xác nhận admin về thay thế dữ liệu; khác MST/product luôn từ chối. Không tự gắn MST cho DB chưa xác định nguồn gốc. Với dữ liệu cũ thiếu binding, đối chiếu giấy phép cũ và dữ liệu nguồn đáng tin, nếu thiếu/mâu thuẫn thì yêu cầu quy trình recovery xác minh.

Registry `companies.json` có schemaVersion, defaultId, lastUsedId, items: id, mst, ten, dataDir, backupDir, databaseId, createdAt, lastUsedAt và cache trạng thái. Trạng thái cache không cấp quyền. Ghi atomic qua temp cùng volume, flush và replace phù hợp OS; serialize writer; lưu bản last-known-good, kiểm tra schema. Không tạo registry rỗng khi file bị hỏng.

Cấu trúc đích logic (adapter có thể giữ đường dẫn legacy):

```text
userData/
  companies.json
  system/installation.json
  system/operations/                 # journal giao dịch
  license/clock.json                 # chung mọi hồ sơ của app
  cai_dat_may.json
  companies/<MST>/
    profile.json
    license/                         # license, pending renewal, reset, warning
    auth/                            # tài khoản, lockout; tương thích tai_khoan.json
    data/                            # DB và chứng từ nếu không chọn ổ ngoài
    backups/                         # nếu không cấu hình riêng
    audit/
    cache/
    temp/
    drafts/
    integrations/
    recovery/
  pending/<request-id>/
  removed/<MST>_<operation-id>/
  data-summary.ini
```

Mọi vùng dữ liệu có thể ghi phải thuộc một hồ sơ, kể cả localStorage/IndexedDB (partition riêng hoặc thay thế bằng storage có namespace cưỡng chế), token OAuth, spreadsheet ID, mẫu nhập Excel, mẫu in tùy chỉnh, file tạm, spool nghiệp vụ, danh mục tự tạo, worker cache. Chỉ dùng chung tài nguyên tĩnh: OCR, thư viện UI, template gốc, binary native, theme mặc định. Cấu hình máy in phân loại theo máy và theo nghiệp vụ; không dùng chung đường dẫn xuất chứa dữ liệu.

Canonicalize đường dẫn thực tế, kể cả Windows case-insensitive, UNC, symlink/junction/reparse point, ổ đĩa và parent tồn tại; chặn đường dẫn hệ thống, thư mục app, profile khác và các cặp chồng lấn dữ liệu/backup/temp. Backup mặc định nằm trong vùng dành riêng của cùng hồ sơ; không coi đây là xung đột, nhưng loại trừ backup khỏi nguồn backup để tránh đệ quy. Kiểm tra lại ngay trước ghi/move/restore để giảm TOCTOU; từ chối reparse point không được hỗ trợ. Không tự tạo DB nếu ổ dữ liệu đã đăng ký mất kết nối. Khóa OS/DB thích hợp, không chỉ dựa vào file PID. Không hỗ trợ ghi đa máy vào network share nếu chưa có cơ chế locking được xác minh.

## 06. Vòng đời hồ sơ và Launcher

Trạng thái độc lập: licenseStatus = active, expiring_soon (còn tối đa 7 ngày), license_expired, reissue_required, pending_activation, invalid, clock_anomaly; dataStatus = unchecked, ready, missing, mst_mismatch, incompatible, corrupted, locked; lifecycle = pending, registered, removed, recovery_required. Session state = BOOT, PREFLIGHT, LAUNCHER, LICENSE_CHECK, AUTHENTICATING, DATA_VALIDATION, READY, DRAINING_TASKS, SHUTDOWN, RECOVERY. Trạng thái tổng hợp hiển thị không thay thế kiểm tra runtime.

Khóa single instance sớm trước migration/khởi tạo dịch vụ. PREFLIGHT phục hồi journal còn dang dở, chạy migration cần thiết, đọc registry. Không có hồ sơ: bootstrap tạo mới; có hồ sơ: Launcher tìm theo tên/MST, sắp lastUsedAt giảm dần, chọn mặc định hợp lệ rồi lastUsedId, không tự mở. Hiển thị tên, MST, hạn, trạng thái giấy phép, mode tài khoản, lần dùng; không mở DB hồ sơ chưa chọn. Chỉ hiển thị metadata tối thiểu, không đọc nghiệp vụ trước auth.

Mở: xác minh giấy phép và clock → xác thực (single hoặc account theo mục 08) → kiểm tra đường dẫn/lock/binding/schema → khởi tạo context → cập nhật lastUsedAt và cảnh báo hết hạn tối đa một lần/ngày/hồ sơ → READY. Kiểm tra license/permission trước thao tác nhạy cảm và định kỳ trong phiên; nếu hết hạn hoặc bất thường, ngừng nhận ghi mới, hoàn tất/rollback giao dịch đang chạy, cho phép đóng an toàn và luồng recovery được cấp quyền, không mở nghiệp vụ bằng license không hợp lệ.

Tạo mới: xác thực quản trị bản cài (bootstrap lần đầu theo mục 08), tạo pending theo UUID, sinh HAK4 riêng, nhập HAKA4 rồi .haksetup theo giao thức hiện hành, kiểm tra product/MST/install/request binding; từ chối MST trùng kể cả tombstone chưa được xử lý. Chọn dataDir trống hợp lệ, ghi journal, khởi tạo DB và binding, auth mode và tài khoản theo lựa chọn, đồng bộ trường khóa, ghi audit, commit registry cuối. Chỉ vào app sau commit và auth đầy đủ. Hủy dọn đúng tài nguyên tạm do giao dịch tạo, không xóa thư mục người dùng có sẵn.

Gỡ hồ sơ: cần quyền bản cài + xác thực admin hồ sơ (hoặc single theo mục 08) + gõ đúng MST. Không xóa DB, backup, chứng từ, license hoặc auth; chuyển metadata profile sang removed có journal, giữ nguyên external dataDir, lưu tombstone gồm identity và canonical paths. Không chuyển thư mục khi DB/worker còn mở. Nếu dataDir nằm trong profile, cập nhật đường dẫn lưu trữ trong tombstone sau move. Không cấp lại đường dẫn đã dành cho tombstone.

Đăng ký lại: chọn tombstone hoặc ATTACH_EXISTING; xác thực bản cài và quyền hồ sơ/recovery hợp lệ, xác minh license hiện hành, product/MST/databaseId, khôi phục metadata/auth, kiểm tra lock và commit registry. Không tạo DB trắng thay DB cũ, không tự bỏ mật khẩu. Nếu thiếu license/auth, dùng luồng recovery chính thức.

## 07. Giấy phép, clock và trường khóa

Mỗi hồ sơ có LicenseService riêng; mọi phản hồi gắn với pending request tương ứng theo giao thức hiện hành. Không thay đổi crypto, khóa ghim, product hoặc ràng buộc cài đặt. Chống replay theo cơ chế sẵn có; không giả định giao thức có trường chưa được xác minh.

Gia hạn/cập nhật: từ Launcher xác thực admin hồ sơ trước khi thay đổi, hoặc từ phiên admin với step-up; license hết hạn không được ngăn auth quản trị phục vụ gia hạn. Tạo pending renewal riêng, giữ license cũ; xác minh cùng MST/product, hiển thị diff trường khóa, đồng bộ license và metadata DB theo journal có thể phục hồi. Commit xong mới xóa pending/reset cảnh báo, audit COMPANY_UPDATED_BY_LICENSE. Hủy/lỗi giữ trạng thái cũ; không mở nghiệp vụ khi trạng thái giao dịch chưa nhất quán. Không đổi MST hồ sơ.

Nâng cấp/sửa chữa thông thường giữ install ID và license nếu policy hiện hành cho phép; nếu install ID/hardware binding thực sự thay đổi hoặc policy yêu cầu thì reissue_required. Cấp lại hàng loạt: xác thực bản cài để lập danh sách yêu cầu; từng hồ sơ phải có quyền admin/recovery tương ứng trước commit. N mã độc lập, sao chép từng mã hoặc danh sách; lỗi một hồ sơ không chặn hồ sơ khác. Không cấp lại tự động, không bỏ kiểm tra signature.

Clock chung cho mọi hồ sơ **của cùng ứng dụng/bản cài** tại userData/license/clock.json; không tự triển khai clock liên app khi chưa có chuẩn tương thích và quyền OS được phê duyệt. Nếu policy hiện hành có clock toàn máy/liên app mạnh hơn, bảo toàn cơ chế đó. Migration loại trừ clock khỏi danh sách file chuyển, không reset/rollback clock; hợp nhất mốc hợp lệ đã xác minh bằng giá trị lớn nhất, xử lý clock hỏng/thiếu bất thường theo recovery hiện hành, không tự coi là lần đầu. Ghi atomic, chống race, kiểm tra trước cấp quyền và cập nhật theo policy. Offline không bảo đảm chống người có quyền OS sửa toàn bộ trạng thái.

Trường luôn khóa: TenCty, DiaChi, MST, SDT và trường required theo manifest. Báo cáo ngày: thêm DiaChiThuMua và MaHS; Xuất hàng: thêm MaHS. MaHS là chuỗi đúng 10 chữ số theo chuẩn HAK V2.5 (không áp quy tắc 10 số cho địa chỉ); đối chiếu ý nghĩa và validation thật với license issuer trước triển khai. Optional MaHS/NhaMay/DiaChiThuMua chỉ khóa nếu license có giá trị; required thắng optional. Khi license mới bỏ giá trị optional, mở khóa và giữ giá trị hiện tại cho admin chỉnh nếu hợp lệ. Trường nội bộ như kế toán trưởng, người lập, giám đốc không thuộc license, sửa theo quyền nghiệp vụ.

UI readonly, dấu *, icon khóa, chú thích và nút cập nhật license theo quyền. Trusted layer phân biệt mode: WRITE/IMPORT_CONFIG từ chối thay đổi trường khóa (LOCKED_FIELD_RESET ghi kèm kết quả rejected nếu phù hợp tương thích); SYNC_LICENSE/RESTORE_SAME_COMPANY chỉ đồng bộ giá trị license hợp lệ, audit trường được reset. Mọi mode khác MST từ chối MST_MISMATCH trước ghi. Không áp MST của đơn vị sở hữu lên MST đối tác/người bán/nhà cung cấp; phiếu cân Excel thông thường không có MST chủ hồ sơ vẫn được nhập vào context đã xác thực, không bắt buộc thêm cột MST. Gói trao đổi/backup có định danh chủ sở hữu phải xác minh binding. Báo cáo mới lấy thông tin đơn vị từ nguồn license đã đồng bộ, không tự sửa chứng từ lịch sử đã chốt.

### 07.1. Liên thông HAK License Center

- CapPhep quản lý danh mục theo MST chuẩn hóa, product policy, thiết bị, lịch sử cấp/gia hạn/cấp lại; app chỉ tin dữ liệu đã xác minh bằng giao thức hiện hành. Định danh nội bộ ở issuer không thay thế binding phía app.
- Báo cáo ngày giữ yêu cầu hiện hành của CapPhep đối với PhieuCan và DNTT (link Google Sheets) ngoài DiaChiThuMua và MaHS; HDNCC, Hosokeo, XuatHang theo policy từng app. Không tự mở khóa link hiện được quản lý bằng license; muốn chuyển sang cấu hình admin phải có quyết định riêng và migration. Các link không phải mặc nhiên là trường định danh doanh nghiệp. Không ghi URL nhạy cảm vào audit.
- Cảnh báo hết hạn trước 30/15/7/3/1 ngày, tối đa một lần/ngày/hồ sơ. Khi hết hạn chỉ mở luồng chọn hồ sơ, xác thực quản trị, gia hạn và recovery; quyền sao lưu/đọc/xuất khi hết hạn theo policy hiện hành hoặc quyết định được phê duyệt, không tự mở thêm quyền. Không cho sửa/nhập/xóa/đồng bộ nghiệp vụ trái policy.
- Không coi thu hồi trong sổ CapPhep là thu hồi tức thời trên máy offline; chỉ cưỡng chế danh sách thu hồi, revision hoặc key rotation nếu verifier và protocol đã được phê duyệt, kiểm thử. Không chấp nhận key tự khai. Không cấp quyền vô thời hạn nếu chưa được hỗ trợ.
- Đối chiếu adapter với LC-01–LC-42 của quy chuẩn License; phần không áp dụng ghi N/A có lý do, phần thiếu verifier hoặc approval ghi BLOCKED/DEFERRED đúng phạm vi.

## 08. Tài khoản, xác thực và phân quyền

Tách quyền quản trị bản cài khỏi quyền nghiệp vụ. Quản trị bản cài quản lý registry, tạo/gỡ/đăng ký lại hồ sơ và điều phối cấp lại; không mặc nhiên đọc dữ liệu, reset mật khẩu hoặc thay đổi license của công ty. Bootstrap bản cài mới yêu cầu thiết lập credential quản trị hoặc cơ chế xác thực OS đáng tin cậy đã được xác minh. Bản nâng cấp dùng admin legacy đã xác thực để thiết lập quản trị bản cài; single legacy không có credential phải qua bước thiết lập tương tác có xác thực OS, không cấp quyền từ renderer. Nếu chưa có cơ chế phù hợp, ghi BLOCKED; không dùng mật khẩu mặc định. Quản trị bản cài bị khóa hoặc quên mật khẩu phải dùng CapPhep theo mục 08.1, không dùng MST hay xóa file để reset.

Giữ ba vai trò nghiệp vụ admin, entry, view; mode single không cần đăng nhập khi mở nghiệp vụ nhưng yêu cầu xác thực quản trị bản cài cho thao tác nhạy cảm. Mode single là chế độ tin cậy người sử dụng máy, không phải cách bảo vệ khỏi người có quyền truy cập OS; nêu rõ khi chọn. Chuyển single → account phải tạo ít nhất một admin trước commit; account → single yêu cầu admin step-up + xác nhận rõ hậu quả; bảo toàn tài khoản cũ trong trạng thái không hoạt động hoặc migrate có kiểm chứng, không cho bypass bằng sửa UI.

| Quyền | Admin hồ sơ | Entry | View | Single |
|---|---|---|---|---|
| Xem/in/xuất báo cáo | Có | Có | Có | Có |
| Nhập/sửa/xóa nghiệp vụ theo chính sách hiện hành | Có | Có | Không | Có |
| Sao lưu ngay vào đích đã cấu hình | Có | Có | Không | Có |
| Đổi dataDir/backupDir, cấu hình tích hợp | Có, step-up | Không | Không | Xác thực bản cài |
| Restore, nhập dữ liệu cũ hàng loạt | Có, step-up | Không | Không | Xác thực bản cài |
| Chốt/mở kỳ theo quy tắc nghiệp vụ | Có | Không | Không | Xác thực bản cài |
| Cập nhật license, quản lý user/mode | Có, step-up | Không | Không | Xác thực bản cài |
| Thêm công ty | Chỉ nếu có quyền bản cài | Không | Không | Xác thực bản cài |
| Gỡ/đăng ký lại | Quyền bản cài + admin hồ sơ | Không | Không | Xác thực bản cài |

Quyền nghiệp vụ chi tiết hiện hành vẫn có hiệu lực (ví dụ kỳ đã khóa không cho admin sửa trực tiếp nếu chưa mở kỳ hợp lệ). Cấm quyền mới mặc định; lập danh sách toàn bộ endpoint và permission. View xuất báo cáo nhưng không sửa DB hoặc cấu hình. Nhập Excel nghiệp vụ thông thường được phân biệt với nhập dữ liệu lịch sử hàng loạt/restore.

Schema account có version, mode, users: userId, username, role, salt, hash, kdfParams, disabled, createdAt. Mật khẩu mới tối thiểu 8 ký tự, không toàn khoảng trắng; dùng scrypt với salt ngẫu nhiên, tham số được benchmark và lưu version, so sánh constant-time. Giữ tương thích hash cũ và rehash sau login thành công nếu cần; không lưu plaintext. Username chuẩn hóa nhất quán, không trùng. Không xóa, disable, hạ quyền admin hoạt động cuối cùng; kiểm tra trong giao dịch serialize. Lockout theo hồ sơ/tài khoản, giới hạn thử, lưu bền, không reset bằng đổi công ty. Session hết hiệu lực khi logout, khóa app, đổi công ty, thay đổi quyền hoặc reset mật khẩu; không tin role renderer gửi. Step-up dùng credential admin hiện tại hoặc cơ chế OS đã chọn, hiệu lực ngắn và giới hạn theo thao tác.

### 08.1. Quên mật khẩu quản trị — khôi phục bằng HAK CapPhep (bắt buộc)

- Tại Launcher, màn đăng nhập và màn xác thực quản trị bản cài, có nút **Quên mật khẩu quản trị / Khôi phục bằng CapPhep**. Cho phép khởi tạo yêu cầu khi chưa đăng nhập, kể cả khi tài khoản bị khóa hoặc giấy phép hết hạn.
- Phân biệt phục hồi admin hồ sơ công ty và quản trị bản cài; quyền phục hồi của hai phạm vi không thay thế nhau.
- App tạo yêu cầu phục hồi riêng theo giao thức hiện hành. Người dùng sao chép mã sang HAK-CapPhep.html / HAK-CapPhep-MoiApp.html. Người có thẩm quyền cấp phép xác minh và phát hành phản hồi phục hồi có xác thực; người dùng nhập phản hồi vào app.
- Trusted layer xác minh chữ ký/xác thực mật mã, Product ID, install binding theo policy, request ID, tài khoản đích, phạm vi phục hồi và MST đối với admin hồ sơ. Yêu cầu có hạn sử dụng, dùng một lần, chống phát lại, lưu pending riêng. Không dùng MST, mã cố định hoặc giấy phép thông thường thay quyền phục hồi.
- Sau khi xác minh thành công, chỉ mở màn **Đặt mật khẩu quản trị mới**. Nhập và xác nhận mật khẩu mới theo mục 08, không yêu cầu mật khẩu cũ. Không mở dữ liệu nghiệp vụ hoặc cấp phiên admin trước khi hoàn tất.
- Ghi hash mật khẩu mới bằng KDF theo mục 08, commit an toàn cùng trạng thái yêu cầu đã dùng. Hủy/lỗi giữ thông tin xác thực cũ; crash phải phục hồi nhất quán và không cho dùng lại phản hồi đã commit. Thành công thì thu hồi phiên cũ của tài khoản đích, xóa lockout của tài khoản đó, ghi audit AUTH_RESET và quay lại đăng nhập bằng mật khẩu mới.
- Không đổi MST, giấy phép, hạn sử dụng, dữ liệu, vai trò, chế độ tài khoản hoặc mật khẩu tài khoản khác. Không gửi mật khẩu cũ/mới sang CapPhep, không lưu plaintext. Phục hồi mật khẩu không thay thế gia hạn giấy phép.
- Agent phải khảo sát cả app và CapPhep, tái sử dụng cơ chế reset hiện có. Không tự thay đổi HAK4/HAKA4/.haksetup hay phát minh payload. Nếu chưa hỗ trợ recovery có xác thực cho phạm vi yêu cầu, ghi BLOCKED và đề xuất mở rộng tương thích được chủ dự án phê duyệt; không tạo đường bypass hoặc mật khẩu chung. Chỉ nghiệm thu khi kiểm thử thực tế giữa app và CapPhep. Áp dụng mục 08 của HAK_LICENSE_MASTER_STANDARD_V1.0: xác minh quyền người yêu cầu qua kênh đáng tin cậy trước khi cấp reset, tái xác thực người cấp, mục đích phục hồi riêng và không dùng HAKA4 kích hoạt làm quyền reset. Thời hạn reset đề xuất 15 phút, chỉ áp dụng nếu protocol/policy được duyệt.


## 09. Bảo mật IPC, native helper và audit

Electron contextIsolation=true, sandbox=true, nodeIntegration=false; preload chỉ expose API hẹp, kiểm tra sender/frame/origin, schema input, permission, context và path tại main. CSP hạn chế script/network; không cho renderer thực thi shell, truy cập file tùy ý hoặc gửi raw SQL. Native helper xác minh command, context, nguồn gọi và session bằng cơ chế trusted hiện có; không dựa vào tham số role từ renderer. Không đưa secret vào argv, URL, stdout, crash dump. Giữ Fuses và verify-fuses, bỏ qua HAK_LICENSE_* QA ở bản đóng gói. Bảo vệ credential bằng cơ chế nền tảng như DPAPI khi phù hợp; không tự đổi cách mã hóa legacy làm mất khả năng giải mã.

Audit riêng từng hồ sơ, thêm audit cấp bản cài cho hoạt động registry/bootstrap và các sự kiện chưa có hồ sơ. Event gồm version, eventId, operationId, thời điểm, productId, companyId nếu có, actorId/role, action, result, errorCode; không chứa mật khẩu, token, private key, payload license hoặc dữ liệu nghiệp vụ nhạy cảm. Audit các lần từ chối quyền và recovery; quản lý dung lượng/retention, không tự xóa audit để che lỗi. Không tuyên bố audit chống sửa tuyệt đối trên máy offline. Nếu audit bắt buộc cho tác vụ nhạy cảm mà không ghi được thì không commit tác vụ, dùng journal recovery nếu đang thực hiện dở.

Mã lỗi tối thiểu: INVALID_MST, DUPLICATE_MST, MST_MISMATCH, PRODUCT_MISMATCH, DATA_DIR_CONFLICT, DATA_DIR_MISSING, DATA_DIR_NOT_WRITABLE, DISK_FULL, DATA_LOCKED, DATA_CORRUPTED, SCHEMA_INCOMPATIBLE, BINDING_UNKNOWN, LICENSE_INVALID, LICENSE_EXPIRED, REISSUE_REQUIRED, CLOCK_ANOMALY, AUTH_REQUIRED, AUTH_FAILED, PERMISSION_DENIED, LAST_ADMIN_PROTECTED, LOCKED_FIELD_WRITE, TASK_BUSY, BACKUP_INVALID, MIGRATION_FAILED, RECOVERY_REQUIRED, OPERATION_CANCELLED.

Audit tối thiểu: COMPANY_ADDED_BY_LICENSE, COMPANY_UPDATED_BY_LICENSE, COMPANY_SWITCHED (ghi sự kiện yêu cầu/đóng thành công; mở mới ghi COMPANY_OPENED), LICENSE_REISSUED, LOCKED_FIELD_RESET, PERMISSION_DENIED, COMPANY_REMOVED, COMPANY_REATTACHED, AUTH_RESET, AUTH_MODE_CHANGED, BACKUP_CREATED, RESTORE_COMPLETED, DATA_MOVED, MIGRATION_COMPLETED, OPERATION_FAILED. Phân biệt mã lỗi và event, không dùng cùng một field cho cả hai.

## 10. Dữ liệu, sao lưu, di chuyển và khôi phục

validateCompanyDataDir theo operation: CREATE_NEW chỉ thư mục mới/trống hoặc thư mục con MST do app tạo; OPEN_EXISTING kiểm tra DB/binding; ATTACH_EXISTING và MIGRATE_LEGACY cho DB cũ đã xác minh; MOVE_DATA kiểm tra nguồn và đích trống; RESTORE_BACKUP kiểm tra gói và vùng staging, không yêu cầu thư mục DB hiện tại trống. Không ghi thử vào DB thật chỉ để validate. Kiểm tra dung lượng đủ cho snapshot + staging + rollback theo kích thước thực tế, không dùng một ngưỡng cứng cho tất cả app.

Backup dùng SQLite online backup API hoặc snapshot nhất quán đã kiểm chứng; không copy DB đang ghi mà bỏ WAL/SHM. Với nhiều store, khóa/quiesce ghi để có cùng điểm snapshot. Manifest versioned: backupFormatVersion, productId, companyId, mst, databaseId, schemaVersion, appVersion, createdAt UTC, backupType, files[{path,size,sha256}]. Bao gồm toàn bộ dữ liệu nghiệp vụ, chứng từ, cấu hình nghiệp vụ cần phục hồi; không mặc định chứa license, install ID, clock, password hash hoặc OAuth token. Backup full-system nếu app đã hỗ trợ phải có format và chính sách recovery riêng, không làm yếu bảo mật. Giữ mã hóa backup hiện hành; checksum chỉ phát hiện hỏng, không chứng minh nguồn gốc chống giả mạo. Dùng xác thực mật mã nếu mô hình đe dọa yêu cầu và có phương án quản lý khóa.

Kiểm tra archive traversal, absolute path, symlink, giới hạn kích thước giải nén, file manifest và hash trước restore. Backup legacy thiếu manifest không tự chấp nhận: adapter xác minh binding bằng dữ liệu đáng tin, nếu không xác minh được chuyển recovery. Không restore khác MST/product, không tự đổi binding. Khác databaseId cùng MST phải xác nhận admin và mô tả thay thế. Schema mới hơn app từ chối; schema cũ chỉ migrate qua đường hỗ trợ. Restore staging, snapshot hiện trạng, integrity check và kiểm tra nghiệp vụ, quiesce/đóng DB, swap/commit journal, mở lại và audit. Khi lỗi rollback về hiện trạng hoặc RECOVERY_REQUIRED, không tạo DB rỗng. Auth/license/clock hiện tại giữ nguyên; đồng bộ trường khóa hợp lệ trước mở.

Move data: xác thực, kiểm tra nguồn/đích canonical, ngừng ghi, snapshot, copy qua staging (không rename xuyên volume), xác minh file/hash/binding/integrity, commit registry sau khi đích sẵn sàng, giữ nguồn đến khi xác minh mở thành công. Dọn nguồn chỉ khi admin xác nhận và chính sách lưu giữ cho phép. Không tự xóa nguồn nếu lỗi. Move backupDir riêng không làm thay đổi dataDir. Ổ ngoài mất kết nối: khóa ghi, thông báo, retry có kiểm soát; không fallback DB mặc định.

Sao lưu tự động theo từng công ty với lịch/retention cấu hình được; không tự mở DB công ty chưa xác thực chỉ để backup. Nếu cần backup nhiều hồ sơ không đăng nhập, phải có cơ chế service được cấp quyền riêng và thiết kế rõ; không mặc định triển khai. Không ghi đè backup tốt cuối cùng, không xóa ngoài phạm vi quản lý, cảnh báo ổ đầy. Export backup ra đích khác phải có quyền và xác nhận phù hợp.

## 11. Migration, nâng cấp và phục hồi giao dịch

Migration từ mô hình một công ty hoặc phiên bản multi-company cũ: phát hiện schema và paths thực tế; kiểm tra license/binding và quyền migration theo policy; không tự tạo hồ sơ mới khi migration thất bại. Snapshot nhất quán toàn bộ DB/store/chứng từ cần thiết, registry, account, cấu hình và license thuộc hồ sơ; giữ clock riêng, không rollback clock. Kiểm kê file bằng danh sách cho phép; tuyệt đối không move `userData/license/*` nguyên thư mục. Giữ dataDir legacy nếu an toàn, adapter đường dẫn thay vì di chuyển vô ích. Nếu nguồn thiếu identity thì recovery, không gán theo tên thư mục.

Journal mỗi operation có operationId, type, identity, source/target, phase, snapshot reference, verified files và trạng thái commit, không chứa secret. Các pha PREPARED → STAGED → VERIFIED → COMMITTING → COMMITTED → CLEANED; FAILED/RECOVERY_REQUIRED nếu chưa thể phục hồi. Ghi journal bền trước side effect; restart phải xác định được hoàn tất hay rollback theo commit marker và trạng thái thực tế. Giữ dữ liệu cũ đến khi verify thành công. Không giả định rename nhiều file là atomic transaction. Idempotent: chạy lại không nhân bản company, account, record hoặc audit thành công; operationId phục vụ dedup. Không rollback về license/clock yếu hơn để vượt kiểm tra. Dùng cơ chế bảo vệ và quyền tương ứng cho journal/snapshot.

Migration DB dùng schemaVersion và từng bước được test; kiểm tra số lượng bản ghi, tổng kiểm soát nghiệp vụ, attachment và quan hệ tham chiếu trước/sau. Dữ liệu đã chốt không đổi ngoài schema cần thiết. Nếu downgrade không tương thích, chặn mở ghi và hướng dẫn dùng bản backup tương thích; không tự hạ schema. Tài liệu DATABASE_MIGRATION.md mô tả nguồn hỗ trợ, bước, đường dẫn, recovery và giới hạn rollback.

## 12. Tác vụ nền và chuyển công ty an toàn

Task registry theo context/session: taskId, loại, trạng thái, cancellable, progress, timeout policy. Bao gồm SQLite backup, OCR, DOCX/Excel/PDF, import/export, sync, autosave, worker, native helper. Khi switch/logout/quit/update: vào DRAINING_TASKS, chặn job và ghi mới, hỏi Lưu/Bỏ/Hủy đối với form sửa dở; Bỏ chỉ xóa bản nháp nếu người dùng xác nhận. Đợi giao dịch kết thúc hoặc hủy tại điểm an toàn; không kill worker đang commit. Nếu quá timeout, hiển thị task đang chặn và cho tiếp tục đợi/hủy chuyển công ty; không cưỡng bức thoát rồi báo thành công. Nếu OS buộc tắt, journal và cơ chế recovery phải xử lý lần mở sau.

Flush offline store, checkpoint/close SQLite phù hợp engine, dừng timer, worker, helper và sync; revoke session, xóa cache nhạy cảm trong RAM, release lock sau khi đóng tài nguyên. Ghi audit kết quả switch, gọi relaunch/exit chỉ sau khi đóng an toàn. Không truyền credential qua argv; mở Launcher, không tự chọn công ty tiếp theo. Áp dụng cùng cơ chế cho đóng cửa sổ, update và uninstall đang chạy.

## 13. Giao diện HAK

Giữ theme kính sương mờ, skin mặc định suong, mode light/dark/system và background cấp bản cài, dùng token theme hiện hữu; cửa sổ chính, Launcher, activation, account và native dialog nhất quán trong khả năng nền tảng. Tương phản văn bản thường tối thiểu 4.5:1 theo mục tiêu AA; hỗ trợ keyboard, focus, trạng thái loading và lỗi dễ hiểu. Không dùng màu làm dấu hiệu duy nhất. Hiển thị tên/MST công ty đang mở rõ ràng; không dùng thông tin pháp nhân trước đó trong header, mẫu in hoặc title. Giữ bố cục nghiệp vụ và các tùy chọn hiện hành nếu không thuộc phạm vi thay đổi. Trạng thái lỗi hướng dẫn đúng thao tác (gia hạn, kết nối ổ, recovery), không nút bypass.

## 14. Bộ cài, nâng cấp và phát hành

NSIS/build hiện hữu phải biên dịch sạch với -WX nếu sử dụng NSIS; không ép app dùng NSIS nếu stack khác. Giữ appId, userData và install ID hợp lệ khi update/repair theo policy license. Không reset registry/auth/clock khi update. Không xóa dữ liệu khi uninstall; việc xóa dữ liệu là thao tác riêng có xác nhận và quyền, ngoài phạm vi tự động của bộ cài. Chặn update khi app chưa đóng an toàn.

hak-install-mode.txt (hoặc adapter hiện hữu) chỉ chứa mode=new|update, dataDir, backupDir, accountMode, adminUser và metadata không bí mật; bảo vệ ACL, validate đường dẫn, tiêu thụ một lần sau commit, không ghi mật khẩu/token. /S, /D=, /DATADIR=, /BACKUPDIR=, /ACCOUNTMODE=, /ADMINUSER= nếu installer hỗ trợ; silent install không được tạo admin mật khẩu trống hoặc bypass setup. Nhập credential trong lần mở tương tác đầu tiên; cài unattended hoàn toàn cần cơ chế provisioning riêng được phê duyệt. Update không tự áp các cờ new vào hồ sơ cũ. Lệch MST chỉ tạo hồ sơ mới hoặc xin license đúng, không ghi đè DB. Kiểm tra native helper, Fuses, source-validator, các bước build thực tế. Build artifact cục bộ và log; release/push/sign chỉ khi có quyền rõ ràng.

## 15. Ánh xạ từng ứng dụng

Áp dụng Phụ lục B cho bảy dòng sản phẩm (sáu repo được nêu đích danh trong V2.5 và nhóm Kho). Xác minh phiên bản và đường dẫn trước code. Các yêu cầu chung ở mục 00–17 có ưu tiên cao hơn mô tả tham chiếu cũ; không dùng phụ lục để áp MST lên dữ liệu đối tác hoặc thay đổi protocol. VCHHH: mẫu nhập Excel, sheet/header mapping, fallback unit, default/auto-detect phải tách theo company; file Excel mẫu người dùng mở cục bộ không lưu bản sao vào profile nếu không được yêu cầu.

## 16. Kế hoạch triển khai và nghiệm thu

Thực hiện theo lớp: (1) khảo sát + baseline + manifest; (2) registry/context/paths/locking/journal; (3) auth/permission/IPC; (4) license/clock/locked fields; (5) migration/backup/restore/move; (6) Launcher/lifecycle/workers/UI; (7) adapter nghiệp vụ và kiểm thử hồi quy; (8) installer/E2E/tài liệu. Có thể điều chỉnh thứ tự phụ thuộc nhưng không mở tính năng chưa đủ guard. Mỗi lớp commit nhỏ nếu được phép, test và ghi bằng chứng. Test tích hợp dùng ít nhất 3 hồ sơ A/B/C với fixture license hợp lệ theo môi trường test được kiểm soát, không nhúng issuer secret vào app.

| ID | Kiểm thử bắt buộc | Kết quả mong đợi |
|---|---|---|
| TC-01 | 3 công ty, mở tuần tự | DB, auth, backup, audit, cache riêng |
| TC-02 | HAKA4 A nạp B | Từ chối, license cũ nguyên vẹn |
| TC-03 | MST 13 số và 10-3 trùng | DUPLICATE_MST; input sai bị từ chối |
| TC-04 | License A hết hạn | A bị khóa nghiệp vụ, B/C bình thường |
| TC-05 | Lùi clock A rồi mở B; migration clock | Phát hiện theo policy, không reset mốc |
| TC-06 | Gia hạn khác MST/product | Từ chối trước ghi |
| TC-07 | Hủy/lỗi gia hạn | Giữ license và dữ liệu cũ |
| TC-08 | Update/repair thông thường | Giữ ID/license nếu policy cho phép |
| TC-09 | IPC/native gọi thẳng bằng entry/view | Default deny và audit |
| TC-10 | Disable/xóa/hạ quyền admin cuối | LAST_ADMIN_PROTECTED |
| TC-11 | Restore khác MST | Từ chối; DB không đổi |
| TC-12 | Restore khác product | Từ chối; DB không đổi |
| TC-13 | Crash từng pha migration | Resume/rollback nhất quán |
| TC-14 | Crash từng pha renewal | Không mở trạng thái nửa commit |
| TC-15 | Migration lặp lại | Không trùng hồ sơ/record |
| TC-16 | Switch khi backup/OCR/import/sync | Drain/hủy an toàn, không lẫn context |
| TC-17 | Form chưa lưu | Lưu/Bỏ/Hủy đúng lựa chọn |
| TC-18 | Rút ổ dữ liệu ngoài | Khóa ghi; không tạo DB trắng |
| TC-19 | Hết dung lượng khi backup/move/restore | Giữ nguồn và backup tốt |
| TC-20 | Path chồng lấn giữa hồ sơ | Từ chối; default backup cùng profile hợp lệ |
| TC-21 | Traversal/junction/symlink/UNC/case | Chặn vượt phạm vi |
| TC-22 | Gỡ hồ sơ nội bộ/ngoài | Dữ liệu, auth, backup được giữ |
| TC-23 | Đăng ký lại tombstone | Đúng identity, không reset auth |
| TC-24 | Browser storage/temp/drafts | Không đọc nhầm hồ sơ |
| TC-25 | Google Sheets/OAuth | Không sync sai spreadsheet/context |
| TC-26 | Excel template A/B | Mapping/default tách biệt nếu áp dụng |
| TC-27 | Build NSIS -WX | Không lỗi/cảnh báo nếu dùng NSIS |
| TC-28 | Silent install/argv/log | Không lộ credential, không bypass setup |
| TC-29 | Regression nghiệp vụ | Baseline và test mới đạt; tổng số liệu khớp |
| TC-30 | Windows sạch: new/update/uninstall/reinstall | Dữ liệu giữ, license theo policy |
| TC-31 | Launcher chưa auth, entry thao tác license | Từ chối mutation |
| TC-32 | Single và chuyển account mode | Step-up; không có đường bypass |
| TC-33 | Reset mật khẩu A bằng recovery B | Từ chối; không đổi mode |
| TC-34 | Gói backup hỏng/traversal/schema mới | Từ chối trước swap |
| TC-35 | DB cùng MST khác databaseId | Xác nhận admin trước thay thế |
| TC-36 | DB chưa rõ binding | Recovery, không tự gán MST |
| TC-37 | Move qua volume, crash giữa copy | Nguồn còn nguyên; registry nhất quán |
| TC-38 | Hai tiến trình truy cập cùng DB | Chặn ghi đồng thời ngoài policy |
| TC-39 | Registry hỏng hoặc lockout file lỗi | Recovery/fail closed, không reset âm thầm |
| TC-40 | Sửa trường khóa bằng import/UI/IPC | Từ chối hoặc sync theo mode, audit |
| TC-41 | License optional rỗng/required thiếu | Optional mở khóa đúng; required kiểm tra policy |
| TC-42 | Downgrade schema không hỗ trợ | Chặn ghi, hướng dẫn recovery |
| TC-43 | Worker timeout khi switch | Không ép thoát/không báo thành công |
| TC-44 | Quản trị bản cài không có admin hồ sơ | Không truy cập nghiệp vụ công ty |
| TC-45 | Khác MST đối tác trên phiếu cân | Nhập hợp lệ trong context; không nhầm owner binding |
| TC-46 | Backup auth/clock/license từ gói nghiệp vụ | Không ghi đè trạng thái bảo mật |
| TC-47 | License hết hạn giữa phiên | Dừng ghi mới và đóng giao dịch an toàn |
| TC-48 | Fault injection registry commit, audit fail | Không mất dữ liệu; journal phục hồi |
| TC-49 | Quên mật khẩu admin hồ sơ, recovery CapPhep hợp lệ | Đặt mật khẩu mới không cần mật khẩu cũ; đăng nhập lại, dữ liệu giữ nguyên |
| TC-50 | Quên mật khẩu quản trị bản cài | Recovery đúng phạm vi; không cấp quyền nghiệp vụ công ty |
| TC-51 | Recovery sai product/install/request/tài khoản hoặc phạm vi | Từ chối, không thay đổi auth |
| TC-52 | Recovery hết hạn, giả mạo hoặc phát lại | Từ chối; mỗi yêu cầu chỉ dùng một lần |
| TC-53 | Hủy hoặc crash khi đặt mật khẩu mới | Phục hồi nhất quán; không mất tài khoản hoặc tái sử dụng phản hồi đã commit |
| TC-54 | Reset khi lockout hoặc license hết hạn | Reset hợp lệ; không bỏ qua kiểm tra license khi mở nghiệp vụ |
| TC-55 | Reset thành công, phiên cũ và tài khoản khác | Thu hồi phiên đích; không đổi thông tin tài khoản khác |
| TC-56 | E2E app và CapPhep chính thức | Xác minh tương thích recovery; không có mật khẩu chung hoặc bypass |

Mỗi test ghi lệnh, môi trường, fixture, expected/actual, PASS/FAIL/BLOCKED/N/A, log hoặc artifact; N/A có lý do và bằng chứng. Kiểm thử manual không thay thế test tự động guard/binding nếu tự động hóa được. Không đánh dấu PASS nếu chưa chạy. E2E Windows chưa có môi trường thì BLOCKED, không gọi bản cài là đã nghiệm thu. Kiểm tra giao diện và tài liệu hướng dẫn người dùng.

## 17. Báo cáo, tài liệu và bàn giao

Bàn giao: HAK_IMPLEMENTATION_MANIFEST.md, HAK_CONFORMANCE_REPORT.md (ma trận yêu cầu + TC-01–TC-72), DATABASE_MIGRATION.md, USER_GUIDE.md, CHANGELOG.md, licensing/README.md hoặc tương đương. Cập nhật tài liệu hiện có thay vì tạo bản trùng. Báo cáo cuối gồm repo/commit, phạm vi, file thay đổi, quyết định adapter, baseline và kết quả thực tế, hướng dẫn build/test, migration/rollback, tồn tại và bước tiếp theo. Nêu rõ các yêu cầu bị chặn, nguyên nhân, ảnh hưởng, việc cần chủ dự án quyết định. Không chứa dữ liệu thật hoặc secret trong báo cáo.

Definition of Done: tất cả bất biến đạt; test áp dụng PASS có bằng chứng; N/A được giải thích; không còn lỗi bảo mật/dữ liệu nghiêm trọng hoặc blocker nghiệm thu; kiểm thử hồi quy và bộ cài tương ứng đạt. Nếu chưa đạt, trạng thái PARTIAL/BLOCKED, không tuyên bố release-ready. Không tự phát hành.


## Phụ lục A. Bảng App Manifest tham chiếu V2.5

Các giá trị ví dụ dưới đây cần kiểm chứng trên repo. Quy tắc tại mục 01, 05, 07 và 08 thắng cách diễn đạt tham chiếu.

*(Đối chiếu mã nguồn của repo hiện tại và điền chính xác bảng này trước khi bắt đầu code)*

| Tham số cấu hình | Giá trị của App hiện tại | Ví dụ tham chiếu các app HAK | 
| ----- | ----- | ----- | 
| **Tên ứng dụng** | `<TEN_APP>` | Kho dăm keo HAK / Lương HAK Offline / Vận chuyển nội bộ (`HAK_VC_NB`) / Vận chuyển HHH (`HAK_VC_HHH`) / Hồ sơ khai thác FSC (`HAK_APP_FSC`) / Quản lý Xuất hàng (`HAK_XUATHANG_APP`) / Báo cáo ngày (`HAK_BAOCAONGAY`) | 
| **`product` (License Product ID)** | `<PRODUCT_ID>` | `com.hakgroup.khodamkeo` / `com.hakgroup.luong` / `com.hakgroup.vcnb` / `com.hakgroup.vchhh` / `com.hakgroup.fsc` / `com.hakgroup.xuathang` / `com.hakgroup.baocaongay` (đối chiếu `src/licensing/policy.js`, `src/capphep.js`, `app/js/license.js`, `desktop-app/licensing/LicenseProtocol.cs`) | 
| **`appId` & thư mục `userData`** | `<APP_ID>` | `hak-kho-dam-keo` / `hak-luong-offline` / `hak-vc-nb` / `hak-vc-hhh` / `hak-app-fsc` / `hak-xuathang-app` / `hak-bao-cao-ngay` | 
| **Tệp / Engine CSDL chính của hồ sơ** | `<DB_FILENAME>` | `kho.sqlite` / `luong.sqlite` / `SqliteStore` & `JsonStore` / `src/database/connection.js` / `app/js/db-sqlite.js` / `app/src/services/data-service.js` & `loan-store.js` & `storage-service.js` (`*.sqlite` / JSON store) | 
| **Thư mục dữ liệu con mặc định** | `<DATA_SUBDIRS>` | `backups/`, `ChungThu/`, `LuuTru/`, `logs/`, `PHIEU_CAN/`, `GIAO_NHAN_DAU/`, `yearbook/`, `forestry-export/` | 
| **Tài nguyên dùng chung cấp máy (nếu có)** | `<SHARED_MACHINE_ASSETS>` | Mô hình OCR (`ocr/lang/`, `ocr/models/`), `cai_dat_may.json`, `license/clock.json`, danh mục mẫu `resources/catalog/`, giao diện dùng chung `renderer/vendor/hak-design/`, `hak-report-standard/`, `hak-smart-filter/`, `app/css/hak-enterprise-*.css`, `app/src/styles/glass-themes.css`, `app/src/assets/forest-mist.webp`, `app/templates/*.docx`, `app/native/HAKDocs.exe`, `desktop-app/licensing/HakLicense.exe` | 
| **Trường giấy phép luôn khóa (`*`)** | `TenCty, DiaChi, MST, SDT` + `<APP_REQUIRED_FIELDS>` | **Báo cáo ngày (`HAK_BAOCAONGAY`) thêm `DiaChiThuMua, MaHS`** (chỉ `MaHS` đủ 10 số); **Xuất hàng (`HAK_XUATHANG_APP`) thêm `MaHS`** (đủ 10 số); Kho/Lương/VCNB/VCHHH/FSC chỉ 4 trường gốc | 
| **Trường giấy phép khóa khi có giá trị** | `<APP_OPTIONAL_FIELDS>` | `MaHS, NhaMay, DiaChiThuMua` (trống thì cho phép nhập tay) | 
| **Danh sách IPC / Thao tác nhạy cảm** | `<SENSITIVE_IPC_LIST>` | Đổi thư mục lưu/sao lưu (`datamove.js`, `khosaoluu.js`, `storageLocation.js`, `app/js/storage.js`, `desktop-app/backup-folder.js`, `forestry-export.js`), nạp/cập nhật giấy phép (`license-gate.js`, `src/licensing/*`, `capphep.js`, `app/js/license.js`, `auth-license.js`, `desktop-app/licensing/Program.cs`, `ActivationDialog.cs`), tạo/gỡ/đổi công ty (`company-window.js`, `desktop-app/company-change.js`), khôi phục sao lưu (`recovery-ipc.js`, `app/js/backup.js`, `app/src/services/backup-restore.js`), chốt kỳ/khóa sổ năm (`ChotKyService.js`, `PeriodService.js`, `year-close.js`), nhập dữ liệu cũ/gói trao đổi/Google Sheets (`gsync.js`), quản lý user (`AuthService.js`, `local-account.js`, `app/js/auth.js`, `desktop-app/licensing/AccountStore.cs`, `AccountDialog.cs`) | 
| **File giao diện Cài đặt & Tài khoản** | `<SETTINGS_VIEW_FILES>` | `view-cai-dat.js`, `account-ui.js` / `renderer/views/system.js`, `users.js`, `lock.js`, `recovery.js`, `renderer/company.html`, `renderer/activation.html`, `app/js/settings.js`, `app/js/pages.js`, `app/src/components/forestry-settings.js`, `precision-settings.js`, `theme-picker.js`, `desktop-app/licensing/AccountDialog.cs`, `ActivationDialog.cs` | 
| **File kịch bản bộ cài NSIS** | `<NSIS_FILES>` | `build/hak-license.nsh`, `build/installer.nsh` / `app/installer/dgvc.nsi` / `scripts/build-installer.nsi` / `installer/installer.nsh`, `installer/make-setup.py` / `installer/setup.nsi`, `installer/windows/HAKSetup.cs` / `desktop-app/build/installer.nsh`, `desktop-app/scripts/release.mjs`, `verify-fuses.mjs` |

## Phụ lục B. Bản đồ module tham chiếu theo sản phẩm

Giữ chi tiết V2.5 để Agent định vị module. Không coi tên file là bắt buộc nếu repo đã đổi. Mọi kiểm tra MST bên dưới áp dụng cho định danh chủ sở hữu dữ liệu, không áp lên MST đối tác; phiếu cân thông thường không bắt buộc chứa MST chủ hồ sơ. Áp dụng quyền, clock, migration và kiến trúc theo phần chính V3.0.

* **Nhóm Quản lý Kho (`khodamkeo`):**

  * Chú ý đường dẫn chứng thư (`ChungThu/`), lưu trữ tệp đính kèm (`LuuTru/`) và gói trao đổi dữ liệu JSON (`view-trao-doi-json.js`, `import-kho-cu.js`) phải nằm trong `dataDir` của hồ sơ và kiểm tra `MST` trước khi nạp.

* **Nhóm Báo cáo ngày (`HAK_BAOCAONGAY-installer-v2.6.1-27.1`):**

  * **Cấu trúc module đặc thù cần nối vào chuẩn chung:** Repo này có kiến trúc 2 tầng rõ rệt gồm ứng dụng web/offline (`app/src/services/data-service.js`, `loan-store.js`, `storage-service.js`, `backup-restore.js`, `backup-log.js`, `offline-cache.js`, `forestry-report.js`, `forestry-history.js`, `report-service.js`, `tau-assignment.js`, `src/store/app-state.js`, `report-runtime.js`, `src/styles/glass-themes.css`) và lớp vỏ Electron + Native C# helper (`desktop-app/main.js`, `preload.js`, `company-change.js`, `backup-folder.js`, `forestry-export.js`, `desktop-app/licensing/Program.cs`, `LicenseProtocol.cs`, `ActivationDialog.cs`, `AccountStore.cs`, `AccountDialog.cs`, `AuditLog.cs`, `desktop-app/build/installer.nsh`, `verify-fuses.mjs`).

  * **Điểm cần siết chặt theo quy trình chuẩn:**

    * **Khóa thêm 2 trường bắt buộc `DiaChiThuMua` và `MaHS` (chỉ `MaHS` đủ 10 số)** cùng với 4 trường gốc (`TenCty`, `DiaChi`, `MST`, `SDT`); cưỡng chế tại cả `desktop-app/main.js` (`assertLockedFields`), `LicenseProtocol.cs` và lớp dịch vụ báo cáo (`app/src/services/export/report-meta.js`, `forestry-documents.js`, `bank-forms.js`, `wo-form.js`).

    * Cô lập hoàn toàn dữ liệu báo cáo ngày, sổ tiền vay (`loan-store.js`), phân bổ tàu (`tau-assignment.js`), lịch sử lâm nghiệp (`forestry-history.js`), nhật ký sao lưu (`backup-log.js`), bộ nhớ đệm offline (`offline-cache.js`), thư mục sao lưu (`backup-folder.js`), thư mục xuất hồ sơ lâm nghiệp (`forestry-export.js`) và cấu hình đồng bộ Google Sheets (`test-sheet-settings-ui`) theo từng `companyId` / `dataDir` — tuyệt đối không để `localStorage` hoặc `offline-cache` của webview dùng chung giữa các công ty.

    * Đồng bộ quản lý tài khoản và phân quyền 3 vai trò (`admin`, `entry`, `view`) giữa `AccountStore.cs` / `AccountDialog.cs`, `desktop-app/main.js` và giao diện web (`forestry-settings.js`, `precision-settings.js`); chặn `entry` khôi phục sao lưu (`backup-restore.js`), đổi thư mục sao lưu/xuất lâm nghiệp (`backup-folder.js`, `forestry-export.js`), thay đổi cấu hình nguồn dữ liệu/Google Sheets hoặc cập nhật giấy phép.

    * Đồng bộ theme kính sương mờ (`app/src/styles/glass-themes.css` + `forest-mist.webp`) giữa Launcher chọn công ty, hộp thoại native (`ActivationDialog.cs` / `AccountDialog.cs` hoặc màn kích hoạt web), ứng dụng chính và bộ cài `desktop-app/build/installer.nsh`; giữ nguyên kiểm tra Electron Fuses (`verify-fuses.mjs`) và `source-validator.js` khi đóng gói.

* **Nhóm Quản lý Xuất hàng (`HAK_XUATHANG_APP-2.27.1`):**

  * **Cấu trúc module đặc thù cần nối vào chuẩn chung:** Repo này chạy kiến trúc hybrid HTML/JS + SQLite/IndexedDB + native helper (`app/js/main.js`, `license.js`, `auth-license.js`, `auth.js`, `db-sqlite.js`, `db.js`, `storage.js`, `backup.js`, `backup-month.js`, `archive.js`, `year-close.js`, `yearbook.js`, `gsync.js`, `gsync-contracts.js`, `docx-worker.js`, `app/native/HAKDocs.exe`, bộ cài `installer/setup.nsi`, `installer/windows/HAKSetup.cs`, `installer/native/InstallLogin.cs`, `HakDb.cs`).

  * **Điểm cần siết chặt theo quy trình chuẩn:**

    * **Khóa thêm trường `MaHS` (đủ 10 số)** cùng với 4 trường gốc (`TenCty`, `DiaChi`, `MST`, `SDT`); cưỡng chế tại `app/js/main.js` & `db-sqlite.js` (`assertLockedFields`), chặn sửa đè thông tin doanh nghiệp xuất khẩu trên tờ khai hải quan (`customs*.js`), bảng kê lâm sản (`bkls*.js`), chứng từ (`chungtu.js`) và mẫu Word (`app/templates/*.docx`).

    * Cô lập hoàn toàn CSDL SQLite (`db-sqlite.js`), lưu trữ (`storage.js`), sao lưu tháng/định kỳ (`backup.js`, `backup-month.js`), khóa sổ năm & niên giám (`archive.js`, `year-close.js`, `yearbook.js`), nhật ký audit (`audit.js`) và cấu hình đồng bộ Google Sheets (`gsync.js`, `gsync-contracts.js`) theo từng `dataDir` của hồ sơ công ty; không dùng chung `localStorage` hay khóa `HAKDocs.exe` giữa các pháp nhân.

    * Đồng bộ ma trận 3 vai trò (`admin`, `entry`, `view`) giữa `app/js/auth.js`, `auth-license.js` và tầng chính (`app/js/main.js` / `HakDb.cs`), chặn `entry` khóa sổ năm (`year-close.js`), khôi phục sao lưu, đổi thư mục lưu trữ, thay đổi cấu hình Google Sheets hoặc cập nhật giấy phép; đồng bộ theme kính sương mờ qua `app/css/hak-enterprise-theme.css` & `hak-enterprise-components.css` cho màn chọn công ty, kích hoạt giấy phép và bộ cài `installer/setup.nsi` (`HAKSetup.cs`).

* **Nhóm Hồ sơ khai thác & Chứng chỉ rừng (`HAK_APP_FSC-3.8.0`):**

  * **Cấu trúc module đặc thù cần nối vào chuẩn chung:** Repo này đã có sẵn cụm cấp phép & công ty (`src/capphep.js`, `src/giayphep.js`, `src/congtygp.js`, `renderer/kichhoat.html`), tài khoản nội bộ (`src/local-account.js`, `renderer/account.html`), lưu trữ & di chuyển dữ liệu (`src/store.js`, `src/datamove.js`, `src/backup.js`, `src/autobackup.js`, `src/khosaoluu.js`, `src/stage.js`, `src/bannhap.js`), đồng bộ Google Sheets (`src/google-auth.js`, `src/lienket.js`), và bộ cài NSIS (`scripts/build-installer.nsi`, `build/installer.nsh`).

  * **Điểm cần siết chặt theo quy trình chuẩn:**

    * Tách `src/store.js`, `src/capphep.js` / `src/giayphep.js` / `src/congtygp.js` và `src/local-account.js` khỏi trạng thái đơn lẻ toàn cục trong `src/main.js`; mỗi hồ sơ công ty quản lý riêng CSDL SQLite, bản nháp (`bannhap.js`), vùng tạm (`stage.js`), kho sao lưu (`khosaoluu.js`) và nhật ký truy xuất (`nhatkytruyxuat.js`) trong `dataDir` của hồ sơ đó.

    * Gắn kiểm tra `MST` chuẩn hóa (`assertLockedFields` & `MST_MISMATCH`) cho luồng chuyển máy/gộp dữ liệu JSON (`chuyen-may-json`, `gopdulieu`), khôi phục sao lưu (`backup.js`, `khosaoluu.js`), đối soát/chốt hồ sơ khai thác (`doiso.js`, `quytrinh.js`) và cấu hình liên kết Google Sheets (`google-auth.js`, `lienket.js` — tách riêng token OAuth/spreadsheet ID theo từng hồ sơ công ty, không dùng chung giữa các pháp nhân).

    * Áp dụng ma trận 3 vai trò (`admin`, `entry`, `view`) cưỡng chế tại `src/main.js` (chặn `entry` di chuyển dữ liệu `datamove.js`, khôi phục sao lưu, chốt hồ sơ khai thác, nạp/cập nhật giấy phép hoặc đổi liên kết Google Sheets); đồng bộ giao diện kính sương mờ (`renderer/assets/glass-forest.webp`) giữa màn chọn công ty, `renderer/kichhoat.html`, `renderer/account.html`, `renderer/index.html` và bộ cài `scripts/build-installer.nsi`.

* **Nhóm Lương & Nhân sự Offline (`luong` — `HAK_LUONG_OFFLINE-main`):**

  * Tách riêng tệp CSDL lương, bảng chấm công, hồ sơ hợp đồng/tài liệu nhân sự, bản sao lưu mã hóa (`backup-crypt.js`, `fullbackup.js`) và lưu trữ năm (`year-archive.js`) theo từng `dataDir` của công ty; giữ các mô hình OCR (`ocr/lang/`, `ocr/models/`) ở thư mục dùng chung của bản cài.

  * Gắn chặt cơ chế khóa kỳ lương (`period-guard.js`, `payroll-close.js`) và chính sách ghi (`write-policy.js`) với `companyId` và vai trò người dùng hiện tại (`entry` không được mở/chốt kỳ hay khôi phục bản sao lưu).

* **Nhóm Vận chuyển nội bộ / Đơn giá vận chuyển (`HAK_VC_NB-main`):**

  * **Cấu trúc module đặc thù cần nối vào chuẩn chung:** Repo này đã có sẵn `app/main/electron/companyPicker.js` + `company-picker-preload.js`, `app/renderer/company-picker/`, `app/main/licensing/` (`manager.js`, `store.js`, `protocol.js`, `company.js`), `app/main/app/AppContext.js`, `app/main/repo/` (`SqliteStore.js`, `JsonStore.js`, `Journal.js`), `app/main/services/AuthService.js`, `BackupService.js`, `ArchiveService.js`, `PeriodService.js`, `ExchangeService.js`, và bộ cài `app/installer/dgvc.nsi`.

  * **Điểm cần siết chặt theo quy trình chuẩn:**

    * Khởi tạo `AppContext` hoàn toàn theo hồ sơ được chọn từ `companyPicker.js` (không dùng state đơn lẻ toàn cục); cô lập toàn bộ dữ liệu `PHIEU_CAN/`, `GIAO_NHAN_DAU/`, `DON_VI.json`, `HOP_DONG`, `HOP_DONG_XE`, `XE`, `TUYEN_VC`, `PRICE_HISTORY`, `Journal` và bản sao lưu/lưu trữ năm (`BackupService`, `ArchiveService`) theo `dataDir` của từng công ty.

    * Gắn kiểm tra `MST` chuẩn hóa (`assertLockedFields` & `MST_MISMATCH`) cho luồng nhập phiếu cân/nhiên liệu (`ImportService.js`), luồng trao đổi gói `.dgvc` (`ExchangeService.js`), xuất hóa đơn MISA (`MISA_HoaDon_GTGT_1ThueSuat.xlsx`), và thông tin đơn vị (`DON_VI.json`).

    * Đồng bộ `AuthService.js` với ma trận 3 vai trò (`admin`, `entry`, `view`) cưỡng chế tại `app/main/api/router.js` và `openPathPolicy.js` (chặn `entry` chốt kỳ `PeriodService`, khôi phục sao lưu, đổi thư mục hoặc cập nhật giấy phép); đồng bộ giao diện kính sương mờ giữa `app/renderer/luxe.css`, `company-picker/picker.css`, `activation/activation.css` và bộ cài `app/installer/dgvc.nsi`.

* **Nhóm Vận chuyển HHH (`HAK_VC_HHH-main`):**

  * **Cấu trúc module đặc thù cần nối vào chuẩn chung:** Repo này đã có sẵn cụm quản lý công ty & cấp phép (`electron/company-window.js`, `company-preload.js`, `license-gate.js`, `recovery-ipc.js`, `renderer/company.html`, `renderer/activation.html`, `src/licensing/binding.js`, `company.js`, `guard.js`, `registry.js`, `recovery.js`, `dpapi.js`, `hwhealth.js`), tầng CSDL & migration (`src/database/connection.js`, `migrator.js`, `snapshot.js`, `backupImports.js`, `src/runtime.js`), các dịch vụ nghiệp vụ (`AuthService.js`, `BackupService.js`, `ChotKyService.js`, `SettingsService.js`, `AuditService.js`, `TimeAnomalyService.js`, `IntegrityService.js`, `TicketImportService.js`, `FuelImportService.js`, `VehicleImportService.js`), gói giao diện dùng chung (`renderer/vendor/hak-design/luxe.css`, `hak-report-standard`, `hak-smart-filter`), và bộ cài NSIS (`installer/installer.nsh`, `installer/make-setup.py`).

  * **Điểm cần siết chặt theo quy trình chuẩn:**

    * Khởi tạo `src/runtime.js` và kết nối SQLite (`src/database/connection.js`) hoàn toàn theo hồ sơ được chọn từ `electron/company-window.js` và `src/licensing/registry.js`; đảm bảo mọi dữ liệu phiếu cân, nhiên liệu, xe, hợp đồng, bảng kê đối tác, bản snapshot (`snapshot.js`), sao lưu (`BackupService.js`) và `AuditService` tách biệt tuyệt đối theo `dataDir` của từng hồ sơ (lưu ý `dpapi.js` mã hóa thông tin nhạy cảm theo ngữ cảnh hồ sơ/máy).

    * Gắn kiểm tra `MST` chuẩn hóa (`assertLockedFields` & `MST_MISMATCH`) cho các luồng nhập dữ liệu (`TicketImportService`, `FuelImportService`, `VehicleImportService`, `backupImports.js`), cấu hình đơn vị (`SettingsService.js`) và thông tin in báo cáo (`src/print/*`, `hak-report-standard.js`).

    * Đồng bộ `TimeAnomalyService.js` với mốc thời gian chống lùi đồng hồ dùng chung mọi hồ sơ của ứng dụng (`userData/license/clock.json`), hoặc cơ chế toàn máy hiện hành nếu đã xác minh; đồng bộ `AuthService.js` & `src/utils/permissions.js` với ma trận 3 vai trò (`admin`, `entry`, `view`) cưỡng chế tại `src/ipc/handlers.js` và `src/utils/safePath.js` (chặn `entry` chốt kỳ `ChotKyService.js`, khôi phục sao lưu `recovery-ipc.js`, đổi vị trí lưu trữ `storageLocation.js` hoặc cập nhật giấy phép); đồng bộ giao diện kính sương mờ qua `renderer/vendor/hak-design/luxe.css` cho `company.html`, `activation.html`, `index.html` và bộ cài `installer/installer.nsh`.

## Phụ lục C. Quyết định kiến trúc mới cần chủ dự án xác nhận khi ban hành

V3.0 chọn quản trị bản cài riêng, step-up cho single, clock tối thiểu chung theo app (giữ cơ chế liên app mạnh hơn nếu đã có), giữ install ID khi update nếu policy cho phép, định danh databaseId, tombstone và đăng ký lại, journal phục hồi, phân loại trạng thái riêng, và conformance test thay cho bắt buộc tạo repo lõi mới. Các quyết định này là đề xuất nâng cấp, chưa xác minh trên mã nguồn. Nếu chủ dự án phê duyệt bản chuẩn này, Agent thực hiện theo phần chính; nếu protocol hoặc nền tảng không hỗ trợ, áp dụng quy trình BLOCKED tại mục 00.


## Lịch sử cập nhật V3.1

Bổ sung mục 08.1 và TC-49–TC-56: bắt buộc phục hồi mật khẩu quản trị bằng HAK CapPhep, cho phép đặt mật khẩu mới không cần mật khẩu cũ. Phân biệt quản trị bản cài và quản trị hồ sơ. Chưa xác minh giao thức recovery thực tế trên các repo hoặc công cụ CapPhep.

## Lịch sử cập nhật V3.2

Giữ toàn bộ nội dung và TC-01–TC-56 của V3.1; bổ sung liên kết quy chuẩn License V1.0, mục 07.1 và ràng buộc recovery. Các đề xuất nâng cấp issuer được quản lý trong tài liệu riêng. Chưa thực thi mã nguồn hoặc kiểm thử E2E.


## 18. Bổ sung bắt buộc V3.3 — kiểm soát giao dịch và nghiệm thu

Nguồn bài học: triển khai thử HAK_APP_FSC V3.9.0, PR #119, cùng các yêu cầu V3.2. FSC chưa nghiệm thu toàn bộ; không dùng mã FSC làm chứng cứ conformance hoặc sao chép nguyên trạng sang repo khác. Các điều khoản dưới đây là yêu cầu đích.

### 18.1. Định danh trước khi mở và migration
- Đọc metadata ở chế độ chỉ đọc, trước khi Store/ORM có thể tạo file, ghi WAL, migrate schema hoặc gắn MST. Kiểm tra productId, canonical MST, databaseId, schema và quyền. File thiếu khác file không đọc được; chỉ ENOENT đúng ngữ cảnh tạo mới được xử lý như chưa tồn tại. Với hồ sơ đã đăng ký, mất file phải khóa mở/ghi và hướng dẫn recovery; không fallback sang DB trắng.
- Nếu binding cũ không đủ, vào recovery có xác minh nguồn; không tự đổi MST, không xem lỗi đọc là kết quả khớp. Không gán owner theo MST đối tác. Chỉ tạo metadata mới trong giao dịch được xác thực. Đóng toàn bộ kết nối khi kiểm tra/ghi binding thất bại; không báo mở thành công.
- Migration tài khoản chỉ cho owner đã xác minh; giữ nguồn, kiểm tra hash/schema, marker claim bền vững và idempotent. Không copy credential legacy sang mọi hồ sơ. Khôi phục lỗi giữa marker và file tài khoản; lockout bền, không reset do restart, đổi công ty hay migration.

### 18.2. Giao dịch đăng ký, gia hạn, migration và di chuyển
- Journal versioned gồm operationId, target context, phase, danh sách file allowlist, snapshot/hash hoặc tham chiếu backup, trạng thái trước/sau. Kiểm tra kích thước và schema trước sử dụng. Khóa liên tiến trình; không dùng kiểm tra tồn tại file đơn thuần làm lock. Ghi journal bền trước mutation; ghi file atomic và flush phù hợp nền tảng; xác minh sau ghi rồi commit, sau đó mới xóa pending. Crash injection tại từng ranh giới; rollback/resume idempotent. Checksum chỉ phát hiện hỏng, không chứng minh xác thực.
- Bảo vệ registry, settings, license, binding DB và auth trong phạm vi thao tác; dùng DB transaction/backup có thể phục hồi nếu thay đổi DB. Không rollback clock đã xác minh. Không ghi đè license đang dùng qua luồng thêm công ty; chuyển đúng workflow gia hạn/cấp lại. Giữ bản nguồn migration và xác minh bản sao bằng verifier. Đích đã tồn tại hoặc orphan phải xác minh/recovery; không ghi đè mặc định. Không tự xóa thư mục chứa dữ liệu; chỉ dọn file tạm do transaction sở hữu, có xác minh.
- Installer/check-only phải tôn trọng lock của app; check-only không sửa registry, clock nghiệp vụ, license hay chạy rollback của tiến trình khác. Khi journal lỗi, fail closed và giữ bằng chứng. Gỡ công ty dùng tombstone theo mục 06; không bỏ qua quyền admin hồ sơ và bản cài đã quy định.

### 18.3. Quyền và vòng đời phiên
- Ma trận quyền mục 08 vẫn có hiệu lực: Install Admin không thay thế Admin hồ sơ, và ngược lại. Gia hạn cần admin hồ sơ hoặc recovery/step-up đúng policy; quyền bản cài chỉ điều phối. Bootstrap bản cài nâng cấp không tự đặt mật khẩu mặc định. Mọi endpoint kể cả sync IPC, menu, helper, import/print, backup, license/recovery phải kiểm tra caller, context, state và permission tại trusted layer; default deny. Read-only không được ghi DB hoặc cấu hình gián tiếp. Chỉ chấp nhận endpoint đúng màn/ngữ cảnh; URL/DOM không phải bằng chứng quyền.
- Pending activation/renew/recovery tách biệt, giới hạn scope/request và thời hạn; serialize mutation, kiểm tra lại session/context sau await; hủy/chuyển màn không thể commit tác vụ cũ. Không mở nghiệp vụ trước auth/license/binding hợp lệ. Recovery phải có mục đích được xác thực mật mã; pending riêng đơn thuần không đủ. Nếu V4 không có capability tương ứng, BLOCKED, áp dụng License V1.1, không tạo bypass.
- Khi switch: chặn việc mới (cả privileged IPC), lưu/bỏ/hủy bản nháp theo lựa chọn, drain việc đang chạy, chờ backup hoàn tất; khi timeout giữ phiên an toàn. Queue serialize; chỉ tác vụ cuối hiện tại được giải phóng busy marker khi settle, kể cả lỗi. Không để callback cũ ghi vào context mới. Đóng DB, revoke session, xóa token/cache nhạy cảm trong bộ nhớ, relaunch và kiểm tra tiến trình mới. Không ép quit khi đóng DB thất bại; báo lỗi và recovery an toàn.

### 18.4. Nghiệm thu và triển khai
- Áp dụng Development Master V1.0 và Checklist; chạy baseline, test trọng điểm rồi full CI trên SHA cuối. Không đẩy commit lẻ liên tục khiến full CI bị hủy; dùng branch/PR riêng, batch có kiểm thử, giữ SHA ổn định đến khi full CI kết thúc. Nếu runner không cung cấp log, báo chưa xác minh, không suy đoán PASS. Bổ sung test trước/sau sửa lỗi, không đổi assertion để che regression.
- E2E thật A→B→C→A qua Launcher, có tài khoản và role riêng; chứng minh PID/context, DB, auth, backup, token, draft, kỳ khóa và nghiệp vụ. Dùng fixture và khóa thử; không dùng dữ liệu sản xuất. Test nâng cấp từ bộ cài production liền trước và các baseline còn hỗ trợ trên Windows sạch nếu nền tảng là Windows. QA và production tách biệt; không phát hành bản QA.
- Trạng thái IMPLEMENTED chỉ nghĩa là code đã tồn tại; PASS cần test thực thi đúng SHA và bằng chứng; ACCEPTED chỉ khi tất cả gate bắt buộc đạt. Không dùng số commit hay tỷ lệ phần trăm ước tính để thay bằng chứng. Merge chỉ khi chủ repo cấp quyền rõ ràng, các check bắt buộc xanh và scope hoàn thành; không tự release/tag/ký/phát hành. Nếu điều kiện chưa đạt, ghi PARTIAL/BLOCKED và lưu checkpoint. Không tự động hóa nền nếu môi trường không hỗ trợ.

### 18.5. Kiểm thử bổ sung (giữ TC-01–TC-56)

| ID | Kiểm thử | Kết quả bắt buộc |
|---|---|---|
| TC-57 | Đọc DB lỗi, schema lạ hoặc MST sai trước Store/migrator | Không ghi/migrate; lỗi phân biệt; không tạo DB trắng |
| TC-58 | Crash đăng ký mới từng pha registry/license/settings | Khôi phục nhất quán; giữ dữ liệu nguồn và pending hợp lệ |
| TC-59 | Migration license legacy, đích tồn tại, lỗi giữa copy và commit | Không ghi đè; giữ nguồn; xác minh bản sao trước commit |
| TC-60 | Hai submit đồng thời; đổi màn hoặc hủy giữa xác minh | Chỉ một giao dịch hợp lệ; không commit vào context khác |
| TC-61 | IPC gọi từ màn sai, iframe, session cũ hoặc đang drain | Default deny; không rò dữ liệu hoặc mutation |
| TC-62 | Backup thành công, lỗi, hàng đợi nhiều tác vụ | Tuần tự; chỉ tail hiện tại xóa busy; thử lại và đổi công ty được |
| TC-63 | Crash trong migration account và lockout | Không clone credential; không tự reset; replay an toàn |
| TC-64 | Installer chạy đồng thời với app hoặc journal chưa commit | Cùng khóa hoặc từ chối; check-only không mutate |
| TC-65 | A→B→C→A qua tiến trình mới, vai trò khác nhau | PID/context mới; dữ liệu, token, draft, backup, quyền độc lập |
| TC-66 | Nâng cấp bộ cài thực từ bản production liền trước | Dữ liệu, nghiệp vụ, license, account, cấu hình được bảo toàn |
| TC-67 | Gia hạn/reattach với admin bản cài nhưng thiếu admin hồ sơ | Từ chối; kiểm tra cả hai quyền theo ma trận |
| TC-68 | Journal hỏng/quá giới hạn/đường dẫn ngoài allowlist | Fail closed; không đọc ghi ngoài phạm vi; giữ bằng chứng |
| TC-69 | CI bị hủy, test timeout, thiếu artifact hoặc SHA khác | Không PASS; tái chạy đúng SHA, báo cáo đủ bằng chứng |
| TC-70 | Build QA và production | QA không thể phát hành; kiểm tra khóa ghim và không có bypass |
| TC-71 | Khôi phục snapshot cũ hoặc xóa clock trong hồ sơ đã cấp phép | Không tự coi lần đầu; recovery theo policy, nêu giới hạn offline |
| TC-72 | Nghiệp vụ đặc thù và import/export trước/sau nâng cấp | Kết quả, số liệu, template, quy tắc kỳ và định dạng được bảo toàn |

## Lịch sử cập nhật V3.3

Giữ nội dung nghiệp vụ và các test kế thừa; bổ sung TC-57–TC-72 và quy chuẩn triển khai V1.0. Ban hành chuẩn không đồng nghĩa phê duyệt giao thức mới hoặc xác nhận FSC đã đạt. Phụ lục C là lịch sử quyết định; các yêu cầu trong phần chính được dùng làm chuẩn triển khai, nhưng các thay đổi protocol/trust/production vẫn cần quyết định riêng.

## 19. Điều phối không tắc nghẽn — bổ sung 02/12/2026

Áp dụng chung cho mọi repo HAK. BLOCKED chỉ chặn tiêu chí, thao tác hoặc gate phụ thuộc trực tiếp, không đình chỉ các nhóm việc độc lập. Agent tự sửa lỗi, kiểm thử, cập nhật bằng chứng và tiếp tục trong quyền đã cấp. Không tự tạo cổng duyệt mới. Các điều kiện bảo mật, quyền production và Definition of Done vẫn giữ nguyên.

- O01: kiểm thử issuer/verifier và nâng cấp bằng fixture, khóa thử hợp lệ; chuẩn bị riêng candidate production ghim public key chính thức đã xác minh. Thiếu giấy phép thật hoặc bộ cài nguồn thật chỉ chặn test tương ứng; không coi build ghim khóa thử là production được phép phân phối.
- O02: dùng Windows Runner để kiểm thử cài đặt, nâng cấp, gỡ cài đặt, dữ liệu và UI có thể tự động hóa. Chỉ yêu cầu thao tác thủ công khi có tiêu chí thực sự không thể tự động hóa.
- O04: hoàn thành phần recovery đã được phép và thử nghiệm cách ly; giao thức/trust chưa duyệt chỉ thiết kế hoặc thử trong phạm vi QA đã được phép. Không bật recovery production hoặc thay đổi wire/trust trái quyền.
- O06: ưu tiên KCS độc lập nếu có. Nếu thiếu, thực hiện tự rà soát và hồi quy bổ sung, ghi rõ chưa KCS độc lập; chỉ chặn gate thực sự yêu cầu KCS độc lập.
- Authenticode: chỉ bắt buộc nếu policy phân phối, nền tảng hoặc yêu cầu repo quy định. Thiếu chứng chỉ vẫn build/test candidate chưa ký và ghi SHA-256, không coi hash là chữ ký hoặc cho phép phát hành trái policy.
- Kiểm thử mất điện: fault injection, kill tiến trình, lỗi I/O và restart tại từng pha journal/cutover; ghi riêng bằng chứng mô phỏng và kiểm thử vật lý, không thay thế tiêu chí vật lý bắt buộc.
- Bản draft: hoàn thiện và kiểm thử đến mức có thể, chỉ giữ chặn đúng bước phê duyệt/phát hành còn thiếu. Phân biệt hoàn thành triển khai, nghiệm thu kỹ thuật, KCS độc lập và quyền phát hành; không đánh đồng với DONE.

## 20. UX-01 — Quyết định chủ dự án 02/12/2026: đơn giản hóa thao tác người dùng

Áp dụng chung 7 app, làm rõ mục 06–08, 10–14. Không cần duyệt lại quyết định UX này; không hạ bảo mật hoặc thay quyền production.

| Thao tác | Xác thực |
|---|---|
| Mở phần mềm, xem Launcher, chọn công ty | Không; chỉ metadata tối thiểu |
| Mở công ty một người (single/direct đã duyệt) | Không nhập mật khẩu; vẫn kiểm license/binding/clock/dữ liệu |
| Mở công ty chế độ tài khoản | Đăng nhập công ty |
| Đổi công ty đã đăng ký | Không xác thực Install Admin; đăng nhập công ty đích nếu account |
| Tạo công ty | Install Admin; xác minh license trước commit |
| Gỡ/đăng ký lại | Install Admin và admin hồ sơ hoặc quyền single/recovery theo chuẩn; giữ dữ liệu |
| Gia hạn | Admin hồ sơ step-up hoặc Install Admin trong single theo policy |
| Nâng cấp/sửa chữa thông thường | Giữ install ID/license hợp lệ theo binding policy; không cấp lại chỉ vì đổi version |
| Restore | Admin hồ sơ step-up hoặc Install Admin trong single; xác minh nguồn/phạm vi |
| Quên mật khẩu | CapPhep đúng scope/capability được duyệt; HAKR1 QA ngay, production giữ giới hạn |

Cài lần đầu: Setup → thiết lập Install Admin một lần bằng credential riêng hoặc xác thực OS đáng tin đã duyệt → HAK4/HAKA4/.haksetup → chọn thư mục data/backup → single/account → commit → mở công ty. Không bắt xác thực Windows bổ sung nếu credential riêng đạt chuẩn. Không tự cấp quyền từ SID/tên Windows. Bootstrap legacy theo mục 08. Mở bình thường qua Launcher, chọn sẵn mặc định/gần nhất nhưng không tự mở. Tạo công ty lấy tên/MST/trường khóa từ license xác minh, kiểm trùng kể cả tombstone; commit registry cuối. Đổi công ty: Lưu/Bỏ/Hủy chỉ khi có nội dung chưa lưu; drain, flush/close, revoke, relaunch về Launcher tự động; không ép thoát. Registry/databaseId/journal/lock/cache/token là xử lý nội bộ, không bắt người dùng thao tác. Không fallback DB trắng/legacy khi context sai, không tự gán MST. Giữ ownership, backup, trusted authorization, quyền nghiệp vụ riêng và ngoại lệ B1 XUATHANG.

Nghiệm thu E2E giao diện thật: tạo A/B/C qua license thử, single/account, đổi A→B→C→A có bản nháp/tác vụ, sai quyền, gia hạn, gỡ/đăng ký lại, upgrade tương tác và silent từ production liền trước. Kiểm không prompt thừa và không mất guard; map bằng chứng TC/LC/app hiện có, không thêm gate hay đếm trùng. Test tạo sẵn registry/argv không đủ E2E giao diện. Không thay wire/trust/production/release; tiếp tục phần độc lập theo mục 19.

## 21. ONE-LEAD — Một Agent đầu mối tự tổ chức đa Agent (02/12/2026)

**ONE-LEAD / AUTO-DELEGATE — quyết định chủ dự án 02/12/2026.** Chủ sở hữu giao một prompt hợp nhất cho một Agent đầu mối (CEO_APP) của mỗi APP. CEO_APP chịu trách nhiệm đầu cuối; tự chia phạm vi, phân công Sub-Agent theo năng lực và quyền được cấp (Security/License, Data, App, Installer, QA, KCS khi phù hợp), xác định đầu ra, dependency, quyền sở hữu file/nhánh, kiểm tra chất lượng, tích hợp, giải quyết xung đột, chạy hồi quy/full CI đúng SHA và bàn giao. Có thể thực hiện song song phần độc lập; một đầu mối tích hợp quản lý file dùng chung, checkpoint và tránh PR/test/CI trùng hoặc hủy CI vô ích. Không yêu cầu chủ sở hữu giao lại từng prompt hay điều phối nhân sự kỹ thuật; không chuyển trách nhiệm qua lại. Nếu nền tảng không hỗ trợ Sub-Agent hoặc quyền tạo Agent không được cấp, CEO_APP tự thực hiện tuần tự các nhóm công việc; không giả mạo Agent, không coi đây là blocker phát triển. Mỗi Sub-Agent chỉ có phạm vi và quyền đã được cấp, không tự mở rộng quyền hoặc truy cập secret; liên repo chỉ thực hiện khi có quyền rõ ràng, nếu không chuẩn bị patch/test/vectors và yêu cầu tích hợp cụ thể qua đầu mối phù hợp; tiếp tục phần độc lập. KCS phải độc lập thực sự với người thực hiện phần được kiểm; self-review không thay KCS. Nếu không có KCS độc lập, bàn giao bằng chứng và ghi đúng phần bị chặn, không giả PASS. CEO_APP tổng hợp một báo cáo cuối gồm SHA, PR, CI, artifact/hash, ma trận tiêu chí, bằng chứng và blocker thực sự; chỉ trình chủ sở hữu quyết định tối thiểu thuộc thẩm quyền, không hỏi lại quyết định đã có. Áp dụng SCOPED-BLOCKER, AUTO-ENV, MINIMUM-APPROVAL và mọi gate hiện hành; không tạo gate/tiêu chí mới, không giảm chuẩn, không tự merge/tag/sign/publish, không tự bật Recovery production. Quyết định này thay cách giao nhiều prompt cho chủ sở hữu, không hủy các giới hạn quyền hoặc bất biến kỹ thuật.
