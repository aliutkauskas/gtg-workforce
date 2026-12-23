/*
 * ui/page-building-blocks.js
 * Pieces every page is built from: page head, KPI tile, table, select options, worker link. Company details.
 */
const hello = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};
const wlink = id => {
  const w = by('workers', id);
  return w ? `<button class="link" data-a="profile" data-id="${e(id)}">${e(wn(w))}</button><small>${e(w.position)}</small>` : '—';
};
const opt = (arr, sel, blank) =>
  (blank !== undefined ? `<option value="">${e(blank)}</option>` : '') +
  arr.map(([v, l]) => `<option value="${e(v)}"${String(v) === String(sel) ? ' selected' : ''}>${e(l)}</option>`).join('');
const wOpts = () => D.workers.map(w => [w.id, wn(w)]);
const pOpts = () => D.projects.map(p => [p.id, p.name + ' · ' + cname(p.clientId)]);
const head = (t, sub, right = '') =>
  `<div class="head"><div class="hl"><span class="hic">${ic(PIC[PGI] || PIC[page()] || 'grid')}</span><div><h1>${t}</h1>${sub ? `<p>${sub}</p>` : ''}</div></div><div class="bar">${right}</div></div>`;
const kpi = (l, v, s, hot, i) =>
  `<div class="card kpi${hot ? ' hot' : ''}">${i ? `<span class="ic">${ic(i)}</span>` : ''}<small>${l}</small><b>${v}</b><span>${s || ''}</span></div>`;
const tbl = (cols, rows, cls = 'stack', emptyMsg = 'Nothing here yet') =>
  `<div class="tbl ${cls}"><table class="${cls}"><thead><tr>${cols.map(c => `<th${c.startsWith('#') ? ' class="num"' : ''}>${e(c.replace('#', ''))}</th>`).join('')}</tr></thead><tbody>${rows.length ? rows.join('') : `<tr><td colspan="${cols.length}" class="empty">${emptyMsg}</td></tr>`}</tbody></table></div>`;
const COMPANY = () => ['superadmin', ...CO].includes(S.role);
