'use strict';
/**
 * Kênh riêng HAK4 (RSA-OAEP-256 + AES-256-GCM) cho nghiệm thu nâng cấp production trên máy Windows cô lập.
 *  - encryptChannel / decryptChannel: niêm phong phản hồi HAKA4 + .haksetup dưới dạng `HAKSEAL1.<session>.<base64url>`.
 *  - pollSealed: chờ bình luận đúng phiên, đúng tác giả cho phép, giải mã được trong bộ nhớ và xóa bình luận ngay sau khi nhận.
 */
const crypto = require('node:crypto');

// Chấp nhận token nằm riêng một dòng/đoạn, bỏ qua mọi chữ khác (ví dụ footer GitHub tự thêm).
// Tính xác thực KHÔNG dựa vào định dạng mà dựa vào: tác giả cho phép + giải mã được bằng khóa tạm của phiên + AAD gắn phiên + payload (session, reqHash, hạn, nonce).
const SEAL_RE = /(?:^|\s)HAKSEAL1\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]{16,})(?=\s|$)/;
const aadFor = (session) => Buffer.from(`HAKSEAL1|${session}`, 'utf8');

function openEnvelope(env, privPem, aad = null) {
  if (!env || env.v !== 1 || !env.k || !env.iv || !env.c) {
    throw new Error('Cấu trúc phong bì HAKSEAL1 không hợp lệ');
  }
  const aes = crypto.privateDecrypt(
    { key: privPem, oaepHash: 'sha256' },
    Buffer.from(env.k, 'base64url')
  );
  const ct = Buffer.from(env.c, 'base64url');
  if (ct.length < 16) throw new Error('Bản mã HAKSEAL1 quá ngắn');
  const decipher = crypto.createDecipheriv('aes-256-gcm', aes, Buffer.from(env.iv, 'base64url'));
  if (aad) decipher.setAAD(aad);
  decipher.setAuthTag(ct.subarray(ct.length - 16));
  const plain = Buffer.concat([decipher.update(ct.subarray(0, ct.length - 16)), decipher.final()]);
  return JSON.parse(plain.toString('utf8'));
}

function encryptChannel(payloadObj, pubPemOrDerB64, aad = null) {
  const pub = typeof pubPemOrDerB64 === 'string' && pubPemOrDerB64.includes('BEGIN PUBLIC KEY')
    ? crypto.createPublicKey(pubPemOrDerB64)
    : crypto.createPublicKey({ key: Buffer.from(pubPemOrDerB64, 'base64'), format: 'der', type: 'spki' });
  const aes = crypto.randomBytes(32);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', aes, iv);
  if (aad) cipher.setAAD(aad);
  const ct = Buffer.concat([
    cipher.update(Buffer.from(JSON.stringify(payloadObj), 'utf8')),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
  const wrappedKey = crypto.publicEncrypt({ key: pub, oaepHash: 'sha256' }, aes);
  return {
    v: 1,
    alg: 'RSA-OAEP-256+A256GCM',
    fp: crypto.createHash('sha256').update(pub.export({ type: 'spki', format: 'der' })).digest('hex').slice(0, 16),
    k: wrappedKey.toString('base64url'),
    iv: iv.toString('base64url'),
    c: ct.toString('base64url'),
  };
}

function decryptChannel(envelope, privPem, aad = null) {
  return openEnvelope(envelope, privPem, aad);
}

function formatSealed(session, envelope) {
  return `HAKSEAL1.${session}.${Buffer.from(JSON.stringify(envelope), 'utf8').toString('base64url')}`;
}

async function pollSealed({
  session,
  privPem,
  allowedAuthors,
  deadlineMs,
  intervalMs = 10000,
  now = () => Date.now(),
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  listComments,
  deleteComment = () => {},
  validate = null,
  log = () => {},
}) {
  const seen = new Set();
  const end = now() + deadlineMs;
  while (now() < end) {
    for (const cm of await listComments()) {
      if (!allowedAuthors.includes(cm.user)) continue;
      const m = SEAL_RE.exec(cm.body || '');
      if (!m || m[1] !== session) continue;
      try {
        const env = JSON.parse(Buffer.from(m[2], 'base64url').toString('utf8'));
        const plain = openEnvelope(env, privPem, aadFor(session));
        const verdict = validate ? validate(plain, cm) : null;
        if (verdict) { log(`Phản hồi HAKSEAL1 bị từ chối: ${verdict}`); continue; }
        if (seen.has(env.iv)) continue; // chống phát lại trong cùng phiên
        seen.add(env.iv);
        try { await deleteComment(cm.id); } catch { /* xóa chỉ là dọn dẹp, không phải biện pháp bảo mật */ }
        return plain;
      } catch (err) {
        log(`Bình luận HAKSEAL1 không giải mã được: ${String(err.message).slice(0, 80)}`);
      }
    }
    await sleep(intervalMs);
  }
  return null;
}

/** Niêm phong phản hồi cho một phiên: payload phải kèm session, reqHash (SHA-256 mã HAK4 yêu cầu), exp (epoch giây), nonce. */
function sealForSession(session, payload, pubB64) {
  return formatSealed(session, encryptChannel(payload, pubB64, aadFor(session)));
}

/** Trả về chuỗi lý do nếu payload không hợp lệ, null nếu hợp lệ. */
function validateSealedPayload(plain, { session, reqHash, nowSec = Math.floor(Date.now() / 1000), maxTtlSec = 7200 } = {}) {
  if (!plain || typeof plain !== 'object') return 'payload rỗng';
  if (plain.session !== session) return 'sai phiên';
  if (plain.reqHash !== reqHash) return 'không khớp mã yêu cầu HAK4';
  if (!Number.isSafeInteger(plain.exp) || plain.exp <= nowSec) return 'phản hồi đã hết hạn';
  if (plain.exp - nowSec > maxTtlSec) return 'hạn phản hồi vượt giới hạn';
  if (typeof plain.nonce !== 'string' || plain.nonce.length < 8) return 'thiếu nonce';
  if (!/^HAKA4\./.test(plain.replyCode || '') || !plain.setupBase64) return 'thiếu replyCode/setupBase64';
  return null;
}

module.exports = { sealForSession, validateSealedPayload, aadFor, encryptChannel, decryptChannel, formatSealed, pollSealed, SEAL_RE };
