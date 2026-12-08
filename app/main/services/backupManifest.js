'use strict';
const path = require('node:path');

const crypto = require('node:crypto');
const { AppError } = require('../../shared/errors');
const { PRODUCT } = require('../licensing/product');
const { version } = require('../../package.json');

const NAME = 'backup-manifest-v2.json';
const sha = (data) => crypto.createHash('sha256').update(data).digest('hex');
const fail = (message) => { throw new AppError('INTEGRITY_ERROR', message); };
const reservedName = /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i;
const safeName = (name) => !/[\\:\x00-\x1f]/.test(name) && name.split('/').every((part) => part && part !== '.' && part !== '..' && !/[<>"|?*]/.test(part) && !/[. ]$/.test(part) && !reservedName.test(part));

function payload(zip) {
  const seen = new Set();
  const files = Object.create(null);
  for (const entry of zip.getEntries()) {
    if (entry.isDirectory) continue;
    const name = entry.entryName;
    const key = name.toLowerCase();
    if (!safeName(name) || seen.has(key)) fail('Bản sao lưu chứa đường dẫn không hợp lệ hoặc trùng nhau.');
    seen.add(key);
    if (name === NAME) continue;
    const data = entry.getData();
    files[name] = { sha256: sha(data), size: data.length };
  }
  return files;
}

function addManifest(zip, identity, createdAt, storageFormat) {
  const files = payload(zip);
  const data = { version: 2, productId: PRODUCT, appVersion: version, createdAt,
    scope: 'company-store-with-sidecars', origin: { installId: identity.installId, storageFormat }, ...identity, files };
  zip.addFile(NAME, Buffer.from(JSON.stringify(data)));
}

function verifyManifest(zip, identity, storageFormat) {
  const raw = zip.readFile(NAME);
  if (!raw) return;
  const files = payload(zip);
  let data;
  try { data = JSON.parse(raw.toString('utf8')); } catch { fail('Manifest V2 của bản sao lưu không đọc được.'); }
  if (data?.version !== 2 || data.productId !== PRODUCT || !/^\d+\.\d+\.\d+$/.test(data.appVersion)
      || !Number.isFinite(Date.parse(data.createdAt)) || data.scope !== 'company-store-with-sidecars'
      || data.origin?.storageFormat !== storageFormat || data.origin?.installId !== identity.installId
      || Object.keys(identity).some((key) => data[key] !== identity[key])) fail('Manifest V2 không khớp định danh hoặc nguồn của kho dữ liệu.');
  if (!data.files || Object.keys(data.files).length !== Object.keys(files).length
      || Object.entries(files).some(([name, meta]) => data.files[name]?.sha256 !== meta.sha256 || data.files[name]?.size !== meta.size)) {
    fail('Manifest V2 không khớp danh sách, dung lượng hoặc SHA-256 của tệp.');
  }
}

/** Đích `target` có nằm TRONG `root` không (so sánh theo path.relative nên thư mục anh em cùng tiền tố như `/a/b` và `/a/bc` không bị coi là bên trong). */
const isInside = (root, target) => { const rel = path.relative(path.resolve(root), path.resolve(target)); return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel); };

/**
 * Kiểm tra TOÀN BỘ tên entry của file zip TRƯỚC khi giải nén ra đĩa (Zip Slip): chặn `../`, đường dẫn tuyệt đối, `\\`, ổ đĩa, tên Windows dành riêng,
 * trùng tên (không phân biệt hoa/thường) và đích nằm ngoài thư mục giải nén. File zip là dữ liệu không tin cậy (có thể do người khác gửi).
 */
function assertSafeEntries(zip, root, what = 'File nén') {
  const seen = new Set();
  for (const entry of zip.getEntries()) {
    const raw = String(entry.entryName);
    const name = entry.isDirectory ? raw.replace(/\/+$/, '') : raw;
    const key = name.toLowerCase();
    if (!name || !safeName(name) || seen.has(key) || !isInside(root, path.join(root, ...name.split('/')))) fail(`${what} chứa đường dẫn không hợp lệ hoặc trùng nhau.`);
    seen.add(key);
  }
}

module.exports = { addManifest, verifyManifest, safeName, isInside, assertSafeEntries };
