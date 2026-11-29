'use strict';
/** Người cấp phép GIẢ LẬP (khóa thử, KHÔNG phải khóa HAK) — làm đúng như HAK-CapPhep.html để kiểm thử giao thức v4. */
const crypto = require('node:crypto');
const { PRODUCT } = require('../main/licensing/product');

const b64 = (b) => Buffer.from(b).toString('base64url');
const SETUP_FORMAT = 'haksetup-ed25519-v4';

/** Thông tin công ty như CapPhep nhập (khớp danh mục đơn vị đi kèm bản cài). */
const COMPANIES = {
  HAK: { TenCty: 'Công ty TNHH Hoàng Anh Khôi', MST: '0401447476', DiaChi: 'Thửa đất số 1182, tờ bản đồ số 38, Thôn Thạch Nham Tây, Xã Bà Nà, TP. Đà Nẵng, Việt Nam', SDT: '0911749449' },
  HAKQN: { TenCty: 'Công ty TNHH Hoàng Anh Khôi Quảng Nam', MST: '4000956057', DiaChi: 'Cụm Công nghiệp Quế Cường, Xã Quế Sơn Trung, TP. Đà Nẵng, Việt Nam', SDT: '0914404449' },
  DH: { TenCty: 'Công ty TNHH SX-TM-DV Đại Hiệp', MST: '4000858740', DiaChi: 'Thôn Phú Quý, Xã Đại Lộc, TP. Đà Nẵng, Việt Nam', SDT: '02353.762678' },
  CNHAK: { TenCty: 'Chi Nhánh Công ty TNHH Hoàng Anh Khôi', MST: '0401447476-001', DiaChi: 'Cụm Công nghiệp Đông Phú, Xã Quế Sơn, TP. Đà Nẵng, Việt Nam', SDT: '0911749449' }
};

function makeIssuer() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  return { privateKey, publicRaw: publicKey.export({ format: 'jwk' }).x };
}
/** Người cấp thử từ khóa riêng PKCS8 (Base64URL) do CI sinh cho bản nghiệm thu đóng gói. */
function issuerFromPkcs8(text) {
  const privateKey = crypto.createPrivateKey({ key: Buffer.from(text, 'base64url'), format: 'der', type: 'pkcs8' });
  return { privateKey, publicRaw: crypto.createPublicKey(privateKey).export({ format: 'jwk' }).x };
}
const sign = (issuer, text) => crypto.sign(null, Buffer.from(text, 'utf8'), issuer.privateKey);

/** Mã HAKA4. cho một mã yêu cầu. */
const responseCode = (issuer, wire) => `HAKA4.${b64(sign(issuer, `hak-unlock-v4\n${wire}`))}`;

/** File .haksetup (Buffer). Cho phép ghi đè từng phần để dựng ca lỗi. */
function setupFile(issuer, wire, { config = COMPANIES.DH, issuedAt = Math.floor(Date.now() / 1000) - 60, expiresAt = Math.floor(Date.now() / 1000) + 86400, requestInBody = wire, mutateBody, signWith } = {}) {
  const request = JSON.parse(Buffer.from(wire.slice(5), 'base64url').toString('utf8'));
  const eph = crypto.generateKeyPairSync('x25519');
  const recipient = crypto.createPublicKey({ key: { kty: 'OKP', crv: 'X25519', x: request.key }, format: 'jwk' });
  const shared = crypto.diffieHellman({ privateKey: eph.privateKey, publicKey: recipient });
  const context = Buffer.from(wire, 'utf8');
  const key = Buffer.from(crypto.hkdfSync('sha256', shared, context, 'hak-company-v4', 32));
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv); cipher.setAAD(context);
  const ct = Buffer.concat([cipher.update(JSON.stringify(config), 'utf8'), cipher.final(), cipher.getAuthTag()]);
  let body = { request: requestInBody, issuedAt, expiresAt, ephemeral: eph.publicKey.export({ format: 'jwk' }).x, iv: b64(iv), ciphertext: b64(ct) };
  if (mutateBody) body = mutateBody(body);
  const bodyText = b64(Buffer.from(JSON.stringify(body), 'utf8'));
  return Buffer.from(JSON.stringify({ format: SETUP_FORMAT, body: bodyText, signature: b64(sign(signWith || issuer, `hak-setup-v4\n${bodyText}`)) }), 'utf8');
}

/** Bộ bảo vệ giả cho test (đảo bit) — chỉ để kiểm đường đọc/ghi, không phải mật mã. */
const fakeProtector = { protect: (b) => Buffer.from(b).map((x) => x ^ 0x5a), unprotect: (b) => Buffer.from(b).map((x) => x ^ 0x5a) };

module.exports = { PRODUCT, COMPANIES, makeIssuer, issuerFromPkcs8, responseCode, setupFile, fakeProtector, b64 };
