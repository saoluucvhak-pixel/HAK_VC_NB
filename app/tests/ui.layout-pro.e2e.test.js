'use strict';
/**
 * Giao diện chuyên nghiệp — các màn chính ở 1366 / 1093 / 910 px (màn 1366×768 ở tỉ lệ 100% / 125% / 150%):
 *  1. không tràn ngang, không có chữ bị cắt (nút, thẻ trạng thái, ô KPI, nhãn, tiêu đề bảng);
 *  2. bảng số liệu: mọi ô số / tiền / kg / tấn / lít canh phải + chữ số đều nhau (tabular-nums); tiêu đề bảng cố định (sticky);
 *  3. không còn mã màu hex cứng trong views/*.js (ngoại lệ ghi chú); style nội tuyến chỉ còn khi giá trị tính theo dữ liệu.
 * Chụp ảnh khi đặt DGVC_SHOTS=<thư mục>.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { start } = require('../tools/dev-server');
const { samplePackage } = require('./ui-sample-data');

const CHROME = process.env.CHROMIUM_PATH || (fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : '');
const SHOTS = process.env.DGVC_SHOTS || '';
const WIDTHS = [1366, 1093, 910];
const VIEWS = [['tickets', 'Phiếu cân'], ['fuel', 'Giao nhận dầu'], ['calc', 'Tính giá'], ['bkvc', 'BKVC'], ['bkct', 'BKCT'], ['contracts', 'Hợp đồng'], ['pricecodes', 'DM Đơn giá'], ['reconcile', 'Đối chiếu', { tab: 'compare' }], ['reconcile', 'Đối chiếu (kỳ)', {}], ['reports', 'Báo cáo']];

test('Mã nguồn views: không còn mã màu hex cứng', () => {
  const dir = path.join(__dirname, '..', 'renderer', 'views');
  const hits = [];
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.js'))) {
    fs.readFileSync(path.join(dir, f), 'utf8').split('\n').forEach((ln, i) => { if (/#[0-9a-fA-F]{3,6}\b/.test(ln.replace(/&#\d+;/g, ''))) hits.push(`${f}:${i + 1}`); });
  }
  assert.deepEqual(hits, [], 'dùng biến màu (var(--…)) hoặc class, không ghi hex trong JS');
});

test('Mã nguồn views: style nội tuyến tĩnh đã chuyển thành class chuẩn (chỉ còn giá trị tính theo dữ liệu / ẩn-hiện bằng JS)', () => {
  const dir = path.join(__dirname, '..', 'renderer', 'views');
  const hits = [];
  // data.js do nhóm khác đang sửa (G3) nên chưa quét; mọi tệp khác phải sạch.
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.js') && x !== 'data.js')) {
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    for (const m of src.matchAll(/style: \{([^{}]*)\}/g)) {
      const body = m[1];
      const literal = body.split(/,(?![^()]*\))/).every((p) => /^\s*\w+\s*:\s*('[^']*'|-?[\d.]+)\s*$/.test(p));
      if (literal && !/display:\s*'none'/.test(body)) hits.push(`${f}: ${m[0].slice(0, 80)}`);
    }
    if (/style: '/.test(src)) hits.push(`${f}: style chuỗi`);
  }
  assert.deepEqual(hits, [], 'dùng class trong styles.css thay cho style nội tuyến tĩnh');
});

test('Các màn chính: không tràn ngang / không cắt chữ ở 1366, 1093, 910; bảng số canh phải + tabular-nums + tiêu đề cố định', { skip: !CHROME && 'không có Chromium', timeout: 900000 }, async () => {
  const { chromium } = require('playwright-core');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-layout-'));
  const pkg = await samplePackage(path.join(tmp, 'ky_mau.dgvc'));
  const srv = await start({ port: 0, quiet: true });
  const browser = await chromium.launch({ executablePath: CHROME });
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, locale: 'vi-VN' });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const fails = []; let tables = 0; let numCells = 0;
  try {
    await page.goto(srv.url);
    await page.getByRole('textbox', { name: 'Thư mục dữ liệu' }).fill(path.join(srv.home, 'DGVC_DATA'));
    await page.getByRole('button', { name: 'Tiếp' }).click(); await page.locator('.unit-pick label', { hasText: 'HAKQN —' }).click();
    await page.getByRole('button', { name: 'Tiếp' }).click(); await page.getByRole('button', { name: 'Tiếp' }).click();
    await require('./ui-login-setup').completeAccountSetup(page);
    await page.getByRole('heading', { name: 'Tổng quan' }).waitFor();
    await page.evaluate(async (fp) => { const D = window.DGVC; const pv = await D.api('exchange.previewPackage', { filePath: fp, ticketsOnly: false }); await D.api('exchange.importPackage', { previewId: pv.previewId, decisions: {} }); await D.refreshBoot(); }, pkg);
    if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
    for (const [theme] of [['light'], ['dark']]) {
      await page.evaluate((t) => { localStorage.setItem('dgvc.theme', t); localStorage.setItem('dgvc.skin', 'luxe'); window.DGVC.applyTheme(); }, theme);
      for (const w of WIDTHS) {
        await page.setViewportSize({ width: w, height: 768 });
        for (const [view, name, params] of VIEWS) {
          await page.evaluate(([v, p]) => window.DGVC.go(v, p || {}), [view, params]);
          await page.waitForFunction(() => !document.querySelector('main[aria-busy="true"]'), null, { timeout: 8000 });
          await page.waitForTimeout(150);
          const r = await page.evaluate(() => {
            const out = { over: document.documentElement.scrollWidth - document.documentElement.clientWidth, clipped: [], numBad: [], sticky: [], tall: [], tables: 0, numCells: 0 };
            const vis = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
            for (const e of document.querySelectorAll('.btn, .tag, .kpi, .kpi .v, label, th, h1, h2, h3, .tabs button, .pill')) {
              if (!vis(e) || e.closest('.tbl-wrap')) { if (!vis(e) || !e.matches('th')) continue; }
              const cs = getComputedStyle(e); if (cs.overflow === 'visible') continue;
              if (e.scrollWidth > e.clientWidth + 1) out.clipped.push(`${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]} “${e.textContent.trim().slice(0, 30)}”`);
            }
            const NUM = /^[-+−]?\d{1,3}(\.\d{3})+(,\d+)?(\s?(kg|tấn|lít|đ|%))?$|^[-+−]?\d+,\d+(\s?(kg|tấn|lít|đ|%))?$|^[-+−]?\d{4,}$/i;
            for (const t of document.querySelectorAll('table.t')) {
              if (!vis(t)) continue; out.tables += 1;
              for (const tr of t.querySelectorAll('tbody tr')) if (tr.getBoundingClientRect().height > 200) out.tall.push(`${tr.textContent.trim().slice(0, 24)} cao ${Math.round(tr.getBoundingClientRect().height)}px`);
              const th = t.querySelector('thead th'); if (th && getComputedStyle(th).position !== 'sticky') out.sticky.push(t.className);
              for (const td of t.querySelectorAll('tbody td, tfoot td')) {
                const tx = td.textContent.trim(); if (!NUM.test(tx) || td.querySelector('input, select, button')) continue;
                out.numCells += 1;
                const leaf = [...td.querySelectorAll('*')].find((x) => x.textContent.trim() === tx && !x.children.length) || td;
                const ta = getComputedStyle(td).textAlign; const fv = getComputedStyle(leaf).fontVariantNumeric;
                if (!['right', 'end'].includes(ta) || !fv.includes('tabular-nums')) out.numBad.push(`${tx} (align=${ta}, fvn=${fv})`);
              }
            }
            return out;
          });
          tables += r.tables; numCells += r.numCells;
          const tag = `${theme} ${w}px · ${name}`;
          if (r.over > 1) fails.push(`${tag}: tràn ngang ${r.over}px`);
          if (r.clipped.length) fails.push(`${tag}: chữ bị cắt: ${[...new Set(r.clipped)].slice(0, 5).join(' | ')}`);
          if (r.numBad.length) fails.push(`${tag}: ô số chưa canh phải/tabular-nums: ${[...new Set(r.numBad)].slice(0, 4).join(' | ')}`);
          if (r.tall.length) fails.push(`${tag}: dòng bảng quá cao (nút/chữ bị bóp thành cột hẹp): ${[...new Set(r.tall)].slice(0, 3).join(' | ')}`);
          if (r.sticky.length) fails.push(`${tag}: tiêu đề bảng không cố định: ${[...new Set(r.sticky)].join(',')}`);
          if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${theme}-${w}-${view}${params && params.tab ? '-' + params.tab : ''}.png`) });
        }
      }
    }
    assert.ok(tables >= 20 && numCells >= 100, `phải đo được bảng và ô số thật (bảng ${tables}, ô số ${numCells})`);
    assert.deepEqual(errors, [], 'không có lỗi JavaScript');
    assert.deepEqual(fails, [], `Lỗi bố cục:\n${fails.slice(0, 40).join('\n')}`);
  } finally { await browser.close(); await srv.close(); }
});
