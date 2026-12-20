# Cấp phép offline HAK v4 cho DGVC

Repo: `saoluucvhak-pixel/HAK_VC_NB` (app Electron/Windows, bộ cài NSIS `app/installer/dgvc.nsi`).

## Mã app và tên hiển thị

| Mã app (`product`) | Tên hiển thị |
|---|---|
| `com.hakgroup.dgvc` | `DGVC - Đơn giá vận chuyển dăm` |

Mã app cố định, không đổi qua các phiên bản (đổi mã = mọi giấy phép đã cấp mất hiệu lực). Tên hiển thị lấy từ `build.nsis.uninstallDisplayName` (`build.productName` của electron-builder là bản không dấu). 

## Thông tin công ty lấy từ giấy phép (CapPhep)

Tải trọng cấu hình của file `.haksetup` cho DGVC là thông tin công ty do HTML quản trị CapPhep nhập: `TenCty`, `MST`, `DiaChi`, `SDT`, `NhaMay` (`TenCty` và `MST` bắt buộc với DGVC; MST 10 số, 10 số-3 số hoặc 13 số). File cấu hình `{}` hoặc thiếu MST bị DGVC từ chối kèm thông báo yêu cầu cấp lại.

**HTML quản trị đang dùng** là bản gốc `desktop-app/licensing/HAK-CapPhep-MoiApp.html` trong HAK_BAOCAONGAY (bản sao ghim nguyên vẹn ở `app/tests/fixtures/hak-admin/HAK-CapPhep.html`, nguồn và SHA-256 trong `capphep-nguon.json` cạnh đó, `tests/capphep-nguon.test.js` kiểm). Công cụ gửi thông tin công ty cho các app trong danh mục được cấp phép (có `com.hakgroup.dgvc`), bắt buộc tên, địa chỉ, MST (đúng định dạng), điện thoại; nhà máy tùy chọn — **không cần sửa gì thêm**. `tests/licensing.hak-admin.test.js` chạy chính HTML này trong Chromium (khóa thử) rồi để DGVC xác minh.

### Trường nào lấy từ giấy phép, trường nào sửa tay

| CapPhep | Hồ sơ công ty trong app (DON_VI) | Cách xử lý |
|---|---|---|
| Tên công ty | Tên công ty (`unit_name`) và **Tên ghi trên chứng từ** (`doc_display_name`, luôn bằng tên công ty) | **Theo giấy phép** — khóa sửa tay |
| Mã số thuế | MST (`tax_code`) và **Loại** (`unit_type`: 10 số = Công ty, 13 số `…-001` = Chi nhánh) | **Theo giấy phép** — khóa sửa tay |
| Địa chỉ | Địa chỉ (`address`) | **Theo giấy phép** — khóa sửa tay |
| Số điện thoại | Điện thoại (`phone`) | **Theo giấy phép** — khóa sửa tay |
| Nhà máy | Nhà máy (`factory_name`) | **Theo giấy phép** — khóa sửa tay |
| (không có) | Tên ngắn, email, người đại diện, ngân hàng, số tài khoản, thứ tự ký, kế toán, tên khác trong file cân… | Sửa tay, lưu tay như thường |

- Mỗi lần mở app, các trường trên **luôn được đưa về giá trị trong giấy phép** (nhật ký `LICENSE_COMPANY_SYNC`), kể cả khi bị ghi đè bằng gói dữ liệu hay sửa trực tiếp.
- Giao diện (Công ty & đối tác → Công ty vận chuyển): trường pháp lý có dấu `*` ở thẻ thông tin và **ẩn** khỏi form sửa; sửa qua API trả lỗi `LICENSE_FIELD_LOCKED`. Có hai nút:
  - **Sửa thông tin pháp lý** = đề nghị cập nhật từ giấy phép: hiện mã yêu cầu `HAK4.` để gửi HAK → nhập `HAKA4` → nạp file `.haksetup` mới (phải cùng mã số thuế với dữ liệu) → app lấy thông tin pháp lý mới. Cũng dùng để gia hạn giấy phép trước khi hết hạn.
  - **Sửa thông tin khác** = sửa tay, lưu tay như thường (tên ngắn, tên ghi trên chứng từ, email, người đại diện, ngân hàng…).
- Muốn đổi các trường này: HAK sửa ở CapPhep, **cấp lại mã `HAKA4` + file `.haksetup`**, người dùng nạp lại giấy phép.
- Đơn vị đối tác (không phải công ty của bản cài) sửa tự do.

## Đối chiếu công ty ↔ dữ liệu trên máy

- **Cài mới** (app chưa có dữ liệu): đơn vị của bản cài là đơn vị có mã số thuế trùng giấy phép; tên / địa chỉ / SĐT / MST trong app đúng như giấy phép. Không có đơn vị nào trùng MST → báo rõ, không cho khởi tạo.
- **Mỗi lần mở app**: MST giấy phép phải trùng MST của công ty trong dữ liệu (so theo chữ số; chi nhánh `…-001` khác công ty mẹ). Không trùng → app không mở, hiện màn kích hoạt kèm lý do (tên + MST hai bên); chỉ nhận file đúng công ty. Giấy phép đổi thông tin (cùng MST) → app lấy theo giấy phép (nhật ký `LICENSE_COMPANY_SYNC`).
- **Setup có trang chọn**: *Cài mới* (công ty theo giấy phép; nếu máy đang có dữ liệu của công ty khác thì gỡ liên kết dữ liệu cũ bằng cách đổi tên `dgvc-config.json` → `.bak`, **không xóa dữ liệu**) hoặc *Cập nhật thay đổi* (giữ dữ liệu; giấy phép phải cùng MST với dữ liệu hiện có, nếu không Setup báo lý do và không cho tiếp tục). Mặc định: máy đã có bản cài → Cập nhật. Tham số `/MODE=new|update` cho cài dòng lệnh (cài im lặng `/S` vẫn bỏ qua kích hoạt).
- **Cài mới cho công ty khác** (máy đang có dữ liệu của công ty B, giấy phép của công ty A): Setup **hỏi xác nhận** trước khi lưu giấy phép — "Dữ liệu hiện tại thuộc B (MST …); cài mới cho A (MST …) sẽ tách dữ liệu cũ (không xóa, vẫn ở thư mục …). Tiếp tục?". Chọn Hủy → chưa lưu gì, giữ nguyên dữ liệu và giấy phép đang dùng (có thể nạp file khác).
- **Báo người dùng khi thông tin công ty đổi theo giấy phép**: sau khi mở cửa sổ, hộp thoại "Thông tin công ty đã cập nhật theo giấy phép" liệt kê từng thay đổi (trước → sau, vd `Địa chỉ: A → B`). Trường hợp dữ liệu **chưa có mã số thuế** thì nêu rõ app đã ghi MST theo giấy phép. Chỉ báo khi có thay đổi (lần mở sau không báo lại). "Sửa thông tin pháp lý" cũng hiện các thay đổi trong thông báo kết quả.
- **Khôi phục mật khẩu quản trị**: ngoài kiểm HAKA4 + `.haksetup`, MST trong file phải trùng công ty của dữ liệu; khác → từ chối kèm lý do (yêu cầu chờ được giữ để nạp lại file đúng).

## Hoạt động

1. **Mỗi lần chạy** `DGVC.exe` → `main/electron/main.js` gọi cổng `licenseGate.ensure()` **trước** khi mở dữ liệu, đăng ký API và tạo cửa sổ làm việc. Kiểm lại chữ ký Ed25519, mã app, mã máy hiện tại, hạn dùng. Lệnh API cũng kiểm lại (tối đa 30 giây một lần, và chặn ngay khi qua hạn).
2. Chưa kích hoạt / hết hạn / đổi máy / file hỏng → màn kích hoạt (`renderer/activation/`): mã yêu cầu `HAK4.…` + nút Sao chép + mã máy. Mỗi phiên tạo nonce 16 byte (`crypto.randomBytes`) và cặp X25519 mới; khóa riêng ở lại tiến trình main.
3. Cần **cả** mã `HAKA4.…` (kiểm trước) **và** file `.haksetup`. Giải mã: X25519 → HKDF-SHA256 (salt = mã `HAK4.` đầy đủ, info `hak-company-v4`) → AES-256-GCM (AAD = mã `HAK4.`). Cấu hình giải mã phải là thông tin công ty (xem trên).
4. Lưu tại `%LOCALAPPDATA%\HAK\DGVC\license.haklic`, mã hóa bằng DPAPI (`safeStorage`, theo tài khoản Windows), ghi nguyên tử.
5. **Setup**: sau khi chép file, bộ cài chạy `DGVC.exe --enroll-install` (luôn tạo yêu cầu mới, kể cả cài đè). Không kích hoạt: cài mới → gỡ phần vừa chép và hủy; cài đè → giữ bản đang chạy (vẫn bị chặn ở lần mở). Cài im lặng `/S` bỏ qua bước này (kích hoạt ở lần mở đầu).
6. Khóa công khai: `app/main/licensing/HAK-PublicKey.jwk` (bản sao đúng của `HAK_AI_AGENT_CONTROL_CENTER/config/licensing/HAK-PublicKey.jwk`), nạp lúc chạy và **dừng nếu SHA-256 của 32 byte `x` ≠ `d30874bf…07b34a`**.
7. Mã máy = `SHA-256("hak-device-v1\n" + MachineGuid + "\n" + seri bo mạch/UUID/ổ đĩa 0)[0..16)` — cùng công thức Báo cáo ngày (`main/licensing/machineId.js`).

## Quên mật khẩu quản trị → phục hồi bằng giấy phép

Màn đăng nhập (chế độ tài khoản) có nút **Quên mật khẩu quản trị**:

1. Bấm → tạo yêu cầu `HAK4.` MỚI (thay yêu cầu chờ cũ), hiện mã + nút Sao chép + mã máy.
2. HAK cấp `HAKA4` + `.haksetup` trên HTML quản trị như hiện nay (cùng mã app `com.hakgroup.dgvc`; không cần sửa HTML).
3. Tiến trình main kiểm bằng đúng bộ xác minh hiện có (chữ ký HAK, đúng yêu cầu chờ, đúng app + máy, còn hạn) — **không ghi đè** giấy phép đang dùng — rồi cấp ticket một lần (10 phút). `auth.resetByLicense` kiểm ticket, đặt mật khẩu mới (≥ 8 ký tự, chữ + số), xóa khóa đăng nhập sai, hủy phiên cũ, ghi nhật ký `AUTH_RESET_BY_LICENSE`. Tài khoản và dữ liệu giữ nguyên.

ACCOUNT: khôi phục tài khoản chủ bản cài. Dữ liệu cũ (LEGACY): nhập tên tài khoản ADMIN cần khôi phục. Chế độ một người không có mật khẩu nên không dùng. File: `main/electron/recovery.js`, `AuthService.resetByLicense`, route `auth.resetByLicense`, `renderer/views/gate.js`; test `tests/auth.reset-by-license.test.js` và bước 9 của `tests/licensing.electron.js`.

## File

`app/main/licensing/{product,issuerKey,protocol,machineId,store,manager,company}.js`, `HAK-PublicKey.jwk` · `app/main/electron/{licenseGate,activation-preload,main}.js` · `app/renderer/activation/*` · `app/installer/dgvc.nsi` · `app/tools/{make-qa-license-policy,assert-no-qa-policy}.js` · `.github/workflows/release.yml` · `app/tests/licensing*.js`, `licensing.release.test.js`, `windows-installer.ps1`.

## Kiểm thử

```bash
cd app && npm ci
node --test tests/licensing.protocol.test.js tests/licensing.release.test.js   # giao thức + ràng buộc đóng gói
xvfb-run -a node tests/licensing.electron.js                                  # Electron thật, giao diện kích hoạt thật
xvfb-run -a npm test && npm run test:electron
```

Test dùng khóa thử, **không** dùng khóa HAK. Bản phát hành bỏ qua mọi biến môi trường thử; chỉ bản nghiệm thu Windows có `main/licensing/qa-policy.json` (CI sinh, `.gitignore`, bị xóa và kiểm bằng `assert-no-qa-policy.js` trước khi dựng bản phát hành).

## Còn cần HAK xác nhận trên máy thật

- Cùng HTML quản trị thật + khóa riêng HAK: cấp cho DGVC, nạp trong Setup và trong app, mở lại sau khởi động.
- Mã máy trên Windows thật (PowerShell/CIM) và DPAPI; chạy workflow *Release (Windows)* trên commit đã có CI xanh để nghiệm thu bộ cài.

## Nhiều công ty trên một máy (từ 1.12.0)

- **Sổ công ty** (`companies` trong `dgvc-config.json`): mỗi mã số thuế một thư mục dữ liệu; ghi tự động khi cấp phép / tạo / mở dữ liệu. Bản cài cũ tự dựng sổ từ `licenseBinding`.
- **Giấy phép theo công ty**: mỗi lần kích hoạt, giấy phép còn hiệu lực được lưu thêm (DPAPI) trong `%LOCALAPPDATA%\HAK\DGVC\licenses\<MST>\`. Đổi công ty khi giấy phép đó còn hạn thì không phải xin cấp lại.
- **Mở app**: máy có từ 2 công ty → màn "Chọn công ty làm việc" (tên, MST, thư mục dữ liệu, tình trạng giấy phép). Menu **Tệp → Đổi công ty…** mở lại màn này.
- **Nạp giấy phép của công ty khác dữ liệu đang mở**: hỏi "Mở dữ liệu có sẵn của công ty này" (nếu máy đã có) / "Tạo dữ liệu mới cho công ty này" / "Hủy". Tạo mới → màn khởi tạo cố định công ty theo giấy phép, chọn thư mục lưu; thư mục gợi ý tránh đè dữ liệu công ty khác (`DGVC_DATA_<MST>`). Dữ liệu cũ không bị xóa.
- **Bộ cài**: trang chọn thư mục cài đặt (kiểm tra ghi được trước khi chép file).

### Chuyển máy và tự cập nhật

- **Tệp → Xuất / Nhập danh sách công ty…**: file JSON chỉ có tên, MST, đơn vị, thư mục dữ liệu (không có giấy phép — giấy phép gắn với máy, máy mới phải xin cấp lại). Sau khi nhập, vào **Đổi công ty…** bấm **Tìm lại thư mục…** cho công ty chưa thấy dữ liệu; thư mục phải đúng đơn vị đã ghi. Sao lưu cả thư mục dữ liệu của từng công ty.
- **Trợ giúp → Kiểm tra bản cập nhật…** (và tự kiểm tối đa 1 lần/24 giờ, im lặng khi lỗi): hỏi GitHub Releases, tải `DGVC-Setup-<ver>.exe`, so SHA-256 với file `.sha256` cùng bản phát hành, rồi đóng app và cài im lặng (`/S /MODE=update /RELAUNCH`, giữ dữ liệu + giấy phép, mở lại app). Bộ cài chưa ký số nên SHA-256 chỉ chống tải hỏng/sai file. Đặt `DGVC_NO_UPDATE_CHECK=1` để tắt kiểm tự động.
