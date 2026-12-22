'use strict';
/**
 * Tự cập nhật qua GitHub Releases (không cần Internet để chạy app; chỉ khi người dùng kiểm tra / đồng ý mới tải).
 *  - Hỏi bản mới nhất của repo phát hành, so phiên bản, chọn bộ cài DGVC-Setup-<ver>.exe và file .sha256 đi kèm.
 *  - Chỉ tải qua HTTPS từ máy chủ GitHub; kiểm tra kích thước tối đa; so SHA-256 với file .sha256 của chính bản phát hành.
 *  - Bộ cài CHƯA ký số: SHA-256 chỉ chống tải hỏng / sai file, KHÔNG thay thế chữ ký số. Giấy phép HAK vẫn được kiểm ở lần mở sau cập nhật.
 * Không phụ thuộc Electron để kiểm thử được; `fetchImpl` cho phép giả lập mạng.
 */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { pipeline } = require('node:stream/promises');

const REPO = 'saoluucvhak-pixel/HAK_VC_NB';
const API_HOSTS = new Set(['api.github.com']);
const DOWNLOAD_HOSTS = new Set(['github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com']);
const MAX_SETUP_BYTES = 400 * 1024 * 1024;
const SETUP_NAME = /^DGVC-Setup-(\d+\.\d+\.\d+)\.exe$/;

/** So phiên bản dạng x.y.z: >0 khi a mới hơn b. Chuỗi không hợp lệ → ném lỗi. */
function compareVersions(a, b) {
  const p = (v) => { const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(v).trim()); if (!m) throw new Error(`Phiên bản không hợp lệ: ${v}`); return m.slice(1).map(Number); };
  const [x, y] = [p(a), p(b)];
  for (let i = 0; i < 3; i += 1) if (x[i] !== y[i]) return x[i] > y[i] ? 1 : -1;
  return 0;
}

function assertHost(url, hosts) {
  const u = new URL(url);
  if (u.protocol !== 'https:' || !hosts.has(u.hostname)) throw new Error(`Địa chỉ tải không được phép: ${u.hostname}`);
  return u;
}

/** Phân tích JSON của /releases/latest → { version, setup:{name,url,size}, sha256Url, notes } hoặc null nếu không có bộ cài hợp lệ. */
function parseRelease(json) {
  if (!json || typeof json !== 'object' || json.draft || json.prerelease) return null;
  const assets = Array.isArray(json.assets) ? json.assets : [];
  const setup = assets.find((a) => a && SETUP_NAME.test(a.name || ''));
  if (!setup) return null;
  const version = SETUP_NAME.exec(setup.name)[1];
  const sha = assets.find((a) => a && a.name === `${setup.name}.sha256`);
  if (!sha) return null; // không có SHA-256 → không tự cài
  assertHost(setup.browser_download_url, DOWNLOAD_HOSTS); assertHost(sha.browser_download_url, DOWNLOAD_HOSTS);
  if (!Number.isSafeInteger(setup.size) || setup.size <= 0 || setup.size > MAX_SETUP_BYTES) return null;
  return { version, tag: json.tag_name || `v${version}`, setup: { name: setup.name, url: setup.browser_download_url, size: setup.size }, sha256Url: sha.browser_download_url, notes: String(json.body || '').slice(0, 4000) };
}

/** Kiểm bản mới. Trả { current, latest, available, release|null }. */
async function checkForUpdate({ currentVersion, fetchImpl = globalThis.fetch, repo = REPO } = {}) {
  const url = `https://api.github.com/repos/${repo}/releases/latest`;
  assertHost(url, API_HOSTS);
  const res = await fetchImpl(url, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'DGVC-updater' }, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`Không hỏi được bản phát hành (HTTP ${res.status})`);
  const release = parseRelease(await res.json());
  if (!release) return { current: currentVersion, latest: null, available: false, release: null };
  return { current: currentVersion, latest: release.version, available: compareVersions(release.version, currentVersion) > 0, release };
}

function parseSha256(text, name) {
  const line = String(text).split(/\r?\n/).find((l) => l.trim());
  const m = /^([0-9a-fA-F]{64})\s+\*?(.+)$/.exec((line || '').trim());
  if (!m || path.basename(m[2].trim()) !== name) throw new Error('File SHA-256 của bản phát hành không hợp lệ.');
  return m[1].toLowerCase();
}

/** Tải bộ cài vào `dir`, kiểm kích thước + SHA-256. `onProgress(done,total)` tùy chọn. Trả đường dẫn file. */
async function downloadUpdate(release, dir, { fetchImpl = globalThis.fetch, onProgress } = {}) {
  const shaRes = await fetchImpl(release.sha256Url, { headers: { 'User-Agent': 'DGVC-updater' }, signal: AbortSignal.timeout(30000) });
  if (!shaRes.ok) throw new Error(`Không tải được SHA-256 (HTTP ${shaRes.status})`);
  assertHost(shaRes.url || release.sha256Url, DOWNLOAD_HOSTS);
  const expected = parseSha256(await shaRes.text(), release.setup.name);
  const res = await fetchImpl(release.setup.url, { headers: { 'User-Agent': 'DGVC-updater' }, signal: AbortSignal.timeout(30 * 60 * 1000) });
  if (!res.ok || !res.body) throw new Error(`Không tải được bộ cài (HTTP ${res.status})`);
  assertHost(res.url || release.setup.url, DOWNLOAD_HOSTS);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, release.setup.name); const tmp = `${file}.part`;
  const hash = crypto.createHash('sha256'); let size = 0;
  const out = fs.createWriteStream(tmp);
  const closed = new Promise((resolve) => out.once('close', resolve));
  try {
    await pipeline(res.body, async function* (source) {
      for await (const chunk of source) {
        size += chunk.length;
        if (size > release.setup.size || size > MAX_SETUP_BYTES) throw new Error('Bộ cài tải về lớn hơn khai báo.');
        hash.update(chunk);
        yield chunk;
        if (onProgress) onProgress(size, release.setup.size);
      }
    }, out);
    await closed;
    if (size !== release.setup.size) throw new Error('Bộ cài tải về thiếu dữ liệu.');
    if (hash.digest('hex') !== expected) throw new Error('SHA-256 của bộ cài tải về không khớp — không cài.');
    fs.renameSync(tmp, file);
    return file;
  } catch (error) {
    // Khi nguồn lỗi sớm, tệp tạm vẫn có thể đang được mở ở luồng ghi.
    out.destroy();
    await closed;
    try { fs.rmSync(tmp, { force: true }); } catch { /* giữ lỗi tải gốc */ }
    throw error;
  }
}

module.exports = { compareVersions, parseRelease, checkForUpdate, downloadUpdate, parseSha256, REPO, MAX_SETUP_BYTES };
