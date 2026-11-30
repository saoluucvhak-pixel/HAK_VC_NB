'use strict';
const { completeAccountSetup } = require('./ui-login-setup');
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

test('Bố cục Tổng quan: Từ ngày ... đến ngày ... Xem trên 1 dòng', async (t) => {
  const { _electron: electron } = require('playwright-core');
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-test-dash-'));
  let app;
  try {
    app = await electron.launch({
      executablePath: require('electron'),
      args: [path.join(__dirname, '..'), '--no-sandbox'],
      env: { ...process.env, ...require('./licensing-electron-lib').licensedEnv().env, DGVC_USER_DATA: path.join(home, 'userData'), DGVC_DOCUMENTS: path.join(home, 'Documents') }
    });
  } catch (err) {
    t.skip('Môi trường không cho phép khởi chạy Electron trực tiếp: ' + err.message);
    return;
  }
  try {
    const w = await app.firstWindow();
    await w.getByText('Bước 1 — Thư mục dữ liệu').waitFor({ timeout: 15000 });
    await w.getByRole('button', { name: 'Tiếp' }).click();
    await w.locator('.unit-pick label', { hasText: 'DH —' }).click();
    await w.getByRole('button', { name: 'Tiếp' }).click();
    await w.getByRole('button', { name: 'Tiếp' }).click();
    await completeAccountSetup(w, 'saoluucvhak@gmail.com');
    await w.getByRole('heading', { name: 'Tổng quan' }).waitFor();

    // Bố cục có thể chưa ổn định ngay khi tiêu đề hiện (dữ liệu / font nạp xong mới xếp lại): đo lặp lại đến khi đạt hoặc hết 8 giây, rồi mới kết luận
    const measure = async () => {
      const box = (loc) => loc.boundingBox();
      const f1 = await box(w.locator('.filters-inline label.field', { hasText: 'Từ ngày' }));
      const f2 = await box(w.locator('.filters-inline label.field', { hasText: 'đến ngày' }));
      const btn = await box(w.locator('.filters-inline button.btn.primary'));
      return { f1, f2, btn };
    };
    const problems = (m) => {
      if (!m.f1 || !m.f2 || !m.btn) return 'chưa đủ 3 ô (Từ ngày / đến ngày / Xem) để đo';
      // cùng một dòng: lệch Y nhỏ; từ trái sang phải: ô sau không đè lên ô trước
      if (Math.abs(m.f1.y - m.f2.y) >= 5) return 'Từ ngày và đến ngày phải trên cùng 1 dòng Y';
      if (Math.abs(m.f1.y - m.btn.y) >= 5) return 'Từ ngày và Xem phải trên cùng 1 dòng Y';
      if (m.f1.x + m.f1.width > m.f2.x + 2) return 'Từ ngày phải ở bên trái đến ngày';
      if (m.f2.x + m.f2.width > m.btn.x + 2) return 'đến ngày phải ở bên trái nút Xem';
      return '';
    };
    const deadline = Date.now() + 8000;
    let m = await measure(); let why = problems(m);
    while (why && Date.now() < deadline) { await new Promise((r) => setTimeout(r, 250)); m = await measure(); why = problems(m); }
    assert.equal(why, '', `${why} — số đo cuối: ${JSON.stringify(m)}`);
  } finally {
    if (app) await app.close();
  }
});

