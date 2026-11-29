#!/usr/bin/env node
'use strict';
/** Chặn phát hành: bản dựng phát hành không được chứa chính sách kiểm thử cấp phép (qa-policy.json). */
const fs = require('node:fs');
const path = require('node:path');
const f = path.join(__dirname, '../main/licensing/qa-policy.json');
if (fs.existsSync(f)) { console.error('Còn main/licensing/qa-policy.json — bản phát hành sẽ chấp nhận khóa thử. Xóa file rồi dựng lại.'); process.exit(1); }
console.log('Không có qa-policy.json — dựng phát hành dùng khóa HAK chính thức.');
