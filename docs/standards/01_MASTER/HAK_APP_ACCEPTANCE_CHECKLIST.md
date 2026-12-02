# HAK APP ACCEPTANCE CHECKLIST V1.0

Ban hành 01/12/2026. Mẫu trống, không xác nhận bất kỳ app nào đạt. Sao chép cho mỗi repo/SHA. Mọi dòng chưa chạy là NOT_RUN; PASS chỉ khi có bằng chứng đúng SHA; N/A cần lý do; P0/P1 bắt buộc không được bỏ qua.

Repo: ... | Branch: ... | SHA: ... | PR: ... | Phiên bản nguồn/đích: ... | Môi trường: ...

## Gate nghiệm thu

| Gate | Điều kiện | Trạng thái | Bằng chứng |
|---|---|---|---|
| G0 | Manifest, baseline, quyền hạn | NOT_RUN | — |
| G1 | Security/unit/integration/fault injection | NOT_RUN | — |
| G2 | E2E thật và nghiệp vụ | NOT_RUN | — |
| G3 | Bộ cài, upgrade, QA/production | NOT_RUN | — |
| G4 | Full CI đúng SHA và không blocker | NOT_RUN | — |
| G5 | Quyền merge và kiểm tra main (nếu được phép) | NOT_RUN | — |

## TC — ứng dụng

| ID | Tình huống | Expected | Trạng thái | Bằng chứng / lý do N/A |
|---|---|---|---|---|
| TC-01 | 3 công ty, mở tuần tự | DB, auth, backup, audit, cache riêng | NOT_RUN | — |
| TC-02 | HAKA4 A nạp B | Từ chối, license cũ nguyên vẹn | NOT_RUN | — |
| TC-03 | MST 13 số và 10-3 trùng | DUPLICATE_MST; input sai bị từ chối | NOT_RUN | — |
| TC-04 | License A hết hạn | A bị khóa nghiệp vụ, B/C bình thường | NOT_RUN | — |
| TC-05 | Lùi clock A rồi mở B; migration clock | Phát hiện theo policy, không reset mốc | NOT_RUN | — |
| TC-06 | Gia hạn khác MST/product | Từ chối trước ghi | NOT_RUN | — |
| TC-07 | Hủy/lỗi gia hạn | Giữ license và dữ liệu cũ | NOT_RUN | — |
| TC-08 | Update/repair thông thường | Giữ ID/license nếu policy cho phép | NOT_RUN | — |
| TC-09 | IPC/native gọi thẳng bằng entry/view | Default deny và audit | NOT_RUN | — |
| TC-10 | Disable/xóa/hạ quyền admin cuối | LAST_ADMIN_PROTECTED | NOT_RUN | — |
| TC-11 | Restore khác MST | Từ chối; DB không đổi | NOT_RUN | — |
| TC-12 | Restore khác product | Từ chối; DB không đổi | NOT_RUN | — |
| TC-13 | Crash từng pha migration | Resume/rollback nhất quán | NOT_RUN | — |
| TC-14 | Crash từng pha renewal | Không mở trạng thái nửa commit | NOT_RUN | — |
| TC-15 | Migration lặp lại | Không trùng hồ sơ/record | NOT_RUN | — |
| TC-16 | Switch khi backup/OCR/import/sync | Drain/hủy an toàn, không lẫn context | NOT_RUN | — |
| TC-17 | Form chưa lưu | Lưu/Bỏ/Hủy đúng lựa chọn | NOT_RUN | — |
| TC-18 | Rút ổ dữ liệu ngoài | Khóa ghi; không tạo DB trắng | NOT_RUN | — |
| TC-19 | Hết dung lượng khi backup/move/restore | Giữ nguồn và backup tốt | NOT_RUN | — |
| TC-20 | Path chồng lấn giữa hồ sơ | Từ chối; default backup cùng profile hợp lệ | NOT_RUN | — |
| TC-21 | Traversal/junction/symlink/UNC/case | Chặn vượt phạm vi | NOT_RUN | — |
| TC-22 | Gỡ hồ sơ nội bộ/ngoài | Dữ liệu, auth, backup được giữ | NOT_RUN | — |
| TC-23 | Đăng ký lại tombstone | Đúng identity, không reset auth | NOT_RUN | — |
| TC-24 | Browser storage/temp/drafts | Không đọc nhầm hồ sơ | NOT_RUN | — |
| TC-25 | Google Sheets/OAuth | Không sync sai spreadsheet/context | NOT_RUN | — |
| TC-26 | Excel template A/B | Mapping/default tách biệt nếu áp dụng | NOT_RUN | — |
| TC-27 | Build NSIS -WX | Không lỗi/cảnh báo nếu dùng NSIS | NOT_RUN | — |
| TC-28 | Silent install/argv/log | Không lộ credential, không bypass setup | NOT_RUN | — |
| TC-29 | Regression nghiệp vụ | Baseline và test mới đạt; tổng số liệu khớp | NOT_RUN | — |
| TC-30 | Windows sạch: new/update/uninstall/reinstall | Dữ liệu giữ, license theo policy | NOT_RUN | — |
| TC-31 | Launcher chưa auth, entry thao tác license | Từ chối mutation | NOT_RUN | — |
| TC-32 | Single và chuyển account mode | Step-up; không có đường bypass | NOT_RUN | — |
| TC-33 | Reset mật khẩu A bằng recovery B | Từ chối; không đổi mode | NOT_RUN | — |
| TC-34 | Gói backup hỏng/traversal/schema mới | Từ chối trước swap | NOT_RUN | — |
| TC-35 | DB cùng MST khác databaseId | Xác nhận admin trước thay thế | NOT_RUN | — |
| TC-36 | DB chưa rõ binding | Recovery, không tự gán MST | NOT_RUN | — |
| TC-37 | Move qua volume, crash giữa copy | Nguồn còn nguyên; registry nhất quán | NOT_RUN | — |
| TC-38 | Hai tiến trình truy cập cùng DB | Chặn ghi đồng thời ngoài policy | NOT_RUN | — |
| TC-39 | Registry hỏng hoặc lockout file lỗi | Recovery/fail closed, không reset âm thầm | NOT_RUN | — |
| TC-40 | Sửa trường khóa bằng import/UI/IPC | Từ chối hoặc sync theo mode, audit | NOT_RUN | — |
| TC-41 | License optional rỗng/required thiếu | Optional mở khóa đúng; required kiểm tra policy | NOT_RUN | — |
| TC-42 | Downgrade schema không hỗ trợ | Chặn ghi, hướng dẫn recovery | NOT_RUN | — |
| TC-43 | Worker timeout khi switch | Không ép thoát/không báo thành công | NOT_RUN | — |
| TC-44 | Quản trị bản cài không có admin hồ sơ | Không truy cập nghiệp vụ công ty | NOT_RUN | — |
| TC-45 | Khác MST đối tác trên phiếu cân | Nhập hợp lệ trong context; không nhầm owner binding | NOT_RUN | — |
| TC-46 | Backup auth/clock/license từ gói nghiệp vụ | Không ghi đè trạng thái bảo mật | NOT_RUN | — |
| TC-47 | License hết hạn giữa phiên | Dừng ghi mới và đóng giao dịch an toàn | NOT_RUN | — |
| TC-48 | Fault injection registry commit, audit fail | Không mất dữ liệu; journal phục hồi | NOT_RUN | — |
| TC-49 | Quên mật khẩu admin hồ sơ, recovery CapPhep hợp lệ | Đặt mật khẩu mới không cần mật khẩu cũ; đăng nhập lại, dữ liệu giữ nguyên | NOT_RUN | — |
| TC-50 | Quên mật khẩu quản trị bản cài | Recovery đúng phạm vi; không cấp quyền nghiệp vụ công ty | NOT_RUN | — |
| TC-51 | Recovery sai product/install/request/tài khoản hoặc phạm vi | Từ chối, không thay đổi auth | NOT_RUN | — |
| TC-52 | Recovery hết hạn, giả mạo hoặc phát lại | Từ chối; mỗi yêu cầu chỉ dùng một lần | NOT_RUN | — |
| TC-53 | Hủy hoặc crash khi đặt mật khẩu mới | Phục hồi nhất quán; không mất tài khoản hoặc tái sử dụng phản hồi đã commit | NOT_RUN | — |
| TC-54 | Reset khi lockout hoặc license hết hạn | Reset hợp lệ; không bỏ qua kiểm tra license khi mở nghiệp vụ | NOT_RUN | — |
| TC-55 | Reset thành công, phiên cũ và tài khoản khác | Thu hồi phiên đích; không đổi thông tin tài khoản khác | NOT_RUN | — |
| TC-56 | E2E app và CapPhep chính thức | Xác minh tương thích recovery; không có mật khẩu chung hoặc bypass | NOT_RUN | — |
| TC-57 | Đọc DB lỗi, schema lạ hoặc MST sai trước Store/migrator | Không ghi/migrate; lỗi phân biệt; không tạo DB trắng | NOT_RUN | — |
| TC-58 | Crash đăng ký mới từng pha registry/license/settings | Khôi phục nhất quán; giữ dữ liệu nguồn và pending hợp lệ | NOT_RUN | — |
| TC-59 | Migration license legacy, đích tồn tại, lỗi giữa copy và commit | Không ghi đè; giữ nguồn; xác minh bản sao trước commit | NOT_RUN | — |
| TC-60 | Hai submit đồng thời; đổi màn hoặc hủy giữa xác minh | Chỉ một giao dịch hợp lệ; không commit vào context khác | NOT_RUN | — |
| TC-61 | IPC gọi từ màn sai, iframe, session cũ hoặc đang drain | Default deny; không rò dữ liệu hoặc mutation | NOT_RUN | — |
| TC-62 | Backup thành công, lỗi, hàng đợi nhiều tác vụ | Tuần tự; chỉ tail hiện tại xóa busy; thử lại và đổi công ty được | NOT_RUN | — |
| TC-63 | Crash trong migration account và lockout | Không clone credential; không tự reset; replay an toàn | NOT_RUN | — |
| TC-64 | Installer chạy đồng thời với app hoặc journal chưa commit | Cùng khóa hoặc từ chối; check-only không mutate | NOT_RUN | — |
| TC-65 | A→B→C→A qua tiến trình mới, vai trò khác nhau | PID/context mới; dữ liệu, token, draft, backup, quyền độc lập | NOT_RUN | — |
| TC-66 | Nâng cấp bộ cài thực từ bản production liền trước | Dữ liệu, nghiệp vụ, license, account, cấu hình được bảo toàn | NOT_RUN | — |
| TC-67 | Gia hạn/reattach với admin bản cài nhưng thiếu admin hồ sơ | Từ chối; kiểm tra cả hai quyền theo ma trận | NOT_RUN | — |
| TC-68 | Journal hỏng/quá giới hạn/đường dẫn ngoài allowlist | Fail closed; không đọc ghi ngoài phạm vi; giữ bằng chứng | NOT_RUN | — |
| TC-69 | CI bị hủy, test timeout, thiếu artifact hoặc SHA khác | Không PASS; tái chạy đúng SHA, báo cáo đủ bằng chứng | NOT_RUN | — |
| TC-70 | Build QA và production | QA không thể phát hành; kiểm tra khóa ghim và không có bypass | NOT_RUN | — |
| TC-71 | Khôi phục snapshot cũ hoặc xóa clock trong hồ sơ đã cấp phép | Không tự coi lần đầu; recovery theo policy, nêu giới hạn offline | NOT_RUN | — |
| TC-72 | Nghiệp vụ đặc thù và import/export trước/sau nâng cấp | Kết quả, số liệu, template, quy tắc kỳ và định dạng được bảo toàn | NOT_RUN | — |

## LC — cấp phép/issuer/verifier (theo phạm vi)

| ID | Tình huống / kết quả | Trạng thái | Bằng chứng / lý do N/A |
|---|---|---|---|
| LC-01 | V4 golden fixture: HAK4/HAKA4/.haksetup tương thích verifier cũ | NOT_RUN | — |
| LC-02 | Sai chữ ký, encoding, key, nonce, size: từ chối | NOT_RUN | — |
| LC-03 | Sai product/machine/request: không kích hoạt | NOT_RUN | — |
| LC-04 | Product ngoài danh mục: không ký | NOT_RUN | — |
| LC-05 | MST 10/13 số, giữ zero đầu và canonical | NOT_RUN | — |
| LC-06 | Migration v1 trùng MST khác tên: không mất dữ liệu | NOT_RUN | — |
| LC-07 | MST sai/thiếu hoặc xung đột: cách ly, xử lý thủ công | NOT_RUN | — |
| LC-08 | Đổi tên cùng MST giữ lịch sử | NOT_RUN | — |
| LC-09 | Import lại không nhân bản; hỏng/oversize không ghi đè | NOT_RUN | — |
| LC-10 | Báo cáo ngày thiếu trường bắt buộc: từ chối | NOT_RUN | — |
| LC-11 | Xuất hàng thiếu MaHS hoặc sai định dạng: từ chối | NOT_RUN | — |
| LC-12 | Google Sheets URL sai origin/path/gid: từ chối | NOT_RUN | — |
| LC-13 | Đúng hạn Việt Nam; ngày sai/quá khứ bị chặn | NOT_RUN | — |
| LC-14 | Gia hạn cùng MST giữ dữ liệu; khác MST bị chặn | NOT_RUN | — |
| LC-15 | Hủy/lỗi update giữ license cũ | NOT_RUN | — |
| LC-16 | Upgrade thông thường theo policy giữ license | NOT_RUN | — |
| LC-17 | Cấp lại từng hồ sơ; lỗi một không chặn hồ sơ khác | NOT_RUN | — |
| LC-18 | Reset admin công ty thành công, không đổi license | NOT_RUN | — |
| LC-19 | Reset admin bản cài không mở dữ liệu công ty | NOT_RUN | — |
| LC-20 | Reset sai scope/MST/account/product/binding/request: từ chối | NOT_RUN | — |
| LC-21 | Recovery hết hạn, giả mạo, phát lại: từ chối | NOT_RUN | — |
| LC-22 | Crash/hủy reset: trạng thái nhất quán | NOT_RUN | — |
| LC-23 | Reset khi lockout/hết hạn: không bypass license | NOT_RUN | — |
| LC-24 | Reset thu hồi session đích, giữ tài khoản khác | NOT_RUN | — |
| LC-25 | Tự khóa, khóa tay, reload: cần xác thực lại | NOT_RUN | — |
| LC-26 | Re-auth cho reset/export vault/đổi password/batch | NOT_RUN | — |
| LC-27 | Đổi mật khẩu vault giữ fingerprint, password cũ không mở vault mới | NOT_RUN | — |
| LC-28 | Restore .hakkey cũ hợp lệ; sai pass/key/file lỗi bị chặn | NOT_RUN | — |
| LC-29 | Không sinh key mới âm thầm khi mất browser storage | NOT_RUN | — |
| LC-30 | Sổ phát hành có journal; lỗi ghi sổ không báo thành công | NOT_RUN | — |
| LC-31 | Nhiều tab/thao tác ký đồng thời không ghi đè lịch sử | NOT_RUN | — |
| LC-32 | Backup/restore danh mục không đổi key, không mất lịch sử | NOT_RUN | — |
| LC-33 | Log/export không lộ private material hoặc token; CSV an toàn | NOT_RUN | — |
| LC-34 | UI không thực thi nội dung nhập, không tải script mạng | NOT_RUN | — |
| LC-35 | Hết hạn một công ty không ảnh hưởng công ty khác | NOT_RUN | — |
| LC-36 | Clock rollback/restore không hạ mốc đã xác minh | NOT_RUN | — |
| LC-37 | Thu hồi offline hiển thị đúng giới hạn (nếu hỗ trợ) | NOT_RUN | — |
| LC-38 | Revision/key rotation được verifier thực thi (nếu được duyệt) | NOT_RUN | — |
| LC-39 | E2E CapPhep ↔ từng app bằng test key; reset và kích hoạt tách biệt | NOT_RUN | — |
| LC-40 | Chrome/Edge hỗ trợ Web Crypto, test reload/mất storage/bản cài Windows | NOT_RUN | — |
| LC-41 | Máy cũ offline sau chuyển thiết bị: không tuyên bố vô hiệu tức thì | NOT_RUN | — |
| LC-42 | Không có chức năng chưa hỗ trợ được báo PASS giả | NOT_RUN | — |
| LC-43 | HAKA4 kích hoạt thông thường đưa vào recovery — Từ chối; không cấp quyền reset | NOT_RUN | — |
| LC-44 | Recovery Install Admin dùng phản hồi admin công ty và ngược lại — Từ chối cả hai chiều | NOT_RUN | — |
| LC-45 | Hai yêu cầu recovery cùng lúc, phản hồi cũ, crash sau consume — Chỉ request đúng còn hiệu lực; không replay | NOT_RUN | — |
| LC-46 | Renewal thất bại ở từng pha ghi license/metadata — Giữ license cũ, DB và pending nhất quán | NOT_RUN | — |
| LC-47 | Issuer và verifier khác phiên bản — Golden V4 vẫn đạt; capability không hỗ trợ bị chặn | NOT_RUN | — |
| LC-48 | Thiếu/khôi phục clock trên máy đã kích hoạt — Fail closed theo policy; không giả vờ chống snapshot toàn máy tuyệt đối | NOT_RUN | — |

## Test nghiệp vụ riêng

| ID | Tình huống | Expected | Trạng thái | Bằng chứng |
|---|---|---|---|---|
| APP-01 | Bổ sung theo manifest | Chưa xác định | NOT_RUN | — |

## Mẫu bằng chứng cho mỗi test

ID; commit SHA; môi trường OS/runtime; lệnh; fixture ID không nhạy cảm; expected; actual; status; run/job/artifact URL; thời điểm; lý do N/A/BLOCKED nếu có.

## Kết luận

Chọn DONE / PARTIAL / BLOCKED sau kiểm tra tất cả gate. G5 chỉ áp dụng nếu có quyền merge; quyền release/tag/sign độc lập. Không phát hành tự động. Liệt kê blocker và rủi ro, người/phạm vi cần quyết định, rollback và bước tiếp theo.

## Quy tắc xử lý blocker — bổ sung 02/12/2026

Áp dụng mục 6 Development Master, mục 19 Group Master và mục 17 License Master. Với mỗi BLOCKED ghi phạm vi/gate phụ thuộc, việc đã thử, bằng chứng, điều kiện còn thiếu và hành động cần thiết; tiếp tục tiêu chí độc lập. Ghi riêng kết quả QA khóa thử, candidate production, giấy phép thật, Windows tự động/thủ công, fault injection/mất điện vật lý, tự rà soát/KCS độc lập, Authenticode (nếu policy yêu cầu), quyền kích hoạt và phát hành. Không chuyển thiếu bằng chứng thành PASS/N/A; giữ nguyên gate bắt buộc. Cập nhật ma trận cuốn chiếu và kiểm tra lại SHA cuối.

## ONE-LEAD — Kiểm tra trách nhiệm và bằng chứng (02/12/2026)

**ONE-LEAD / AUTO-DELEGATE — quyết định chủ dự án 02/12/2026.** Chủ sở hữu giao một prompt hợp nhất cho một Agent đầu mối (CEO_APP) của mỗi APP. CEO_APP chịu trách nhiệm đầu cuối; tự chia phạm vi, phân công Sub-Agent theo năng lực và quyền được cấp (Security/License, Data, App, Installer, QA, KCS khi phù hợp), xác định đầu ra, dependency, quyền sở hữu file/nhánh, kiểm tra chất lượng, tích hợp, giải quyết xung đột, chạy hồi quy/full CI đúng SHA và bàn giao. Có thể thực hiện song song phần độc lập; một đầu mối tích hợp quản lý file dùng chung, checkpoint và tránh PR/test/CI trùng hoặc hủy CI vô ích. Không yêu cầu chủ sở hữu giao lại từng prompt hay điều phối nhân sự kỹ thuật; không chuyển trách nhiệm qua lại. Nếu nền tảng không hỗ trợ Sub-Agent hoặc quyền tạo Agent không được cấp, CEO_APP tự thực hiện tuần tự các nhóm công việc; không giả mạo Agent, không coi đây là blocker phát triển. Mỗi Sub-Agent chỉ có phạm vi và quyền đã được cấp, không tự mở rộng quyền hoặc truy cập secret; liên repo chỉ thực hiện khi có quyền rõ ràng, nếu không chuẩn bị patch/test/vectors và yêu cầu tích hợp cụ thể qua đầu mối phù hợp; tiếp tục phần độc lập. KCS phải độc lập thực sự với người thực hiện phần được kiểm; self-review không thay KCS. Nếu không có KCS độc lập, bàn giao bằng chứng và ghi đúng phần bị chặn, không giả PASS. CEO_APP tổng hợp một báo cáo cuối gồm SHA, PR, CI, artifact/hash, ma trận tiêu chí, bằng chứng và blocker thực sự; chỉ trình chủ sở hữu quyết định tối thiểu thuộc thẩm quyền, không hỏi lại quyết định đã có. Áp dụng SCOPED-BLOCKER, AUTO-ENV, MINIMUM-APPROVAL và mọi gate hiện hành; không tạo gate/tiêu chí mới, không giảm chuẩn, không tự merge/tag/sign/publish, không tự bật Recovery production. Quyết định này thay cách giao nhiều prompt cho chủ sở hữu, không hủy các giới hạn quyền hoặc bất biến kỹ thuật.
