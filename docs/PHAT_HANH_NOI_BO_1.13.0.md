> **[LỊCH SỬ — ĐÃ THAY BỞI `HAK_ACCEPTANCE.md` VÀ `docs/PHAT_HANH_1.13.1.md`]** Tài liệu này thuộc các đợt V3.3 / ứng viên EXE #6, #10 và chỉ giữ để tham chiếu. Không dùng SHA-256 hoặc kết luận trong đây để triển khai; số hiệu hiện hành nằm ở `HAK_ACCEPTANCE.md`, `CHANGELOG.md` và Release của GitHub.

> **Cập nhật 08/12/2026:** bản ứng viên #6 (SHA-256 `356e3f16…4ee0`) đã được THAY bằng ứng viên #10 (SHA-256 `bcc1788c8f35acbe25af71252e6cacefdf7f9f17e2501c1d6d0143bdab83b8bf`) vì có sửa lỗi nghiệp vụ/mẫu in và nâng cấp công cụ dựng; không ghi đè bộ cài nào đã phát hành (chưa có Release nào cho 1.13.0).

# Gói phát hành NỘI BỘ — DGVC 1.13.0 (bộ cài chưa ký số Authenticode — sử dụng nội bộ)

Căn cứ: điều chỉnh chỉ đạo O08 của chủ sở hữu (08/12/2026): DGVC là phần mềm quản lý nghiệp vụ, lập/xuất/in hồ sơ **dùng nội bộ**; không coi chứng chỉ Authenticode OV/EV hay USB Token ký thuế là điều kiện bắt buộc của phát hành nội bộ nếu chính sách an toàn thông tin của đơn vị không yêu cầu. Mọi bản DGVC từ 1.3.x đến 1.12.0 cũng phát hành chưa ký số (`docs/PHAT_HANH_1.3.1.md`, `release.yml`: `signed = $false`).

> **Công bố:** *Bộ cài chưa ký số Authenticode — sử dụng nội bộ.* Windows có thể hiển thị cảnh báo của SmartScreen/Trình duyệt. Tài liệu này **không hướng dẫn tắt hay vượt qua cơ chế bảo vệ của Windows**.

## 1. Đối tượng phát hành
| Hạng mục | Giá trị |
|---|---|
| Bộ cài | `DGVC-Setup-1.13.0.exe` — 111741116 byte |
| **SHA-256 (hash phát hành, bản chưa ký)** | `bcc1788c8f35acbe25af71252e6cacefdf7f9f17e2501c1d6d0143bdab83b8bf` |
| `app.asar` SHA-256 | xem `BUILD_INFO.json` (`appAsarSha256`) |
| Nguồn | mã dựng `51d9be073174da0b0321684cc49f3a50e253d23f` (nhánh `claude/intelligent-shannon-dlkabn`); workflow `publish-prerelease.yml` chỉ chạy khi mã sản phẩm tại commit `main` đích trùng mã dựng (diff `app/main renderer shared resources package*.json installer` rỗng) |
| Nguồn gốc artifact | Release run `48054486986` (`publish=false`), artifact `16165028987`, job windows `147436340237` |
| BUILD_INFO | `signed=false`, `hakr1Production=false`, `appId=vn.hakgroup.dgvc`, `product=com.hakgroup.dgvc`, `baselineVersion=1.12.0` |
| Attestation | **CÓ** — GitHub Artifact Attestation (SLSA provenance v1) do `release.yml` run 48054486986 tạo cho đúng bộ cài; `gh attestation verify` trên Windows Runner: exit 0, subject SHA-256 khớp, commit nguồn `ca3101c…`, log Rekor (run `qa-windows-signature` 48034208545) |

Hash trên là hash của chính tệp được phát hành (không có bước ký sau). Nếu sau này ký Authenticode thì tệp ký là **một tệp khác** với SHA-256 khác (xem `docs/QUY_TRINH_KY_AUTHENTICODE_1.13.0.md`).

## 2. Cổng bắt buộc — phát hành nội bộ và phát hành rộng rãi
| Cổng | Nội bộ | Rộng rãi | Trạng thái 1.13.0 |
|---|:-:|:-:|---|
| CI trên HEAD cuối (test, test-sqlite, electron, quality, audit) | ✔ | ✔ | ĐẠT — `a594baf` run 48003921299; `main` `885d246` run 48007505328 |
| Audit production = 0 | ✔ | ✔ | ĐẠT (`npm audit --omit=dev --audit-level=high`) |
| Zip Slip/Excel/ZIP đối kháng | ✔ | ✔ | ĐẠT (7/7, RED/GREEN) |
| Owner-mode trên đúng EXE (giấy phép HAK thật) | ✔ | ✔ | ĐẠT 113/113 (run 47999869018); rehearsal 118/118 |
| TC-30 / TC-71 | ✔ | ✔ | PASS CÓ ĐIỀU KIỆN (giới hạn mục 5) |
| KCS độc lập trên đúng EXE | ✔ | ✔ | ĐẠT CÓ ĐIỀU KIỆN (`docs/KCS_SAU_PHAT_HIEN_1.13.0.md`) |
| SHA-256 tự tính độc lập từ artifact | ✔ | ✔ | ĐẠT (`356e3f16…4ee0`; `app.asar` khớp BUILD_INFO; 131 tệp main/renderer/shared khớp nguồn) |
| Rollback plan | ✔ | ✔ | mục 4 |
| **Ký Authenticode + timestamp** | **không bắt buộc** (nếu chính sách ATTT đơn vị không yêu cầu) | khuyến nghị / theo chính sách | **NOT_RUN — chưa thực hiện** |
| **SmartScreen/reputation** | không áp dụng | khuyến nghị | **NOT_RUN — chưa thực hiện** |
| License Center 21 mục | giữ NOT_RUN | giữ NOT_RUN | NOT_RUN (không nâng thành PASS) |

Tiêu chuẩn Group Master V3.3 / Development Master V1.0 **không nằm trong các kho agent truy cập được** nên agent không đối chiếu được điều khoản; ngoại lệ giới hạn pre-release nội bộ: `docs/NGOAI_LE_AUTHENTICODE_PRERELEASE_NOI_BO_1.13.0.md`. Ma trận `HAK_ACCEPTANCE_MATRIX.md` và `HAK_CONFORMANCE_REPORT.md` chỉ ghi "ký số theo policy". Nếu tiêu chuẩn gốc quy định Authenticode bắt buộc cho mọi bản phát hành: chủ sở hữu cần phê duyệt **ngoại lệ phạm vi nội bộ** hoặc sửa tiêu chuẩn (đề nghị nêu mã điều khoản trong biên bản). Ngoại lệ đề nghị: *"DGVC 1.13.0 phát hành nội bộ không bắt buộc ký Authenticode; chỉ phát hành rộng rãi mới bắt buộc."*

## 3. Cài đặt (nội bộ)
1. Nhận bộ cài **từ kênh nội bộ do HAK chỉ định** (không tải từ nguồn không rõ).
2. **Đối chiếu SHA-256 trước khi chạy:**
   ```powershell
   (Get-FileHash .\DGVC-Setup-1.13.0.exe -Algorithm SHA256).Hash.ToLower()
   # phải bằng: bcc1788c8f35acbe25af71252e6cacefdf7f9f17e2501c1d6d0143bdab83b8bf
   ```
   Khác một ký tự → **dừng, không cài**, báo quản trị.
3. Sao lưu dữ liệu trước khi cài đè (Hệ thống → Sao lưu). Cài đè lên 1.12.0 giữ dữ liệu, tài khoản, `license.haklic`.
4. Nếu Windows hiện cảnh báo vì chưa ký số và anh/chị không chắc nguồn bộ cài: **dừng và liên hệ quản trị**. Chỉ tiếp tục theo quy định ATTT của đơn vị. Không tắt Windows Defender/SmartScreen để cài.
5. Mở lần đầu: kích hoạt theo HAK v4 (HAK4 → HAKA4 → `.haksetup`). Cài lại luôn tạo HAK4 mới (chính sách cấp phép giữ nguyên).

## 4. Phương án rollback
- Lỗi sau cài 1.13.0: cài lại `DGVC-Setup-1.12.0.exe` (SHA-256 `918c6cb01c04b4cfaa969efaf3b31fa5725374d4186ef4ec5e9a1b6f6ff708e6`); dữ liệu, `license.haklic` và bản sao lưu đã tạo được giữ (đã kiểm: cài đè từ bộ cài 1.12.0 thật, gỡ và cài lại giữ dữ liệu — bước production-candidate trong release run 48054486986 và preflight nâng cấp run 47983687777; ca nâng cấp trên hồ sơ production đã kích hoạt thật vẫn BLOCKED).
- Khôi phục dữ liệu từ bản sao lưu trước khi cài (`Hệ thống → Sao lưu/Khôi phục`, có kiểm SHA-256, tự tạo bản an toàn).
- Với bản đã phát hành trên GitHub: chuyển bản lỗi sang *pre-release*/draft hoặc xóa — bộ tự cập nhật đọc `/releases/latest` và bỏ qua draft/pre-release (`app/main/update/updater.js:35`) — để máy chưa nâng cấp không kéo bản lỗi; giữ nguyên `v1.12.0`.

## 5. Giới hạn công bố
- **Chưa ký số Authenticode**; SmartScreen/Authenticode **chưa kiểm** (NOT_RUN).
- TC-71: không chống snapshot toàn VM/OS; không có nguồn thời gian ngoài đáng tin cậy; cửa sổ hẹp sau khi nâng cấp từ 1.12.0; xóa `license.haklic` cần giấy phép HAK mới; chép lại đồng thời bản cũ `clock.hakclk` + `license.haklic` + `machine-state.json` không phát hiện được (lợi thế tối đa = thời gian đã trôi, không vượt hạn giấy phép).
- TC-30: kích hoạt lại chỉ kiểm cho công ty DH trên máy QA cách ly.
- 21 mục License Center: NOT_RUN. TC-66/LC-16/RC-59: BLOCKED (nâng cấp trên hồ sơ production thật).
- Audit đầy đủ (kể cả devDependencies) còn 8 cảnh báo công cụ dựng (1 cao `tar`, 1 nghiêm trọng `cross-spawn`, 6 trung bình), không vào bộ cài; rủi ro ở môi trường dựng.
- HAKR1/HAKRA1 production **TẮT**. Không đổi Product ID, App ID, khóa công khai, chính sách cấp phép.

## 6. Thủ tục tạo GitHub Release — ĐÚNG tệp đã nghiệm thu (không dựng lại)
**Không** chạy `release.yml` với `publish=true`: workflow dựng lại và sinh tệp khác (BUILD_INFO có `builtAtUtc`), SHA-256 sẽ khác bản đã nghiệm thu. Tạo release từ artifact `16165028987`:
```bash
# chạy từ GỐC repo HAK_VC_NB
R=saoluucvhak-pixel/HAK_VC_NB
gh run download 48054486986 -R $R -n DGVC-Setup-1.13.0 -D rel
echo "bcc1788c8f35acbe25af71252e6cacefdf7f9f17e2501c1d6d0143bdab83b8bf  rel/DGVC-Setup-1.13.0.exe" | sha256sum -c -
gh release create v1.13.0 -R $R rel/DGVC-Setup-1.13.0.exe rel/DGVC-Setup-1.13.0.exe.sha256 rel/SHA256SUMS.txt rel/BUILD_INFO.json \
  --target 885d24633b56873bec20f0b4be4781cf2726e80f --title "DGVC 1.13.0 — Bản thử nghiệm nội bộ, chưa ký số" \
  --notes-file docs/PHAT_HANH_NOI_BO_1.13.0.md --prerelease      # PRE-RELEASE (chủ sở hữu quyết định 08/12/2026): KHÔNG bỏ --prerelease, KHÔNG --latest
# khi quyết định triển khai rộng (bộ tự cập nhật bắt đầu thấy bản này):
# gh release edit v1.13.0 -R $R --prerelease=false --latest
```
Lưu ý quan trọng: ứng dụng 1.12.0+ **tự kiểm bản mới trên GitHub Releases** (`Trợ giúp → Kiểm tra bản cập nhật…`, tối đa 1 lần/24 giờ, kiểm SHA-256). Tạo release thường (không phải pre-release/draft) = trở thành `/releases/latest` và đẩy bản cập nhật tới mọi máy đang dùng 1.12.0; muốn phân phối nội bộ có kiểm soát trước, thêm `--prerelease` (bộ tự cập nhật bỏ qua) rồi gỡ cờ này khi quyết định triển khai rộng. Vì vậy bước tag/release là hành động ngoài, khó thu hồi, đã được chủ sở hữu quyết định: **chỉ tạo Pre-release**, không Stable, không `latest`.
