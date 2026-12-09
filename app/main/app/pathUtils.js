'use strict';
/** Tiện ích đường dẫn + kiểm tra sổ công ty của AppContext (tách từ AppContext.js; hành vi không đổi). */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { AppError } = require('../../shared/errors');

const COMPANY_REGISTRY_VERSION = 1;
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isRegistryMst = (value) => typeof value === 'string' && /^\d{10}(?:-?\d{3})?$/.test(value);

function assertSafePathInput(p) {
  const s = String(p == null ? '' : p).trim();
  if (!s || s.includes('\0')) throw new AppError('VALIDATION_FAILED', 'Đường dẫn thư mục dữ liệu không hợp lệ.');
  if (/^\\\\[.?]\\/.test(s)) throw new AppError('VALIDATION_FAILED', 'Không hỗ trợ đường dẫn thiết bị Windows cho thư mục dữ liệu.');
  return s;
}

function canonicalPath(p) {
  const raw = assertSafePathInput(p);
  const resolved = path.resolve(raw);
  const missing = [];
  let probe = resolved;
  while (!fs.existsSync(probe)) {
    const parent = path.dirname(probe);
    if (parent === probe) break;
    missing.unshift(path.basename(probe));
    probe = parent;
  }
  let realBase = probe;
  if (fs.existsSync(probe)) {
    try { realBase = fs.realpathSync.native ? fs.realpathSync.native(probe) : fs.realpathSync(probe); } catch { realBase = probe; }
  }
  return missing.length ? path.join(realBase, ...missing) : realBase;
}

function canonicalCompareKey(p) {
  const norm = canonicalPath(p);
  return process.platform === 'win32' ? norm.toLowerCase() : norm;
}

function pathsOverlap(a, b) {
  const ka = canonicalCompareKey(a);
  const kb = canonicalCompareKey(b);
  const withSep = (x) => (x.endsWith(path.sep) ? x : x + path.sep);
  return ka === kb || ka.startsWith(withSep(kb)) || kb.startsWith(withSep(ka));
}

function validateRegistry(config) {
  if (!isObject(config)) throw new AppError('VALIDATION_FAILED', 'Cấu hình DGVC phải là một đối tượng JSON.');
  const { companyRegistryVersion, companies } = config;
  if (companyRegistryVersion !== undefined && companyRegistryVersion !== COMPANY_REGISTRY_VERSION) {
    throw new AppError('VALIDATION_FAILED', 'Phiên bản sổ công ty không được hỗ trợ. Dùng phiên bản DGVC tương thích.');
  }
  if (companies === undefined) return;
  if (!isObject(companies)) throw new AppError('VALIDATION_FAILED', 'Danh sách công ty trong cấu hình không hợp lệ.');
  const seenPaths = [];
  for (const [mst, company] of Object.entries(companies)) {
    if (!/^\d{10}(?:\d{3})?$/.test(mst) || !isObject(company) || company.mst !== mst ||
        typeof company.name !== 'string' || typeof company.dataFolder !== 'string' || !company.dataFolder.trim() ||
        !['', 'json', 'sqlite', undefined].includes(company.storage) ||
        !['ACTIVE', 'REMOVED', undefined].includes(company.status) ||
        (company.removedAt !== undefined && typeof company.removedAt !== 'string') ||
        (company.databaseId !== undefined && (typeof company.databaseId !== 'string' || !company.databaseId.trim())) ||
        (company.canonicalPath !== undefined && typeof company.canonicalPath !== 'string')) {
      throw new AppError('VALIDATION_FAILED', 'Có hồ sơ công ty không hợp lệ trong cấu hình DGVC.');
    }
    for (const prev of seenPaths) {
      if (pathsOverlap(company.dataFolder, prev.dataFolder)) {
        throw new AppError('VALIDATION_FAILED', `Thư mục dữ liệu của công ty ${mst} trùng hoặc lồng với công ty ${prev.mst}.`);
      }
    }
    seenPaths.push({ mst, dataFolder: company.dataFolder });
  }
}

/** Thư mục dữ liệu có nằm trong vùng đồng bộ / ổ mạng không? SQLite (WAL) cần `-shm` và không chịu được trình đồng bộ giữa chừng → không chuyển, chỉ cảnh báo. */
function syncFolderKind(p) {
  const candidates = [String(p || '')];
  try { if (p) candidates.push(canonicalPath(p)); } catch { /* đường dẫn chưa hợp lệ hoặc chưa truy cập được */ }
  for (const s of candidates) {
    if (/^\\\\/.test(s) || /^\/\//.test(s)) return 'NETWORK';
    const m = /(onedrive|google ?drive|dropbox|icloud|my drive|box sync)/i.exec(s);
    if (m) return m[1].toUpperCase().replace(/\s+/g, '');
  }
  return '';
}

function defaultDataFolder() {
  const docs = process.platform === 'win32' ? path.join(os.homedir(), 'Documents') : path.join(os.homedir(), 'Documents');
  return path.join(docs, 'DGVC_DATA');
}

module.exports = { assertSafePathInput, canonicalPath, canonicalCompareKey, pathsOverlap, validateRegistry, syncFolderKind, defaultDataFolder, isObject, isRegistryMst, COMPANY_REGISTRY_VERSION };
