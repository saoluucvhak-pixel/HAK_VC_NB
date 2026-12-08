# Xử lý cảnh báo `npm audit` — DGVC 1.13.0

Phạm vi: `app/` (kể cả devDependencies). Lệnh gốc: `cd app && npm ci && npm audit --json`.

## Kết quả

| | Trước | Sau |
|---|---|---|
| `npm audit` (đầy đủ) | 8 (1 critical, 1 high, 6 moderate) | **0** |
| `npm audit --omit=dev --audit-level=high` | 0 | **0** |
| `npm test` | 721 pass / 0 fail / 5 skip | 721 pass / 0 fail / 5 skip |

Không có ngoại lệ nào được đề xuất: cả 8 cảnh báo đều được khắc phục bằng nâng cấp/override.

## Bảng từng advisory

Cột "Trong EXE?" xác minh bằng: `build.files` trong `app/package.json` (chỉ `main/ renderer/ shared/ resources/ ...`), `npm ls --omit=dev --all`, cờ `dev` trong `package-lock.json`, và danh sách `app.asar` dựng thử (`electron-builder --linux dir`) — không có `tar`, `cross-spawn`, `electron-builder`, `app-builder-lib`, `builder-util` trong asar.

| # | Gói | Mức | Đường phụ thuộc | Trong EXE? | Hành động | Kết quả | Còn lại |
|---|---|---|---|---|---|---|---|
| 1 | `tar` 7.5.23 (<8.0.2) | high | electron-builder → app-builder-lib → tar; và → @electron/rebuild → node-gyp → tar | Không (devDependency, lock `dev:true`) | `overrides.tar = ^8.1.5` (Node >=22, CI đã dùng Node 22) | tar 8.1.5, audit hết | Không |
| 2 | `cross-spawn` 7.0.6 (<7.1.1) | critical | electron-builder → builder-util; → app-builder-lib → @electron/rebuild → @malept/cross-spawn-promise | Không (dev) | `overrides.cross-spawn = ^7.1.2` | cross-spawn 7.1.2 | Không |
| 3 | `minimatch` 10.2.6 (app-builder-lib) | moderate | electron-builder → app-builder-lib | Không (dev) | `overrides.app-builder-lib.minimatch = ^11.0.11` (API `Minimatch` dùng nguyên) | 11.0.11 | Không |
| 4 | `minimatch` 9.0.9 (@electron/universal) | moderate | electron-builder → app-builder-lib → @electron/universal | Không (dev; chỉ dùng cho macOS universal) | `overrides.@electron/universal.minimatch = ^11.0.11` (chỉ dùng named export `minimatch`) | 11.0.11 | Không |
| 5 | `@electron/universal` | moderate | (hệ quả của #3/#4) | Không | Hết cảnh báo sau #4 | OK | Không |
| 6 | `app-builder-lib` | moderate | (hệ quả của #3/#4) | Không | Nâng `electron-builder` ^26.18.0 -> ^26.18.1 (+ override trên) | 26.18.1 | Không |
| 7 | `dmg-builder` | moderate | (hệ quả) | Không | Như #6 | OK | Không |
| 8 | `electron-builder` / `electron-builder-squirrel-windows` | moderate | trực tiếp (devDependency) | Không | Như #6 | OK | Không |

(npm audit tính 8 mục: tar, cross-spawn, minimatch, @electron/universal, app-builder-lib, dmg-builder, electron-builder, electron-builder-squirrel-windows; bảng gộp các mục hệ quả.)

`minimatch` 11.0.11 (top-level) và 5.1.9 (exceljs → archiver → readdir-glob) có trong EXE nhưng KHÔNG đổi và không bị cảnh báo.

## Rủi ro thực tế của công cụ build (không coi là vô hại)

`tar`, `cross-spawn`, `minimatch` chạy trên CI runner/máy dựng EXE, có thể xử lý dữ liệu tải về (gói Electron, node-gyp headers) và đường dẫn glob. Rủi ro cụ thể: giải nén tar độc hại ghi/tạo symlink ngoài thư mục đích; cross-spawn command/argument injection trên Windows khi gọi batch file (runner Windows của release); ReDoS/DoS ở minimatch. Vì vậy vẫn vá, dù không nằm trong EXE.

## Ảnh hưởng tới EXE

- Dependency PRODUCTION: **không đổi** — `npm ls --omit=dev --all` trước/sau giống hệt (diff rỗng); `adm-zip`, `exceljs` và cây con giữ nguyên.
- Chỉ đổi devDependency/overrides/lockfile (toolchain dựng). Nội dung `app.asar` không đổi về mặt dependency, nhưng vì toolchain dựng đổi (electron-builder 26.18.1), EXE đã nghiệm thu (SHA-256 356e3f16…4ee0, dựng từ d0329b8) vẫn là artifact hợp lệ; chỉ khi dựng lại mới dùng toolchain mới. Việc dựng lại là quyết định của chủ sở hữu; không bắt buộc về mặt dependency production.

## Kiểm chứng

- `cd app && npm ci && npm audit` -> `found 0 vulnerabilities`
- `npm audit --omit=dev --audit-level=high` -> `found 0 vulnerabilities`
- `electron-builder --linux dir --x64` chạy qua bước rebuild/packaging/asar với toolchain mới (Windows NSIS/signing không thử được trên Linux; nên chạy workflow release trên runner Windows trước khi phát hành).
- Rà soát lại overrides khi electron-builder 27 ổn định (gỡ các override tar/cross-spawn/minimatch nếu upstream đã nâng) — hạn: trước 1.14.0.
