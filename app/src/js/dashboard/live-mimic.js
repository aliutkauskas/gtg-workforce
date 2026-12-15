/*
 * dashboard/live-mimic.js
 * The live operations mimic on the dashboard (real data).
 */
// ---------- dashboard: live operations mimic (real data) ----------
function liveOps(only) {
  const PS = (only || D.projects).filter(p => p.status === 'active');
  const cl = !!only;
  if (!PS.length) return '';
  const ws = wkStart(today),
    we = addDays(ws, 6);
  const inP = id => PS.some(p => p.id === id);
  const wh = D.hours.filter(h => h.date >= ws && h.date <= we && inP(h.projectId));
  const cin = D.clocks.filter(c => !c.out && (c.in || '').slice(0, 10) === today && inP(c.projectId));
  const act = D.workers.filter(w => w.status === 'active' && (!cl || PS.some(p => p.id === w.projectId)));
  const rows = PS.map(p => {
    const crew = act.filter(w => w.projectId === p.id).length;
    const now = cin.filter(c => c.projectId === p.id).length;
    const hE = wh.filter(x => x.projectId === p.id);
    const h = sum(hE, x => x.hours);
    const noH = cl && subP(p);
    const pend = noH ? 0 : D.hours.filter(x => x.projectId === p.id && x.status === 'pending').length;
    const rej = noH ? 0 : D.hours.filter(x => x.projectId === p.id && x.status === 'rejected').length;
    let g = null;
    try {
      g = progOf(p.id);
    } catch (_) {}
    const hasP = g && g.T && g.T.length;
    const behind = hasP && g.var < -10;
    const st = behind
      ? ['r', `Behind plan by ${Math.round(-g.var)} points`]
      : pend || rej
        ? ['a', pend ? `${pend} timesheet days to approve` : `${rej} timesheet days sent back`]
        : crew
          ? ['g', 'Running normally']
          : ['o', 'No crew assigned'];
    const sp = h > 0 ? Math.max(1.1, 4.2 - h / 120) : 0;
    return `<div class="lo-row"><div class="lo-w">${sp ? `<span class="pulse" style="animation-duration:${sp.toFixed(2)}s"></span><span class="pulse" style="animation-duration:${sp.toFixed(2)}s;animation-delay:-${(sp / 2).toFixed(2)}s"></span>` : ''}</div><span class="lo-cb ${st[0] === 'g' ? '' : 'lo-' + st[0]}" title="${e(st[1])}"></span>
  <button class="lo-site lo-x" data-a="go" data-p="${subP(p) ? 'progress' : cl ? 'workers' : 'projects'}"><span style="min-width:0"><span class="t">${e(p.name)}</span><small>${e(cname(p.clientId))}${p.site ? ' · ' + e(p.site) : ''}</small></span>
  <span class="lo-m"><div><b>${crew}</b><span>crew</span></div><div><b>${now}</b><span>clocked in</span></div><div><b>${mixT(hE)}</b><span>this week</span></div></span>
  ${hasP ? `<span class="lo-prog" title="Work done ${Math.round(g.act)}%"><i style="width:${Math.min(100, g.act)}%"></i></span>` : ''}<span class="lo-st lo-${st[0]}"><i></i>${e(st[1])}${hasP ? ` · ${Math.round(g.act)}% done` : ''}</span></button></div>`;
  }).join('');
  const tot = sum(wh, x => x.hours);
  return `<section class="lo" aria-label="Live operations"><div class="lo-h"><h2><span class="lo-led"></span>Live operations</h2><small>Week ${fd(ws)} – ${fd(we)} · <span class="lo-clk" id="loclk">${new Date().toLocaleTimeString('en-GB')}</span></small></div>
 <div class="lo-g"><div class="lo-src"><div><small>${cl ? 'GTGlobal crew for you' : 'GTGlobal crew'}</small><b>${act.length}</b><small>active workers</small></div><div class="lo-k"><small>Clocked in now</small><b>${cin.length}</b></div><div class="lo-k"><small>Logged this week</small><b>${mixT(wh)}</b></div><span class="lo-tie"></span></div>
 <div class="lo-fd"><span class="lo-bus"></span>${rows}</div></div><p class="lo-cap">Each line is an active project. Pulses speed up with the work logged this week. Green runs normally, amber has timesheets waiting, red is behind plan.</p></section>`;
}
setInterval(() => {
  const c = document.getElementById('loclk');
  if (c) c.textContent = new Date().toLocaleTimeString('en-GB');
}, 1000);
