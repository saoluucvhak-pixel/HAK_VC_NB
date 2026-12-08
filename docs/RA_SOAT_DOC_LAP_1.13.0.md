# Rà soát độc lập (agent) — DGVC 1.13.0, EXE #10

Không phải chữ ký KCS của người. Phạm vi: diff `d0329b8..HEAD` mã sản phẩm (12 file), EXE #10 (commit dựng `51d9be0`, SHA-256 `bcc1788c8f35acbe25af71252e6cacefdf7f9f17e2501c1d6d0143bdab83b8bf`). Kết luận: **ĐẠT CÓ ĐIỀU KIỆN**, không có phát hiện mức đỏ. 750 test: 745 pass, 0 fail, 5 skip.

| Phát hiện | Đánh giá của Agent chính | Xử lý |
|---|---|---|
| Kiểm trùng mã hợp đồng phân biệt hoa/thường (`hd-a` vs `HD-A`) | Hành vi có sẵn từ 1.12.0, không do bản này đưa vào; id luôn viết hoa nên không ghi đè | Ghi nhận, không đổi mã sản phẩm; để chủ sản phẩm quyết định có cần chuẩn hóa |
| Giới hạn kỹ thuật 10.000 ký tự áp cả trường không đổi | Trước đây giới hạn là 2.000 nên dữ liệu cũ không thể dài hơn 10.000 → không chặn oan | Đóng; test `business.legacy-and-thresholds` kiểm 2.500 và 20.000 ký tự |
| STALE_CONTEXT bị nuốt cả khi lệnh ghi đã thành công | Rủi ro giao diện (không thấy toast), không phải rủi ro dữ liệu; có AUDIT_LOG | Ghi nhận rủi ro còn mở |
| Excel căn cứ giá không còn chú dẫn ô nhập | Theo chỉ đạo: hướng dẫn nhập phải ở mẫu nhập riêng, không nằm trên bản ký | Mở: tạo mẫu nhập riêng nếu đối tác cần |
| Ngưỡng cảnh báo 100.000 là giá trị tạm | Đúng | Chủ sản phẩm xác nhận hoặc đổi; không chặn |
| Mô tả E_QTY_INVALID/E_PRICE_NEGATIVE trong spec lệch nhẹ với code | Chỉ lệch mô tả | Ghi nhận |
| Thiếu test mã cũ / trùng hoa-thường / trường dài | Test mã cũ và trường dài **đã có** (`business.legacy-and-thresholds`, 5 ca; báo cáo viết trước khi test vào nhánh); trùng hoa-thường chưa có | Ghi nhận |
