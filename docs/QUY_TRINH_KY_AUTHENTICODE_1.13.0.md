# Quy trình ký Authenticode — HAK_VC_NB 1.13.0 (chuẩn bị, chưa ký)

> **Cập nhật 08/12/2026 (điều chỉnh chỉ đạo O08):** ký Authenticode **không còn là điều kiện bắt buộc của phát hành NỘI BỘ**. Phát hành nội bộ EXE #6 chưa ký theo `docs/PHAT_HANH_NOI_BO_1.13.0.md`. Tài liệu này chỉ áp dụng nếu sau này phát hành rộng rãi hoặc chính sách ATTT yêu cầu ký; các tiêu chí Authenticode/SmartScreen là **NOT_RUN**, không được ghi PASS khi chưa thực hiện.

Trạng thái: **chưa ký**. Repo chưa có quy trình ký hay chứng chỉ (`app/package.json` đặt `signAndEditExecutable: false`; `release.yml` ghi `signed = $false`; `docs/PHAT_HANH_1.3.1.md` ghi "không ký (không có chứng chỉ)"). Agent **không có và không tự tạo** chứng chỉ hoặc khóa ký; việc ký thuộc người nắm chứng chỉ được phép của HAK, chỉ sau khi chủ sở hữu phê duyệt O08.

## Điều kiện để ký (cần chủ sở hữu cung cấp một lần)
1. Chứng chỉ ký mã (OV/EV) được phép dùng cho HAK và nơi lưu an toàn (HSM/Key Vault/token) — không đặt khóa riêng trong repo hay GitHub Secrets dạng tệp thô.
2. Máy/luồng ký do người nắm chứng chỉ vận hành, và máy chủ dấu thời gian RFC 3161.

## Trình tự
1. Đầu vào cố định: EXE chưa ký SHA-256 `356e3f16c71af7c04e47b96e5bb95680907a9582d639b6abb9518d89ad2c4ee0` (111610855 byte; Release run 47979781922, artifact 16132144394, mã sản phẩm `d0329b80a5c1794f6153de73ce0c9c970f13af33`, ứng viên #6) — cập nhật lại nếu ứng viên đổi.
2. Người nắm chứng chỉ ký **đúng tệp này** (không dựng lại, không đổi phiên bản), có dấu thời gian.
3. Kiểm: `pwsh app/tools/verify-authenticode.ps1 -Path <EXE đã ký> -UnsignedSha256 356e3f16c71af7c04e47b96e5bb95680907a9582d639b6abb9518d89ad2c4ee0` — phải trả Valid, có timestamp, SHA-256 sau ký khác trước ký.
4. Ghi SHA-256 **sau ký** vào hồ sơ O08, `BUILD_INFO`/ghi chú phát hành và tên tệp checksum. **SHA-256 chưa ký không được công bố là hash phát hành cuối.**
5. Chạy lại tối thiểu trên EXE đã ký: cài silent cô lập, khởi động, hiện màn kích hoạt, `BUILD_INFO` còn `hakr1Production=false` (ký chỉ thêm chữ ký, không đổi mã; mọi thay đổi khác là dừng).
6. Chỉ sau các bước trên mới tag và publish (O08).

## Ghi chú
- Script `app/tools/verify-authenticode.ps1` mới viết, chưa chạy trên tệp đã ký (chưa có tệp ký); lần chạy đầu tiên là phép kiểm thử của nó.
- Cảnh báo SmartScreen có thể vẫn xuất hiện với chứng chỉ OV mới; không phải lỗi sản phẩm.
