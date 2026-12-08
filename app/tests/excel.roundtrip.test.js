'use strict';
/**
 * Excel sau khi nâng exceljs/unzipper/glob (P0 audit): đọc/ghi nhiều sheet, Unicode, số liệu, ngày, công thức, định dạng; luồng ≥ 2.000 dòng;
 * file .xlsx độc (entry `../`, tuyệt đối, hỏng, cắt dở) KHÔNG ghi tệp nào ra đĩa và bị từ chối/không làm hỏng tiến trình.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ExcelJS = require('exceljs');
const AdmZip = require('adm-zip');
const { openWorkbook } = require('../main/import/excelReader');
const { writeTable, writeTableStream } = require('../main/reports/xlsxExport');
const { rawZip } = require('./zip-helper');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'xlsx-rt-'));

test('xlsx nhiều sheet: Unicode, số, ngày, công thức, rich text, số 0 đầu, sheet ẩn', async () => {
  const dir = tmp(); const file = path.join(dir, 'a.xlsx');
  const wb = new ExcelJS.Workbook();
  const s1 = wb.addWorksheet('Phiếu cân — Đại Hiệp');
  s1.addRow(['Mã phiếu', 'Biển số', 'KL (tấn)', 'Đơn giá', 'Ngày']);
  s1.addRow(['00042', '75C-123.45', 12.345, 1234567.891, new Date(Date.UTC(2026, 0, 31, 0, 0, 0))]);
  s1.getCell('A2').numFmt = '00000'; s1.getCell('A2').value = 42;
  s1.addRow(['Tiếng Việt: ạ ả ã â ầ ă ơ ư đ Đ — 日本語 — 😀', 'ᴀ', -0.000001, 1e15 + 1, new Date(Date.UTC(2026, 11, 31, 8, 30, 15))]);
  s1.addRow(['formula', null, { formula: 'C2*2', result: 24.69 }, null, null]);
  s1.addRow([{ richText: [{ text: 'Rich ' }, { text: 'text', font: { bold: true } }] }]);
  const s2 = wb.addWorksheet('Sheet 2'); s2.addRow(['x', 1]); s2.addRow(['y', 2.5]);
  const s3 = wb.addWorksheet('Ẩn'); s3.state = 'hidden'; s3.addRow(['bí mật']);
  await wb.xlsx.writeFile(file);
  const x = await openWorkbook(file);
  assert.deepEqual(x.sheets.map((s) => [s.name, s.hidden]), [['Phiếu cân — Đại Hiệp', false], ['Sheet 2', false], ['Ẩn', true]]);
  const r = x.rows('Phiếu cân — Đại Hiệp');
  assert.equal(r[1][2], 12.345); assert.equal(r[1][3], 1234567.891);
  assert.equal(r[2][0], 'Tiếng Việt: ạ ả ã â ầ ă ơ ư đ Đ — 日本語 — 😀');
  assert.equal(r[2][2], -0.000001); assert.equal(r[2][3], 1e15 + 1);
  assert.deepEqual([r[1][4].__date, r[1][4].__time, r[1][4].__dateOnly], ['2026-01-31', '00:00:00', true]);
  assert.deepEqual([r[2][4].__date, r[2][4].__time], ['2026-12-31', '08:30:15']);
  assert.equal(r[3][2], 24.69); assert.equal(r[4][0], 'Rich text');
  assert.equal(x.ticketText('Phiếu cân — Đại Hiệp', 2, 0), '00042', 'số 0 đầu theo định dạng');
  assert.deepEqual(x.rows('Sheet 2'), [['x', 1], ['y', 2.5]]);
  assert.equal(x.sheets.find((s) => s.name === 'Ẩn').hidden, true);
});

test('xuất bảng (đường thường và luồng ≥ 2.000 dòng) đọc lại đúng số dòng, Unicode và số', async () => {
  const dir = tmp();
  const make = (n) => ({ title: 'Báo cáo thử — Đơn giá vận chuyển', columns: [{ key: 'a', header: 'Cột Đ', width: 20 }, { key: 'b', header: 'Số', width: 14 }], rows: Array.from({ length: n }, (_, i) => ({ a: `Dòng ${i + 1} — ạ ơ ư đ`, b: i + 0.5 })) });
  for (const n of [5, 2500]) {
    const f = path.join(dir, `t${n}.xlsx`);
    await (n >= 2000 ? writeTableStream(make(n), f) : writeTable(make(n), f));
    const wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(f);
    const ws = wb.worksheets[0]; const vals = []; ws.eachRow((row) => vals.push(row.values.slice(1)));
    const body = vals.filter((v) => typeof v[0] === 'string' && v[0].startsWith('Dòng '));
    assert.equal(body.length, n, `n=${n}`);
    assert.deepEqual(body[n - 1], [`Dòng ${n} — ạ ơ ư đ`, n - 1 + 0.5]);
  }
});

const validXlsx = async (dir) => { const f = path.join(dir, 'ok.xlsx'); const wb = new ExcelJS.Workbook(); wb.addWorksheet('S').addRow(['a', 1]); await wb.xlsx.writeFile(f); return f; };

test('xlsx độc: entry ../, tuyệt đối, sibling-prefix, trùng tên, hỏng, cắt dở — không ghi tệp ngoài, không sập', async () => {
  const dir = tmp(); const ok = await validXlsx(dir); const inner = new AdmZip(ok).getEntries().filter((e) => !e.isDirectory).map((e) => [e.entryName, e.getData()]);
  const outside = path.join(dir, 'outside'); fs.mkdirSync(outside);
  const marks = ['evil.txt', 'abs-evil.txt', 'sibling-evil'].map((n) => path.join(dir, n));
  const before = fs.readdirSync(dir).sort();
  const cases = {
    'leo ../': [['../evil.txt', Buffer.from('EVIL')]],
    'leo sâu': [['xl/../../../evil.txt', Buffer.from('EVIL')]],
    'tuyệt đối': [['/abs-evil.txt', Buffer.from('EVIL')]],
    'ổ đĩa/UNC': [['C:/evil.txt', Buffer.from('EVIL')], ['\\\\srv\\sh\\evil.txt', Buffer.from('EVIL')]],
    'sibling-prefix': [['../outside-sibling-evil/f.txt', Buffer.from('EVIL')]],
    'trùng tên': [[inner[0][0], Buffer.from('dup')]],
  };
  for (const [name, extra] of Object.entries(cases)) {
    const f = path.join(dir, `bad-${name.replace(/\W/g, '_')}.xlsx`); fs.writeFileSync(f, rawZip([...inner, ...extra]));
    let threw = null; try { await openWorkbook(f); } catch (e) { threw = e; }
    if (threw) assert.match(threw.code || '', /VALIDATION_FAILED|INTEGRITY_ERROR/, name);
    for (const m of marks) assert.equal(fs.existsSync(m), false, `${name}: không ghi ${m}`);
  }
  const trunc = path.join(dir, 'trunc.xlsx'); const raw = fs.readFileSync(ok); fs.writeFileSync(trunc, raw.subarray(0, Math.floor(raw.length / 2)));
  await assert.rejects(openWorkbook(trunc), { code: 'VALIDATION_FAILED' });
  const junk = path.join(dir, 'junk.xlsx'); fs.writeFileSync(junk, Buffer.from('không phải zip'.repeat(50)));
  await assert.rejects(openWorkbook(junk), { code: 'VALIDATION_FAILED' });
  const empty = path.join(dir, 'empty.xlsx'); fs.writeFileSync(empty, Buffer.alloc(0));
  await assert.rejects(openWorkbook(empty), { code: 'VALIDATION_FAILED' });
  assert.deepEqual(fs.readdirSync(dir).filter((n) => !/^(bad-|trunc|junk|empty)/.test(n)).sort(), before.filter((n) => !/^(bad-|trunc|junk|empty)/.test(n)), 'không tạo thêm tệp ngoài các tệp thử');
  assert.deepEqual(fs.readdirSync(outside), []);
  const again = await openWorkbook(ok); assert.equal(again.rows('S')[0][1], 1, 'đọc file hợp lệ sau khi gặp file độc');
});
