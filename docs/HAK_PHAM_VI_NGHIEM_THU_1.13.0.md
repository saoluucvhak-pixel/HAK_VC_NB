# Phân tách phạm vi nghiệm thu DGVC 1.13.0 — SOURCE / QA / PRODUCTION

Thay thế vòng lặp "build → xin cấp phép → sửa code → xin cấp lại". Quy tắc: **hoàn thành SOURCE và QA trước; chỉ trình chủ sở hữu cấp phép production MỘT lần, khi ứng viên đã chốt.** Không tạo thêm phiên Windows yêu cầu `HAK4` trong khi ứng viên còn thay đổi. Không tự đánh PASS tiêu chí thiếu bằng chứng production.

## Phạm vi
- **A — SOURCE:** mã nguồn, bảo mật, nghiệp vụ, migration, backup/restore/rollback (JSON & SQLite). Không cần giấy phép.
- **B — QA:** khóa QA được duyệt, môi trường cách ly, bộ cài QA (qa-policy chỉ có trong bản QA, không vào bản production): cấp phép, hết hạn, tái kích hoạt, chuyển công ty, nâng cấp.
- **C — PRODUCTION:** chỉ các tiêu chí bắt buộc chứng minh trên EXE production bằng giấy phép chính thức.

## Phân loại 94 tiêu chí chưa PASS (3 BLOCKED + 70 PARTIAL + 21 NOT_RUN)
| Nhóm | Tiêu chí | Phạm vi cần để đóng | Ghi chú |
|---|---|---|---|
| Nâng cấp trên hồ sơ production đã kích hoạt | `TC-66`, `LC-16`, `RC-59`, `TC-08`, `TC-30`, `TC-71` | **C (một phiên cuối)** | Bằng chứng QA đã có (preflight 1.12.0→1.13.0, repair, rollback đạt). Phần còn thiếu duy nhất là chạy trên giấy phép production thật. Một phiên Windows duy nhất làm cả sáu. |
| HAKR1/HAKRA1 production | `TC-49`, `TC-50`, `TC-56`, `LC-19..23`, `LC-44`, `RC-01..52`, `RC-56`, `RC-57` | **Không thuộc đợt này** — giữ OFF theo `VCNB-D05` | Đã có bằng chứng B (O04-A QA). Giữ `PARTIAL`, ghi rõ "production OFF theo D05"; không đòi cấp phép production. |
| Giới hạn phần cứng | `TC-18` | Ghi giới hạn | Đã đạt OS `subst` unmount; rút nóng USB vật lý ngoài khả năng runner. |
| Chốt cuối | `TC-69`, `RC-60` | KCS độc lập đúng SHA cuối | Làm sau khi chốt ứng viên. |
| License Center dùng chung | `LC-06..09`, `LC-25..34`, `LC-37..41`, `RC-53`, `RC-54` (21 `NOT_RUN`) | Gap packet chung, ngoài runtime VC_NB | `docs/HAK_GAP_PACKET_LICENSE_CENTER.md`; không kiểm tay trong VC_NB. `LC-04` thuộc nhóm HAKR1/D05 (PARTIAL), không thuộc gói này. |

Vì vậy phần **C** chỉ còn 6 tiêu chí gói trong một phiên; mọi tiêu chí khác đóng bằng SOURCE/QA hoặc được ghi giới hạn.

## Điều kiện để tạo phiên cấp phép cuối (chưa đạt — chưa tạo)
1. Mọi bản sửa đã xong và SHA ứng viên chốt, không commit mới.
2. Full CI xanh trên SHA đó.
3. `Release (Windows) publish=false` trên đúng SHA; `BUILD_INFO.gitSha`, `SHA256SUMS`, EXE đối chiếu khớp.
4. KCS độc lập rà delta và 210 ID trên đúng SHA.
5. Kịch bản production đầy đủ viết sẵn (cài 1.12.0 → kích hoạt → tạo dữ liệu → nâng cấp 1.13.0 → kiểm giấy phép/clock/databaseId/tài khoản/dữ liệu → repair → reinstall → rollback → hết hạn giữa phiên), và phiên Windows chờ đủ lâu.
Khi đủ 5 điều kiện: một phiên owner-mode duy nhất (đặc tả kênh: `docs/HAK_QA_OWNER_CHANNEL.md`). Chủ sở hữu chỉ nhận mã `HAK4`, cấp giấy phép bằng License Center, chuyển qua kênh riêng được duyệt. Không sao chép định danh thiết bị, không vô hiệu kiểm tra giấy phép.

## Chưa có giấy phép production thì sao
Hoàn thành mọi SOURCE/QA, ghi đúng các tiêu chí còn thiếu bằng chứng production, không tự PASS, không dừng dự án, không liên tục tạo phiên chờ; trình một lần khi sẵn sàng.
