#!/usr/bin/env node
'use strict';
/**
 * CHỈ DÙNG TRONG CI NGHIỆM THU WINDOWS: sinh cặp khóa Ed25519 THỬ, ghi khóa công khai vào main/licensing/qa-policy.json
 * (file bị .gitignore) để bản dựng nghiệm thu chấp nhận người cấp giả lập, và in khóa riêng (PKCS8 Base64URL) để test ký.
 *   node tools/make-qa-license-policy.js [--github-env]   → thêm DGVC_QA_ISSUER_PRIVATE vào $GITHUB_ENV
 * Bản PHÁT HÀNH phải dựng khi file này KHÔNG tồn tại (tools/assert-no-qa-policy.js kiểm).
 */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
const pub = publicKey.export({ format: 'jwk' }).x;
fs.writeFileSync(path.join(__dirname, '../main/licensing/qa-policy.json'), JSON.stringify({ qa: true, publicKey: pub }) + '\n');
const priv = privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64url');
if (process.argv.includes('--github-env') && process.env.GITHUB_ENV) { console.log(`::add-mask::${priv}`); fs.appendFileSync(process.env.GITHUB_ENV, `DGVC_QA_ISSUER_PRIVATE=${priv}\n`); console.log('Đã ghi qa-policy.json và DGVC_QA_ISSUER_PRIVATE (khóa thử, chỉ cho nghiệm thu).'); } else console.log(priv);
