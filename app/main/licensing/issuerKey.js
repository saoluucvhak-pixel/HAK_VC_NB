'use strict';
/** Khóa công khai Ed25519 dùng chung của HAK (nguồn: HAK_AI_AGENT_CONTROL_CENTER/config/licensing/HAK-PublicKey.jwk). Đối chiếu SHA-256 của 32 byte `x` khi nạp; lệch thì dừng. */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const OFFICIAL_SHA256 = 'd30874bfa60984599b21222284e9b1a14bcd41146f947771531b99b3cf07b34a';

function loadOfficialIssuerKey(file = path.join(__dirname, 'HAK-PublicKey.jwk')) {
  const jwk = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (jwk.kty !== 'OKP' || jwk.crv !== 'Ed25519' || typeof jwk.x !== 'string') throw new Error('Khóa công khai HAK không đúng định dạng Ed25519.');
  const raw = Buffer.from(jwk.x, 'base64url');
  if (raw.length !== 32 || raw.toString('base64url') !== jwk.x) throw new Error('Khóa công khai HAK không hợp lệ.');
  if (crypto.createHash('sha256').update(raw).digest('hex') !== OFFICIAL_SHA256) throw new Error('Khóa công khai HAK không khớp mã đối chiếu SHA-256.');
  return jwk.x;
}

module.exports = { OFFICIAL_SHA256, loadOfficialIssuerKey };
