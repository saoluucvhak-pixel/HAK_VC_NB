# Windows — kiểm tay tối thiểu V1.0
Agent chạy CI, UI automation, chuẩn bị installer chính xác, fixture, snapshot, hướng dẫn từng bước và bảng kết quả trước khi đề nghị người kiểm Windows. Không giao việc viết test cho chủ sở hữu. Kiểm GUI thật/OS auth trên tài khoản thử được phép; không yêu cầu cung cấp mật khẩu cho Agent. Không nhập thông tin nhạy cảm trong ảnh/log.

| ID | Thao tác | Expected |
|---|---|---|
| W01 | Đối chiếu hash installer và BUILD_INFO, OS, source/candidate SHA | Khớp artifact đã kiểm |
| W02 | Cài mới, mở offline, kích hoạt bằng license được phép | Không bypass, đúng profile |
| W03 | Upgrade production theo protocol riêng | Dữ liệu, account, license, cấu hình, báo cáo không đổi ngoài migration duyệt |
| W04 | Launcher A→B→C→A; kiểm tên/MST, PID nếu relaunch, kết quả | Đúng hồ sơ, không lẫn |
| W05 | Thử Lưu/Bỏ/Hủy khi có form và job đang chạy | Không mất dữ liệu/ghi chéo; timeout giữ phiên |
| W06 | Đăng nhập từng role, thử thao tác bị cấm, logout/đổi công ty | Đúng quyền baseline, không session cũ |
| W07 | Install Admin/step-up theo kiến trúc | Không cấp quyền nghiệp vụ ngầm |
| W08 | CredUI Windows nếu app dùng Windows Auth: đúng tài khoản được phép, sai/trống/hủy/tài khoản khác theo policy | Chỉ xác thực hợp lệ được cấp quyền hẹp; hủy/sai không mutation; không reset OS password |
| W09 | Backup/restore đúng hồ sơ, thử sai binding, lỗi ổ, rollback | Không đổi auth/license/clock hoặc owner; dữ liệu cũ giữ nguyên |
| W10 | Xuất báo cáo, kiểm số liệu/mẫu in, đường dẫn Unicode | Khớp golden |
| W11 | Uninstall/reinstall/repair theo policy, kiểm portable nếu hỗ trợ | Giữ dữ liệu và license đúng policy |
| W12 | Kiểm hết hạn/gia hạn theo policy và lỗi clock trong fixture cô lập | Không bypass hoặc tự thay giờ máy production |

Mỗi dòng ghi PASS/FAIL/BLOCKED/NOT_RUN/N/A, SHA, OS, installer hash, thời điểm, người kiểm, ảnh/log đã lọc, expected/actual. N/A cần căn cứ kiến trúc. BAOCAONGAY dùng E2E_3_CONG_TY.md và CredUI; Lương dùng Issue #115, không bỏ checklist gốc. Agent lập danh sách chính xác những thao tác CI chưa chứng minh. KCS xác minh độc lập; chủ sở hữu chỉ thực hiện phần tương tác cần quyền/máy của mình hoặc ủy quyền người kiểm. Không tự ghi PASS thay người kiểm.
