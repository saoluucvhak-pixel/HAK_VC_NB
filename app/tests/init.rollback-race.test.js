'use strict';
/** Rollback AppContext.init (NEW) tại mọi điểm lỗi: không còn thư mục ma, config & .lkg như trước, thử lại thành công; ghi sau close() bị chặn. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { AppContext } = require('../main/app/AppContext');
const { storageKinds } = require('../main/repo/createStore');

const POINTS = ['after_create', 'after_seed', 'after_write_config', 'after_open', 'after_bind'];

for (const kind of storageKinds()) {
  for (const point of POINTS) {
    test(`init NEW lỗi tại ${point} (${kind}): dọn sạch thư mục, config và .lkg; thử lại thành công`, async (t) => {
      const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-rb-'));
      const cfgFile = path.join(home, 'cfg', 'dgvc-config.json');
      const dataFolder = path.join(home, 'data');
      const ctx = new AppContext({ configFile: cfgFile, defaultStorage: kind, documentsDir: path.join(home, 'docs') });
      let again = null;   // Windows: không xóa được tệp sqlite còn mở → đóng CẢ HAI ngữ cảnh rồi mới xóa thư mục tạm
      t.after(() => { try { ctx.close(); } catch { /* đã đóng */ } try { again?.close(); } catch { /* đã đóng */ } fs.rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); });
      await assert.rejects(
        ctx.init({ dataFolder, unitCode: 'DH', fault: async (p) => { if (p === point) throw new Error(`fault:${point}`); } }),
        (e) => e.message === `fault:${point}`
      );
      await new Promise((r) => setTimeout(r, 600));   // tác vụ nền (compaction/backfill) có thể còn chạy: không được dựng lại thư mục
      assert.equal(fs.existsSync(dataFolder), false, 'thư mục dữ liệu phải được dọn sạch');
      assert.equal(fs.existsSync(cfgFile), false, 'config phải như trước (chưa có)');
      assert.equal(fs.existsSync(`${cfgFile}.lkg`), false, '.lkg phải như trước (chưa có)');
      again = new AppContext({ configFile: cfgFile, defaultStorage: kind, documentsDir: path.join(home, 'docs') });
      await again.init({ dataFolder, unitCode: 'DH' });
      assert.equal(again.status().initialized, true);
    });
  }
}

test('JsonStore: ghi sau close() bị từ chối và không đụng đĩa', async (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-rb2-'));
  const ctx = new AppContext({ configFile: path.join(home, 'cfg', 'dgvc-config.json'), defaultStorage: 'json', documentsDir: path.join(home, 'docs') });
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const dataFolder = path.join(home, 'data');
  await ctx.init({ dataFolder, unitCode: 'DH' });
  const store = ctx.store;
  const before = fs.readFileSync(path.join(dataFolder, 'manifest.json'), 'utf8');
  ctx.close();
  assert.throws(() => store._commit({ touched: new Set(['USERS']) }), (e) => e.code === 'STORAGE_ERROR' || /đã đóng/.test(e.message));
  assert.equal(fs.readFileSync(path.join(dataFolder, 'manifest.json'), 'utf8'), before);
});
