# Tiến độ DGVC — Ứng viên V1.13.0 (PR #87)

> **[LỊCH SỬ — ĐÃ THAY BỞI `HAK_ACCEPTANCE.md` VÀ `docs/PHAT_HANH_1.13.1.md`]** Tài liệu này thuộc các đợt V3.3 / ứng viên EXE #6, #10 và chỉ giữ để tham chiếu. Không dùng SHA-256 hoặc kết luận trong đây để triển khai; số hiệu hiện hành nằm ở `HAK_ACCEPTANCE.md`, `CHANGELOG.md` và Release của GitHub.

## Cập nhật 08/12/2026 — Pre-release nội bộ v1.13.0

| Hạng mục | Trạng thái | Bằng chứng |
|---|---|---|
| Quyền tạo Release | **BỊ CHẶN ở phiên cloud** (`HTTP 403: Creating, editing, or deleting releases is not permitted for this session type`); repo không có Ruleset, `permissions.admin=true` | lệnh `gh release create` ngày 08/12/2026 |
| Workflow phát hành có kiểm soát | Đã viết, đang chờ merge | PR #89, `.github/workflows/publish-prerelease.yml` (workflow_dispatch, GITHUB_TOKEN `contents: write` trong job, tái dùng artifact, không build lại) |
| Pre-release `v1.13.0` | **CHƯA TẠO** | thao tác còn lại của chủ sở hữu: merge PR #89 → Actions → *Publish Pre-release (kiểm soát)* → Run workflow |
| Auto Updater | PASS (test) | `app/tests/update.updater.test.js` 4/4; `/releases/latest` hiện = `v1.12.0` |
| Đối tượng (EXE #10) | commit dựng `51d9be07…`, run `48054486986`, artifact `16165028987`, SHA-256 `bcc1788c8f35acbe25af71252e6cacefdf7f9f17e2501c1d6d0143bdab83b8bf` (thay EXE #6 `356e3f16…`) | `docs/KET_QUA_THUC_THI_P0_08-12-2026.md` |


Ứng viên phát hành **1.13.0** (`DGVC-Setup-1.13.0.exe`, `publish=false`) trên issue [#86](https://github.com/saoluucvhak-pixel/HAK_VC_NB/issues/86) / nhánh PR [#87](https://github.com/saoluucvhak-pixel/HAK_VC_NB/pull/87), nâng cấp từ baseline production **1.12.0** (`ad730af4a01cec33b10b06ad482c2e9933db7e75`, `SHA-256: 918c6cb01c04b4cfaa969efaf3b31fa5725374d4186ef4ec5e9a1b6f6ff708e6`; checkpoint kiểm định `7c62459` `DGVC-Setup-1.12.0.exe` được lưu giữ đối chiếu).

| Hạng mục | Trạng thái | Kết quả thực hiện và bằng chứng |
|---|---|---|
| **VCNB-D01 (Phiên bản)** | PASS | Cập nhật `app/package.json`, `app/package-lock.json`, `app/installer/dgvc.nsi`, `README.md` lên `1.13.0`; bổ sung `docs/PHAT_HANH_1.13.0.md`, `CHANGELOG.md`, `BUILD_INFO.json` và `SHA256SUMS.txt` trong `.github/workflows/release.yml` (`publish=false`). Giữ nguyên `PRODUCT='com.hakgroup.dgvc'`, `appId='vn.hakgroup.dgvc'`, HAK V4, khóa chính thức. |
| **G0 (Ownership, Ổ ngoài & `TC-58`)** | PASS (mô phỏng ổ + OS `subst`; thiếu USB vật lý) | Bổ sung `dgvc-config.json.lkg`, fail-closed `machine-state.json`, `preflightFolder`, khóa ghi giữa phiên + OS `subst` unmount (`TC-18`), tombstone `removeCompany` + `ATTACH`, và rollback nguyên tử `AppContext.init()` toàn pha (`TC-58`) trên JSON & SQLite. |
| **G1 (Bảo mật, `TC-63` & `LC-17/48`)** | PARTIAL (đạt kỹ thuật QA/V4; HAKR1 prod OFF theo `VCNB-D05`) | Chuẩn hóa Install Admin (`InstallAuth.cs`), IPC 90+ route, dual-auth `licenseUpdate`, tự vá `firstAdminInstalls` & bền lockout (`TC-63`), neo mốc `clockAnchor` chặn xóa `clock.hakclk` (`TC-71`, `LC-48`), cô lập 3 công ty `LC-17`. |
| **G2 (Nghiệp vụ, Contrast & Poppler `VCNB-28`)** | PASS | `ĐH → HAKQN → HAK → ĐH`, `D.navEpoch`, `verify:seed` = `TẤT CẢ KHỚP EXCEL`, `ui.contrast-scan` (0 lỗi 8 theme), `test:electron:win` 5/5 & Ubuntu CI `47605893148` (`0 skipped` với Poppler `pdftotext`). |
| **G3 (Bộ cài & Harness `qa-production-upgrade`)** | PARTIAL / BLOCKED (`TC-66/LC-16/RC-59`) | Đã chạy xanh CI `47667463116` (5/5) + Windows `47667462663` (6/6, artifact `15995832234`) trên SHA ứng viên `da0b5af` (kế thừa mốc `d3b7a93`: `47605893148`, `47605890229`, `15970115241`); cấu hình `.github/qa/production-upgrade.json` & `.github/workflows/qa-production-upgrade.yml` chạy preflight và chờ `ownerGate=true` niêm phong `HAKSEAL1` để chốt `1.12.0 → 1.13.0` đã kích hoạt thật. |
| **KCS cuối: 6 phát hiện còn mở** | PASS (mã + test; KCS độc lập 6/6 ĐÓNG trên `d2cb383`; CI đầy đủ xanh trên SHA cuối `92852eb`; Setup dựng lại `publish=false` run `47730699849`, EXE SHA-256 `f8c1230a6b87169b8b936f9732a71e9c2bbbfff90ff2ce1cde561d347207b620`, `BUILD_INFO.gitSha`=`92852eb`, preflight QA đạt) | Xem `docs/KCS_SAU_PHAT_HIEN_1.13.0.md`: localStorage theo công ty, `storageUpgrade` theo công ty, race `firstAdminOpen`, UI phục hồi `.lkg`, tiền tố băm `AUDIT_LOG`, định danh tiến trình restore (PID). |
| **Phạm vi nghiệm thu A/B/C & kênh cấp phép v2** | PASS (tài liệu + test) | `docs/HAK_PHAM_VI_NGHIEM_THU_1.13.0.md` (SOURCE/QA/PRODUCTION; production chỉ còn 6 tiêu chí gói một phiên), `docs/HAK_QA_OWNER_CHANNEL.md` (HAKSEAL1 v2: AAD theo phiên, kiểm `session/reqHash/exp/nonce`, chịu footer GitHub, khóa SHA khi dispatch, check-run preflight = `neutral`), `docs/HAK_GAP_PACKET_LICENSE_CENTER.md`; `tests/hak-channel.test.js` 4/4; `npm test` 656/661 đạt, 0 lỗi, 5 bỏ qua. Chưa chạy owner-mode thật; chưa mở phiên cấp phép nào sau khi dừng vòng lặp build–cấp phép. |
| **G4 / G5 (Chốt SHA cuối & `O07/O08`)** | PARTIAL / BLOCKED | Chuẩn hóa ma trận **210 tiêu chí tách dòng riêng (`116 PASS, 69 PARTIAL, 21 NOT_RUN, 0 BLOCKED, 4 N/A`; TC-66/LC-16/RC-59/TC-08 PASS nhờ run production owner-mode 47727928882 trên ứng viên SHA `42be968`, EXE SHA-256 `3b67ef1b6e361c5ba39e866fcf6b1a093af621bc85bd30c057b86f03b3bfe704`)**; tái chạy CI Ubuntu + `Release (Windows) (publish=false)` + `qa-production-upgrade` preflight trên exact HEAD SHA cuối trước KCS & xin duyệt `O07/O08`. |

Chi tiết hồ sơ: [HAK_IMPLEMENTATION_MANIFEST.json](HAK_IMPLEMENTATION_MANIFEST.json), [HAK_CONFORMANCE_REPORT.md](HAK_CONFORMANCE_REPORT.md), [HAK_ACCEPTANCE_MATRIX.md](HAK_ACCEPTANCE_MATRIX.md), [PHAT_HANH_1.13.0.md](docs/PHAT_HANH_1.13.0.md), [CHANGELOG.md](CHANGELOG.md).

## Ứng viên chốt tạm: `da0b5afa1abad3cb547e3a4d3fb3151ef8be7978` (chờ KCS cuối)
- CI PR `47667463116` (5/5 success) và Release (Windows) `publish=false` `47667462663` (candidate-ci 5/5 + windows success), artifact `15995832234`.
- `DGVC-Setup-1.13.0.exe` SHA-256 `84a7796b03e1d97f60e71c915c80844e07b5d59451db879dfce896eaee53673b` (111,353,623 byte), `app.asar` `071ef2a215eee6442483779e85b19303eabe92ba3d739165ec717006987c5e01`; `BUILD_INFO.gitSha` = SHA nguồn, `signed:false`, `hakr1Production:false`; khóa công khai chính thức, không QA bypass.
- QA preflight dispatch `47669296945` trên đúng SHA: baseline 1.12.0 → 1.13.0, repair, rollback đều đạt; kết luận check-run **neutral** (không phải bằng chứng production).
- Sửa lỗi thật sau KCS: sổ công ty đồng bộ loại kho sau JSON↔SQLite; rollback `init` chờ tác vụ nền + đồng bộ `.lkg` + chặn ghi sau `close()`; import `AppError` trong `main.js`; harness owner-mode (giữ phiên HAK4, `complete`, dấu vân tay theo bảng).
- `TC-66/LC-16/RC-59` (và phần production của `TC-08/30/71`) vẫn **BLOCKED**: chưa có bản 1.12.0 production đã kích hoạt thật; không dùng kênh Issue theo chỉ đạo.
