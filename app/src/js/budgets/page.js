/*
 * budgets/page.js
 * The Project budgets page and the detail of one project.
 */
P.budget = () => {
  const p = F.bp && by('projects', F.bp);
  if (p) return budgetDetail(p);
  const rows = D.projects.filter(tyOk).map(p => ({ p, t: projFin(p, perMonths(p)), pl: projPlan(p) }));
  const T = { rev: sum(rows, x => x.t.rev), cost: sum(rows, x => x.t.cost) };
  T.profit = T.rev - T.cost;
  const per = F.bper === 'todate' ? 'all time' : fm(F.bper);
  return (
    head(
      'Project budgets',
      `What each project brings in and what it costs: wages, cars, housing, flights and other · ${per}`,
      `<select data-f="ety" id="f-ety" aria-label="Type of work">${opt(Object.entries(ETY), F.ety, 'Recruitment and subcontracting')}</select>` +
        perSel()
    ) +
    `<div class="grid k4">${kpi('Revenue', eur(T.rev), 'invoiced, or earned from hours where not invoiced yet', 0, 'euro')}${kpi('Costs', eur(T.cost), 'wages, cars, housing, flights, other', 0, 'coins')}${kpi('Profit', eur(T.profit), T.rev ? 'margin ' + pct((T.profit / T.rev) * 100) : '', 0, 'chart')}${kpi('Projects needing attention', rows.filter(x => x.pl.al.some(a => a[0] === 'r')).length + ' / ' + rows.length, rows.filter(x => x.pl.al.length).length + ' with alerts', 0, 'alert')}</div>` +
    `<div class="sec">${bLegend()}<div class="grid c2">${rows
      .map(({ p, t, pl }) => {
        const cv = +p.contractValue || 0;
        const u = cv ? pl.td.rev / cv : 0;
        return `<div class="card bcard"><div class="ch"><div><h2><button class="link" data-a="budOpen" data-id="${e(p.id)}">${e(p.name)}</button></h2><p class="note" style="margin:2px 0 0">${e(cname(p.clientId))} · ${fd(p.start)} – ${fd(p.end)}</p></div><div class="pills">${tpill(ptype(p))}${pill(p.status)}</div></div>
  <div class="bfig"><div><small>Revenue</small><b>${eur(t.rev)}</b></div><div><small>Costs</small><b>${eur(t.cost)}</b></div><div><small>Profit</small><b class="${t.profit < 0 ? 'neg' : ''}">${eur(t.profit)}</b></div><div><small>Margin</small><b>${t.rev ? pct(t.margin) : '—'}</b></div></div>
  ${t.rev || t.cost ? costBar(t) : '<p class="note">No money in or out for this period.</p>'}
  ${cv ? `<div class="cv"><div class="ch"><small>Contract value ${eur(cv)}</small><small><b>${Math.round(u * 100)}%</b> used to date</small></div><div class="track ${u >= 1 ? 'r' : u >= 0.8 ? 'a' : ''}"><i style="width:${Math.min(100, u * 100)}%"></i></div></div>` : `<p class="note" style="margin:10px 0 0">No contract value or budget set yet.</p>`}
  ${alertList(pl.al)}<div class="acts" style="margin-top:12px"><button class="sm" data-a="budOpen" data-id="${e(p.id)}">Open breakdown</button>${perm('budget.edit') ? `<button class="sm" data-a="budSet" data-id="${e(p.id)}">Set budget</button>` : ''}</div></div>`;
      })
      .join('')}</div></div>` +
    `<div class="sec"><h2>All projects in numbers</h2>` +
    tbl(
      ['Project', '#Revenue', '#Wages', '#Cars', '#Housing', '#Flights', '#Other', '#Profit', '#Margin'],
      rows.map(
        ({ p, t }) =>
          `<tr><td><button class="link" data-a="budOpen" data-id="${e(p.id)}">${e(p.name)}</button><small>${e(cname(p.clientId))}</small></td><td class="num">${eur(t.rev)}</td><td class="num">${eur(t.wages)}</td><td class="num">${eur(t.cars)}</td><td class="num">${eur(t.hnet)}</td><td class="num">${eur(t.flights)}</td><td class="num">${eur(t.other)}</td><td class="num"><b class="${t.profit < 0 ? 'neg' : ''}">${eur(t.profit)}</b></td><td class="num">${t.rev ? pct(t.margin) : '—'}</td></tr>`
      )
    ) +
    `</div>`
  );
};
function budgetDetail(p) {
  const t = projFin(p, perMonths(p)),
    pl = projPlan(p),
    td = pl.td;
  const per = F.bper === 'todate' ? 'project to date' : fm(F.bper);
  const sc = Math.max(t.rev, t.cost, 1);
  const line = (l, v, c, sign, sub) =>
    `<div class="wf"><span>${l}${sub ? `<small>${sub}</small>` : ''}</span><div class="wtrack"><i style="width:${(Math.abs(v) / sc) * 100}%;background:${c}" title="${l}: ${eur(v)}"></i></div><b class="num">${sign}${eur(Math.abs(v))}</b></div>`;
  const wf = `${line('From the client', t.rev - t.rebill, 'var(--ink)', '', t.inv ? 'invoiced' : t.earned ? 'earned from hours, not invoiced yet' : '')}${t.rebill ? line('Flights rebilled to client', t.rebill, 'var(--ink)', '+ ') : ''}
 ${BK.map(([k, l, c]) => (k === 'housing' ? line('Housing', t.housing, c, '− ', 'rent shared by nights stayed') + (t.hrec ? line('Housing paid back by workers', t.hrec, 'var(--mute)', '+ ', 'salary deductions') : '') : line(l, t[k], c, '− ', { wages: 'gross pay + employer tax', cars: 'lease and running cost of assigned cars', flights: "tickets for this project's workers", other: 'supplier bills tagged to this project: materials, training, other' }[k]))).join('')}
 <div class="wf tot"><span>Profit</span><div class="wtrack"><i style="width:${(Math.max(0, t.profit) / sc) * 100}%;background:var(--ink)"></i></div><b class="num ${t.profit < 0 ? 'neg' : ''}">${eur(t.profit)}</b></div>`;
  const bud = k => +p[BUD[k]] || 0;
  const brow = (l, act, b, fc, inv) => {
    const u = b ? act / b : 0;
    const st = !b
      ? ''
      : inv
        ? act >= b
          ? 'r'
          : act >= 0.8 * b || fc > b * 1.001
            ? 'a'
            : ''
        : act > b
          ? 'r'
          : fc > b * 1.001 || act >= 0.8 * b
            ? 'a'
            : '';
    return `<tr><td><b>${l}</b></td><td class="num">${b ? eur(b) : '<span class="note">not set</span>'}</td><td class="num">${eur(act)}</td><td style="min-width:120px">${b ? `<div class="track ${st}"><i style="width:${Math.min(100, u * 100)}%"></i></div><small>${Math.round(u * 100)}%</small>` : ''}</td><td class="num">${p.end > today ? eur(fc) : '—'}</td><td>${!b ? '' : st === 'r' ? '<span class="pill r">Over</span>' : st === 'a' ? '<span class="pill a">Watch</span>' : '<span class="pill g">OK</span>'}</td></tr>`;
  };
  const brows = [
    brow('Contract value (money in)', td.rev, +p.contractValue || 0, pl.fc.rev, 1),
    ...BK.map(([k, l]) => brow(l, k === 'housing' ? td.hnet : td[k], bud(k), pl.fc[k]))
  ];
  const tc = BK.reduce((a, [k]) => a + bud(k), 0);
  if (tc) brows.push(brow('All costs', td.cost, tc, pl.fc.cost));
  const ms = td.ms.slice().reverse();
  return (
    `<div class="crumb"><button class="link" data-a="budBack">${ic('back')} All projects</button></div>` +
    head(
      e(p.name) + ' ' + tpill(ptype(p)),
      [
        e(cname(p.clientId)),
        e(p.site || ''),
        p.start || p.end ? `${p.start ? fd(p.start) : '…'} – ${p.end ? fd(p.end) : '…'}` : ''
      ]
        .filter(Boolean)
        .join(' · '),
      perSel(p) +
        (perm('budget.edit') ? `<button data-a="budSet" data-id="${e(p.id)}">Set budget</button>` : '') +
        (perm('costs.manage') ? `<button class="pri" data-a="editCost" data-p="${e(p.id)}">Add project cost</button>` : '')
    ) +
    `<div class="grid k4">${kpi('Revenue', eur(t.rev), per, 0, 'euro')}${kpi('Costs', eur(t.cost), num(Math.round(t.hrs)) + ' hours worked', 0, 'coins')}${kpi('Profit', eur(t.profit), t.rev ? 'margin ' + pct(t.margin) + (+p.targetMargin ? ' · target ' + num(p.targetMargin) + '%' : '') : '', t.profit < 0, 'chart')}${kpi('Per hour worked', t.hrs ? eur(t.rev / t.hrs) : '—', t.hrs ? `costs ${eur(t.cost / t.hrs)} · profit ${eur(t.profit / t.hrs)}` : '', 0, 'clock')}</div>` +
    secBlock(p) +
    (ptype(p) === 'subcontracting' ? varBlock(p) + poBlock(p) + claimBlock(p) : '') +
    `<div class="grid c2 sec"><div class="card"><h2>From client money to profit</h2><p class="note" style="margin:4px 0 12px">${per}</p>${wf}</div>
 <div class="card"><h2>Alerts</h2><p class="note" style="margin:4px 0 12px">Checked against the budget, project to date</p>${alertList(pl.al)}
 ${pl.left ? `<p class="note" style="margin-top:14px">Forecast uses the average of the last two full months and ${num(Math.round(pl.left * 10) / 10)} months left until ${fd(p.end)}: about ${eur(pl.fc.rev)} in and ${eur(pl.fc.cost)} out, so ${eur(pl.fc.rev - pl.fc.cost)} profit at the end.</p>` : ''}</div></div>` +
    `<div class="sec"><h2>Budget against actual, project to date</h2>` +
    tbl(['Line', '#Budget', '#Spent so far', 'Used', '#Forecast at end', 'Status'], brows) +
    `</div>` +
    `<div class="sec"><h2>Month by month</h2>` +
    tbl(
      ['Month', '#Hours', '#Revenue', '#Wages', '#Cars', '#Housing', '#Flights', '#Other', '#Profit', '#Margin'],
      ms.map(
        x =>
          `<tr><td><b>${fm(x.m)}</b><small>${x.src === 'invoiced' ? 'invoiced' : x.src === 'hours' ? 'from hours, not invoiced yet' : ''}</small></td><td class="num">${num(Math.round(x.hrs))}</td><td class="num">${eur(x.rev)}</td><td class="num">${eur(x.wages)}</td><td class="num">${eur(x.cars)}</td><td class="num">${eur(x.hnet)}</td><td class="num">${eur(x.flights)}</td><td class="num">${eur(x.other)}</td><td class="num"><b class="${x.profit < 0 ? 'neg' : ''}">${eur(x.profit)}</b></td><td class="num">${x.rev ? pct(x.margin) : '—'}</td></tr>`
      )
    ) +
    `</div>`
  );
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  budOpen: d => {
    F.bp = d.id;
    render();
    scrollTo(0, 0);
  },
  budBack: () => {
    F.bp = '';
    render();
  },
  budSet: d => {
    const p = by('projects', d.id);
    form(
      'Budget · ' + p.name,
      [
        { t: 'h', l: 'Money in' },
        { k: 'contractValue', t: 'number', l: 'Contract / order value from the client €' },
        { k: 'targetMargin', t: 'number', l: 'Target margin %' },
        { t: 'h', l: 'Cost budget for the whole project' },
        { k: 'bWages', t: 'number', l: 'Wages €' },
        { k: 'bCars', t: 'number', l: 'Cars €' },
        { k: 'bHousing', t: 'number', l: 'Housing € (after worker deductions)' },
        { k: 'bFlights', t: 'number', l: 'Flights €' },
        { k: 'bOther', t: 'number', l: 'Other €' }
      ],
      p,
      o => {
        put('projects', { ...p, ...o });
        toast('Budget saved for ' + p.name);
      }
    );
  },
  pvSet: d => {
    const p = by('projects', d.id);
    if (!p) return;
    form(
      'Contract value · ' + p.name,
      [{ k: 'contractValue', t: 'number', l: 'Contract value € without VAT', req: 1, full: 1 }],
      p,
      o => {
        put('projects', { ...p, ...o });
        toast('Contract value saved for ' + p.name);
      }
    );
  }
});
