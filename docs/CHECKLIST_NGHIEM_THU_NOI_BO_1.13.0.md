# Checklist nghiệm thu nội bộ — DGVC 1.13.0 (Pre-release, chưa ký số)

> **[LỊCH SỬ — ĐÃ THAY BỞI `HAK_ACCEPTANCE.md` VÀ `docs/PHAT_HANH_1.13.1.md`]** Tài liệu này thuộc các đợt V3.3 / ứng viên EXE #6, #10 và chỉ giữ để tham chiếu. Không dùng SHA-256 hoặc kết luận trong đây để triển khai; số hiệu hiện hành nằm ở `HAK_ACCEPTANCE.md`, `CHANGELOG.md` và Release của GitHub.

Chỉ triển khai trên máy do chủ sở hữu/quản trị chỉ định. Không đưa giấy phép, khóa, mã HAK4/HAKA4 hoặc dữ liệu doanh nghiệp thật lên GitHub hay vào báo cáo.

| # | Bước | Cách kiểm | Kết quả (PASS/FAIL/NOT_RUN) | Ghi chú/bằng chứng |
|---|---|---|---|---|
| 1 | Ghi nhận phiên bản đang dùng | Trợ giúp → Giới thiệu: phải là 1.12.0 | | |
| 2 | Sao lưu trước nâng cấp | Hệ thống → Sao lưu; lưu tệp ra ổ khác | | |
| 3 | Đối chiếu SHA-256 bộ cài | `(Get-FileHash .\DGVC-Setup-1.13.0.exe -Algorithm SHA256).Hash.ToLower()` = `356e3f16c71af7c04e47b96e5bb95680907a9582d639b6abb9518d89ad2c4ee0` | | Khác → dừng |
| 4 | Cài đè 1.13.0 | Chạy bộ cài; dữ liệu giữ nguyên | | |
| 5 | Đăng nhập | Tài khoản hiện có | | |
| 6 | Dữ liệu theo từng đơn vị | Mỗi công ty chỉ thấy dữ liệu của mình | | |
| 7 | Nghiệp vụ chính | Nhập chuyến/đơn giá; so tay công thức (khối lượng × đơn giá, làm tròn) với phiếu cũ | | |
| 8 | Xuất Excel / in-xuất PDF | Số liệu khớp màn hình; phân trang; mẫu ký không có ghi chú kỹ thuật/phiên bản | | |
| 9 | Sao lưu / khôi phục | Sao lưu → khôi phục ra bản thử; số bản ghi khớp | | |
| 10 | Giấy phép | Cổng kích hoạt HAK v4 hoạt động; hết hạn/sai đồng hồ báo đúng mã lỗi | | |
| 11 | Ghi lỗi | Mỗi lỗi: bước, ảnh chụp (đã che dữ liệu), phiên bản | | |
| 12 | Rollback về 1.12.0 | Cài `DGVC-Setup-1.12.0.exe` (SHA-256 `918c6cb01c04b4cfaa969efaf3b31fa5725374d4186ef4ec5e9a1b6f6ff708e6`); khôi phục sao lưu nếu cần | | |

Tiêu chí NOT_RUN giữ nguyên cho tới khi có bằng chứng: Authenticode/SmartScreen, 21 mục License Center, TC-66/LC-16/RC-59. Không tắt Defender/SmartScreen/UAC để cài.
