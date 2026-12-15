/*
 * budgets/sections.js
 * Sections of a subcontracting project: done, earned, spent.
 */
// ---------- project sections (subcontracting) ----------
const secsOf = p => (p && Array.isArray(p.sections) ? p.sections : []);
const secName = c => {
  const p = by('projects', c.projectId);
  const x = secsOf(p).find(y => y.id === c.sectionId);
  return x ? x.name : '';
};
function secDone(x, g) {
  const ph = x.phase && g.ph.find(y => y[0] === x.phase);
  return ph ? sum(ph[1], t => cPct(t, g.S_)) / ph[1].length : Math.min(100, Math.max(0, +x.done || 0));
}
function secFin(p) {
  const S_ = secsOf(p);
  if (!S_.length) return null;
  const g = progOf(p.id);
  const tv = sum(S_, x => +x.value || 0) || 1;
  const R = S_.map(x => {
    const ph = x.phase && g.ph.find(y => y[0] === x.phase);
    return {
      s: x,
      val: +x.value || 0,
      bud: +x.budget || 0,
      hb: +x.hours || 0,
      done: secDone(x, g),
      lab: 0,
      bills: 0,
      claimed: 0,
      hrs: 0,
      com: 0,
      units: ph ? ph[1].length : 0,
      ud: ph ? sum(ph[1], t => cPct(t, g.S_)) / 100 : 0
    };
  });
  const tk = m =>
    R.map(r => {
      const ph = r.s.phase && g.ph.find(y => y[0] === r.s.phase);
      return ph ? sum(ph[1], t => Object.values(t.done || {}).filter(d => String(d.d || '').startsWith(m)).length) : 0;
    });
  let cost = 0;
  pMonths(p).forEach(m => {
    const x = projMonth(p, m);
    cost += x.cost;
    const hs = D.hours.filter(h => h.projectId === p.id && String(h.date).startsWith(m) && h.status !== 'rejected');
    const H = sum(hs, h => +h.hours || 0);
    const k = tk(m),
      n = sum(k, v => v);
    const wt = R.map((r, i) => (n ? k[i] / n : r.val / tv));
    const as = R.map(r =>
      sum(
        hs.filter(h => h.sectionId === r.s.id),
        h => +h.hours || 0
      )
    );
    const un = Math.max(0, H - sum(as, v => v));
    const H0 = H
      ? 0
      : +x.hrs ||
        sum(
          D.payslips.filter(q => q.period === m && by('workers', q.workerId)?.projectId === p.id),
          q => (+q.hours || 0) + (+q.ot || 0)
        );
    R.forEach((r, i) => {
      const sh = as[i] + un * wt[i];
      r.hrs += H ? sh : H0 * wt[i];
      if (x.wages) r.lab += H ? (x.wages * sh) / H : x.wages * wt[i];
    });
  });
  const end = p.end && p.end < today ? p.end : today;
  D.costs.forEach(c => {
    if (c.projectId !== p.id || !c.sectionId || c.category === 'Subcontractor' || (c.date || '') > end) return;
    const r = R.find(y => y.s.id === c.sectionId);
    if (r) r.bills += +c.amount || 0;
  });
  const po = D.pos.filter(o => o.projectId === p.id && poOpen(o));
  let comOvh = 0;
  po.forEach(o => {
    const r = R.find(y => y.s.id === o.sectionId);
    if (r) r.com += +o.value || 0;
    else comOvh += +o.value || 0;
  });
  const cl = claimsOf(p.id)
    .filter(i => i.status !== 'draft')
    .pop();
  R.forEach(r => {
    const l =
      cl &&
      (cl.lines || []).find(
        y =>
          String(y.desc || '')
            .trim()
            .toLowerCase() ===
          String(r.s.name || '')
            .trim()
            .toLowerCase()
      );
    r.claimed = l ? ((+l.value || 0) * (+l.pct || 0)) / 100 : 0;
    r.spent = r.lab + r.bills;
    r.earned = (r.val * r.done) / 100;
    r.left = r.bud - r.spent;
    r.gain = r.earned - r.spent;
    const f = r.done / 100;
    const bw = Math.min(1, f / 0.4),
      base = Math.max(r.bud, r.spent + r.com);
    r.eac = r.done >= 99.5 ? r.spent + r.com : f < 0.1 ? base : (1 - bw) * base + bw * Math.max(r.spent + r.com, r.spent / f);
    r.vac = r.bud ? r.bud - r.eac : 0;
    r.cpi = r.spent > 0 && r.bud ? (r.bud * f) / r.spent : 0;
    r.hEac = f < 0.1 || !r.hb ? r.hb : (1 - bw) * Math.max(r.hb, r.hrs) + (bw * r.hrs) / f;
    r.hpu = r.ud >= 0.25 ? r.hrs / r.ud : 0;
    r.hpuP = r.hb && r.units ? r.hb / r.units : 0;
    r.st = r.bud
      ? r.spent > r.bud || r.eac > r.bud * 1.1
        ? 'r'
        : r.eac > r.bud + 250 || r.spent > r.bud * f * 1.15 + 250
          ? 'a'
          : 'g'
      : r.spent > r.earned + 250
        ? 'a'
        : 'g';
    r.warn =
      r.bud && r.eac > r.bud + 250
        ? `heading for ${eur(r.eac)}, ${eur(r.eac - r.bud)} over its budget`
        : r.hb && r.hEac > r.hb * 1.05
          ? `hours heading for ${num(Math.round(r.hEac))} of ${num(r.hb)} budgeted`
          : '';
  });
  const T = {
    val: sum(R, r => r.val),
    bud: sum(R, r => r.bud),
    spent: sum(R, r => r.spent),
    lab: sum(R, r => r.lab),
    bills: sum(R, r => r.bills),
    claimed: sum(R, r => r.claimed),
    earned: sum(R, r => r.earned),
    hrs: sum(R, r => r.hrs),
    hb: sum(R, r => r.hb),
    com: sum(R, r => r.com),
    eac: sum(R, r => r.eac)
  };
  T.ovh = cost - T.spent;
  T.cost = cost;
  T.comOvh = comOvh;
  return { rows: R, T, cl, g };
}
const SST = { r: ['Over budget', 'r'], a: ['Watch', 'a'], g: ['On track', 'g'] };
const poOpen = o => o.status === 'ordered' || o.status === 'delivered';
function secBlock(p) {
  const sf = secFin(p);
  const ed = perm('budget.edit'),
    cm = perm('costs.manage');
  const cv = +p.contractValue || 0;
  if (!sf)
    return ptype(p) !== 'subcontracting'
      ? ''
      : `<div class="sec"><div class="card sxe"><div><h2>Sections</h2><p class="note">Split the contract value into sections, for example Level 1 smoke dampers or Testing and commissioning. Each section then shows its value, the work done, what was claimed and what has been spent on it.</p></div>${ed ? `<button class="pri" data-a="secEdit" data-id="${e(p.id)}">${ic('plus')}Set up sections</button>` : ''}</div></div>`;
  const { rows: R, T } = sf;
  const diff = cv && Math.abs(T.val - cv) >= 1;
  const row = r => {
    const sp = r.bud ? (r.spent / r.bud) * 100 : 0;
    const st = SST[r.st];
    const hl =
      r.hrs || r.hb
        ? `<small class="sx-h">${num(Math.round(r.hrs))}${r.hb ? ' of ' + num(r.hb) : ''} h${r.hpu ? ` · ${num(Math.round(r.hpu * 10) / 10)} h per circuit${r.hpuP ? ` (plan ${num(Math.round(r.hpuP * 10) / 10)})` : ''}` : ''}</small>`
        : '';
    return `<div class="sx"><div class="sx-n"><b>${e(r.s.name)}</b><small>${eur(r.val)}${cv ? ` · ${Math.round((r.val / cv) * 100)}% of contract` : ''}</small>${hl}</div>
  <div class="sx-b"><div class="sx-l"><small>Work done</small><b>${Math.round(r.done)}%</b></div><div class="track"><i style="width:${Math.min(100, r.done)}%"></i></div><small class="note">${r.claimed ? `${eur(r.claimed)} claimed` : 'Not claimed yet'}${r.s.phase ? '' : ' · % set by hand'}</small></div>
  <div class="sx-b"><div class="sx-l"><small>Spent</small><b>${eur(r.spent)}</b></div>${r.bud ? `<div class="track ${r.st === 'g' ? '' : r.st}"><i style="width:${Math.min(100, sp)}%"></i><s style="left:${Math.min(100, r.done)}%" title="Work done ${Math.round(r.done)}%"></s></div><small class="note">${Math.round(sp)}% of ${eur(r.bud)} budget${r.com ? ` · ${eur(r.com)} ordered` : ''}</small>` : `<div class="track"><i style="width:0"></i></div><small class="note">No budget set${r.com ? ` · ${eur(r.com)} ordered` : ''}</small>`}</div>
  <div class="sx-m"><small>Forecast at end</small><b class="${r.bud && r.vac < -250 ? 'neg' : ''}">${eur(r.eac)}</b><small>${r.bud ? (r.vac < 0 ? eur(-r.vac) + ' over' : eur(r.vac) + ' under') + ' budget' : 'Margin so far ' + eur(r.gain)}</small></div>
  <div class="sx-a"><span class="pill ${st[1]}">${st[0]}</span>${cm ? `<button class="sm" data-a="editCost" data-p="${e(p.id)}" data-s="${e(r.s.id)}">${ic('plus')}Bill</button>` : ''}</div></div>`;
  };
  const tr = r =>
    `<tr><td><b>${e(r.s.name)}</b></td><td class="num">${eur(r.val)}</td><td class="num">${Math.round(r.done)}%</td><td class="num">${eur(r.earned)}</td><td class="num">${eur(r.claimed)}</td><td class="num">${num(Math.round(r.hrs))}${r.hb ? ' / ' + num(r.hb) : ''}</td><td class="num">${eur(r.lab)}</td><td class="num">${eur(r.bills)}</td><td class="num">${eur(r.com)}</td><td class="num"><b>${eur(r.spent)}</b></td><td class="num">${r.bud ? eur(r.bud) : '—'}</td><td class="num">${eur(r.eac)}</td><td class="num"><b class="${r.gain < 0 ? 'neg' : ''}">${eur(r.gain)}</b></td></tr>`;
  const tot = `<tr class="tot"><td><b>All sections</b></td><td class="num"><b>${eur(T.val)}</b></td><td class="num">${T.val ? Math.round((T.earned / T.val) * 100) + '%' : '—'}</td><td class="num">${eur(T.earned)}</td><td class="num">${eur(T.claimed)}</td><td class="num">${num(Math.round(T.hrs))}${T.hb ? ' / ' + num(T.hb) : ''}</td><td class="num">${eur(T.lab)}</td><td class="num">${eur(T.bills)}</td><td class="num">${eur(T.com)}</td><td class="num"><b>${eur(T.spent)}</b></td><td class="num">${T.bud ? eur(T.bud) : '—'}</td><td class="num">${eur(T.eac)}</td><td class="num"><b class="${T.earned - T.spent < 0 ? 'neg' : ''}">${eur(T.earned - T.spent)}</b></td></tr>`;
  return `<div class="sec"><div class="phh"><h2>Sections</h2><span class="note">${pl(R.length, 'section', 'sections')} · ${eur(T.val)}${diff ? ` <span class="pill a">Contract value is ${eur(cv)}</span>` : ''}</span>${ed ? `<button class="sm" data-a="secEdit" data-id="${e(p.id)}" style="margin-left:auto">${ic('edit')}Edit sections</button>` : ''}</div>
 <div class="grid k4 sxk">${kpi('Earned value', eur(T.earned), T.val ? `${Math.round((T.earned / T.val) * 100)}% of the work done · ${eur(T.claimed)} claimed` : '', 0, 'chart')}${kpi(
   'Spent on sections',
   eur(T.spent),
   (T.bud ? `${Math.round((T.spent / T.bud) * 100)}% of ${eur(T.bud)} budget` : 'labour and bills') +
     (T.com ? ` · ${eur(T.com)} ordered` : ''),
   R.some(r => r.st === 'r'),
   'coins'
 )}${kpi('Margin to date', eur(T.earned - T.spent), T.earned ? pct(((T.earned - T.spent) / T.earned) * 100) + ' of earned value, before site overheads' : '', T.earned - T.spent < 0, 'euro')}${kpi('Forecast at completion', eur(T.eac), T.bud ? `${T.eac > T.bud ? eur(T.eac - T.bud) + ' over' : eur(T.bud - T.eac) + ' under'} the ${eur(T.bud)} budget · margin ${eur(T.val - T.eac)}` : '', T.bud && T.eac > T.bud + 250, 'clock')}</div>
 ${
   R.filter(r => r.warn).length
     ? `<div class="sxw">${R.filter(r => r.warn)
         .map(
           r =>
             `<div><span class="pill ${r.st === 'r' ? 'r' : 'a'}">Early warning</span><b>${e(r.s.name)}</b> ${e(r.warn)}${r.cpi ? ` · €${num(Math.round(r.cpi * 100) / 100)} of planned work per €1 spent` : ''}</div>`
         )
         .join('')}</div>`
     : ''
 }
 <div class="card sxs">${R.map(row).join('')}<div class="sx ovh"><div class="sx-n"><b>Site overheads</b><small>Cars, housing, flights and bills without a section. Not split into sections.</small></div><div class="sx-m"><small>Spent</small><b>${eur(T.ovh)}</b></div></div></div>
 <details class="sxd"><summary>Section numbers in a table</summary>${tbl(['Section', '#Value', '#Done', '#Earned', '#Claimed', '#Hours', '#Labour', '#Bills', '#Ordered', '#Spent', '#Budget', '#Forecast', '#Margin to date'], [...R.map(tr), tot], 'scroll')}</details>
 <p class="note">Spent is labour plus bills. Hours booked to a section on the timesheet go straight to it; other hours are shared by the stages ticked off that month on the Progress page, or by section value when nothing was ticked. Forecast at end follows the spending rate so far (spent ÷ work done) once a section is past 10% done, weighted more as the work goes on, and is never less than spent plus open orders. Add a bill to a section by choosing the section on the bill. The bar marker shows how much of the work is done, so spending well past it is a warning.</p></div>`;
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  secEdit: d => {
    const p = by('projects', d.id);
    SE = { pid: p.id, rows: secsOf(p).map(x => ({ ...x })) };
    if (!SE.rows.length) {
      const g = progOf(p.id);
      const last = claimsOf(p.id).pop();
      SE.rows = last
        ? last.lines.map(l => ({
            name: l.desc,
            value: +l.value || 0,
            budget: '',
            phase: g.ph.some(y => y[0] === l.desc) ? l.desc : '',
            done: +l.pct || 0
          }))
        : g.ph.length
          ? claimFromProgress(p.id).map(l => ({ name: l.desc, value: l.value, budget: '', phase: l.desc }))
          : [{ name: '', value: '', budget: '', phase: '' }];
    }
    seRender();
  }
});
