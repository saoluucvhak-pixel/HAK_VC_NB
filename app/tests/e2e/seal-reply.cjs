'use strict';
// Niêm phong phản hồi cấp phép HAKSEAL1 cho phiên QA production.
// Dùng: node tests/e2e/seal-reply.cjs <session> <publicKeySPKI_base64> <replyCode HAKA4.…> <đường_dẫn.haksetup>
// In ra đúng 1 dòng HAKSEAL1.<session>.<base64url> để dán thành bình luận Issue #86. Không ghi HAKA4/.haksetup ra đâu khác.
const fs = require('node:fs');
const { encryptChannel, formatSealed } = require('./hak-channel.cjs');
const [session, pub, replyCode, setupPath] = process.argv.slice(2);
if (!session || !pub || !/^HAKA4\./.test(replyCode || '') || !setupPath) {
  console.error('Cách dùng: node tests/e2e/seal-reply.cjs <session> <publicKeySPKI_base64> <HAKA4....> <file.haksetup>');
  process.exit(2);
}
const setupBase64 = fs.readFileSync(setupPath).toString('base64');
process.stdout.write(`${formatSealed(session, encryptChannel({ replyCode, setupBase64 }, pub))}\n`);
