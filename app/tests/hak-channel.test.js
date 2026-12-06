'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { generateKeyPairSync } = require('node:crypto');
const { encryptChannel, decryptChannel, formatSealed, pollSealed } = require('./e2e/hak-channel.cjs');

test('HAKSEAL1: mã hóa lai RSA-OAEP-256 + AES-256-GCM và pollSealed lọc tác giả/phiên + xóa bình luận', async () => {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'der' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  const pubB64 = Buffer.from(publicKey).toString('base64');
  const secretPayload = { replyCode: 'HAKA4.TEST', setupBase64: 'AAAA', note: 'test' };
  const env = encryptChannel(secretPayload, pubB64);
  assert.deepEqual(decryptChannel(env, privateKey), secretPayload);

  const deleted = [];
  let tMs = 0;
  const comments = [
    { id: 1, user: 'intruder', body: formatSealed('sess-1', env) },
    { id: 2, user: 'saoluucvhak-pixel', body: formatSealed('other-sess', env) },
    { id: 3, user: 'saoluucvhak-pixel', body: formatSealed('sess-1', env) },
  ];
  const got = await pollSealed({
    session: 'sess-1',
    privPem: privateKey,
    allowedAuthors: ['saoluucvhak-pixel'],
    deadlineMs: 5000,
    intervalMs: 100,
    now: () => tMs,
    sleep: async () => { tMs += 100; },
    listComments: () => comments,
    deleteComment: (id) => deleted.push(id),
  });
  assert.deepEqual(got, secretPayload);
  assert.deepEqual(deleted, [3]);
});
