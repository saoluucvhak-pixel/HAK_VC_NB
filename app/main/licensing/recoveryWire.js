'use strict';
// Verifier-only adapter of HAK_BAOCAONGAY 4f325235 (HAKR1 / HAKRA1 QA contract).
// No issuer or signing path is shipped here.
const { createHash, createPublicKey, randomBytes, verify } = require('node:crypto');
const DOMAIN = 'hak-recovery-response-v1\n';
const PURPOSE = 'RESET_ADMIN_PASSWORD';
const SCOPE_KINDS = ['COMPANY_ADMIN', 'INSTALL_ADMIN'];
const REQUEST_TTL_S = 86400;
const RESPONSE_TTL_S = 900;
const GRANT_TTL_S = 300;
const SKEW_S = 60;
const B64 = /^[A-Za-z0-9_-]+$/;

class RecoveryError extends Error {
  constructor(code, message) { super(message || code); this.code = code; }
}
const fail = (code, message) => { throw new RecoveryError(code, message); };

// ---------- Mã hóa chuẩn tắc (canonical): JSON khóa sắp xếp, không khoảng trắng, chỉ số nguyên an toàn, chuỗi NFC ----------
function canonicalize(value) {
  if (value === null || value === undefined) fail('CANON_NULL', 'Không cho phép null/undefined.');
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value)) fail('CANON_NUMBER', 'Chỉ cho phép số nguyên an toàn.');
    return String(value);
  }
  if (typeof value === 'string') {
    if (value !== value.normalize('NFC')) fail('CANON_UNICODE', 'Chuỗi phải ở dạng NFC.');
    return JSON.stringify(value);
  }
  if (typeof value === 'boolean') fail('CANON_BOOLEAN', 'Không cho phép boolean.');
  if (Array.isArray(value)) return '[' + value.map(canonicalize).join(',') + ']';
  if (typeof value === 'object') {
    const keys = Object.keys(value).sort();
    return '{' + keys.map((key) => canonicalize(key) + ':' + canonicalize(value[key])).join(',') + '}';
  }
  return fail('CANON_TYPE', 'Kiểu dữ liệu không hỗ trợ.');
}
/** Đọc payload: văn bản PHẢI đúng bằng dạng chuẩn tắc của chính nó (loại khóa trùng, khoảng trắng, sai thứ tự khóa, số thực). */
function parseCanonical(text) {
  let value;
  try { value = JSON.parse(text); } catch { fail('PARSE', 'Payload không phải JSON.'); }
  if (canonicalize(value) !== text) fail('NOT_CANONICAL', 'Payload không ở dạng chuẩn tắc.');
  return value;
}
const b64 = (bytes) => Buffer.from(bytes).toString('base64url');
const unb64 = (text, length) => {
  if (typeof text !== 'string' || !B64.test(text)) fail('BASE64', 'Dữ liệu base64url không hợp lệ.');
  const bytes = Buffer.from(text, 'base64url');
  if (b64(bytes) !== text || (length && bytes.length !== length)) fail('BASE64', 'Dữ liệu base64url không hợp lệ.');
  return bytes;
};
const sha256b64 = (text) => b64(createHash('sha256').update(text, 'utf8').digest());
const keyId = (key) => b64(createHash('sha256').update((key.type === 'private' ? createPublicKey(key) : key).export({ type: 'spki', format: 'der' })).digest()).slice(0, 11);

// ---------- Kiểm tra trường ----------
const MST = /^\d{10}(-\d{3})?$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ID = /^[A-Za-z0-9-]{1,64}$/;
function requireScope(scope) {
  if (!scope || typeof scope !== 'object') fail('SCOPE', 'Thiếu phạm vi.');
  if (!SCOPE_KINDS.includes(scope.kind)) fail('SCOPE_KIND', 'Loại phạm vi không hỗ trợ.');
  const expected = scope.kind === 'COMPANY_ADMIN' ? ['accountId', 'companyId', 'databaseId', 'kind', 'mst'] : ['accountId', 'kind'];
  if (Object.keys(scope).sort().join() !== expected.join()) fail('SCOPE', 'Phạm vi có trường thừa hoặc thiếu.');
  if (typeof scope.accountId !== 'string' || !ID.test(scope.accountId)) fail('SCOPE_ACCOUNT', 'Mã tài khoản đích không hợp lệ.');
  if (scope.kind === 'COMPANY_ADMIN') {
    if (typeof scope.mst !== 'string' || !MST.test(scope.mst)) fail('SCOPE_MST', 'MST không đúng định dạng.');
    if (typeof scope.databaseId !== 'string' || !UUID.test(scope.databaseId)) fail('SCOPE_DB', 'databaseId không đúng định dạng.');
    if (typeof scope.companyId !== 'string' || !ID.test(scope.companyId)) fail('SCOPE_COMPANY', 'companyId không hợp lệ.');
  }
}
function requireRequest(request) {
  const keys = ['createdAt', 'expiresAt', 'installationId', 'machine', 'nonce', 'product', 'purpose', 'requestId', 'scope', 'type', 'v'];
  if (!request || Object.keys(request).sort().join() !== keys.join()) fail('REQUEST_FIELDS', 'Yêu cầu có trường thừa hoặc thiếu.');
  if (request.v !== 1 || request.type !== 'recovery-request') fail('REQUEST_TYPE', 'Sai loại/phiên bản yêu cầu.');
  if (request.purpose !== PURPOSE) fail('PURPOSE', 'Mục đích không được hỗ trợ.');
  if (typeof request.product !== 'string' || !/^com\.hakgroup\.[a-z0-9][a-z0-9.-]{0,63}$/.test(request.product)) fail('PRODUCT', 'Mã ứng dụng không hợp lệ.');
  for (const field of ['machine', 'installationId', 'requestId', 'nonce']) unb64(request[field], 16);
  if (!Number.isSafeInteger(request.createdAt) || request.createdAt <= 0) fail('CREATED_AT', 'createdAt không hợp lệ.');
  if (request.expiresAt !== request.createdAt + REQUEST_TTL_S) fail('EXPIRES_AT', 'Hạn yêu cầu phải đúng 24 giờ.');
  requireScope(request.scope);
}

// ---------- Bên yêu cầu (ứng dụng) ----------
function createRequest({ product, machine, installationId, scope, now, store, rng = randomBytes }) {
  const request = { v: 1, type: 'recovery-request', product, purpose: PURPOSE, machine, installationId, requestId: b64(rng(16)), nonce: b64(rng(16)), createdAt: now, expiresAt: now + REQUEST_TTL_S, scope };
  requireRequest(request);
  const canonical = canonicalize(request);
  // Mỗi tài khoản + phạm vi chỉ có MỘT yêu cầu hiệu lực: yêu cầu mới vô hiệu hóa yêu cầu cũ.
  for (const entry of store.pending.values()) if (entry.state === 'PENDING' && entry.accountKey === scope.kind + ':' + scope.accountId) entry.state = 'SUPERSEDED';
  store.pending.set(request.requestId, { canonical, state: 'PENDING', accountKey: scope.kind + ':' + scope.accountId });
  return { wire: 'HAKR1.' + b64(Buffer.from(canonical, 'utf8')), request, requestHash: sha256b64(canonical) };
}
function readRequestWire(wire) {
  if (typeof wire !== 'string' || !wire.startsWith('HAKR1.') || wire.length > 2048) fail('REQUEST_WIRE', 'Mã yêu cầu HAKR1 không hợp lệ.');
  const canonical = new TextDecoder('utf-8', { fatal: true }).decode(unb64(wire.slice(6)));
  const request = parseCanonical(canonical);
  requireRequest(request);
  return { request, canonical };
}

// ---------- Bên kiểm tra (ứng dụng) ----------
/** env = { product, machine, installationId, companyId, mst, database, accountActive(accountId) }; expected = { kinds } do bên gọi (capability của ứng dụng). Trả { grant, grantExpiresAt }. */
function verifyGrant({ publicKey, now, store, env, expected }, grantWire) {
  const parts = typeof grantWire === 'string' ? grantWire.split('.') : [];
  if (parts.length !== 3 || parts[0] !== 'HAKRA1' || grantWire.length > 4096) fail('GRANT_WIRE', 'Mã phản hồi HAKRA1 không hợp lệ.');
  const text = new TextDecoder('utf-8', { fatal: true }).decode(unb64(parts[1]));
  const signature = unb64(parts[2], 64);
  if (!verify(null, Buffer.from(DOMAIN + text, 'utf8'), publicKey, signature)) fail('SIGNATURE', 'Chữ ký không hợp lệ.');
  const grant = parseCanonical(text);
  const keys = ['expiresAt', 'installationId', 'issuedAt', 'kid', 'machine', 'product', 'purpose', 'requestHash', 'requestId', 'responseId', 'scope', 'type', 'v'];
  if (Object.keys(grant).sort().join() !== keys.join() || grant.v !== 1 || grant.type !== 'recovery-response') fail('GRANT_FIELDS', 'Phản hồi có trường thừa hoặc thiếu.');
  if (grant.kid !== keyId(publicKey)) fail('KEY_ID', 'Khóa cấp không khớp.');
  unb64(grant.responseId, 16);
  if (grant.purpose !== PURPOSE) fail('PURPOSE_MISMATCH', 'Phản hồi không đúng mục đích.');
  requireScope(grant.scope);
  if (!expected.kinds.includes(grant.scope.kind)) fail('CAPABILITY', 'Ứng dụng không hỗ trợ phạm vi khôi phục này.');
  // So với yêu cầu ĐANG CHỜ do chính ứng dụng lưu (không tin dữ liệu tự khai trong phản hồi).
  const pending = store.pending.get(grant.requestId);
  if (!pending) fail('NO_PENDING', 'Không có yêu cầu đang chờ cho phản hồi này (đã dùng hoặc không phải của máy này).');
  if (pending.state === 'SUPERSEDED') fail('REQUEST_SUPERSEDED', 'Yêu cầu đã bị thay bằng yêu cầu mới hơn.');
  if (pending.state !== 'PENDING') fail('REQUEST_CONSUMED', 'Yêu cầu đã được sử dụng.');
  if (sha256b64(pending.canonical) !== grant.requestHash) fail('REQUEST_HASH', 'Phản hồi thuộc yêu cầu khác.');
  const request = JSON.parse(pending.canonical);
  for (const field of ['product', 'purpose', 'machine', 'installationId', 'requestId']) if (grant[field] !== request[field]) fail('FIELD_MISMATCH', 'Trường ' + field + ' không khớp yêu cầu.');
  if (canonicalize(grant.scope) !== canonicalize(request.scope)) fail('SCOPE_MISMATCH', 'Phạm vi không khớp yêu cầu.');
  // So với môi trường hiện tại.
  if (grant.product !== env.product) fail('PRODUCT_MISMATCH', 'Sai sản phẩm.');
  if (grant.machine !== env.machine) fail('MACHINE_MISMATCH', 'Sai thiết bị.');
  if (grant.installationId !== env.installationId) fail('INSTALL_MISMATCH', 'Sai bản cài.');
  if (grant.scope.kind === 'COMPANY_ADMIN') {
    if (grant.scope.companyId !== env.companyId) fail('COMPANY_MISMATCH', 'Sai công ty.');
    if (grant.scope.mst !== env.mst) fail('MST_MISMATCH', 'Sai MST.');
    if (grant.scope.databaseId !== env.database) fail('DATABASE_MISMATCH', 'Sai cơ sở dữ liệu.');
  }
  if (!env.accountActive(grant.scope.accountId)) fail('ACCOUNT_MISSING', 'Tài khoản đích không còn là quản trị viên hoạt động.');
  // Thời hạn do ISSUER ký; đồng hồ máy cho lệch SKEW.
  if (now > request.expiresAt + SKEW_S) fail('REQUEST_EXPIRED', 'Yêu cầu đã quá 24 giờ. Tạo yêu cầu mới.');
  if (!Number.isSafeInteger(grant.issuedAt) || !Number.isSafeInteger(grant.expiresAt) || grant.expiresAt - grant.issuedAt > RESPONSE_TTL_S || grant.expiresAt <= grant.issuedAt) fail('LIFETIME', 'Thời hạn phản hồi quá dài hoặc không hợp lệ.');
  if (grant.issuedAt < request.createdAt - SKEW_S || grant.issuedAt > request.expiresAt + SKEW_S) fail('ISSUED_OUT_OF_WINDOW', 'Thời điểm cấp không hợp lệ so với yêu cầu.');
  if (grant.issuedAt > now + SKEW_S) fail('GRANT_FUTURE', 'Phản hồi chưa có hiệu lực.');
  if (now > grant.expiresAt + SKEW_S) fail('GRANT_EXPIRED', 'Phản hồi đã hết hạn (quá 15 phút). Tạo yêu cầu mới.');
  return { grant, grantExpiresAt: Math.min(now + GRANT_TTL_S, grant.expiresAt) };
}

function readGrantWire(grantWire, publicKey = null) {
  const parts = typeof grantWire === 'string' ? grantWire.split('.') : [];
  if (parts.length !== 3 || parts[0] !== 'HAKRA1' || grantWire.length > 4096) fail('GRANT_WIRE', 'Mã phản hồi HAKRA1 không hợp lệ.');
  const canonical = new TextDecoder('utf-8', { fatal: true }).decode(unb64(parts[1]));
  const signature = unb64(parts[2], 64);
  if (publicKey && !verify(null, Buffer.from(DOMAIN + canonical, 'utf8'), publicKey, signature)) fail('SIGNATURE', 'Chữ ký không hợp lệ.');
  const grant = parseCanonical(canonical);
  const keys = ['expiresAt', 'installationId', 'issuedAt', 'kid', 'machine', 'product', 'purpose', 'requestHash', 'requestId', 'responseId', 'scope', 'type', 'v'];
  if (Object.keys(grant).sort().join() !== keys.join() || grant.v !== 1 || grant.type !== 'recovery-response') fail('GRANT_FIELDS', 'Phản hồi có trường thừa hoặc thiếu.');
  if (publicKey && grant.kid !== keyId(publicKey)) fail('KEY_ID', 'Khóa cấp không khớp.');
  unb64(grant.responseId, 16);
  requireScope(grant.scope);
  return { grant, canonical, signature };
}

module.exports = { createRequest, readRequestWire, readGrantWire, verifyGrant, canonicalize, parseCanonical, sha256b64 };
