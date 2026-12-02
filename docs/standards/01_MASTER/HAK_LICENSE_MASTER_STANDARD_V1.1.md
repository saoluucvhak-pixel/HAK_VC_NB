# HAK LICENSE MASTER STANDARD V1.1

**Quy chuẩn nâng cấp HAK CapPhep thành HAK License Center — offline, đa ứng dụng, đa công ty, đa thiết bị.**

Đặc tả giao Coding Agent, sử dụng cùng `HAK_GROUP_MASTER_STANDARD_V3.3.md`. Nguồn khảo sát: `HAK-CapPhep-MoiApp (2).html` (563 dòng), Master Standard V3.1. Các yêu cầu mới dưới đây là thiết kế đích, không phải chức năng đã triển khai. Không chứa khóa bí mật hoặc giấy phép thực.

**Ban hành nội bộ: 01/12/2026.** Thay thế V1.0; giữ toàn bộ LC-01–LC-42 và bổ sung mục 16. Không phê duyệt thay đổi giao thức chỉ bằng việc ban hành tài liệu.

## 00. Mệnh lệnh thực thi

Khảo sát công cụ CapPhep và các verifier phía ứng dụng trước khi chỉnh sửa. Lập manifest gồm commit, Product ID, phiên bản giao thức, schema, encoding, giới hạn kích thước, binding máy/bản cài, khóa công khai, luồng reset, chính sách thời gian, bộ cài và test. Chạy baseline, ghi nhận lỗi sẵn có. Triển khai thực tế từng phần, ưu tiên tái sử dụng; không chỉ viết báo cáo. Không ghi đè thay đổi người dùng, không dùng dữ liệu/khóa thật cho test, không phát hành hoặc push khi chưa được phép. Mọi yêu cầu xung đột với protocol hiện hành phải được cô lập, ghi BLOCKED và tiếp tục phần an toàn. Không bỏ guard, không tự phát minh đường bypass. Chỉ báo PASS khi có bằng chứng chạy thật.

## 01. Hiện trạng cần bảo toàn

- `parseRequest` (143–151): HAK4, product theo mẫu namespace, machine 16 byte, nonce 16 byte, key 32 byte, mã tối đa 1024 ký tự. Không suy diễn machine là install ID nếu chưa đối chiếu verifier.
- `passwordKey`, `decryptVault` (153–165, 243–260): PBKDF2-SHA256 600.000 vòng, AES-GCM 256, salt 16 byte, IV 12 byte; khóa Ed25519 lưu mã hóa dạng `hak-ed25519-issuer-v1`, public JWK. Kiểm tra cặp khóa khi phục hồi.
- `createSetup` (289–310): X25519 ephemeral, HKDF-SHA256, AES-GCM, context là wire request; ký Ed25519 theo domain `hak-setup-v4`. Phản hồi HAKA4 ký theo domain `hak-unlock-v4` (537–538). `.haksetup` format `haksetup-ed25519-v4`, giới hạn 32 KB. Không thay đổi encoding, domain, wire hay khóa ghim của V4.
- `companyKey` (401–420) hiện định danh theo tên, danh mục `hak-company-profiles-v1` trong localStorage; cần migration MST. `unlockIssuer` (262–272) giữ khóa trong phiên; cần khóa tự động. `validateCompanyProfile` (330–390) có chính sách riêng cho Báo cáo ngày và Xuất hàng. Ngày hết hạn mặc định 90 ngày, kết thúc 23:59:59 +07:00 (131, 527–530).
- Chưa thấy chức năng lịch sử phát hành, reset admin chuyên biệt, thu hồi, đổi mật khẩu vault, quản lý nhiều người cấp phép trong HTML nguồn. Không khẳng định phía ứng dụng cũng thiếu nếu chưa khảo sát.

## 02. Kiến trúc và giao diện

Một công cụ quản trị offline trung tâm `HAK-LICENSE-CENTER.html`, có thể giữ tên file cũ làm đường dẫn tương thích. Không tải CDN, script bên thứ ba, telemetry, hoặc gửi request/vault ra mạng. Kiểm tra khả năng Web Crypto trên Chrome/Edge hỗ trợ; lỗi rõ ràng, fail closed. Không phụ thuộc máy chủ để cấp phép hiện hành. Các tab: Tổng quan; Cấp/gia hạn/cấp lại; Công ty; Sản phẩm; Thiết bị và giấy phép; Khôi phục quản trị; Khóa bảo mật; Nhật ký và sao lưu. Tìm kiếm, lọc theo MST, sản phẩm, máy, hạn, trạng thái; phân trang; bảng lịch sử và chi tiết. Hiển thị trạng thái thực, không dùng số giả. Phân biệt trạng thái theo sổ cấp phép và trạng thái được xác nhận tại máy khách; không hiển thị máy đang online khi không có nguồn dữ liệu.

Tách logic registry, product policy, vault, signer, protocol adapter, ledger, recovery, export/import và UI; có thể đóng gói thành một HTML offline. UI không phải ranh giới bảo mật đối với người có quyền sửa HTML hoặc truy cập OS. Dùng CSP phù hợp, không eval/innerHTML với dữ liệu không tin cậy, không chèn script từ dữ liệu nhập. Chặn nhiều thao tác ký đồng thời; kiểm tra lại quyền và snapshot dữ liệu trước khi ký.

## 03. Danh mục công ty theo MST

Dùng MST chuẩn hóa 10 số hoặc 10-3; 13 số liền chuyển 10-3; giữ số 0 đầu. Tương thích cách normalize hiện hành (bỏ khoảng trắng/dấu chấm), sau đó xác minh định dạng; không sử dụng chuỗi tùy ý làm path. Tên không phải khóa. Tên đổi không đổi MST; khác MST là hồ sơ khác. Cho tạo, sửa, tìm, lưu trữ/ngừng sử dụng, đăng ký lại, xuất/nhập. Không xóa lịch sử giấy phép khi ngừng sử dụng công ty. Hiển thị tên + MST trong mọi lựa chọn.

Migration v1 sang schema có version: sao lưu nguyên bản trước khi chuyển; chuẩn hóa từng hồ sơ; gom trùng MST chỉ khi nội dung nhất quán; xung đột hoặc MST thiếu/sai đưa vào danh sách xử lý thủ công, không tự ghi đè, không tự cấp phép cho hồ sơ lỗi. Import preview số thêm/cập nhật/trùng/xung đột, giới hạn kích thước, validate schema và commit an toàn. Chạy lại migration không nhân bản; không xóa v1 cho đến khi xác minh dữ liệu mới. Dùng transaction store phù hợp, phát hiện xung đột nhiều tab; nếu chỉ có localStorage, giới hạn một phiên ghi và không tuyên bố giao dịch đa khóa atomic.

## 04. Danh mục sản phẩm và policy

| Ứng dụng | Product ID tham chiếu (xác minh repo) | Trường bổ sung bắt buộc hiện tại |
|---|---|---|
| Kho dăm keo | com.hakgroup.khodamkeo | — |
| Lương Offline | com.hakgroup.luong | — |
| Vận chuyển nội bộ | com.hakgroup.vcnb | — |
| Vận chuyển HHH | com.hakgroup.vchhh | — |
| Hồ sơ FSC | com.hakgroup.fsc | — |
| Xuất hàng | com.hakgroup.xuathang | MaHS |
| Báo cáo ngày | com.hakgroup.baocaongay | DiaChiThuMua, MaHS, PhieuCan, DNTT |

Mọi app bắt buộc TenCty, DiaChi, MST, SDT. NhaMay tùy chọn. MaHS đúng 10 chữ số đối với app yêu cầu, không áp cho địa chỉ; đây là quy tắc phần mềm hiện hành, không phải xác nhận mã HS pháp lý. Các link HDNCC, Hosokeo, XuatHang tùy chọn theo policy nguồn. Giữ validation URL Google Sheets hiện hành (origin, đường dẫn, gid, CSV và resourcekey), không tự chuyển thành URL công khai hoặc kiểm tra bằng kết nối mạng. Không lưu OAuth token vào giấy phép. Dữ liệu link có thể nhạy cảm; không ghi vào log. Tách company identity khỏi cấu hình theo từng product để tránh ghi đè link giữa app; xuất payload V4 theo đúng schema cũ. Việc chuyển link sang cấu hình admin chỉnh được là tùy chọn cần phê duyệt và migration riêng; mặc định giữ policy hiện tại.

Danh mục product có trạng thái enabled/disabled và adapter/version được xác minh. Product chưa biết không được ký mặc định; thêm app mới qua khai báo có kiểm tra và phê duyệt của quản trị. Không đổi Product ID đang sử dụng. Không tự tin metadata của request là danh tính đã xác thực: người cấp phải đối chiếu yêu cầu với hồ sơ/thiết bị qua kênh đáng tin cậy.

## 05. Cấp phép, gia hạn, cấp lại và cập nhật

Loại nghiệp vụ quản lý: ACTIVATE, RENEW, UPDATE_COMPANY, REISSUE, TRANSFER_DEVICE. Với V4 đây là nhãn sổ quản lý, không phải trường đã ký hay quyền mới. Dán yêu cầu → parse nghiêm ngặt → hiển thị product, machine, MST công ty được chọn, ngày hết hạn, loại nghiệp vụ → đối chiếu lịch sử và quyền người yêu cầu → xác nhận → ký và xuất cả HAKA4 + .haksetup đúng protocol. Không hiển thị thành công nếu ký/xuất chưa hoàn tất; ghi trạng thái generated, export_requested, delivery_confirmed riêng vì browser không chứng minh người dùng đã tải hoặc máy khách đã kích hoạt. Tên file có MST, product, ngày và mã giao dịch không nhạy cảm; vẫn hỗ trợ tên truyền thống nếu installer yêu cầu.

Gia hạn/cập nhật cùng MST và product, xác thực admin theo Master V3.3; giữ dữ liệu, tài khoản và license cũ đến khi commit. Cấp lại khi binding thực sự thay đổi theo policy; upgrade bình thường bảo toàn install ID nếu được hỗ trợ. Chuyển thiết bị không tự động vô hiệu máy cũ offline; ghi lý do, trạng thái và cảnh báo. Cấp hàng loạt preview từng mục, xác thực lại, kết quả độc lập; không cấp cho hồ sơ lỗi. Không tái dùng request cho công ty khác; phát hiện nonce/request trùng trong sổ, phân biệt xuất lại cùng gói với phát hành mới. Không tự thay đổi quy tắc replay của V4.

## 06. Thời hạn, hết hạn và đồng hồ

Mặc định 90 ngày giữ như công cụ hiện hành. Preset 7/30/90/180/365/730 ngày và chọn ngày cụ thể; hiển thị ngày thực thay vì gọi 90 ngày là đúng 3 tháng lịch. Kết thúc ngày theo Asia/Ho_Chi_Minh, timestamp giây UTC theo V4; kiểm tra ngày hợp lệ, hạn tương lai, policy của product. Không giả lập vô thời hạn bằng năm 9999; chỉ hỗ trợ nếu protocol/verifier được phê duyệt. Cảnh báo 30/15/7/3/1 ngày, tối đa một lần/ngày/hồ sơ; cảnh báo không ảnh hưởng công ty khác.

Hết hạn: cho chọn hồ sơ, xác thực quản trị, gia hạn, reset admin có thẩm quyền. Không nhập/sửa/xóa/đồng bộ nghiệp vụ. Đề xuất cho phép sao lưu bảo toàn dữ liệu có xác thực và chỉ đọc/xuất báo cáo nếu chủ dự án phê duyệt; mặc định không mở thêm quyền so với policy hiện hành. Restore chỉ theo luồng cứu hộ được phê duyệt. Không coi reset admin là gia hạn. Clock áp dụng Master V3.3 mục 07; không reset bằng đổi công ty, cài lại hoặc restore. Offline không thể bảo đảm tuyệt đối chống người có toàn quyền OS.

## 07. Sổ giấy phép và thiết bị

Mỗi lần phát hành lưu record có version, licenseId nội bộ, productId, MST, machineId, installationId nếu thực sự có, request fingerprint, issuedAt, expiresAt, validFrom nếu có, revision nội bộ, previousLicenseId nếu thay thế, issuedBy (định danh thực nếu có xác thực), reason, key fingerprint/keyId, protocolVersion, trạng thái phát hành và trạng thái quản lý. Không giả định metadata nội bộ là trường giấy phép đã ký hoặc được verifier thực thi. Không lưu mật khẩu, private key, shared secret, token, link nhạy cảm, mã recovery đầy đủ vào nhật ký. Tách bản ghi thiết bị, hồ sơ công ty, product và lịch sử; thiết bị/machine có thể thay đổi theo policy, không suy ra hardware serial.

Trạng thái sổ: generated, exported (chỉ khi có bằng chứng), delivered_confirmed, superseded, revoked_admin, expired (tính theo hạn), unknown_client_state. Không tự suy ra activated/online. Tra cứu lịch sử, lọc hạn, xuất CSV/Excel an toàn chống công thức chèn. Ghi transaction journal/outbox trước khi xuất để lỗi hoặc reload không làm mất dấu phát hành; nếu ghi sổ thất bại không báo cấp thành công. Sổ local không chống được người có toàn quyền OS sửa file; nếu cần bằng chứng chống sửa, thiết kế checkpoint ký và lưu ngoài máy, không cam kết bất biến tuyệt đối.

## 08. Khôi phục mật khẩu quản trị qua CapPhep (P0)

Bắt buộc hỗ trợ cả admin công ty và admin bản cài, phân biệt phạm vi. Khảo sát cơ chế recovery thực tế của từng repo trước. Nếu chưa có protocol chuyên biệt, lập đặc tả mở rộng tương thích, trình phê duyệt trước khi thay đổi wire, trust policy hoặc verifier; V4 vẫn hoạt động. Không tái sử dụng HAKA4 kích hoạt như quyền reset. Không dùng mật khẩu vạn năng, MST hoặc xóa file tài khoản để mở quyền.

Luồng: người dùng chọn Quên mật khẩu tại app → app tạo yêu cầu phục hồi theo phạm vi và pending riêng → người cấp có thẩm quyền xác minh danh tính/quyền yêu cầu qua kênh độc lập và xác thực lại vault → CapPhep phát hành phản hồi phục hồi theo protocol đã xác minh/phê duyệt → app xác minh tại trusted layer → chỉ mở màn đặt mật khẩu mới → commit hash và tiêu thụ yêu cầu an toàn → thu hồi phiên cũ, xóa lockout đích, audit và đăng nhập lại. Không gửi mật khẩu cũ/mới sang CapPhep, không mở nghiệp vụ trước khi hoàn thành. Không đổi vai trò, tài khoản khác, MST, giấy phép, dữ liệu hoặc hạn sử dụng.

Hợp đồng bảo mật logic: xác thực mật mã và mục đích riêng; gắn product, binding thiết bị/bản cài, request ID, phạm vi, tài khoản đích và MST nếu là admin công ty; thời hạn ngắn đề xuất 15 phút kể từ cấp, có thể điều chỉnh theo policy được duyệt; dùng một lần, chống replay, sai phạm vi bị từ chối, xử lý crash/hủy nhất quán. Không tin dữ liệu tự khai trong mã yêu cầu là bằng chứng quyền quản trị. Nếu clock bất thường không tự bypass kiểm tra; sử dụng cơ chế cứu hộ đã được phê duyệt. Khi hết hạn license hoặc lockout vẫn cho khởi tạo phục hồi, nhưng không cấp quyền dùng nghiệp vụ trái policy. Nếu chưa có verifier tương ứng thì ghi BLOCKED, không mô phỏng reset thành công. Kiểm thử E2E bằng khóa test và fixture, không sử dụng khóa sản xuất.

## 09. Bảo vệ khóa cấp phép chung

Giữ định dạng `.hakkey` hiện hành và cặp khóa Ed25519. Mật khẩu mới tối thiểu 12 ký tự, khuyến nghị passphrase mạnh. PBKDF2 600.000 vòng hiện tại không tự hạ; nâng KDF chỉ qua vault version tương thích được duyệt. Đổi mật khẩu phải xác minh mật khẩu cũ, mã hóa lại cùng private key với salt/IV mới, kiểm tra cặp khóa, ghi an toàn; public key fingerprint không đổi. Xác nhận backup mới đã được lưu và kiểm tra phục hồi trên môi trường cô lập trước khi bỏ backup cũ. Mất mật khẩu vault và không có bản sao/mật khẩu hợp lệ không thể khôi phục private key; không dùng cơ chế reset admin để mở vault.

Tự khóa sau 5 phút không hoạt động (mặc định đề xuất), nút khóa ngay, reload khóa; bỏ tham chiếu CryptoKey, xóa input và output nhạy cảm trên lock, hủy thao tác chưa commit, không tuyên bố xóa RAM tuyệt đối trong JS. Dùng CryptoKey không extractable cho phiên ký sau tạo/import khi khả thi; không giữ byte private key lâu hơn cần thiết. Xác thực lại khi reset admin, xuất vault, đổi mật khẩu, cấp hàng loạt; giới hạn thử unlock và báo lỗi chung. Giới hạn thử không thay thế mật khẩu mạnh trước tấn công offline. Hiển thị fingerprint khóa công khai, đối chiếu fingerprint với repo/khóa tin cậy; không tạo khóa mới âm thầm khi mất localStorage. Export public JWK không chứa private material.

Sao lưu vault mã hóa ở nơi kiểm soát truy cập, tách mật khẩu khỏi file, kiểm tra khôi phục định kỳ. Bảo vệ máy quản trị và bản HTML bằng quyền OS, phân phối file tin cậy, kiểm tra hash ngoài kênh phân phối; browser localStorage không phải secure enclave. Cân nhắc desktop/OS keystore hoặc hardware signer ở giai đoạn sau, không bắt buộc chuyển ngay. Nhiều người cấp phép: chỉ ghi issuedBy đáng tin nếu có xác thực thật; vai trò UI đơn thuần không bảo vệ được khóa chung. Phân quyền signer/HSM và phê duyệt kép là mở rộng tùy chọn, không giả lập bằng dropdown tên.

## 10. Thu hồi, chống rollback giấy phép và luân chuyển khóa (P2)

Offline: không thể thu hồi tức thì, kiểm soát số máy realtime hoặc xác nhận máy cũ đã vô hiệu. Ghi thu hồi trong sổ quản trị không đồng nghĩa máy khách bị khóa. Chỉ triển khai danh sách thu hồi ký số khi verifier và quy trình phân phối được duyệt; danh sách cần version, phạm vi, độ mới, chính sách stale và chống rollback được kiểm thử. Không tự thay đổi quyền khi danh sách chưa được máy nhận. Revision trong sổ không ngăn nạp license cũ; muốn cưỡng chế cần metadata có xác thực, trạng thái bền phía verifier, tương thích và migration được phê duyệt. Không đổi key chỉ để đổi mật khẩu. Nếu key bị lộ, đổi password không đủ: ngừng phát hành bằng key đó, đánh giá ảnh hưởng, phân phối trust update qua kênh tin cậy và kế hoạch thay khóa. Không chấp nhận public key tự khai trong gói license. Multi-key trust/key rotation phải được thiết kế và phê duyệt riêng; giữ tương thích license hợp lệ và kế hoạch chuyển tiếp, không tự thêm key tin cậy. Không phát hành HAK5 bắt buộc; chỉ nâng protocol nếu có nhu cầu thật và approval.

## 11. Sao lưu, nhập/xuất và bảo mật dữ liệu quản trị

Backup danh mục, policy, sổ giấy phép, audit có version và checksum; checksum không chứng minh chống giả mạo. Mặc định mã hóa gói quản trị chứa dữ liệu nhạy cảm bằng cơ chế được rà soát; xuất JSON v1 cũ chỉ theo yêu cầu và cảnh báo rõ plaintext. Vault `.hakkey` sao lưu riêng, không đưa private key vào backup danh mục. Restore vào vùng tạm, kiểm tra schema, kích thước, trùng MST, product, fingerprint, xung đột lịch sử; preview merge, không tự thay khóa hoặc ghi đè; journal rollback và kiểm tra sau restore. Không import HTML/JS thực thi. Bảo toàn lịch sử khi đổi trình duyệt, đổi đường dẫn file hoặc mất localStorage; hướng dẫn backup chủ động vì browser file origin không đảm bảo ổn định. Không lưu secret trong console, log, export hoặc Git. Có retention phù hợp, không tự xóa lịch sử nếu chưa có policy.

## 12. Lộ trình triển khai

P0: khảo sát verifier và test baseline; bảo toàn HAK4; migration MST; product policy; khóa phiên và re-auth; kiểm tra fingerprint; recovery admin hai phạm vi (chỉ triển khai protocol đã xác minh/phê duyệt). P1: sổ giấy phép/thiết bị, workflow gia hạn/cấp lại, thời hạn/cảnh báo, đổi mật khẩu vault, backup/restore, dashboard, export. P2: cấp hàng loạt, chống rollback có xác thực, danh sách thu hồi, key rotation, quản trị nhiều người. Các tính năng P2 không được bật nếu thiếu approval hoặc verifier hỗ trợ; UI có thể ghi rõ chưa hỗ trợ, không tạo hiệu ứng giả. Mỗi giai đoạn có test, commit nhỏ và rollback. Kiểm thử đủ bảy app theo manifest thực tế, báo riêng repo không có quyền truy cập.

## 13. Kiểm thử nghiệm thu (mỗi mã có kết quả và bằng chứng)

| Mã | Tình huống / kết quả bắt buộc |
|---|---|
| LC-01 | V4 golden fixture: HAK4/HAKA4/.haksetup tương thích verifier cũ |
| LC-02 | Sai chữ ký, encoding, key, nonce, size: từ chối |
| LC-03 | Sai product/machine/request: không kích hoạt |
| LC-04 | Product ngoài danh mục: không ký |
| LC-05 | MST 10/13 số, giữ zero đầu và canonical |
| LC-06 | Migration v1 trùng MST khác tên: không mất dữ liệu |
| LC-07 | MST sai/thiếu hoặc xung đột: cách ly, xử lý thủ công |
| LC-08 | Đổi tên cùng MST giữ lịch sử |
| LC-09 | Import lại không nhân bản; hỏng/oversize không ghi đè |
| LC-10 | Báo cáo ngày thiếu trường bắt buộc: từ chối |
| LC-11 | Xuất hàng thiếu MaHS hoặc sai định dạng: từ chối |
| LC-12 | Google Sheets URL sai origin/path/gid: từ chối |
| LC-13 | Đúng hạn Việt Nam; ngày sai/quá khứ bị chặn |
| LC-14 | Gia hạn cùng MST giữ dữ liệu; khác MST bị chặn |
| LC-15 | Hủy/lỗi update giữ license cũ |
| LC-16 | Upgrade thông thường theo policy giữ license |
| LC-17 | Cấp lại từng hồ sơ; lỗi một không chặn hồ sơ khác |
| LC-18 | Reset admin công ty thành công, không đổi license |
| LC-19 | Reset admin bản cài không mở dữ liệu công ty |
| LC-20 | Reset sai scope/MST/account/product/binding/request: từ chối |
| LC-21 | Recovery hết hạn, giả mạo, phát lại: từ chối |
| LC-22 | Crash/hủy reset: trạng thái nhất quán |
| LC-23 | Reset khi lockout/hết hạn: không bypass license |
| LC-24 | Reset thu hồi session đích, giữ tài khoản khác |
| LC-25 | Tự khóa, khóa tay, reload: cần xác thực lại |
| LC-26 | Re-auth cho reset/export vault/đổi password/batch |
| LC-27 | Đổi mật khẩu vault giữ fingerprint, password cũ không mở vault mới |
| LC-28 | Restore .hakkey cũ hợp lệ; sai pass/key/file lỗi bị chặn |
| LC-29 | Không sinh key mới âm thầm khi mất browser storage |
| LC-30 | Sổ phát hành có journal; lỗi ghi sổ không báo thành công |
| LC-31 | Nhiều tab/thao tác ký đồng thời không ghi đè lịch sử |
| LC-32 | Backup/restore danh mục không đổi key, không mất lịch sử |
| LC-33 | Log/export không lộ private material hoặc token; CSV an toàn |
| LC-34 | UI không thực thi nội dung nhập, không tải script mạng |
| LC-35 | Hết hạn một công ty không ảnh hưởng công ty khác |
| LC-36 | Clock rollback/restore không hạ mốc đã xác minh |
| LC-37 | Thu hồi offline hiển thị đúng giới hạn (nếu hỗ trợ) |
| LC-38 | Revision/key rotation được verifier thực thi (nếu được duyệt) |
| LC-39 | E2E CapPhep ↔ từng app bằng test key; reset và kích hoạt tách biệt |
| LC-40 | Chrome/Edge hỗ trợ Web Crypto, test reload/mất storage/bản cài Windows |
| LC-41 | Máy cũ offline sau chuyển thiết bị: không tuyên bố vô hiệu tức thì |
| LC-42 | Không có chức năng chưa hỗ trợ được báo PASS giả |

## 14. Bàn giao và Definition of Done

Bàn giao HTML offline đã nâng cấp, source/module nếu có, `LICENSE_PROTOCOL_COMPATIBILITY.md`, `PRODUCT_MANIFEST.md`, `LICENSE_MIGRATION.md`, `LICENSE_SECURITY.md`, `LICENSE_TEST_REPORT.md`, hướng dẫn cấp/gia hạn/cấp lại/reset/backup và rollback, danh sách file thay đổi, ma trận từng app. Với mỗi test ghi lệnh, môi trường, fixture, expected/actual, PASS/FAIL/BLOCKED/N/A có lý do. Không ghi key thật. DONE chỉ khi toàn bộ P0/P1 bắt buộc trong phạm vi được duyệt PASS và E2E tương ứng có bằng chứng; tính năng P2 chưa được phê duyệt ghi DEFERRED, không báo đã triển khai. Thiếu repo/khóa test/verifier hoặc approval thì báo PARTIAL/BLOCKED, không tự thay giao thức. Không tự release.

## 15. Quyết định thiết kế đề xuất

Giữ offline và V4; MST làm định danh; 90 ngày mặc định; 5 phút tự khóa; reset 15 phút đề xuất; quản trị bản cài độc lập; giữ link Google Sheets trong payload theo policy hiện tại; không mở thêm quyền nghiệp vụ khi hết hạn mặc định. Các quyết định cần chủ dự án xác nhận khi ban hành, đặc biệt mở rộng recovery protocol, quyền đọc/xuất khi hết hạn, thu hồi, rotation và giấy phép vô thời hạn. Master V3.3 điều phối phía app; tài liệu này chi tiết phía issuer; không điều khoản nào cho phép suy yếu giao thức hiện hành.


## 16. Bổ sung V1.1 — giao dịch và recovery theo capability

- Duy trì manifest tương thích từng product/phiên bản: wire, signature domain, khóa ghim, binding, trường có xác thực, capability activation/renew/recovery_company/recovery_install, policy thời hạn và test vector. Không suy từ mã yêu cầu tự khai hoặc pending riêng rằng issuer đã ký mục đích. Nếu V4 không xác thực được purpose/scope/account, không coi recovery đầy đủ đã đạt. LC-18–LC-24, LC-39 vẫn là gate. Không dùng activation thông thường như quyền reset.
- Đề xuất giao thức mở rộng chỉ bằng tài liệu tương thích: threat model, canonical encoding, domain separation, capability negotiation, replay/consume journal, expiry, downgrade resistance, golden V4 fixtures, kế hoạch rollout issuer/verifier, rollback, test key. Chờ phê duyệt riêng trước khi sửa wire hoặc trust. Không phát hành HAK5 bắt buộc, không tự đổi Ed25519/X25519/AES-GCM, Product ID hay public key.
- Hai scope recovery tách biệt; xác minh người có quyền qua kênh độc lập, signer re-auth, xác minh product/install/request/scope/account/MST và hạn theo capability được duyệt. Một lần dùng, tiêu thụ bền cùng commit auth; không mở nghiệp vụ, không đổi license, không xóa khóa vault, không reset tài khoản khác. Hết hạn license không mở quyền nghiệp vụ. Nếu thiếu capability ghi BLOCKED, không cấp phản hồi giả.
- Gia hạn cùng MST/product và binding theo policy, kiểm tra quyền admin hồ sơ/step-up theo Master V3.3. Install Admin không tự có quyền thay license công ty. Xác minh ứng viên trước ghi, bảo toàn license cũ và metadata DB trong journal, rollback lỗi/crash. Không hạ revision/hạn theo suy diễn metadata chưa ký; nếu policy cho phép thay hạn ngắn hơn cần xác nhận và audit rõ. Không tự coi sổ issuer là trạng thái máy khách.
- Không reset clock bằng migration/restore, xử lý mất mốc hoặc dữ liệu hỏng theo policy. Không cam kết chống được snapshot toàn bộ máy offline. Kiểm tra thời điểm tại trusted layer trước quyền nhạy cảm và trong phiên. Cấp phép, renewal và recovery dùng khóa thử trong CI; secret thật chỉ tồn tại trong môi trường quản trị đã phê duyệt.
- Bàn giao ma trận issuer ↔ từng app theo SHA, kết quả golden fixture, log/artifact và các capability BLOCKED. Không phát hành issuer/verifier chưa tương thích. Áp dụng Development Master V1.0 cho repo và CI.

| ID | Kiểm thử | Kết quả bắt buộc |
|---|---|---|
| LC-43 | HAKA4 kích hoạt thông thường đưa vào recovery | Từ chối; không cấp quyền reset |
| LC-44 | Recovery Install Admin dùng phản hồi admin công ty và ngược lại | Từ chối cả hai chiều |
| LC-45 | Hai yêu cầu recovery cùng lúc, phản hồi cũ, crash sau consume | Chỉ request đúng còn hiệu lực; không replay |
| LC-46 | Renewal thất bại ở từng pha ghi license/metadata | Giữ license cũ, DB và pending nhất quán |
| LC-47 | Issuer và verifier khác phiên bản | Golden V4 vẫn đạt; capability không hỗ trợ bị chặn |
| LC-48 | Thiếu/khôi phục clock trên máy đã kích hoạt | Fail closed theo policy; không giả vờ chống snapshot toàn máy tuyệt đối |

## 17. Tách kiểm thử cấp phép khỏi phê duyệt production — bổ sung 02/12/2026

Agent chủ động kiểm thử CapPhep/issuer/verifier bằng khóa thử và fixture hợp lệ; hoàn thiện các luồng cấp, gia hạn, phục hồi đã được phép, kiểm tra tương thích ngược và chống replay. Không yêu cầu khóa bí mật thật trong repo hoặc CI. QA ghim khóa thử phải tách biệt và không phân phối như production. Candidate production chỉ dùng trust/public key chính thức đã xác minh; thiếu giấy phép thật chỉ chặn nghiệm thu tương ứng. Không tự đổi wire, trust, Product ID hoặc kích hoạt HAKR1/HAKRA1 production nếu chưa được duyệt. Tiếp tục các việc độc lập trong khi chờ quyết định. HTML quản trị draft phải được sửa lỗi, kiểm thử và chuẩn bị bàn giao; giữ giới hạn phát hành hiện hành. Authenticode chỉ là gate nếu policy áp dụng yêu cầu; ghi rõ candidate chưa ký và SHA-256, không coi hash là chữ ký. Không hạ yêu cầu LC hoặc khai PASS thiếu bằng chứng.
