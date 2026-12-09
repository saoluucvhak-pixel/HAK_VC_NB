# Rà soát độc lập (agent) — DGVC 1.13.0, EXE #10

Không phải chữ ký KCS của người. Phạm vi: diff `d0329b8..HEAD` mã sản phẩm (12 file), EXE #10 (commit dựng `51d9be0`, SHA-256 `bcc1788c8f35acbe25af71252e6cacefdf7f9f17e2501c1d6d0143bdab83b8bf`). Kết luận: **ĐẠT CÓ ĐIỀU KIỆN**, không có phát hiện mức đỏ. 750 test: 745 pass, 0 fail, 5 skip.

| Phát hiện | Đánh giá của Agent chính | Xử lý |
|---|---|---|
| Kiểm trùng mã hợp đồng phân biệt hoa/thường (`hd-a` vs `HD-A`) | Hành vi có sẵn từ 1.12.0, không do bản này đưa vào; id luôn viết hoa nên không ghi đè | **Đã đóng ở 1.13.1**: kiểm trùng không phân biệt hoa/thường khi tạo mới hoặc đổi mã; bản ghi cũ giữ nguyên mã không bị chặn khi sửa trường khác (test `contract.edit`) |
| Giới hạn kỹ thuật 10.000 ký tự áp cả trường không đổi | Trước đây giới hạn là 2.000 nên dữ liệu cũ không thể dài hơn 10.000 → không chặn oan | Đóng; test `business.legacy-and-thresholds` kiểm 2.500 và 20.000 ký tự |
| STALE_CONTEXT bị nuốt cả khi lệnh ghi đã thành công | Rủi ro giao diện (không thấy toast), không phải rủi ro dữ liệu; có AUDIT_LOG | **Đã đóng ở 1.13.1**: lệnh ghi qua `D.api` không còn bị nuốt khi STALE_CONTEXT; có thông báo và làm mới (test `ui.write-actions`, `ui.stale-context.e2e`) |
| Excel căn cứ giá không còn chú dẫn ô nhập | Theo chỉ đạo: hướng dẫn nhập phải ở mẫu nhập riêng, không nằm trên bản ký | Mở: tạo mẫu nhập riêng nếu đối tác cần |
| Ngưỡng cảnh báo 100.000 là giá trị tạm | Đúng | **Đã chuyển vào CONFIG ở 1.13.1** (`IMPORT_REVIEW_KG_ABOVE`, `IMPORT_REVIEW_FUEL_QTY_ABOVE`, `IMPORT_REVIEW_FUEL_PRICE_ABOVE`, mặc định 100000; khóa thiếu trong dữ liệu cũ hiện như hàng ảo ở `config.list` và được tạo khi `config.save`); giá trị vẫn cần chủ sản phẩm xác nhận, không chặn |
| Mô tả E_QTY_INVALID/E_PRICE_NEGATIVE trong spec lệch nhẹ với code | Chỉ lệch mô tả | **Đã đóng ở 1.13.1**: mô tả trong `shared/errors` → `api_spec` đồng bộ với code (test `spec.issues-sync`) |
| Thiếu test mã cũ / trùng hoa-thường / trường dài | Test mã cũ và trường dài **đã có** (`business.legacy-and-thresholds`, 5 ca; báo cáo viết trước khi test vào nhánh); trùng hoa-thường **đã bổ sung ở 1.13.1** | Đã đóng |

## Bổ sung 1.13.1 (ổn định hóa)

- `innerHTML` nội suy chuỗi lỗi ở `reconcile.js`/`work.js` (và `reports.js` srcdoc) đã thay bằng dựng DOM/escape; test quét `renderer.no-unsafe-html`.
- Băm mật khẩu `setup.init` chuyển scrypt bất đồng bộ + nhật ký thời gian từng bước (test `auth.async-hash`).
- Tách mô-đun không đổi hành vi: `AppContext.js`, `views/system.js`, `CatalogService.js`.
