# HAK_ACCEPTANCE — DGVC 1.13.1 (theo HAK_MASTER_V4.0.md)

Nguồn kiểm: nhánh PR #92, commit `58ac625`; CI `48234688923` (5/5 xanh, `test` chạy `skipped 0`); Release (Windows) `publish=false` run `48234678000` (xanh; dựng NSIS `/WX`, nghiệm thu cài mới + nâng cấp từ 1.3.2, cài đè production từ 1.12.0 và 1.13.0, `assert-no-qa-policy` đạt). Chạy cục bộ: JSON 767/762 pass/0 fail/5 skip; SQLite 767/759/0/8; `verify:seed` = "TẤT CẢ KHỚP EXCEL"; `npm audit` = 0; Electron (xvfb) đạt. Trạng thái: `PASS` / `FAIL` / `N/A` / `NOT_RUN`.

**Thông tin bộ cài ban hành: xem mục cuối.**

| TC | Trạng thái | Bằng chứng | Giới hạn |
|---|---|---|---|
| TC01 Chức năng nghiệp vụ | PASS | Bộ test nghiệp vụ (`app.e2e`, `acceptance.*`, `import.e2e`…) trong CI `test`/`test-sqlite` | — |
| TC02 Công thức | PASS | `calc.knownanswer`, `verify:seed` khớp Excel; công thức không đổi | — |
| TC03 Nhập/sửa/xóa | PASS | `contract.edit`, `period.*`, `fuel.*`, `ui.write-actions` | — |
| TC04 Dữ liệu sai/trùng | PASS | `contract.edit` (trùng mã không phân biệt hoa/thường), `business.legacy-and-thresholds` | — |
| TC05 Báo cáo/đối chiếu | PASS | `compare.excel`, `reconcile.*`, `verify:seed` | — |
| TC06 Nhập xuất định dạng | PASS | `excel.roundtrip`, `import.*`, `exchange.*` | — |
| TC07 Hồ sơ in | PASS | `print.layout`, `render-print-evidence` | Kiểm bằng Chromium/PDF, không phải máy in thật |
| TC08 Bố cục/chữ ký | PASS | `print.layout` | như TC07 |
| TC09 Lưu trữ | PASS | `test` + `test-sqlite`, `backup.*`, `storage` parity | — |
| TC10 Cách ly công ty | PASS | `company.registry`, `renderer.ls-scope` | — |
| TC11 Phân quyền | PASS | `auth.*` (đăng nhập, khóa, bảo vệ ADMIN cuối) | — |
| TC12 Sao lưu | PASS | `backup.lifecycle`, `backup.restorefile` | — |
| TC13 Khôi phục | PASS | `backup.restore-journal`, `backup.restorefile` | — |
| TC14 Không mất dữ liệu khi nâng cấp | PASS | `upgrade-features`, `hinhthuc.upgrade`, Release run `48234678000`: nâng cấp 1.3.2/1.12.0/1.13.0 giữ canary + dữ liệu | Giữ dữ liệu nghiệp vụ được kiểm ở nâng cấp từ 1.3.2; từ 1.12.0/1.13.0 chỉ kiểm tệp canary, phiên bản, khóa ASAR, cổng kích hoạt, gỡ/cài lại. **Dữ liệu + giấy phép production kích hoạt khi nâng cấp: BLOCKED/NOT_RUN** (cần giấy phép thử từ issuer trên máy Windows cô lập) |
| TC15 Phục hồi khi nâng cấp lỗi | PASS | `electron.autoupgrade`, `backup.restore-journal`, rollback trong `windows-installer.ps1` | — |
| TC16 Rủi ro bảo mật | PASS | `renderer.no-unsafe-html` (quét tĩnh toàn renderer), `npm audit` 0, quét `quality`; không có `.haksetup`/`.hakkey`/`qa-policy.json` trong repo (vectơ tĩnh `tests/fixtures/hak-v4/vectors.json` là khóa thử, không phải khóa production) | Không có pentest ngoài |
| TC17 Cấp phép offline | PASS | `licensing.*` | — |
| TC18 Kích hoạt hợp lệ | PASS | `licensing.protocol`, `licensing.electron` | Khóa QA cách ly |
| TC19 Từ chối giả/hết hạn | PASS | `licensing.company`, `licensing.clock-and-renewal` | — |
| TC20 Bảo toàn giấy phép khi nâng cấp | PASS | `licensing.clock-and-renewal`, `electron.autoupgrade` | **Chưa chạy giấy phép production thật** (V4.0 không bắt buộc) |
| TC21 Bảo vệ khóa ký production | PASS | `assert-no-qa-policy` trong release; không có khóa riêng/HAKA4/`.haksetup` trong repo; HAKR1/HAKRA1 production = OFF | — |
| TC22 QA tự động cách ly | PASS | Bản QA dựng riêng có `qa-policy.json`; bản phát hành dựng lại sau khi xóa (`assert-no-qa-policy`) | — |
| TC23 Tạo bộ cài | PASS | Release run `48234678000` (NSIS `/WX`); bộ cài chính thức: xem mục cuối | — |
| TC24 Cài/khởi động/gỡ | PASS | `windows-installer.ps1` trên GitHub-hosted Windows | Runner, không phải máy Desktop riêng |
| TC25 Nâng cấp | PASS | Cài đè từ 1.3.2 (có dữ liệu), 1.12.0 (`918c6cb0…`) và 1.13.0 (`99e0aba4…`) — Release run `48234678000` | Như TC14: bản 1.12.0/1.13.0 không kiểm dữ liệu/giấy phép production thật |
| TC26 Không lỗi nghiêm trọng | PASS | 0 fail JSON/SQLite; rà soát độc lập ghi ở báo cáo cuối | — |
| TC27 Giao diện | PASS | `ui.*`, `units.tabs.e2e`, `vehicle.menu.e2e`, `ui.contrast-scan` | Không có thử nghiệm người dùng thật |
| TC28 Kiểm thử bắt buộc | PASS | CI 5/5 xanh; `license-center.rc1`: 40/40 lượt chạy tuần tự không lỗi (một tệp; không phụ thuộc kho dữ liệu) | Khi chạy song song 6 trình duyệt/4 lõi còn ~4% lượt lỗi (5/120); nguyên nhân gốc chưa xác định đầy đủ (khóa localStorage mất sau reload; fixture không có lệnh xóa). Test thuộc License Center, ngoài ứng dụng; CI đã xanh |
| TC29 Phiên bản, SHA-256, commit | PASS | `BUILD_INFO.json`, `.sha256` đính kèm Release (xem mục cuối) | — |
| TC30 Kiểm tra độc lập, bàn giao | PASS (có điều kiện) | Rà soát read-only trên diff `origin/main...HEAD` bởi một lượt kiểm riêng của agent (không phải chữ ký KCS của người); kiểm tra bộ cài tải về từ Release: xem mục cuối | Chờ chủ sở hữu xác nhận trên máy Windows nội bộ (10 phút, `docs/PHAT_HANH_1.13.1.md`) |

## Ngoài phạm vi / NOT_RUN (trung thực)
- NOT_RUN: ký Authenticode, SmartScreen trên Desktop, giấy phép production thật trong CI, 21 mục License Center, Artifact Attestation bắt buộc (V4.0 không yêu cầu; bước chứng thực vẫn chạy trong workflow).

## Bộ cài phát hành
- Phiên bản: **1.13.1** (Stable nội bộ, chưa ký Authenticode)
- Commit nguồn: `b624ed1cdb8bf6d1022d3f3413c4bdbb13cda028` (merge PR #92)
- CI trên commit: run `48238498085` (5/5 xanh; job `audit` kẹt trạng thái `in_progress` phía GitHub nên đã chạy lại một lần, kết quả `success`)
- Release (Windows) `publish=true`: run `48242454226` (lần đầu `48240814507` bị cổng CI chặn do lỗi trạng thái `audit` nói trên; không phát hành gì)
- Bộ cài: https://github.com/saoluucvhak-pixel/HAK_VC_NB/releases/download/v1.13.1/DGVC-Setup-1.13.1.exe — 111.764.636 byte
- SHA-256: `0ced563b0ff4161b91f765b55cb6cda238930d162cbf51300da9034d1a592e0a` (khớp tệp `.sha256` trong log dựng và `digest` do GitHub tính cho tài liệu đính kèm)
- Ứng viên `publish=false` trước đó (run `48234678000`, SHA-256 `3c0943ec…1157`) là bản dựng khác, KHÔNG phải bản phát hành.
- Kiểm bộ cài tải về: NOT_RUN (máy chủ blob của GitHub bị chặn trong phiên); đối chiếu bằng `digest` của GitHub.
