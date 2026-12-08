'use strict';
/** Thu chẩn đoán cho test giao diện e2e chập chờn: khi test đỏ, in màn hình hiện tại, công ty, thông báo đang hiện,
 *  danh sách pageerror / console lỗi và các lệnh IPC (POST /api) đang chờ phản hồi. Không đổi hành vi test. */
function attachDiag(page) {
  const d = { pageErrors: [], consoleErrors: [], pending: new Map(), log: [] };
  const t0 = Date.now(); const at = () => `+${Date.now() - t0}ms`;
  page.on('pageerror', (e) => { d.pageErrors.push(e.message); d.log.push(`${at()} pageerror: ${e.message} :: ${String(e.stack || '').split('\n').slice(0, 6).join(' | ')}`); });
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') { d.consoleErrors.push(`${m.type()}: ${m.text()}`); d.log.push(`${at()} console.${m.type()}: ${m.text()}`); } });
  const actionOf = (req) => { try { return JSON.parse(req.postData() || '{}').action || '?'; } catch { return '?'; } };
  page.on('request', (r) => { if (r.url().endsWith('/api') && r.method() === 'POST') { d.pending.set(r, `${actionOf(r)} (từ ${at()})`); d.log.push(`${at()} → ${actionOf(r)}`); } });
  const done = (r) => { if (d.pending.delete(r)) d.log.push(`${at()} ← ${actionOf(r)}`); };
  page.on('requestfinished', done); page.on('requestfailed', done);
  d.dump = async (why) => {
    let st = {};
    try {
      st = await page.evaluate(() => { const D = window.DGVC || {}; const s = D.state || {}; return { url: location.href, view: s.view, params: s.params, navEpoch: D.navEpoch,
        unit: s.boot && s.boot.install && s.boot.install.unitCode, db: s.boot && s.boot.install && s.boot.install.databaseId, user: s.boot && s.boot.user && s.boot.user.username,
        toasts: [...document.querySelectorAll('.toast')].map((t) => t.textContent), modals: [...document.querySelectorAll('.modal')].map((m) => (m.innerText || '').slice(0, 80)),
        busy: !!document.querySelector('main[aria-busy=true]') }; });
    } catch (e) { st = { error: `không đọc được trạng thái trang: ${e.message}` }; }
    const out = ['──── CHẨN ĐOÁN UI ' + (why ? `(${why})` : '') + ' ────', 'trạng thái: ' + JSON.stringify(st), 'pageerror: ' + JSON.stringify(d.pageErrors), 'console lỗi: ' + JSON.stringify(d.consoleErrors.slice(-10)),
      'IPC đang chờ: ' + JSON.stringify([...d.pending.values()]), '20 sự kiện cuối:', ...d.log.slice(-20).map((x) => '  ' + x), '──── HẾT CHẨN ĐOÁN ────'];
    console.error(out.join('\n')); return out.join('\n');
  };
  return d;
}
module.exports = { attachDiag };
