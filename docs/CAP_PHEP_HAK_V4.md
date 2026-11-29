# Cấp phép offline HAK v4 cho DGVC

Repo: `saoluucvhak-pixel/HAK_VC_NB` (app Electron/Windows, bộ cài NSIS `app/installer/dgvc.nsi`).

## Mã app và tên hiển thị

| Mã app (`product`) | Tên hiển thị |
|---|---|
| `com.hakgroup.dgvc` | `DGVC - Đơn giá vận chuyển dăm` |

Mã app cố định, không đổi qua các phiên bản (đổi mã = mọi giấy phép đã cấp mất hiệu lực). Tên hiển thị lấy từ `build.nsis.uninstallDisplayName` (`build.productName` của electron-builder là bản không dấu). 

## Thông tin công ty lấy từ giấy phép (CapPhep) — HAK CẦN CẬP NHẬT HTML DÙNG CHUNG

Tải trọng cấu hình của file `.haksetup` cho DGVC là thông tin công ty: `{ "TenCty", "MST", "DiaChi", "SDT" }` (`TenCty` và `MST` bắt buộc; MST 10 hoặc 13 chữ số). File cấu hình `{}` (HTML hiện hành chỉ gửi công ty cho Báo cáo ngày) **bị DGVC từ chối** với thông báo yêu cầu cấp lại. Đổi thông tin công ty = HAK cấp lại mã `HAKA4` + file `.haksetup` ở CapPhep.

**Việc HAK phải làm:** cập nhật HTML quản trị dùng chung theo bản vá `docs/hak-capphep/HAK-CapPhep.html` (diff: `docs/hak-capphep/HAK-CapPhep.dgvc.diff`, so với bản HAK đang dùng `HAK-CapPhep_28012026_…`). Thay đổi:
- thêm `com.hakgroup.dgvc` vào danh sách sản phẩm cần thông tin công ty (`companyProducts`), chỉ gửi `TenCty, DiaChi, MST, SDT` (ẩn các ô Google Sheets; kiểm MST 10/13 chữ số);
- Google Sheets (`PhieuCan`, `DNTT`) chỉ bắt buộc khi cấp cho `com.hakgroup.baocaongay`; lưu công ty không còn đòi Sheets;
- Báo cáo ngày giữ nguyên hành vi.
`tests/licensing.hak-admin.test.js` chạy cả bản hiện hành (xác nhận DGVC từ chối `{}`) lẫn bản vá (xác nhận DGVC nhận đúng thông tin công ty) trong Chromium.

## Đối chiếu công ty ↔ dữ liệu trên máy

- **Cài mới** (app chưa có dữ liệu): đơn vị của bản cài là đơn vị có mã số thuế trùng giấy phép; tên / địa chỉ / SĐT / MST trong app đúng như giấy phép. Không có đơn vị nào trùng MST → báo rõ, không cho khởi tạo.
- **Mỗi lần mở app**: MST giấy phép phải trùng MST của công ty trong dữ liệu (so theo chữ số; chi nhánh `…-001` khác công ty mẹ). Không trùng → app không mở, hiện màn kích hoạt kèm lý do (tên + MST hai bên); chỉ nhận file đúng công ty. Giấy phép đổi thông tin (cùng MST) → app cập nhật tên/địa chỉ/SĐT một lần (nhật ký `LICENSE_COMPANY_SYNC`); sửa tay trong app được giữ cho đến khi giấy phép đổi.
- **Setup có trang chọn**: *Cài mới* (công ty theo giấy phép; nếu máy đang có dữ liệu của công ty khác thì gỡ liên kết dữ liệu cũ bằng cách đổi tên `dgvc-config.json` → `.bak`, **không xóa dữ liệu**) hoặc *Cập nhật thay đổi* (giữ dữ liệu; giấy phép phải cùng MST với dữ liệu hiện có, nếu không Setup báo lý do và không cho tiếp tục). Mặc định: máy đã có bản cài → Cập nhật. Tham số `/MODE=new|update` cho cài dòng lệnh (cài im lặng `/S` vẫn bỏ qua kích hoạt).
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
2. HAK cấp `HAKA4` + `.haksetup` trên HTML quản trị như hiện nay (cùng mã app `com.hakgroup.dgvc`; dùng bản HTML đã cập nhật có nhập thông tin công ty).
3. Tiến trình main kiểm bằng đúng bộ xác minh hiện có (chữ ký HAK, đúng yêu cầu chờ, đúng app + máy, còn hạn) — **không ghi đè** giấy phép đang dùng — rồi cấp ticket một lần (10 phút). `auth.resetByLicense` kiểm ticket, đặt mật khẩu mới (≥ 8 ký tự, chữ + số), xóa khóa đăng nhập sai, hủy phiên cũ, ghi nhật ký `AUTH_RESET_BY_LICENSE`. Tài khoản và dữ liệu giữ nguyên.

ACCOUNT: khôi phục tài khoản chủ bản cài. Dữ liệu cũ (LEGACY): nhập tên tài khoản ADMIN cần khôi phục. Chế độ một người không có mật khẩu nên không dùng. File: `main/electron/recovery.js`, `AuthService.resetByLicense`, route `auth.resetByLicense`, `renderer/views/gate.js`; test `tests/auth.reset-by-license.test.js` và bước 9 của `tests/licensing.electron.js`.

## File

`app/main/licensing/{product,issuerKey,protocol,machineId,store,manager,company}.js`, `HAK-PublicKey.jwk` · `app/main/electron/{licenseGate,activation-preload,main}.js` · `app/renderer/activation/*` · `app/installer/dgvc.nsi` · `app/tools/{make-qa-license-policy,assert-no-qa-policy}.js` · `.github/workflows/release.yml` · `docs/hak-capphep/*` · `app/tests/licensing*.js`, `licensing.release.test.js`, `windows-installer.ps1`.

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
