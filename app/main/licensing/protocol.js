'use strict';
/**
 * Giao thức cấp phép offline HAK v4 (tham chiếu: HAK_BAOCAONGAY desktop-app/licensing/LicenseProtocol.cs, thẻ installer-v2.6.0-16.1).
 *  - Mã yêu cầu  : "HAK4." + Base64URL(JSON UTF-8 {product, machine, nonce, key}); nonce 16 byte, key = X25519 công khai 32 byte.
 *  - Mã phản hồi : "HAKA4." + Base64URL(chữ ký Ed25519 trên UTF-8 "hak-unlock-v4\n" + mã HAK4. đầy đủ).
 *  - File .haksetup: {format:"haksetup-ed25519-v4", body, signature}; chữ ký trên "hak-setup-v4\n" + body (Base64URL gốc).
 *    body = Base64URL(JSON {request, issuedAt, expiresAt, ephemeral, iv, ciphertext}); ciphertext = AES-256-GCM (thẻ 16 byte ở cuối),
 *    khóa = HKDF-SHA256(ECDH X25519, salt = mã HAK4. UTF-8, info = "hak-company-v4"), AAD = mã HAK4. UTF-8.
 * Chỉ dùng node:crypto. Khóa riêng X25519 của phiên không rời tiến trình main / thư mục lưu được bảo vệ.
 */
const crypto = require('node:crypto');
const { PRODUCT } = require('./product');

const FILE_FORMAT = 'haksetup-ed25519-v4';
const REQUEST_PREFIX = 'HAK4.';
const RESPONSE_PREFIX = 'HAKA4.';
const SETUP_DOMAIN = 'hak-setup-v4\n';
const UNLOCK_DOMAIN = 'hak-unlock-v4\n';
const HKDF_INFO = 'hak-company-v4';
const MAX_FILE_BYTES = 32768;
const MAX_WIRE_CHARS = 1024;
const PKCS8_X25519_PREFIX = Buffer.from('302e020100300506032b656e04220420', 'hex');

class LicenseError extends Error {
  constructor(message, code = 'LICENSE_INVALID') { super(message); this.name = 'LicenseError'; this.code = code; }
}
const bad = (message, code) => new LicenseError(message, code);

const encode = (bytes) => Buffer.from(bytes).toString('base64url');
/** Giải mã Base64URL CHẶT: đúng bảng chữ, không đệm, và mã hóa lại phải ra đúng chuỗi gốc. */
function decode(text, length = 0) {
  if (typeof text !== 'string' || !/^[A-Za-z0-9_-]+$/.test(text)) throw bad('Dữ liệu cấp phép HAK không hợp lệ.');
  const bytes = Buffer.from(text, 'base64url');
  if ((length && bytes.length !== length) || bytes.toString('base64url') !== text) throw bad('Dữ liệu cấp phép HAK không hợp lệ.');
  return bytes;
}

const publicKeyObject = (raw32) => crypto.createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: encode(raw32) }, format: 'jwk' });
const x25519Private = (raw32) => crypto.createPrivateKey({ key: Buffer.concat([PKCS8_X25519_PREFIX, raw32]), format: 'der', type: 'pkcs8' });
const x25519PublicRaw = (privateKey) => Buffer.from(crypto.createPublicKey(privateKey).export({ format: 'jwk' }).x, 'base64url');

/** Phiên yêu cầu mới: nonce 16 byte + cặp X25519 mới. `machine` là mã máy Base64URL 16 byte. */
function newSession(machine, product = PRODUCT) {
  decode(machine, 16);
  const { privateKey } = crypto.generateKeyPairSync('x25519');
  const jwk = privateKey.export({ format: 'jwk' });
  const request = { product, machine, nonce: encode(crypto.randomBytes(16)), key: jwk.x };
  return { wire: REQUEST_PREFIX + encode(Buffer.from(JSON.stringify(request), 'utf8')), secret: jwk.d };
}

function readRequest(wire) {
  if (typeof wire !== 'string' || wire.length > MAX_WIRE_CHARS || !wire.startsWith(REQUEST_PREFIX)) throw bad('Mã yêu cầu HAK không hợp lệ.');
  let request;
  try { request = JSON.parse(decode(wire.slice(REQUEST_PREFIX.length)).toString('utf8')); } catch (e) { if (e instanceof LicenseError) throw e; throw bad('Mã yêu cầu HAK không hợp lệ.'); }
  if (!request || typeof request !== 'object' || typeof request.product !== 'string' || typeof request.machine !== 'string') throw bad('Mã yêu cầu HAK không hợp lệ.');
  decode(request.machine, 16); decode(request.nonce, 16); decode(request.key, 32);
  return request;
}

function verifySignature(issuerKey, message, signature) {
  const ok = crypto.verify(null, Buffer.from(message, 'utf8'), publicKeyObject(decode(issuerKey, 32)), signature);
  if (!ok) throw bad('Phản hồi thiếu chữ ký hợp lệ của HAK hoặc đã bị sửa.', 'LICENSE_SIGNATURE');
}

/** Kiểm mã phản hồi HAKA4. cho đúng mã yêu cầu của phiên đang chờ. */
function verifyResponse(response, issuerKey, session) {
  if (typeof response !== 'string' || !response.startsWith(RESPONSE_PREFIX)) throw bad('Dán mã phản hồi HAKA4 do HAK cấp.');
  verifySignature(issuerKey, UNLOCK_DOMAIN + session.wire, decode(response.slice(RESPONSE_PREFIX.length), 64));
}

/**
 * Mở file .haksetup: chữ ký → đúng mã yêu cầu chờ → đúng app + máy → hạn dùng → giải mã. Trả { config, issuedAt, expiresAt }.
 * `config` là đối tượng JSON giải mã được ({} với app chỉ cần kích hoạt).
 */
function openSetup(file, options) { return readSetup(file, options, false); }

// Only for reading the owner of an expired, signed local license. The normal gate still calls openSetup.
function readExpiredSetup(file, options) { return readSetup(file, options, true).config; }

function readSetup(file, { issuerKey, session, machine, now = Math.floor(Date.now() / 1000), product = PRODUCT }, expiredOnly) {
  if (!Buffer.isBuffer(file) || file.length === 0 || file.length > MAX_FILE_BYTES) throw bad('File .haksetup có độ dài không hợp lệ.');
  let envelope;
  try { envelope = JSON.parse(file.toString('utf8')); } catch { throw bad('Chọn file .haksetup do HAK cấp cho bản này.'); }
  if (!envelope || envelope.format !== FILE_FORMAT || typeof envelope.body !== 'string' || !envelope.body) throw bad('Chọn file .haksetup do HAK cấp cho bản này.');

  verifySignature(issuerKey, SETUP_DOMAIN + envelope.body, decode(envelope.signature, 64));
  let setup;
  try { setup = JSON.parse(decode(envelope.body).toString('utf8')); } catch (e) { if (e instanceof LicenseError) throw e; throw bad('File phản hồi không hợp lệ.'); }
  if (!setup || typeof setup !== 'object' || setup.request !== session.wire) throw bad('File phản hồi thuộc mã yêu cầu khác.', 'LICENSE_OTHER_REQUEST');

  const request = readRequest(session.wire);
  if (request.product !== product || request.machine !== machine) throw bad('Giấy phép thuộc ứng dụng hoặc thiết bị khác.', 'LICENSE_OTHER_DEVICE');

  const { issuedAt, expiresAt } = setup;
  if (!Number.isSafeInteger(issuedAt) || !Number.isSafeInteger(expiresAt) || issuedAt > now || expiresAt <= issuedAt || (expiredOnly ? expiresAt > now : expiresAt <= now)) throw bad('Giấy phép đã hết hạn hoặc chưa có hiệu lực.', 'LICENSE_EXPIRED');

  const priv = x25519Private(decode(session.secret, 32));
  if (request.key !== encode(x25519PublicRaw(priv))) throw bad('Thông tin kích hoạt trên máy không hợp lệ.');

  let shared; let key;
  try {
    const ephemeral = crypto.createPublicKey({ key: { kty: 'OKP', crv: 'X25519', x: encode(decode(setup.ephemeral, 32)) }, format: 'jwk' });
    shared = crypto.diffieHellman({ privateKey: priv, publicKey: ephemeral });
    const context = Buffer.from(session.wire, 'utf8');
    key = Buffer.from(crypto.hkdfSync('sha256', shared, context, HKDF_INFO, 32));
    const encrypted = decode(setup.ciphertext);
    if (encrypted.length < 16) throw bad('File phản hồi thiếu cấu hình mã hóa.');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, decode(setup.iv, 12));
    decipher.setAAD(context);
    decipher.setAuthTag(encrypted.subarray(encrypted.length - 16));
    const plain = Buffer.concat([decipher.update(encrypted.subarray(0, encrypted.length - 16)), decipher.final()]);
    const config = JSON.parse(plain.toString('utf8'));
    if (!config || typeof config !== 'object' || Array.isArray(config)) throw bad('Cấu hình trong file HAK không hợp lệ.');
    return { config, issuedAt, expiresAt };
  } catch (e) {
    if (e instanceof LicenseError) throw e;
    throw bad('Không giải mã được file phản hồi (sai phiên hoặc bị sửa).');
  } finally {
    if (key) key.fill(0);
    if (shared) shared.fill(0);
  }
}

module.exports = { FILE_FORMAT, REQUEST_PREFIX, RESPONSE_PREFIX, MAX_FILE_BYTES, LicenseError, encode, decode, newSession, readRequest, verifyResponse, openSetup, readExpiredSetup };
