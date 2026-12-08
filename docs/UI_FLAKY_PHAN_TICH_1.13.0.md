# Phân tích test UI chập chờn — DGVC 1.13.0

## Triệu chứng
- `ui.contract-prices.e2e`: pageerror `Ngữ cảnh hiển thị đã thay đổi.` (STALE_CONTEXT, `app/renderer/app.js` `D.api`).
- `ui.price-basis.e2e`: `Cannot read properties of undefined (reading 'calc_basis')`.
- `ui.reconcile.e2e` (báo thêm từ CI run 48047940277): cùng triệu chứng STALE_CONTEXT ở `assert.deepEqual(errors, [])`.
- Mỗi test đỏ 1 lần rồi xanh khi chạy lại.

## Nguyên nhân gốc (đã tái hiện xác định, không phải đoán)
### 1. STALE_CONTEXT thành pageerror (contract-prices, reconcile)
- `D.api` ném `STALE_CONTEXT` khi `D.navEpoch` đổi (người dùng chuyển màn / đổi bản cài) giữa lúc lệnh đang chạy. Đây là hành vi hợp lệ: kết quả màn cũ không còn dùng.
- Không đâu bắt lỗi này. Các lệnh chạy nền không `await` (ví dụ `catalog.js`: `setTimeout(refreshPrice)` sau khi thêm đơn giá hợp đồng; làm mới sau toast) bị reject không bắt khi test (hoặc người dùng) chuyển màn ngay sau toast. Handler `unhandledrejection` trong app.js chỉ bỏ qua việc báo toast, không `preventDefault`, nên Chromium vẫn phát pageerror và Playwright ghi nhận.
- Chập chờn vì phụ thuộc thời điểm: lệnh làm mới còn dang dở đúng lúc test bấm chuyển màn (hay gặp khi máy tải).
- Bằng chứng CI (Ubuntu, tải bằng bộ test đầy đủ, run 48049488709): `ui.contract-prices` đỏ 1 lần, `pageerror: ["Ngữ cảnh hiển thị đã thay đổi."]`, toast "Đã lưu hợp đồng" đã hiện, không còn IPC chờ.
- Tái hiện xác định: `tests/ui.stale-context.e2e.test.js` làm chậm IPC (`page.route`) rồi chuyển màn ngay sau khi thêm đơn giá → bản cũ ĐỎ đúng thông báo trên, bản sửa XANH.

### 2. `calc_basis` undefined (price-basis)
- Không phải lỗi sản phẩm. `toast(/Đã thêm dòng giá/)` khớp NHẦM thông báo của lần lưu trước: toast sống 4 giây và `D.toast` không hiện lặp cùng nội dung, nên khi lần lưu 2 chưa xong mà toast cũ còn đó, test đọc kho (`ctx.store.all('PRICE_HISTORY').find(...)`) → `undefined.calc_basis`.
- Tái hiện xác định: làm chậm `pricecodes.addLine` 400 ms bằng `page.route` → test cũ đỏ đúng `reading 'calc_basis'`, test đã sửa xanh.
- Ghi nhận thêm: 1/120 lượt Windows (run 48045476720, json, không tải) đỏ ở một lỗi KHÁC: `completeAccountSetup` bấm "Tạo tài khoản và khởi tạo" bị treo 30s (trang đứng, `setup.init` chỉ phát đi sau ~47s). Là nghẽn môi trường runner Windows, chưa xác định nguyên nhân, không liên quan hai lỗi trên.

## Sửa
- `app/renderer/app.js`: handler `unhandledrejection` gọi `preventDefault()` khi `reason.stale` (xử lý chung mọi màn, gồm reconcile). Đã kiểm: bản `catalog.js` cũ + handler này → test hồi quy xanh.
- `app/renderer/views/catalog.js`: `refreshPrice` nuốt riêng STALE (lỗi khác vẫn ném); `setTimeout` có `.catch` ghi console.
- `app/tests/ui.price-basis.e2e.test.js`: helper `saveThenToast` gỡ toast cũ TRƯỚC khi bấm Lưu (đúng gốc, không thêm sleep/retry).
- `app/tests/ui-diag.js` (mới): khi test đỏ in route, công ty, người dùng, `navEpoch`, toast/modal, pageerror (kèm stack), console lỗi, IPC đang chờ, 20 sự kiện cuối. Gắn vào contract-prices, price-basis, stale-context, reconcile.
- Test hồi quy mới: `app/tests/ui.stale-context.e2e.test.js`.
- **Sửa `app/renderer/**` → phải dựng lại EXE.**

## Workflow
`.github/workflows/qa-flaky-ui.yml`: ma trận {windows, ubuntu} × {json, sqlite} × {không tải, tải = chạy nền lặp cả bộ test}, 15 lượt/test, không dừng ở lỗi đầu, upload log. Kích hoạt: push `.github/qa/flaky.trigger` hoặc workflow_dispatch.

## Số liệu
| Lần | Run | Phạm vi | Kết quả |
|---|---|---|---|
| Trước sửa | 48045476720 | Windows, 2 test, 4 cấu hình (json/sqlite × không tải/tải CPU), 15 lượt | 1/120 đỏ (price-basis, treo setup — lỗi khác) |
| Trước sửa | 48049488709 | Ubuntu + Windows, 8 cấu hình, 15 lượt × 2 test | 1/240 đỏ: Ubuntu json+tải, contract-prices, STALE_CONTEXT |
| Sau sửa | 48051450134 | 8 cấu hình, 15 lượt × 4 test (thêm stale-context, reconcile) | 0/480 đỏ |

Run 48051158329 (bước trung gian) đã hủy.

## Kết luận trung thực
- Tần suất tự nhiên thấp (~1/240), nên 0/480 sau sửa tự nó chưa chứng minh. Bằng chứng chính là hai tái hiện xác định (đỏ trước, xanh sau), khớp triệu chứng CI.
- STALE_CONTEXT ở contract-prices và reconcile: cùng một nguyên nhân gốc, đã sửa chung ở renderer. Chưa tái hiện riêng reconcile cục bộ (đường chạy nền cụ thể của màn đó chưa xác định); sửa chung bao trùm mọi lệnh nền bị STALE.
- Treo `setup.init` trên Windows: **còn chập chờn / chưa rõ**.
