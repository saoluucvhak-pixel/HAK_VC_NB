# HAK RECOVERY ACCEPTANCE CHECKLIST — DRAFT

60 tiêu chí đề xuất; chưa nghiệm thu. N/A chỉ có lý do và bằng chứng; thiếu protocol ghi BLOCKED.

### Giao thức và mật mã

| ID | Tình huống | Expected | Trạng thái | Bằng chứng |
|---|---|---|---|---|
| RC-01 | Request hợp lệ | Parse thành công | NOT_RUN | — |
| RC-02 | Response hợp lệ | Xác minh thành công | NOT_RUN | — |
| RC-03 | Sai chữ ký | Từ chối | NOT_RUN | — |
| RC-04 | Sai khóa ghim | Từ chối | NOT_RUN | — |
| RC-05 | Sai signature domain | Từ chối | NOT_RUN | — |
| RC-06 | Sửa purpose | Từ chối | NOT_RUN | — |
| RC-07 | Sửa scope | Từ chối | NOT_RUN | — |
| RC-08 | Sửa request ID | Từ chối | NOT_RUN | — |
| RC-09 | Encoding không hợp lệ | Từ chối | NOT_RUN | — |
| RC-10 | Payload vượt giới hạn | Từ chối | NOT_RUN | — |

### Binding và phạm vi

| ID | Tình huống | Expected | Trạng thái | Bằng chứng |
|---|---|---|---|---|
| RC-11 | Sai Product ID | Từ chối | NOT_RUN | — |
| RC-12 | Sai Machine binding | Từ chối | NOT_RUN | — |
| RC-13 | Sai Installation ID | Từ chối | NOT_RUN | — |
| RC-14 | Sai Company ID | Từ chối | NOT_RUN | — |
| RC-15 | Sai MST | Từ chối | NOT_RUN | — |
| RC-16 | Sai Account ID | Từ chối | NOT_RUN | — |
| RC-17 | COMPANY_ADMIN dùng cho INSTALL_ADMIN | Từ chối | NOT_RUN | — |
| RC-18 | INSTALL_ADMIN dùng cho COMPANY_ADMIN | Từ chối | NOT_RUN | — |
| RC-19 | Response app A dùng cho app B | Từ chối | NOT_RUN | — |
| RC-20 | HAKA4 thông thường dùng để reset | Từ chối | NOT_RUN | — |

### Thời gian và replay

| ID | Tình huống | Expected | Trạng thái | Bằng chứng |
|---|---|---|---|---|
| RC-21 | Request hết hạn | Từ chối | NOT_RUN | — |
| RC-22 | Response hết hạn | Từ chối | NOT_RUN | — |
| RC-23 | Response phát lại | Từ chối | NOT_RUN | — |
| RC-24 | Request cũ sau khi tạo request mới | Từ chối | NOT_RUN | — |
| RC-25 | Hai lần submit đồng thời | Chỉ một giao dịch hợp lệ | NOT_RUN | — |
| RC-26 | Lùi đồng hồ | Xử lý theo clock policy | NOT_RUN | — |
| RC-27 | Mất file clock | Không bypass | NOT_RUN | — |
| RC-28 | Khởi động lại trong phiên recovery | Không tự gia hạn | NOT_RUN | — |
| RC-29 | Hủy recovery | Không cấp quyền | NOT_RUN | — |
| RC-30 | Response cho tài khoản đã xóa | Từ chối | NOT_RUN | — |

### Credential và giao dịch

| ID | Tình huống | Expected | Trạng thái | Bằng chứng |
|---|---|---|---|---|
| RC-31 | Reset admin hợp lệ | Mật khẩu mới hoạt động | NOT_RUN | — |
| RC-32 | Mật khẩu cũ sau reset | Không còn hoạt động | NOT_RUN | — |
| RC-33 | Mật khẩu mới không hợp lệ | Không commit | NOT_RUN | — |
| RC-34 | Xác nhận mật khẩu không khớp | Không commit | NOT_RUN | — |
| RC-35 | Crash trước commit | Credential cũ được bảo toàn | NOT_RUN | — |
| RC-36 | Crash sau commit | Không replay; credential mới giữ nguyên | NOT_RUN | — |
| RC-37 | Lỗi ghi journal | Không mutation không kiểm soát | NOT_RUN | — |
| RC-38 | Hết dung lượng | Rollback an toàn | NOT_RUN | — |
| RC-39 | Journal hỏng | Fail closed | NOT_RUN | — |
| RC-40 | Reset tài khoản A | Tài khoản B không đổi | NOT_RUN | — |

### Quyền và nghiệp vụ

| ID | Tình huống | Expected | Trạng thái | Bằng chứng |
|---|---|---|---|---|
| RC-41 | Verify thành công nhưng chưa đổi mật khẩu | Không vào nghiệp vụ | NOT_RUN | — |
| RC-42 | Gọi IPC trực tiếp | Trusted authorization | NOT_RUN | — |
| RC-43 | Renderer tự khai admin | Từ chối | NOT_RUN | — |
| RC-44 | Reset khi license hết hạn | Không gia hạn hoặc bypass | NOT_RUN | — |
| RC-45 | Reset khi lockout | Chỉ xóa lockout đích sau commit | NOT_RUN | — |
| RC-46 | Reset thành công | Thu hồi phiên cũ của tài khoản đích | NOT_RUN | — |
| RC-47 | Reset Install Admin | Không mở nghiệp vụ công ty | NOT_RUN | — |
| RC-48 | Reset không đổi account mode | Mode được bảo toàn | NOT_RUN | — |
| RC-49 | So sánh license trước/sau | Không thay đổi | NOT_RUN | — |
| RC-50 | So sánh dữ liệu nghiệp vụ trước/sau | Không sai lệch | NOT_RUN | — |

### Issuer, tương thích và bộ cài

| ID | Tình huống | Expected | Trạng thái | Bằng chứng |
|---|---|---|---|---|
| RC-51 | Product chưa đăng ký | Từ chối ký | NOT_RUN | — |
| RC-52 | Chưa xác minh quyền yêu cầu | Không phát hành | NOT_RUN | — |
| RC-53 | Vault chưa xác thực lại | Không phát hành | NOT_RUN | — |
| RC-54 | Lỗi ghi sổ phát hành | Không báo thành công | NOT_RUN | — |
| RC-55 | Golden fixture HAK V4 | Vẫn tương thích | NOT_RUN | — |
| RC-56 | Issuer mới, verifier chưa hỗ trợ | Capability bị chặn | NOT_RUN | — |
| RC-57 | E2E License Center ↔ app | Đạt bằng khóa test | NOT_RUN | — |
| RC-58 | Production artifact | Không bypass hoặc khóa test | NOT_RUN | — |
| RC-59 | Nâng cấp từ bản production trước | Credential/license/dữ liệu giữ nguyên | NOT_RUN | — |
| RC-60 | Kiểm thử hoàn chỉnh trên từng app | Bằng chứng đúng SHA | NOT_RUN | — |

Mỗi test ghi repo, SHA, OS/runtime, lệnh, fixture, expected/actual, log/artifact, thời điểm. Gate R0–R6 theo Recovery Master.
