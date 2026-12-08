'use strict';
const AdmZip = require('adm-zip');
/** Dựng file zip THÔ (method 0) với tên entry tùy ý — AdmZip.addFile tự chuẩn hóa `../` nên không dùng được để mô phỏng kẻ tấn công. */
function rawZip(entries) {
  const zlib = require('node:zlib'); const locals = []; const centrals = []; let offset = 0;
  for (const [name, data] of entries) {
    const nb = Buffer.from(name, 'utf8'); const crc = zlib.crc32(data);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(nb.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(nb.length, 28); ch.writeUInt32LE(offset, 42);
    locals.push(lh, nb, data); centrals.push(ch, nb); offset += 30 + nb.length + data.length;
  }
  const cd = Buffer.concat(centrals); const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}
/** Giữ nguyên các entry thật của zip `file`, thêm các entry độc. */
function withEvil(file, evil) { const z = new AdmZip(file); return rawZip([...z.getEntries().filter((e) => !e.isDirectory).map((e) => [e.entryName, e.getData()]), ...evil]); }


module.exports = { rawZip, withEvil };
