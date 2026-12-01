# HAK RECOVERY MASTER STANDARD V1.0

**DRAFT — Chờ phê duyệt đặc tả và nghiệm thu | 01/12/2026.** Bản tổng hợp quy chuẩn đã trình bày trong hội thoại; không phải đặc tả wire chính thức. Áp dụng cùng Group V3.3, License V1.1, Development V1.0, Manifest, Checklist và Upgrade Prompt. HAKR1/HAKRA1 và purpose/id/createdAt/scope chỉ là đề xuất. Không dùng tài liệu này làm phê duyệt production.

## 00–03. Mục tiêu, phạm vi, bất biến
Khôi phục mật khẩu quản trị offline qua HAK License Center, không cần mật khẩu cũ; áp dụng bảy dòng sản phẩm Kho, Lương, VCNB, VCHHH, FSC, Xuất hàng, Báo cáo ngày. Product ID lấy từ verifier thực tế. Giữ HAK4/HAKA4/.haksetup, Product ID/App ID, khóa ghim, thuật toán và binding hiện hành. Không thay license, hạn, MST, dữ liệu, kỳ chốt, công thức, báo cáo, cấu hình, vai trò, account mode hoặc tài khoản khác. Không tạo admin bí mật, mật khẩu chung, bypass hay reset bằng xóa file. Recovery không là activation, renewal, quyền đọc/ghi hay quyền mở app hết hạn. Threat model: chống người dùng quyền thấp, renderer không tin cậy, sửa request/response, replay, sai scope/binding, race và crash. Không cam kết chống toàn quyền OS, sửa binary hoặc rollback toàn máy offline.

## 04–05. Kiến trúc và phạm vi
Client tạo pending, nhận phản hồi, chỉ mở màn đổi mật khẩu. Issuer tại License Center xác minh người yêu cầu qua kênh độc lập, re-auth signer, ký và ghi sổ. Trusted verifier tại Electron Main/C# hoặc backend tương đương quyết định quyền; renderer không tự quyết. Journal quản lý pending, grant, credential, consume, audit, rollback.

COMPANY_ADMIN ràng buộc product, machine/install theo policy, companyId, MST, accountId ổn định, request, purpose, hạn. INSTALL_ADMIN chỉ dùng cho credential nội bộ bản cài, không cấp quyền nghiệp vụ. Nếu Install Admin dựa Windows Authentication (Báo cáo ngày), không reset Windows hoặc bypass SID; recovery credential nội bộ không tồn tại ghi N/A có bằng chứng, vẫn kiểm tra quyền OS. Entry/View và vai trò nghiệp vụ reset qua admin theo policy; không tự mở rộng phạm vi.

## 06–07. Hợp đồng logic và mật mã (đề xuất)
Request: version, purpose=RESET_ADMIN_PASSWORD, id, createdAt, scope=COMPANY_ADMIN|INSTALL_ADMIN, productId, machineId, installationId nếu hỗ trợ, companyId/mst khi scope công ty, accountId, nonce, capability. Response: version, purpose, requestId, requestHash, scope, productId, machineBinding, companyBinding, accountId, issuedAt, expiresAt, responseId, signature. Không chứa password/hash/token/private key/dữ liệu nghiệp vụ. Không dùng username tái sử dụng làm định danh nếu có ID ổn định; legacy cần migration xác minh. Request tự khai không chứng minh quyền người yêu cầu.

Ưu tiên Ed25519; quyết định dùng khóa hiện hữu hay khóa riêng sau threat model và phê duyệt. Không tự thêm trust key hoặc chấp nhận key tự khai. Domain đề xuất hak-recovery-request-v1, hak-recovery-response-v1; tách domain V4. Không giả định request phải có chữ ký thiết bị nếu chưa có trust model. Đặc tả chính thức phải cố định byte domain/phân cách, UTF-8, canonical serialization, Unicode, schema, duplicate keys, unknown fields, timestamp UTC, encoding, giới hạn, hash, CSPRNG entropy và quy tắc từ chối. Phân tích nhu cầu mã hóa; chữ ký chỉ bảo đảm xác thực/toàn vẹn, không bảo mật nội dung. Không tự phát minh crypto. Golden vectors hợp lệ/sai signature/domain/key/encoding/binding/expiry/replay và tương thích V4 bằng khóa thử; không chứa khóa sản xuất.

## 08–09. Vòng đời và thời gian
CREATED → PENDING → VERIFIED → RESET_AUTHORIZED → COMMITTING → CONSUMED; CANCELLED/EXPIRED/REJECTED/RECOVERY_REQUIRED khi phù hợp. Không vào nghiệp vụ trước commit và đăng nhập lại. Đề xuất pending 24h, response 15 phút kể từ cấp, grant 5 phút không vượt hạn response, skew tối đa 60s; chưa phê duyệt. Một pending mỗi tài khoản/phạm vi; request mới vô hiệu request cũ bền vững. Không kéo dài khi reload/restart. Kiểm tra clock bất thường/mất mốc theo policy; fail closed hoặc cứu hộ được duyệt, không reset mốc để chấp nhận response. Kiểm tra lại tài khoản còn hợp lệ tại commit.

## 10–11. Quy trình app và issuer
Launcher/login/lockout: chọn Quên mật khẩu, xác định scope và tài khoản tối thiểu, tạo pending trong trusted layer, copy/export request, nhập/paste response có size limit. Verifier kiểm tra version, signature/key, purpose/scope, product, machine/install, requestId/hash, company/MST/account, time, replay, state, clock. Chỉ cấp capability đổi mật khẩu đích có hạn, không cấp admin session. Nhập mật khẩu mới hai lần, commit, revoke session đích, xóa lockout đích, audit, đăng nhập lại và kiểm tra license bình thường.

License Center: tab Khôi phục quản trị, parse request, tra capability product; hiển thị rõ thông tin tự khai vs đã xác minh. Đối chiếu người có quyền qua hồ sơ/liên hệ tin cậy, không chỉ MST/request/ảnh chụp. Re-auth vault/signer; xác nhận app/scope/account/binding/hạn; journal phát hành, ký, tự kiểm, xuất mã/file. Không ký product chưa duyệt. Không báo thành công nếu sổ hoặc ký lỗi. Không suy diễn đã reset ở client offline.

## 12–13. Credential, journal và lưu trữ
Mật khẩu tối thiểu 8 ký tự hoặc policy mạnh hơn; không toàn khoảng trắng/cắt ngầm/log/argv. scrypt versioned, salt ngẫu nhiên, benchmark; giữ legacy, ngoại lệ KDF cần duyệt. Journal PREPARED → VERIFIED → STAGED → COMMITTING → COMMITTED → CLEANED; serialize và khóa liên tiến trình, ghi bền trước mutation, snapshot bảo vệ credential, commit đổi đúng tài khoản cùng consume; revoke session và audit. Trước commit giữ credential cũ/rollback; sau commit roll-forward consume, không replay; hỏng journal fail closed, giữ bằng chứng. Không tự tạo admin. Pending/consumed riêng theo scope/profile, ACL, atomic write, schema/size/path guard; không đưa recovery state vào backup nghiệp vụ, không dọn marker sớm. Không lưu plaintext/private key/full response trong audit. Đường dẫn adapter theo stack: system/recovery/install, companies/<id>/auth và recovery, system/operations.

## 14–15. Trusted layer và license hết hạn
Kiểm tra caller/frame, state/màn hình, context, pending, grant, expiry, thao tác/tài khoản tại mọi endpoint. Không tin isAdmin/role/resetAllowed/scope từ renderer. Grant hẹp, một thao tác, có hạn, thu hồi khi hủy/đóng/commit. Cho khởi tạo recovery khi lockout/hết hạn; reset không mở nghiệp vụ trái policy. Sai binding cần cấp lại; sai MST không mở; clock bất thường xử lý riêng.

## 16–18. Audit, lỗi và giao diện
Audit app: RECOVERY_REQUEST_CREATED/CANCELLED/EXPIRED, RECOVERY_RESPONSE_REJECTED/VERIFIED, RECOVERY_AUTHORIZATION_GRANTED, AUTH_RESET_STARTED/COMPLETED/FAILED, RECOVERY_REPLAY_DENIED, RECOVERY_ROLLBACK, RECOVERY_REQUIRED. Ghi eventId, operationId, UTC, product, company/account khi phù hợp, scope, request fingerprint, result/errorCode. Sổ issuer: responseId, request fingerprint, product/MST/scope/account/binding reference, issuedAt/expiresAt, issuer đã xác thực, lý do/phương thức xác minh, key fingerprint; trạng thái generated/export requested/delivery confirmed/expired/unknown client state. Không log secret hay PII dư thừa.

Mã lỗi RECOVERY_ + UNSUPPORTED, REQUEST_INVALID/MISSING/EXPIRED, RESPONSE_INVALID/EXPIRED, SIGNATURE_INVALID, KEY_UNTRUSTED, PURPOSE/SCOPE/PRODUCT/MACHINE/INSTALL/COMPANY/MST/ACCOUNT/REQUEST_MISMATCH, ALREADY_CONSUMED, CLOCK_ANOMALY, ACCOUNT_INACTIVE, PERMISSION_DENIED, BUSY, PASSWORD_INVALID, COMMIT_FAILED, JOURNAL_INVALID, REQUIRED. Chi tiết log đã lọc; UI trước login không tiết lộ tài khoản không cần thiết.

UI HAK kính sương mờ, light/dark/system, keyboard, thông báo rõ: tạo/copy/lưu request, nhập/mở response, hủy; màn đặt mật khẩu mới không hỏi mật khẩu cũ; thành công yêu cầu đăng nhập lại. Không nút bypass.

## 19–20. Capability và adapter
Manifest theo product/SHA: identity, runtime/version, protocol, fingerprint, binding, credential/KDF, company/install recovery, OS auth, journal, clock, golden fixtures, E2E, artifact. Chưa kiểm thử không khai báo supported. Issuer chỉ ký capability đã xác minh. FSC: main/local-account; Xuất hàng: HAKDocs C# và ngoại lệ lưu trữ đã ghi nhận; Lương: reset.js/reset-ipc/ipc-guard, giữ bảy role; Báo cáo ngày: LicenseProtocol.cs/AccountStore.cs/Program.cs/Main, Windows Install Admin không reset bằng HAKR1; VCNB/VCHHH: AuthService/recovery adapter; Kho: khảo sát thực tế. Bảo toàn nghiệp vụ riêng. Không sao chép máy móc tên module; xác minh SHA.

## 21–22. Migration, QA và production
Kiểm kê recovery code, admin reset, CapPhep, HAKA4, native, Windows. Legacy an toàn giữ theo policy. Activation dùng làm reset là xung đột: lập chuyển tiếp an toàn, không công nhận PASS, không bỏ đường phục hồi duy nhất thiếu phương án. Migration giữ hash/nguồn, không clone credential, không reset lockout, idempotent/rollback. Golden HAK V4 luôn đạt. Downgrade không được ghi schema không tương thích hoặc tái kích hoạt response consumed. QA chỉ khóa thử, fixture tổng hợp, runner Windows/Electron/native integration. Production không tin test key, không bypass env/debug/master password. Phê duyệt riêng wire, domain, trust, binding, TTL/clock/replay, migration, rollout, rollback trước tích hợp.

## 23. Checklist RC-01–RC-60

### Giao thức và mật mã

| ID | Tình huống | Expected | Trạng thái | Bằng chứng |
|---|---|---|---|---|
| RC-01 | Request hợp lệ | Parse thành công | NOT_RUN | — |
| RC-02 | Response hợp lệ | Xác minh thành công | NOT_RUN | — |
| RC-03 | Sai chữ ký | Từ chối | NOT_RUN | — |
| RC-04 | Sai khóa ghim | Từ chối | NOT_RUN | — |
| RC-05 | Sai signature domain | Từ chối | NOT_RUN | — |
| RC-06 | Sửa purpose | Từ chối | NOT_RUN | — |
| RC-07 | Sửa scope | Từ chối | NOT_RUN | — |
| RC-08 | Sửa request ID | Từ chối | NOT_RUN | — |
| RC-09 | Encoding không hợp lệ | Từ chối | NOT_RUN | — |
| RC-10 | Payload vượt giới hạn | Từ chối | NOT_RUN | — |

### Binding và phạm vi

| ID | Tình huống | Expected | Trạng thái | Bằng chứng |
|---|---|---|---|---|
| RC-11 | Sai Product ID | Từ chối | NOT_RUN | — |
| RC-12 | Sai Machine binding | Từ chối | NOT_RUN | — |
| RC-13 | Sai Installation ID | Từ chối | NOT_RUN | — |
| RC-14 | Sai Company ID | Từ chối | NOT_RUN | — |
| RC-15 | Sai MST | Từ chối | NOT_RUN | — |
| RC-16 | Sai Account ID | Từ chối | NOT_RUN | — |
| RC-17 | COMPANY_ADMIN dùng cho INSTALL_ADMIN | Từ chối | NOT_RUN | — |
| RC-18 | INSTALL_ADMIN dùng cho COMPANY_ADMIN | Từ chối | NOT_RUN | — |
| RC-19 | Response app A dùng cho app B | Từ chối | NOT_RUN | — |
| RC-20 | HAKA4 thông thường dùng để reset | Từ chối | NOT_RUN | — |

### Thời gian và replay

| ID | Tình huống | Expected | Trạng thái | Bằng chứng |
|---|---|---|---|---|
| RC-21 | Request hết hạn | Từ chối | NOT_RUN | — |
| RC-22 | Response hết hạn | Từ chối | NOT_RUN | — |
| RC-23 | Response phát lại | Từ chối | NOT_RUN | — |
| RC-24 | Request cũ sau khi tạo request mới | Từ chối | NOT_RUN | — |
| RC-25 | Hai lần submit đồng thời | Chỉ một giao dịch hợp lệ | NOT_RUN | — |
| RC-26 | Lùi đồng hồ | Xử lý theo clock policy | NOT_RUN | — |
| RC-27 | Mất file clock | Không bypass | NOT_RUN | — |
| RC-28 | Khởi động lại trong phiên recovery | Không tự gia hạn | NOT_RUN | — |
| RC-29 | Hủy recovery | Không cấp quyền | NOT_RUN | — |
| RC-30 | Response cho tài khoản đã xóa | Từ chối | NOT_RUN | — |

### Credential và giao dịch

| ID | Tình huống | Expected | Trạng thái | Bằng chứng |
|---|---|---|---|---|
| RC-31 | Reset admin hợp lệ | Mật khẩu mới hoạt động | NOT_RUN | — |
| RC-32 | Mật khẩu cũ sau reset | Không còn hoạt động | NOT_RUN | — |
| RC-33 | Mật khẩu mới không hợp lệ | Không commit | NOT_RUN | — |
| RC-34 | Xác nhận mật khẩu không khớp | Không commit | NOT_RUN | — |
| RC-35 | Crash trước commit | Credential cũ được bảo toàn | NOT_RUN | — |
| RC-36 | Crash sau commit | Không replay; credential mới giữ nguyên | NOT_RUN | — |
| RC-37 | Lỗi ghi journal | Không mutation không kiểm soát | NOT_RUN | — |
| RC-38 | Hết dung lượng | Rollback an toàn | NOT_RUN | — |
| RC-39 | Journal hỏng | Fail closed | NOT_RUN | — |
| RC-40 | Reset tài khoản A | Tài khoản B không đổi | NOT_RUN | — |

### Quyền và nghiệp vụ

| ID | Tình huống | Expected | Trạng thái | Bằng chứng |
|---|---|---|---|---|
| RC-41 | Verify thành công nhưng chưa đổi mật khẩu | Không vào nghiệp vụ | NOT_RUN | — |
| RC-42 | Gọi IPC trực tiếp | Trusted authorization | NOT_RUN | — |
| RC-43 | Renderer tự khai admin | Từ chối | NOT_RUN | — |
| RC-44 | Reset khi license hết hạn | Không gia hạn hoặc bypass | NOT_RUN | — |
| RC-45 | Reset khi lockout | Chỉ xóa lockout đích sau commit | NOT_RUN | — |
| RC-46 | Reset thành công | Thu hồi phiên cũ của tài khoản đích | NOT_RUN | — |
| RC-47 | Reset Install Admin | Không mở nghiệp vụ công ty | NOT_RUN | — |
| RC-48 | Reset không đổi account mode | Mode được bảo toàn | NOT_RUN | — |
| RC-49 | So sánh license trước/sau | Không thay đổi | NOT_RUN | — |
| RC-50 | So sánh dữ liệu nghiệp vụ trước/sau | Không sai lệch | NOT_RUN | — |

### Issuer, tương thích và bộ cài

| ID | Tình huống | Expected | Trạng thái | Bằng chứng |
|---|---|---|---|---|
| RC-51 | Product chưa đăng ký | Từ chối ký | NOT_RUN | — |
| RC-52 | Chưa xác minh quyền yêu cầu | Không phát hành | NOT_RUN | — |
| RC-53 | Vault chưa xác thực lại | Không phát hành | NOT_RUN | — |
| RC-54 | Lỗi ghi sổ phát hành | Không báo thành công | NOT_RUN | — |
| RC-55 | Golden fixture HAK V4 | Vẫn tương thích | NOT_RUN | — |
| RC-56 | Issuer mới, verifier chưa hỗ trợ | Capability bị chặn | NOT_RUN | — |
| RC-57 | E2E License Center ↔ app | Đạt bằng khóa test | NOT_RUN | — |
| RC-58 | Production artifact | Không bypass hoặc khóa test | NOT_RUN | — |
| RC-59 | Nâng cấp từ bản production trước | Credential/license/dữ liệu giữ nguyên | NOT_RUN | — |
| RC-60 | Kiểm thử hoàn chỉnh trên từng app | Bằng chứng đúng SHA | NOT_RUN | — |

## 24–31. Gate, triển khai, bàn giao và phê duyệt
R0 đặc tả/threat model/manifest/approval; R1 golden crypto; R2 scope/binding/replay; R3 credential/journal/crash; R4 issuer ↔ app E2E; R5 production upgrade/rollback; R6 full CI đúng SHA, không blocker bắt buộc. Bổ sung G0–G5, TC/LC; dùng chung bằng chứng nếu đáp ứng đầy đủ, không đếm trùng thành tích.

Pha 0 khảo sát bảy app/issuer; pha 1 đặc tả + threat model + vectors + compatibility matrix; pha 2 prototype khóa thử; pha 3 License Center; pha 4 đề xuất thí điểm Báo cáo ngày; pha 5 adapter các app còn lại; pha 6 production nghiệm thu và phát hành theo quyền riêng. Agent xác minh HEAD, đọc checkpoint, không bỏ guard/test, không thay V4, không đưa secret vào Git, không tự merge/release; blocker cô lập và tiếp tục phần độc lập.

Bàn giao: Recovery Master, Protocol Spec, Threat Model, Test Vectors, Compatibility Matrix, Checklist, Product Manifest, Upgrade Prompt; từng app cập nhật manifest/progress/conformance/recovery report/compatibility/migration/security/user guide/changelog. DONE chỉ khi đặc tả được duyệt, RC/TC/LC áp dụng có bằng chứng đúng SHA, V4 giữ tương thích, không blocker, E2E/upgrade/rollback production đạt. Chưa đủ thì PARTIAL/BLOCKED/FAIL/NOT_RUN/N/A đúng bản chất. Giữ Master V3.3, License V1.1, Development V1.0; không mặc nhiên phê duyệt đổi wire/trust.

### Quyết định đề xuất chờ duyệt
D01 prefix HAKR1/HAKRA1; D02 giữ V4; D03 hai scope; D04 khóa ký sau threat model; D05 domain riêng; D06 pending 24h; D07 response 15 phút; D08 grant 5 phút; D09 một pending/tài khoản/scope; D10 consume bền; D11 scrypt hoặc policy mạnh hơn; D12 recovery hết hạn không bypass; D13 giữ Windows auth; D14 thí điểm Báo cáo ngày; D15 rollout sau nghiệm thu và phê duyệt riêng.

**DRAFT — Không phải wire protocol chính thức.**
