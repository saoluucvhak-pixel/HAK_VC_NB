'use strict';
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

(async () => {
  const data = await window.hakPicker.list();
  if (!data) return;
  if (data.note) { $('note').textContent = data.note; $('note').hidden = false; }
  for (const c of data.items) {
    const row = el('div', `company${c.exists ? '' : ' missing'}`); row.setAttribute('role', 'listitem');
    const info = el('div');
    const name = el('div', 'name', c.name || c.mst);
    if (c.current) name.append(el('span', 'tag good', '· đang dùng'));
    name.append(c.license === 'ok' ? el('span', 'tag good', `· giấy phép còn hạn đến ${c.expires}`) : el('span', 'tag bad', '· cần nạp giấy phép'));
    info.append(name, el('div', 'meta', `MST ${c.mst} · ${c.dataFolder || '(chưa có thư mục)'}${c.exists ? '' : ' — KHÔNG THẤY DỮ LIỆU'}`));
    const open = el('button', null, 'Mở'); open.type = 'button'; open.disabled = !c.exists;
    open.addEventListener('click', () => window.hakPicker.choose({ action: 'open', mst: c.mst }));
    row.append(info, open); $('list').append(row);
  }
})().catch((e) => { $('status').textContent = e.message || String(e); });
$('new').addEventListener('click', () => window.hakPicker.choose({ action: 'new' }));
$('close').addEventListener('click', () => window.close());
