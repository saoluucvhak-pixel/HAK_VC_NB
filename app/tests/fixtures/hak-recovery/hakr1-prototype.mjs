// PROTOTYPE tham chiếu Recovery V1.0 (HAKR1 yêu cầu / HAKRA1 phản hồi; xem HAK_RECOVERY_PROTOCOL_SPEC_V1.0.md).
// KHÔNG tích hợp vào bản production, KHÔNG nằm trong danh sách tệp đóng gói của bộ cài. Chỉ để kiểm chứng thiết kế bằng khóa thử.
// Không dùng khóa HAK thật; mọi khóa do test sinh tại chỗ. Không thay HAK4/HAKA4/.haksetup v4.
import { createHash, createPublicKey, randomBytes, sign, verify } from 'node:crypto';

export const DOMAIN = 'hak-recovery-response-v1\n';   // miền chữ ký của PHẢN HỒI: khác hoàn toàn 'hak-unlock-v4\n' và 'hak-setup-v4\n'
export const PURPOSE = 'RESET_ADMIN_PASSWORD';
export const SCOPE_KINDS = ['COMPANY_ADMIN', 'INSTALL_ADMIN'];   // INSTALL_ADMIN chỉ cho app có tài khoản quản trị bản cài nội bộ
/** Sổ khả năng theo sản phẩm. Báo cáo ngày: Install Admin dùng Windows Authentication nên KHÔNG có INSTALL_ADMIN. */
export const CAPABILITIES = { 'com.hakgroup.baocaongay': ['COMPANY_ADMIN'] };
export const REQUEST_TTL_S = 86400;                 // yêu cầu hiệu lực 24 giờ
export const RESPONSE_TTL_S = 900;                  // phản hồi hiệu lực 15 phút
export const GRANT_TTL_S = 300;                     // quyền đặt lại sau khi xác minh: tối đa 5 phút, không vượt hạn phản hồi
export const SKEW_S = 60;                           // lệch đồng hồ tối đa 60 giây
const B64 = /^[A-Za-z0-9_-]+$/;

export class RecoveryError extends Error {
  constructor(code, message) { super(message || code); this.code = code; }
}
const fail = (code, message) => { throw new RecoveryError(code, message); };

// ---------- Mã hóa chuẩn tắc (canonical): JSON khóa sắp xếp, không khoảng trắng, chỉ số nguyên an toàn, chuỗi NFC ----------
export function canonicalize(value) {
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
export function parseCanonical(text) {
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
export const sha256b64 = (text) => b64(createHash('sha256').update(text, 'utf8').digest());
export const keyId = (key) => b64(createHash('sha256').update((key.type === 'private' ? createPublicKey(key) : key).export({ type: 'spki', format: 'der' })).digest()).slice(0, 11);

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
export function createRequest({ product, machine, installationId, scope, now, store, rng = randomBytes }) {
  const request = { v: 1, type: 'recovery-request', product, purpose: PURPOSE, machine, installationId, requestId: b64(rng(16)), nonce: b64(rng(16)), createdAt: now, expiresAt: now + REQUEST_TTL_S, scope };
  requireRequest(request);
  const canonical = canonicalize(request);
  // Mỗi tài khoản + phạm vi chỉ có MỘT yêu cầu hiệu lực: yêu cầu mới vô hiệu hóa yêu cầu cũ.
  for (const entry of store.pending.values()) if (entry.state === 'PENDING' && entry.accountKey === scope.kind + ':' + scope.accountId) entry.state = 'SUPERSEDED';
  store.pending.set(request.requestId, { canonical, state: 'PENDING', accountKey: scope.kind + ':' + scope.accountId });
  return { wire: 'HAKR1.' + b64(Buffer.from(canonical, 'utf8')), request, requestHash: sha256b64(canonical) };
}
export function readRequestWire(wire) {
  if (typeof wire !== 'string' || !wire.startsWith('HAKR1.') || wire.length > 2048) fail('REQUEST_WIRE', 'Mã yêu cầu HAKR1 không hợp lệ.');
  const canonical = unb64(wire.slice(6)).toString('utf8');
  const request = parseCanonical(canonical);
  requireRequest(request);
  return { request, canonical };
}

// ---------- Bên cấp (issuer) ----------
/**
 * `ledger` = Map requestId → bản ghi đã cấp (bền vững ở issuer thật). `requester` = { verified: true, reason, channel } do người vận hành xác nhận
 * đã xác minh quyền người yêu cầu qua kênh độc lập; thiếu thì không cấp. Chữ ký được kiểm lại trước khi trả; sổ được ghi TRƯỚC khi trả mã.
 */
export function issueGrant({ privateKey, now, ledger, approvedProducts, capabilities = CAPABILITIES, requester, rng = randomBytes }, requestWire) {
  const { request, canonical } = readRequestWire(requestWire);
  if (!approvedProducts.includes(request.product)) fail('PRODUCT_NOT_APPROVED', 'Ứng dụng chưa nằm trong danh mục được cấp phép.');
  if (!(capabilities[request.product] || []).includes(request.scope.kind)) fail('CAPABILITY', 'Ứng dụng không hỗ trợ phạm vi khôi phục này.');
  if (!requester || requester.verified !== true || typeof requester.reason !== 'string' || !requester.reason.trim()) fail('REQUESTER_NOT_VERIFIED', 'Chưa xác nhận đã xác minh người yêu cầu và lý do.');
  if (request.createdAt > now + SKEW_S) fail('REQUEST_FUTURE', 'Yêu cầu tạo từ tương lai.');
  if (now > request.expiresAt + SKEW_S) fail('REQUEST_EXPIRED', 'Yêu cầu đã quá 24 giờ.');
  if (ledger.has(request.requestId)) fail('REQUEST_ALREADY_ISSUED', 'Mã yêu cầu này đã được cấp.');
  const payload = {
    v: 1, type: 'recovery-response', kid: keyId(privateKey), responseId: b64(rng(16)), requestHash: sha256b64(canonical),
    product: request.product, purpose: request.purpose, machine: request.machine, installationId: request.installationId,
    requestId: request.requestId, scope: request.scope, issuedAt: now, expiresAt: now + RESPONSE_TTL_S,
  };
  const text = canonicalize(payload);
  const signature = sign(null, Buffer.from(DOMAIN + text, 'utf8'), privateKey);
  if (!verify(null, Buffer.from(DOMAIN + text, 'utf8'), createPublicKey(privateKey), signature)) fail('SIGN_SELF_CHECK', 'Chữ ký vừa tạo không kiểm lại được.');
  ledger.set(request.requestId, { responseId: payload.responseId, requestHash: payload.requestHash, issuedAt: now, reason: requester.reason.trim(), channel: requester.channel || '', scope: request.scope });
  return 'HAKRA1.' + b64(Buffer.from(text, 'utf8')) + '.' + b64(signature);
}

// ---------- Bên kiểm tra (ứng dụng) ----------
/** env = { product, machine, installationId, companyId, mst, database, accountActive(accountId) }; expected = { kinds } do bên gọi (capability của ứng dụng). Trả { grant, grantExpiresAt }. */
export function verifyGrant({ publicKey, now, store, env, expected }, grantWire) {
  const parts = typeof grantWire === 'string' ? grantWire.split('.') : [];
  if (parts.length !== 3 || parts[0] !== 'HAKRA1' || grantWire.length > 4096) fail('GRANT_WIRE', 'Mã phản hồi HAKRA1 không hợp lệ.');
  const text = unb64(parts[1]).toString('utf8');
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
  if (grant.expiresAt - grant.issuedAt > RESPONSE_TTL_S || grant.expiresAt <= grant.issuedAt) fail('LIFETIME', 'Thời hạn phản hồi quá dài hoặc không hợp lệ.');
  if (grant.issuedAt < request.createdAt - SKEW_S || grant.issuedAt > request.expiresAt + SKEW_S) fail('ISSUED_OUT_OF_WINDOW', 'Thời điểm cấp không hợp lệ so với yêu cầu.');
  if (grant.issuedAt > now + SKEW_S) fail('GRANT_FUTURE', 'Phản hồi chưa có hiệu lực.');
  if (now > grant.expiresAt + SKEW_S) fail('GRANT_EXPIRED', 'Phản hồi đã hết hạn (quá 15 phút). Tạo yêu cầu mới.');
  return { grant, grantExpiresAt: Math.min(now + GRANT_TTL_S, grant.expiresAt) };
}

// ---------- Đổi mật khẩu + tiêu thụ yêu cầu bằng journal (nhất quán khi crash) ----------
export function newStore(accounts, license) {
  return { accounts, license, pending: new Map(), consumed: new Set(), journal: null, audit: [] };
}
/**
 * PREPARED → VERIFIED → STAGED → COMMITTING → COMMITTED → CLEANED. `crashAt` ∈ after-prepared | after-verified | after-staged | after-committing |
 * after-account | after-committed mô phỏng mất điện. `verified` = kết quả verifyGrant. Quyền đặt lại hết hạn sau grantExpiresAt (tối đa 5 phút).
 */
export function applyRecovery(store, verified, newPasswordHash, now, crashAt = '') {
  const { grant, grantExpiresAt } = verified;
  const target = grant.scope.accountId;
  const crash = (point) => { if (crashAt === point) throw new Error('CRASH:' + point); };
  if (store.journal) fail('JOURNAL_BUSY', 'Còn giao dịch khôi phục dở dang; cần recover trước.');
  store.journal = { requestId: grant.requestId, target, newHash: newPasswordHash, oldHashDigest: sha256b64(store.accounts[target].hash), state: 'PREPARED' };
  crash('after-prepared');
  if (now > grantExpiresAt + SKEW_S) { store.journal = null; fail('GRANT_EXPIRED', 'Quyền đặt lại đã hết hạn (5 phút).'); }
  store.journal.state = 'VERIFIED';
  crash('after-verified');
  store.audit.push({ event: 'RECOVERY_RESET_AUTHORIZED', requestId: grant.requestId, target });   // ghi audit TRƯỚC khi đổi; lỗi ⇒ không đổi gì
  store.journal.state = 'STAGED';
  crash('after-staged');
  store.journal.state = 'COMMITTING';
  crash('after-committing');
  store.accounts[target].hash = newPasswordHash;           // chỉ đổi đúng tài khoản đích
  store.accounts[target].failedCount = 0;                   // xóa khóa tạm của đúng tài khoản
  crash('after-account');
  consume(store);
  store.journal.state = 'COMMITTED';
  crash('after-committed');
  store.journal = null;                                      // CLEANED
}
function consume(store) {
  const { requestId, target } = store.journal;
  if (!store.audit.some((line) => line.event === 'RECOVERY_RESET_COMMITTED' && line.requestId === requestId)) store.audit.push({ event: 'RECOVERY_RESET_COMMITTED', requestId, target });
  const pending = store.pending.get(requestId);
  if (pending) pending.state = 'CONSUMED';
  store.consumed.add(requestId);
}
/** Khi khởi động: trước COMMITTING → hủy (credential cũ giữ nguyên, yêu cầu còn dùng được trong hạn); COMMITTING/COMMITTED → hoàn tất. */
export function recover(store) {
  const journal = store.journal;
  if (!journal) return 'none';
  if (['PREPARED', 'VERIFIED', 'STAGED'].includes(journal.state)) {
    store.audit.push({ event: 'RECOVERY_ROLLBACK', requestId: journal.requestId, target: journal.target });
    store.journal = null;
    return 'rolled_back';
  }
  if (journal.state === 'COMMITTING') {
    if (store.accounts[journal.target].hash !== journal.newHash) store.accounts[journal.target].hash = journal.newHash;
    consume(store);
    store.journal = null;
    return 'rolled_forward';
  }
  if (journal.state === 'COMMITTED') { consume(store); store.journal = null; return 'rolled_forward'; }
  return fail('JOURNAL_STATE', 'Trạng thái journal không hợp lệ.');
}
