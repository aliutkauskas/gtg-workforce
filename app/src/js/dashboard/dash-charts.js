/*
 * dashboard/dash-charts.js
 * The two picture cards on the office dashboard: days worked over the last 8 weeks, and the crew on each site.
 */
function dashViz() {
  const H = scopedHours().filter(h => h.status !== 'rejected');
  const w0 = wkStart(today);
  const W = [];
  for (let i = 7; i >= 0; i--) {
    const ws = addDays(w0, -7 * i),
      we = addDays(ws, 7);
    const es = H.filter(h => h.date >= ws && h.date < we);
    W.push({ ws, ap: dsum(es.filter(h => h.status === 'approved')), wt: dsum(es.filter(h => h.status !== 'approved')) });
  }
  const mx = Math.max(1, ...W.map(x => x.ap + x.wt));
  const short = d => fd(d).replace(/\s*\d{4}\s*$/, '');
  const bars = W.map(
    (x, i) =>
      `<div class="vb${i === W.length - 1 ? ' now' : ''}" title="${e(fd(x.ws))}: ${e(num(x.ap))} approved, ${e(num(x.wt))} waiting"><b>${num(x.ap + x.wt)}</b><div class="vs"><i class="w" style="height:${(x.wt / mx) * 100}%"></i><i class="a" style="height:${(x.ap / mx) * 100}%"></i></div><small>${e(short(x.ws))}</small></div>`
  ).join('');
  const tot = W.reduce((s, x) => s + x.ap + x.wt, 0);
  const last = W[W.length - 2],
    prev = W[W.length - 3];
  const ch = prev && prev.ap + prev.wt ? Math.round(((last.ap + last.wt) / (prev.ap + prev.wt) - 1) * 100) : null;
  const mh = H.filter(h => h.date.startsWith(thisMonth));
  const ps = D.projects
    .filter(p => p.status === 'active')
    .map(p => {
      const ppl = D.workers.filter(w => w.projectId === p.id && w.status === 'active');
      const es = mh.filter(h => h.projectId === p.id);
      const all = dsum(es),
        ok = dsum(es.filter(h => h.status === 'approved'));
      return { p, ppl, pc: all ? Math.round((ok / all) * 100) : 0, all };
    })
    .filter(x => x.ppl.length || x.all)
    .sort((a, b) => b.ppl.length - a.ppl.length);
  const ring = (pc, c) =>
    `<svg class="ring" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15" class="rt"/><circle cx="18" cy="18" r="15" class="rv" style="stroke:${c}" stroke-dasharray="${((pc / 100) * 94.25).toFixed(1)} 94.25" transform="rotate(-90 18 18)"/></svg>`;
  const crew = ps
    .map(({ p, ppl, pc, all }) => {
      const c = hue(p.id);
      return `<div class="crew"><span class="avs">${ppl
        .slice(0, 4)
        .map(av)
        .join(
          ''
        )}${ppl.length > 4 ? `<span class="av more">+${ppl.length - 4}</span>` : ''}</span><button class="link ct" data-a="go" data-p="projects"><b>${e(p.name)}</b><small>${e(cname(p.clientId))} · <span>${pl(ppl.length, 'person', 'people')}</span></small></button><span class="cr" title="${all ? `${pc}% of this month's days approved` : 'No days this month yet'}">${ring(pc, c)}<b>${all ? pc + '%' : '—'}</b></span></div>`;
    })
    .join('');
  return `<div class="grid c2 sec viz"><div class="card"><div class="ch"><div><h2>Days worked, last 8 weeks</h2><p class="note"><span>${pl(+num(tot).replace(/,/g, ''), 'day', 'days')}</span>${ch == null ? '' : ` · <span>${ch >= 0 ? `last week ${ch}% more than the week before` : `last week ${-ch}% less than the week before`}</span>`}</p></div><button class="sm" data-a="go" data-p="hours">Timesheets</button></div><div class="vbars" role="img" aria-label="Days worked per week">${bars}</div><div class="lg"><span><i class="a"></i>Approved</span><span><i class="w"></i>Waiting</span></div></div><div class="card"><div class="ch"><div><h2>Crew on site</h2><p class="note">Who works where · ring = this month's days approved</p></div><button class="sm" data-a="go" data-p="workers">Workers</button></div><div class="crews">${crew || '<p class="note">No active projects yet.</p>'}</div></div></div>`;
}
