'use strict';
/**
 * Công cụ của AGENT (không phải của chủ sở hữu): niêm phong phản hồi cấp phép HAKSEAL1 cho phiên QA production.
 * Chủ sở hữu chỉ cấp HAKA4 + .haksetup bằng License Center rồi chuyển qua kênh riêng được duyệt; mọi thao tác còn lại do agent làm.
 *
 *   HAK_REPLY_CODE=HAKA4.… node tests/e2e/seal-reply.cjs --session <id> --pub <SPKI_base64> --setup <file.haksetup> [--ttl-min 60] [--post <issue>]
 *
 * Mặc định in đúng 1 dòng HAKSEAL1.<session>.<base64url> ra stdout. Với --post đăng bình luận lên Issue (cần GH_TOKEN/gh);
 * chân trang GitHub tự thêm vào bình luận được harness chấp nhận. Mã HAKA4 lấy từ biến môi trường, không đặt trong tham số dòng lệnh.
 * Phong bì gắn AAD theo phiên + (session, reqHash, exp, nonce) nên không dùng lại được ở phiên/mã yêu cầu khác.
 */
const fs = require('node:fs');
const crypto = require('node:crypto');
const cp = require('node:child_process');
const { sealForSession } = require('./hak-channel.cjs');

const argv = process.argv.slice(2);
const arg = (k, d = '') => { const i = argv.indexOf(k); return i >= 0 && i + 1 < argv.length ? argv[i + 1] : d; };
const session = arg('--session');
const pub = arg('--pub');
const setupPath = arg('--setup');
const ttlMin = Math.min(Number(arg('--ttl-min', '60')) || 60, 120);
const post = arg('--post');
const replyCode = process.env.HAK_REPLY_CODE || '';
if (!session || !pub || !setupPath || !/^HAKA4\./.test(replyCode)) {
  console.error('Thiếu --session/--pub/--setup hoặc HAK_REPLY_CODE (HAKA4.…).');
  process.exit(2);
}
const raw = fs.readFileSync(setupPath);
const setup = JSON.parse(raw.toString('utf8'));
const body = JSON.parse(Buffer.from(setup.body, 'base64').toString('utf8'));
if (!/^HAK4\./.test(body.request || '')) { console.error('.haksetup không chứa mã yêu cầu HAK4'); process.exit(2); }
const sealed = sealForSession(session, {
  session,
  reqHash: crypto.createHash('sha256').update(body.request).digest('hex'),
  exp: Math.floor(Date.now() / 1000) + ttlMin * 60,
  nonce: crypto.randomBytes(12).toString('base64url'),
  replyCode,
  setupBase64: raw.toString('base64'),
}, pub);
if (post) {
  const r = cp.spawnSync('gh', ['api', '-X', 'POST', `repos/${process.env.GITHUB_REPOSITORY || 'saoluucvhak-pixel/HAK_VC_NB'}/issues/${post}/comments`, '-f', `body=${sealed}`, '--jq', '.id'], { encoding: 'utf8' });
  if (r.status !== 0) { console.error(r.stderr); process.exit(1); }
  console.log(`Đã đăng phản hồi niêm phong (bình luận ${r.stdout.trim()}).`);
} else {
  process.stdout.write(`${sealed}\n`);
}
