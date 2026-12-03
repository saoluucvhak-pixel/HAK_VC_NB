# Tiến độ DGVC hướng tới 1.13.0

Checkpoint kỹ thuật cho issue [#86](https://github.com/saoluucvhak-pixel/HAK_VC_NB/issues/86). Bản hiện hành là 1.12.0. Baseline `8e5339ed0a2e30d87811e92b44e6aa4b5f61a928` đã qua [CI trên GitHub](https://github.com/saoluucvhak-pixel/HAK_VC_NB/actions/runs/46373870165).

| Nhóm | Trạng thái | Checkpoint và phần cần hoàn thiện |
|---|---|---|
| NB-P01 | PARTIAL | Registry theo phiên bản, ghi nguyên tử, kiểm MST/lược đồ ở ATTACH trước khi mở ghi. Còn databaseId bền vững, đường dẫn chuẩn hóa, định danh khi startup và phục hồi journal. |
| NB-P02 | PARTIAL | IPC giới hạn khung chính của đúng cửa sổ. Còn principal theo hồ sơ/context generation, kiểm quyền theo ma trận quản trị và kiểm lại sau toàn bộ ranh giới bất đồng bộ. |
| NB-P03 | PARTIAL | Recovery hiện hữu và HAK v4 đi qua smoke Electron. Đã bổ sung chống commit đồng thời cho ticket recovery hiện hữu. Cảnh báo 30/15/7/3/1 ngày theo MST đã có ca kiểm đồng hồ giả lập. O04 cần tích hợp QA, và production cần quy trình issuer/chấp thuận riêng. |
| NB-P04 | PARTIAL | Đã chạy thử nâng cấp tự động JSON→SQLite trong Electron. Backup ZIP ghi Manifest V2 và restore kiểm product, schema, MST, databaseId, SHA-256/dung lượng; xác nhận riêng cho kho khác. Journal đã khôi phục được kho và sidecar sau khi tiến trình dừng giữa lúc thay kho trên cả JSON và SQLite. Còn kiểm đủ các pha, Windows và sự cố ghi đĩa. |
| NB-P05 | PARTIAL | Theo dõi và đợi lời gọi Router, backup tự động, một số IPC native khi đóng, đổi công ty, cập nhật. Đã chạy Electron ĐH→HAKQN→HAK→ĐH kiểm kho, tài khoản và token. Còn Lưu/Bỏ/Hủy draft, tác vụ nền và đủ ma trận vai trò. |
| NB-P06 | PARTIAL | Chạy bộ đối chiếu nghiệp vụ có sẵn cho JSON và SQLite. Còn đối chiếu đầy đủ từng điều kiện trong phụ lục. |
| NB-P07 | PARTIAL | Chạy lại các fixture đối chiếu Excel, báo cáo thuê và hóa đơn MISA. Còn kiểm toàn bộ pipeline trước/sau nâng cấp. |
| NB-P08 | NOT_RUN | Chưa nghiệm thu toàn bộ UI, in ấn và đối chiếu màn hình/Excel/PDF theo SHA candidate. |
| NB-P09 | PARTIAL | Workflow thêm nâng cấp từ bộ cài production 1.12.0, kiểm ASAR sau cài và gỡ bảo toàn tệp thử. Đã sửa lỗi chuỗi MUI khai báo trùng khi bật NSIS /WX. Kiểm dữ liệu đã cấp phép production còn phụ thuộc issuer. |
| NB-P09B | PARTIAL | Đợi luồng đóng dữ liệu trước chuyển sang installer. Còn E2E cập nhật Windows với dữ liệu và giấy phép. |
| NB-P10 | PARTIAL | Focused tests, smoke Electron thật và CI PR. Xem trạng thái theo SHA của PR. |

Hồ sơ liên kết [manifest](HAK_IMPLEMENTATION_MANIFEST.json), [conformance report](HAK_CONFORMANCE_REPORT.md) và [ma trận 210 tiêu chí](HAK_ACCEPTANCE_MATRIX.md).
