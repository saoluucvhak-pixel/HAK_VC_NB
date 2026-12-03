# Biên bản bàn giao nghiệm thu DGVC

Ngày bàn giao 02/12/2026 giờ Việt Nam. Thời điểm tiếp tục theo yêu cầu của chủ repo là **04:43 ngày 03/12/2026**, giờ Việt Nam.

## Điểm bàn giao

- Repo [HAK_VC_NB](https://github.com/saoluucvhak-pixel/HAK_VC_NB), [PR nháp #87](https://github.com/saoluucvhak-pixel/HAK_VC_NB/pull/87), nhánh `task/86-v113-checkpoint`. Đọc HEAD từ GitHub khi tiếp tục. Phiên bản candidate còn là `1.12.0`.
- Bản đối chứng `6368996cc4d8cb8829a11a467ee701664912f9ab` đã có CI 5/5. Bộ cài candidate của SHA đó đã qua cài đè từ 1.12.0 chính thức, kiểm ASAR, gỡ/cài lại và SHA-256. Bằng chứng chỉ áp dụng cho SHA đó. [CI](https://github.com/saoluucvhak-pixel/HAK_VC_NB/actions/runs/46876407638) · [Windows](https://github.com/saoluucvhak-pixel/HAK_VC_NB/actions/runs/46876406655)
- Đã nối Install Admin theo SID vào đăng ký trong Cài đặt, thêm hồ sơ ở màn chọn công ty, nhập sổ công ty và tìm lại thư mục. Windows CredUI xác thực lại, SID lưu qua DPAPI, xác thực một lần theo thao tác, giới hạn hai phút. Bộ kiểm tập trung đã chạy 33/33. Cần phân biệt test với bộ xác thực giả và nghiệm thu tương tác Windows.
- Recovery O04 có đường thực trong màn đăng nhập QA, dùng HAKR1/HAKRA1 và khóa QA riêng. Issuer Ed25519 tham chiếu đã nối vào credential thật trên JSON/SQLite. Mã cũ bị vô hiệu khi tạo yêu cầu mới hoặc khi giao dịch đổi credential thành công. Giao dịch ghi audit, xóa lockout của tài khoản đích và thu hồi phiên cũ. Ở lượt CI đầu, ca Electron đã qua bước đặt mật khẩu và chặn replay, rồi dừng ở selector nút đăng nhập. Đã sửa selector và dùng đồng hồ giả lập để ca hết hạn giữa phiên độc lập với tốc độ khởi động. [Lượt CI phát hiện lỗi](https://github.com/saoluucvhak-pixel/HAK_VC_NB/actions/runs/46929683337)
- Candidate `publish=false` gọi cùng workflow CI với nhánh PR và chỉ khởi động Windows nếu CI của cùng commit đạt. Khi báo kết quả, dùng SHA và run ID mới. Bằng chứng lỗi cũ hoặc kết quả ở SHA trước cần ghi rõ nguồn.

## Kết quả sau 04:43 ngày 03/12/2026

- Mốc `a000a38` đã qua 5 job CI và smoke Windows trên cùng SHA. Lượt dựng dùng `publish=false`. Bằng chứng này thuộc mốc bàn giao. [Run và artifact](https://github.com/saoluucvhak-pixel/HAK_VC_NB/actions/runs/46930366268)
- Setup và app cùng khóa theo bản cài. Đường nạp giấy phép khác MST cho hồ sơ Windows đã có kiểm HAK v4 trước khi yêu cầu xác thực SID, kiểm lại hồ sơ ở bước lưu và giữ sổ công ty khi tách kho. Cập nhật cùng MST giữ đường cấp phép hiện hành. Đã thêm ca Windows từ chối đổi khi chưa đăng ký SID. Windows CredUI với tài khoản thật, bootstrap ngay lúc cài lần đầu và các quyền nhạy cảm khác còn phải nghiệm thu.
- Relink kiểm lược đồ, mã đơn vị và MST từ kho chỉ đọc trước khi ghi registry. O04 QA ánh xạ `legacy:<installId>` sang UUID ổn định cho wire mà không thay dữ liệu, kiểm MST của chủ kho theo giấy phép và kiểm replay sau khi đóng/mở lại kho. Đã thêm thử lỗi ghi ngay trước/sau COMMITTING và sau đổi manifest trên JSON, lỗi ghi audit trên SQLite, đối chiếu trạng thái sau mở lại. Còn recovery khi giấy phép hết hạn, thử dừng tiến trình và License Center QA hỗ trợ DGVC.

## Cập nhật sau 09:50 ngày 03/12/2026

- Mốc `24c738a` đạt CI 5/5. Windows dừng ở ca smoke đợi thông báo khác MST cũ, trong khi Windows chưa đăng ký SID bị chặn sớm. Ca kiểm hiện xác nhận lời từ chối đúng nền tảng và so nguyên byte cấu hình cùng giấy phép sau từ chối. [CI mốc 24c738a](https://github.com/saoluucvhak-pixel/HAK_VC_NB/actions/runs/46994348185) · [Lượt Windows phát hiện lỗi](https://github.com/saoluucvhak-pixel/HAK_VC_NB/actions/runs/46994362836)
- Đăng ký SID đã có lựa chọn tại bước đầu trong Setup cho bản cài chưa có hồ sơ. Vẫn cần kiểm CredUI tương tác trên máy Windows với tài khoản đúng, sai và hủy. Luồng đặt bắt buộc lúc Setup và các quyền nhạy cảm khác còn mở.
- Recovery QA ở màn kích hoạt xác minh khóa ghim, thiết bị, giấy phép đã hết hạn và MST chủ kho trước khi chỉ mở kho cho giao dịch credential. Các ca JSON và SQLite xác nhận audit một lần, giấy phép giữ nguyên, replay bị từ chối và gate vẫn chặn. Còn cần đối chiếu issuer QA đã đăng ký DGVC, móc kiểm quyền trong luồng mất thiết bị và bằng chứng KCS độc lập.

- Bộ hồi quy O04 dừng tiến trình thật ở ba điểm journal JSON, kiểm khóa kho còn tồn tại, mở lại qua cơ chế chiếm khóa hết hạn, rồi kiểm mật khẩu, audit và replay. Ca SQLite chèn lỗi ghi audit để kiểm rollback và thử lại.

## Việc cần sửa và nâng cấp

| Mức | Hạng mục | Việc còn lại và điều kiện nghiệm thu |
|---|---|---|
| P0 | Install Admin / bootstrap và phân quyền | Hoàn thiện đăng ký lúc cài mới và di trú bản cũ có tài khoản hoặc SINGLE. Rà toàn bộ điểm thay đổi hồ sơ gồm Setup cài mới/cài đè, đổi giấy phép sang công ty khác, đăng ký lại và gỡ công ty. Áp ma trận quyền cho đổi thư mục/cấu hình, restore, nhập lịch sử, chốt/mở kỳ, gia hạn và quản lý tài khoản. Kiểm role ở main, profile/caller tại commit và hết hạn của step-up. Thử Windows tương tác với đúng/sai mật khẩu, hủy, SID khác, PIN-only, SID mất truy cập và khôi phục đúng chính sách. |
| P0 | Recovery O04 trên dữ liệu legacy và khi hết hạn | Hoàn thiện ánh xạ databaseId/tài khoản legacy tương thích, epoch xác thực và phát hiện rollback đồng hồ. Kiểm tài khoản khóa, giấy phép hết hạn mà recovery không gia hạn/cấp quyền, sai sản phẩm/máy/công ty/DB/scope, đồng thời và khởi động lại. QA hiện dùng UUID mới và giấy phép còn hiệu lực. Hồ sơ triển khai Windows dùng SID cần quyết định capability recovery phù hợp, không reset mật khẩu Windows. |
| P0 | Giấy phép, sự cố ghi và cutover | Đối chiếu HAKR1/HAKRA1 với License Center chạy QA thực và đăng ký capability DGVC qua bên phụ trách issuer. Thử lỗi giữa ghi pending, credential và audit, đĩa đầy, rollback/downgrade và restore khiến credential cũ xuất hiện lại. Giữ tương thích HAK4/HAKA4 và khóa ghim chính thức. Chỉ thử ngừng reset qua kích hoạt cũ trong QA sau khi luồng thay thế đủ bằng chứng. |
| P1 | Ownership, backup và cách ly công ty | Kiểm các trường định danh trong kho cũ/xuất chia sẻ, ATTACH/relink sai MST, thư mục trùng/symlink/path canonical, restore khác chủ dữ liệu, đầy đĩa và dừng tiến trình ở từng pha. Hoàn thiện bài ĐH→HAKQN→HAK→ĐH qua đổi role, draft, cache, backup, audit, nhắc hết hạn và tác vụ nền. |
| P1 | Hồi quy nghiệp vụ và UI | Chạy các fixture HAK/FSC và golden Excel/PDF/MISA đúng hồ sơ. Kiểm import Excel cột ngày/giờ riêng hoặc datetime chung, chọn và xem trước dòng tiêu đề, bỏ chân trang thiếu dữ liệu. Bao phủ phân quyền sửa/xóa, chốt/mở kỳ, báo cáo, thoát/đổi công ty khi còn tác vụ và Lưu/Bỏ/Hủy draft. |
| P0 | Windows và G3 | Dùng SHA-256 bộ cài 1.12.0 chính thức đã ghim. Chạy Windows cùng SHA với CI, kiểm helper SID có trong candidate, thử nâng cấp/cài đè/gỡ/cài lại và tự cập nhật. Đối chiếu dữ liệu đã kích hoạt production bằng giấy phép thử do issuer cấp trên máy cô lập. Phân biệt kết quả fixture QA, smoke artifact production và nghiệm thu với giấy phép production. |
| P0 | KCS và phát hành | Cập nhật 210 tiêu chí TC/LC/VCNB/RC và các gate G0–G5, từng mục có chứng cứ đúng SHA, giới hạn môi trường và lỗi chưa đóng. Cần KCS độc lập và quyền riêng mới bump 1.13.0, merge `main`, tag, ký hoặc phát hành. Khi chưa đủ quyền và bằng chứng, duy trì PR nháp và chỉ dựng candidate với `publish=false`. |

Ma trận chi tiết nằm ở [HAK_ACCEPTANCE_MATRIX.md](../HAK_ACCEPTANCE_MATRIX.md) và [HAK_CONFORMANCE_REPORT.md](../HAK_CONFORMANCE_REPORT.md). Nguồn quy định là [HAK dea73f55](https://github.com/saoluucvhak-pixel/HAK_VC_NB/tree/dea73f55c73e47409db50e122d91e8c1b8482fdb/docs/standards) và [hợp đồng O04 4f325235](https://github.com/saoluucvhak-pixel/HAK_BAOCAONGAY/blob/4f325235d16aa1427297f1dde9b67802e429d2a8/HAK_RECOVERY_PROTOCOL_SPEC_V1.0.md).

## Prompt tiếp tục

> Tiếp tục HAK_VC_NB từ PR nháp #87. Đọc biên bản này và kiểm HEAD thật, diff mới, kết quả CI cùng Windows trước khi sửa. Khép kết quả ca Electron đổi mật khẩu O04 và hết hạn giữa phiên trên SHA hiện hành. Sau đó hoàn thiện các mục P0/P1 theo bảng, ưu tiên bảo vệ toàn bộ luồng Setup / thay công ty bằng Install Admin theo SID, kiểm CredUI trên Windows và hoàn thiện recovery legacy, journal và License Center QA. Giữ tương thích dữ liệu, vai trò, Product ID, App ID, cấp phép và công thức. Dùng workflow candidate với publish=false để chạy JSON, SQLite, Electron, quality, audit và Windows trên cùng SHA, rồi cập nhật từng dòng ma trận theo bằng chứng thực. Ghi rõ tiêu chí cần máy Windows cô lập và giấy phép thử của issuer hoặc KCS độc lập, tiếp tục phần kỹ thuật độc lập. Chỉ bump, merge, tag hoặc phát hành khi có quyền riêng và đủ gate.
