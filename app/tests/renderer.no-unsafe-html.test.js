'use strict';
/** Giao diện không được ghép chuỗi (thông báo lỗi, dữ liệu người dùng) vào innerHTML / srcdoc / insertAdjacentHTML mà chưa thoát ký tự. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '../renderer');
function files(dir) { return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.name === 'vendor' ? [] : e.isDirectory() ? files(path.join(dir, e.name)) : e.name.endsWith('.js') ? [path.join(dir, e.name)] : [])); }

test('renderer: không gán innerHTML/srcdoc bằng chuỗi có nội suy ${...} chưa thoát', () => {
  const bad = [];
  for (const f of files(ROOT)) {
    fs.readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
      if (!/(\.innerHTML\s*\+?=|\.srcdoc\s*=|insertAdjacentHTML|outerHTML\s*=)/.test(line)) return;
      if (!/\$\{/.test(line)) return;
      if (/\.replace\(\/&\//.test(line) || /\besc\w*\(/.test(line)) return; // đã thoát ký tự
      bad.push(`${path.relative(ROOT, f)}:${i + 1}: ${line.trim().slice(0, 120)}`);
    });
  }
  assert.deepEqual(bad, []);
});
test('renderer: không dùng insertAdjacentHTML / document.write', () => {
  const hits = files(ROOT).filter((f) => /insertAdjacentHTML|document\.write\(/.test(fs.readFileSync(f, 'utf8')));
  assert.deepEqual(hits, []);
});
