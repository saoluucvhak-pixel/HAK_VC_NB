#!/usr/bin/env node
'use strict';
/** Chặn phát hành: bản dựng phát hành không được chứa chính sách kiểm thử cấp phép (qa-policy.json). */
const fs = require('node:fs');
const path = require('node:path');
for (const name of ['qa-policy.json', 'recovery-qa-policy.json']) {
  if (fs.existsSync(path.join(__dirname, '../main/licensing', name))) {
    console.error(`Còn chính sách ${name}. Xóa file trước khi dựng candidate production.`);
    process.exit(1);
  }
}
console.log('Không có chính sách QA — dựng candidate dùng khóa cấp phép HAK chính thức.');
