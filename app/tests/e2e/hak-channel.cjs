'use strict';
/**
 * Kênh riêng HAK4 (RSA-OAEP-256 + AES-256-GCM) cho nghiệm thu nâng cấp production trên máy Windows cô lập.
 *  - encryptChannel / decryptChannel: niêm phong phản hồi HAKA4 + .haksetup dưới dạng `HAKSEAL1.<session>.<base64url>`.
 *  - pollSealed: chờ bình luận đúng phiên, đúng tác giả cho phép, giải mã được trong bộ nhớ và xóa bình luận ngay sau khi nhận.
 */
const crypto = require('node:crypto');

const SEAL_RE = /^\s*HAKSEAL1\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)\s*$/;

function openEnvelope(env, privPem) {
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
  decipher.setAuthTag(ct.subarray(ct.length - 16));
  const plain = Buffer.concat([decipher.update(ct.subarray(0, ct.length - 16)), decipher.final()]);
  return JSON.parse(plain.toString('utf8'));
}

function encryptChannel(payloadObj, pubPemOrDerB64) {
  const pub = typeof pubPemOrDerB64 === 'string' && pubPemOrDerB64.includes('BEGIN PUBLIC KEY')
    ? crypto.createPublicKey(pubPemOrDerB64)
    : crypto.createPublicKey({ key: Buffer.from(pubPemOrDerB64, 'base64'), format: 'der', type: 'spki' });
  const aes = crypto.randomBytes(32);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', aes, iv);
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

function decryptChannel(envelope, privPem) {
  return openEnvelope(envelope, privPem);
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
  log = () => {},
}) {
  const end = now() + deadlineMs;
  while (now() < end) {
    for (const cm of await listComments()) {
      if (!allowedAuthors.includes(cm.user)) continue;
      const m = SEAL_RE.exec(cm.body || '');
      if (!m || m[1] !== session) continue;
      try {
        const env = JSON.parse(Buffer.from(m[2], 'base64url').toString('utf8'));
        const plain = openEnvelope(env, privPem);
        await deleteComment(cm.id);
        return plain;
      } catch (err) {
        log(`Bình luận HAKSEAL1 không giải mã được: ${String(err.message).slice(0, 80)}`);
      }
    }
    await sleep(intervalMs);
  }
  return null;
}

module.exports = { encryptChannel, decryptChannel, formatSealed, pollSealed, SEAL_RE };
