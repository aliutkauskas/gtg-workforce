/*
 * dashboard/overviews.js
 * Finance overview, the client overview and the worker's own overview.
 */
P.fin = () => {
  const rev = m =>
    sum(
      D.invoices.filter(i => i.period === m),
      invNet
    );
  const unpaid = D.invoices.filter(i => ['sent', 'overdue'].includes(invSt(i)));
  const od = unpaid.filter(i => invSt(i) === 'overdue');
  const ps = D.payslips.filter(p => p.period === prevMonth);
  const cu = D.costs.filter(c => c.status === 'unpaid');
  const fu = D.flights.filter(f => !f.paid && f.cost);
  const mh = D.hours.filter(h => h.date.startsWith(thisMonth) && h.status === 'approved');
  const hc = {};
  const hrCost = (wid, pay) => (hc[wid + '|' + pay] ??= costHr(by('workers', wid), pay));
  const rows = D.projects
    .filter(p => p.status === 'active')
    .map(p => {
      const hs = mh.filter(h => h.projectId === p.id);
      const billed = sum(hs, h => {
        const r = rateOf(h.workerId, p.id);
        return (h.hours - h.ot) * r.bill + h.ot * r.billOt;
      });
      const labour = sum(hs, h => {
        const r = rateOf(h.workerId, p.id);
        return h.hours * hrCost(h.workerId, r.pay);
      });
      return [p, billed, labour];
    });
  const mx = Math.max(1, ...rows.map(r => r[1]));
  const cat = {};
  D.costs.filter(c => c.date.startsWith(thisMonth)).forEach(c => (cat[c.category] = (cat[c.category] || 0) + c.amount));
  const cmax = Math.max(1, ...Object.values(cat));
  return (
    hero(
      'Finance overview',
      `${fm(thisMonth)} · all amounts in EUR`,
      [
        [
          'Receivables outstanding',
          eur(sum(unpaid, i => invNet(i) * (1 + i.vatRate / 100))),
          `${pl(unpaid.length, 'invoice', 'invoices')} · ${od.length} overdue`
        ],
        ['Invoiced for ' + fm(prevMonth), eur(rev(prevMonth)), 'excl. VAT'],
        ['Payroll ' + fm(prevMonth), eur(sum(ps, p => pay(p).gross)), 'gross · net ' + eur(sum(ps, p => pay(p).net))],
        [
          'Supplier bills unpaid',
          eur(sum(cu, c => c.amount) + sum(fu, f => f.cost)),
          `${pl(cu.length, 'bill', 'bills')} · ${pl(fu.length, 'flight', 'flights')}`
        ]
      ],
      `<button class="pri" data-a="go" data-p="payslips">${ic('wallet')}Run payslips</button><button data-a="go" data-p="invoices">${ic('receipt')}Invoice clients</button>`
    ) +
    `
 <div class="grid c2"><div class="card"><h2>Billable vs labour cost, approved hours this month</h2><p class="note">Blue is what we bill the client, grey is gross wages plus employer contributions.</p>${rows.map(([p, b, l]) => `<div style="margin:12px 0"><div style="display:flex;justify-content:space-between;font-size:13px"><b>${e(p.name)}</b><span>${eur(b)} · margin ${b ? Math.round(((b - l) / b) * 100) : 0}%</span></div><div class="track" style="margin-top:5px"><i style="width:${(b / mx) * 100}%"></i></div><div class="track" style="margin-top:3px"><i style="width:${(l / mx) * 100}%;background:var(--n)"></i></div></div>`).join('')}</div>
 <div class="card"><h2>Costs booked this month</h2>${
   Object.entries(cat)
     .map(
       ([k, v]) =>
         `<div class="hb"><span>${e(k)}</span><div class="track"><i style="width:${(v / cmax) * 100}%"></i></div><b class="num">${eur(v)}</b></div>`
     )
     .join('') || '<p class="note">No costs yet.</p>'
 }
 <h2 style="margin-top:20px">Overdue client invoices</h2><div class="list">${od.map(i => `<div><div><div class="t">${e(i.number)} · ${e(cname(i.clientId))}</div><small>Due ${fd(i.due)}</small></div><b>${eur(invNet(i) * (1 + i.vatRate / 100))}</b></div>`).join('') || '<div class="note">None.</div>'}</div></div></div>`
  );
};
P.cdash = () => {
  const c = by('clients', S.id);
  const ps = D.projects.filter(p => okP(p.id));
  const ws = visWorkers();
  const u = CU();
  const pend = D.hours.filter(h => h.status === 'pending' && cOfP(h.projectId) === S.id && cliHrsP(h.projectId));
  const pw = pendWeeks();
  const inv = D.invoices.filter(i => i.clientId === S.id && i.status !== 'draft');
  const open = inv.filter(i => ['sent', 'overdue'].includes(invSt(i)));
  return (
    hero(
      `${hello()}, ${e(((u ? u.name : c?.contact) || '').split(' ')[0])}`,
      `${e(c?.name || '')} · ${u?.role === 'site' ? 'Site manager · ' + e(ps.map(p => p.site || p.name).join(', ')) : cliHrs() ? 'your projects, people on site and hours to approve' : 'your projects and people on site'}`,
      [
        ...(cliHrs() ? [['Timesheets waiting for you', pw.length, mixT(pw.flatMap(g => g.es))]] : []),
        ['Workers on site', ws.length, pl(ps.filter(p => p.status === 'active').length, 'active project', 'active projects')],
        ...(perm('invoices')
          ? [
              [
                'Open invoices',
                eur(sum(open, i => invNet(i) * (1 + i.vatRate / 100))),
                pl(open.length, 'invoice', 'invoices') + ' incl. VAT'
              ]
            ]
          : []),
        ...(cliHrs()
          ? [
              [
                'Approved this month',
                ...kpiT(D.hours.filter(h => h.status === 'approved' && h.date.startsWith(thisMonth) && cliHrsP(h.projectId)))
              ]
            ]
          : [])
      ],
      cliHrs()
        ? `<button class="pri" data-a="go" data-p="hours">${ic('check')}Approve timesheets</button>`
        : ps.some(subP) && perm('progress')
          ? `<button class="pri" data-a="go" data-p="progress">${ic('chart')}See progress</button>`
          : ''
    ) +
    hoTodo() +
    cvTodo() +
    liveOps(ps) +
    `<div class="grid c2">${ps
      .map(p => {
        const pw = D.workers.filter(w => w.projectId === p.id);
        return `<div class="card"><div style="display:flex;justify-content:space-between;gap:8px"><div><h2>${e(p.name)}</h2><p class="note" style="margin:4px 0 12px">${e(p.site)} · ${fd(p.start)} to ${fd(p.end)}</p></div><div class="pills">${tpill(ptype(p))}${pill(p.status)}</div></div>${pw.map(w => `<span class="chip">${av(w)}${e(wn(w))} · ${e(w.position)}${perm('see.billrates') && +rateOf(w.id, p.id).bill ? ` · <b>${eur(rateOf(w.id, p.id).bill)}/h</b>` : ''}</span>`).join('') || '<p class="note">No workers assigned yet.</p>'}</div>`;
      })
      .join('')}</div>`
  );
};
P.wdash = () => {
  const w = by('workers', S.id);
  if (!w) return head('Worker not found', '');
  const st = curStay(w.id),
    ns = nextStay(w.id),
    car = carOf(w.id),
    f = nextFlight(w.id),
    p = by('projects', w.projectId);
  const mh = D.hours.filter(h => h.workerId === w.id && h.date.startsWith(thisMonth));
  const lp = D.payslips.filter(x => x.workerId === w.id).sort((a, b) => (a.period < b.period ? 1 : -1))[0];
  const card = (t, body) =>
    `<div class="card"><div class="li" style="margin-bottom:14px"><span class="ib" style="background:var(--acc2);color:var(--acc)">${ic({ 'Time off': 'cal', 'Where I work': 'brief', 'My housing': 'bed', 'My car': 'car', 'Next flight': 'plane', 'My documents': 'file', 'My tools': 'tool' }[t])}</span><h3>${t}</h3></div>${body}</div>`;
  return (
    hero(
      `${hello()}, ${e(w.first)}`,
      [w.position, p?.name, p?.site].filter(Boolean).map(e).join(' · '),
      [
        dayOnly(w)
          ? [
              'Days worked this month',
              dtxt(dsum(mh)),
              `${mh.filter(h => h.status === 'approved').length} approved · ${mh.filter(h => h.status === 'pending').length} waiting`
            ]
          : [
              'Hours this month',
              num(sum(mh, h => h.hours)) + ' h',
              `${mh.filter(h => h.status === 'approved').length} approved · ${mh.filter(h => h.status === 'pending').length} waiting`
            ],
        ['My pay', payTxt(w.id, w.projectId), PAYT[payT(w)]],
        dayOnly(w)
          ? (() => {
              const m = tsDue(w);
              const es = D.hours.filter(h => h.workerId === w.id && h.date.startsWith(m));
              return [
                'My timesheet',
                es.length ? { pending: 'Waiting', approved: 'Approved', rejected: 'Sent back' }[wkStatus(es)] : 'Not sent',
                fm(m) + (es.length ? ' · ' + dtxt(dsum(es)) : '')
              ];
            })()
          : ['Days worked', String(new Set(mh.map(h => h.date)).size), 'this month'],
        ['Last payslip', lp ? eur(pay(lp).net) : '—', lp ? fm(lp.period) + ' · net' : '']
      ],
      perm('hours.log')
        ? `<button class="pri" data-a="weekForm">${ic('clock')}${dayOnly(w) ? 'Submit my timesheet for ' + fm(tsDue(w)) : `Submit this week's timesheet`}</button>`
        : ''
    ) +
    `${clockCard(w)}${myWorkCard(w)}${appCard()}${(() => {
      const td = D.requests.filter(q => q.workerId === w.id && ['open', 'rejected'].includes(q.status));
      return td.length
        ? `<div class="card todo"><div class="ch"><h2>${ic('alert')} You have ${td.length} thing${td.length > 1 ? 's' : ''} to do</h2></div><div class="list">${td.map(q => `<div><div><div class="t">${e(q.name)}</div><small>${q.kind === 'sign' ? 'Read and sign' : 'Upload a photo or PDF'}${q.due ? ' · due ' + fd(q.due) : ''}</small></div><button class="sm pri" data-a="${q.kind === 'sign' ? 'reqSign' : 'reqUpload'}" data-id="${e(q.id)}">${q.kind === 'sign' ? 'Sign' : 'Upload'}</button></div>`).join('')}</div></div>`
        : '';
    })()}<div class="grid c3">${card('Where I work', p ? `<dl class="dl"><dt>Project</dt><dd>${e(p.name)}</dd><dt>Client</dt><dd>${e(cname(p.clientId))}</dd><dt>Site</dt><dd>${e(p.site)}</dd></dl>` : '<p class="note">Not assigned.</p>')}
 ${card('My housing', st ? `<dl class="dl"><dt>Address</dt><dd>${e(by('houses', st.houseId)?.address)}</dd><dt>Checked in</dt><dd>${fd(st.checkIn)}</dd><dt>Check-out</dt><dd>${st.checkOut ? fd(st.checkOut) : 'Open-ended'}</dd><dt>Deduction</dt><dd>${eur(st.deduction)} / month</dd></dl>` : '<p class="note">No company housing.</p>' + (ns ? `<p>Next check-in ${fd(ns.checkIn)}, ${e(by('houses', ns.houseId)?.address)}</p>` : ''))}
 ${card('My car', car ? `<dl class="dl"><dt>Car</dt><dd>${e(car.model)}</dd><dt>Plate</dt><dd>${e(car.plate)}</dd><dt>Insurance</dt><dd>${exp(car.insurance)}</dd></dl>` : '<p class="note">No car assigned.</p>')}
 ${
   myTools(w.id).length
     ? card(
         'My tools',
         `<div class="list">${myTools(w.id)
           .map(
             t =>
               `<div><div><div class="t">${e(t.name)}</div><small>${e(t.serial ? 'S/N ' + t.serial : t.category || '')}${t.issuedOn ? ' · since ' + fd(t.issuedOn) : ''}</small></div></div>`
           )
           .join('')}</div>`
       )
     : ''
 }
 ${(() => {
   const nl = D.leave
     .filter(l => l.workerId === w.id && !['rejected', 'cancelled'].includes(l.status) && l.to >= today)
     .sort((a, b) => (a.from < b.from ? -1 : 1))[0];
   return perm('leave.request') || nl
     ? card(
         'Time off',
         nl
           ? `<dl class="dl"><dt>${e(LVT[nl.type] || '')}</dt><dd>${fd(nl.from)} → ${fd(nl.to)}</dd><dt>Status</dt><dd>${lvPill(nl)}</dd></dl><div class="acts" style="justify-content:flex-start;margin-top:10px"><button class="sm" data-a="go" data-p="leave">Open</button></div>`
           : `<p class="note">No rotation or holiday planned.</p><div class="acts" style="justify-content:flex-start;margin-top:10px"><button class="sm pri" data-a="lvNew">${ic('plus')}Request time off</button></div>`
       )
     : '';
 })()}
 ${card('Next flight', f ? `<dl class="dl"><dt>Date</dt><dd>${fd(f.date)}</dd><dt>Route</dt><dd>${e(f.from)} → ${e(f.to)}</dd><dt>Airline</dt><dd>${e(f.airline)}</dd><dt>Booking</dt><dd>${e(f.ref)}</dd></dl>${tkt(f, 1) ? `<div class="acts" style="margin-top:10px">${tkt(f, 1)}<button class="sm" data-a="go" data-p="flights">All my flights</button></div>` : ''}` : '<p class="note">No flights booked.</p>')}
 ${card(
   'My documents',
   `<div class="list">${
     D.docs
       .filter(d => d.workerId === w.id)
       .map(
         d =>
           `<div><div><div class="t">${e(d.title)}</div><small>${d.expires ? 'Valid to ' + fd(d.expires) : ''}</small></div>${pill(docSt(d))}</div>`
       )
       .join('') || '<p class="note">None uploaded.</p>'
   }</div>`
 )}</div>`
  );
};
