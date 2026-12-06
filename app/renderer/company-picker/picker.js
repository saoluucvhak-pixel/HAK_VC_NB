'use strict';
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

(async () => {
  const data = await window.hakPicker.list();
  if (!data) return;
  if (data.note) { $('note').textContent = data.note; $('note').hidden = false; }
  const draw = () => { $('list').textContent = ''; for (const c of data.items) {
    const row = el('div', `company${c.exists ? '' : ' missing'}`); row.setAttribute('role', 'listitem');
    const info = el('div');
    const name = el('div', 'name', c.name || c.mst);
    if (c.current) name.append(el('span', 'tag good', '· đang dùng'));
    name.append(c.license === 'ok' ? el('span', 'tag good', `· giấy phép còn hạn đến ${c.expires}`) : el('span', 'tag bad', '· cần nạp giấy phép'));
    info.append(name, el('div', 'meta', `MST ${c.mst} · ${c.dataFolder || '(chưa có thư mục)'}${c.exists ? '' : ' — KHÔNG THẤY DỮ LIỆU'}`));
    const open = el('button', null, 'Mở'); open.type = 'button'; open.disabled = !c.exists;
    open.addEventListener('click', () => window.hakPicker.choose({ action: 'open', mst: c.mst }));
    const acts = el('div', 'row'); acts.append(open);
    if (!c.exists) {
      const re = el('button', 'secondary', 'Tìm lại thư mục…'); re.type = 'button';
      re.addEventListener('click', async () => { const r = await window.hakPicker.relink(c.mst); if (r.ok) { Object.assign(c, r.item); draw(); $('status').textContent = ''; } else if (r.message) $('status').textContent = r.message; });
      acts.append(re);
    }
    const rm = el('button', 'secondary', 'Gỡ hồ sơ'); rm.type = 'button';
    rm.addEventListener('click', async () => {
      const r = await window.hakPicker.remove(c.mst);
      if (r.ok) { const idx = data.items.findIndex((x) => x.mst === c.mst); if (idx >= 0) data.items.splice(idx, 1); draw(); $('status').textContent = 'Đã gỡ hồ sơ khỏi danh sách (dữ liệu trên đĩa vẫn được giữ nguyên).'; }
      else if (r.message) $('status').textContent = r.message;
    });
    acts.append(rm);
    row.append(info, acts); $('list').append(row);
  } };
  draw();
})().catch((e) => { $('status').textContent = e.message || String(e); });
$('new').addEventListener('click', () => window.hakPicker.choose({ action: 'new' }));
$('close').addEventListener('click', () => window.close());
