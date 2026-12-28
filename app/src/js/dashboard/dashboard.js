/*
 * dashboard/dashboard.js
 * The page registry (P) and the office dashboard with its first-steps card.
 */
// ---------- pages ----------
const P = {};
// First steps for a new company: shown on the dashboard until the basics are in place.
function startCard() {
  if (!['superadmin', 'admin'].includes(S.role)) return '';
  const co = COMP();
  const srv = !!window.GTG_SERVER;
  if (srv && !startCard.ld) {
    startCard.ld = 1;
    lgLoad();
    if (S.role === 'superadmin') msLoad();
  }
  const st = [
    [
      !!(co.code && co.iban),
      'Company details',
      'Company code, VAT code, address and bank account for invoices and payslips.',
      'coEdit',
      {},
      'Open company details'
    ],
    [
      D.clients.length > 0,
      'Add your first client',
      'The company you send workers to or do the work for.',
      'editClient',
      {},
      'Add client'
    ],
    [
      D.projects.length > 0,
      'Add a project',
      'The site, client rate and dates. Subcontracting projects can have a budget.',
      'editProject',
      {},
      'Add project'
    ],
    [
      D.workers.length > 0,
      'Register your workers',
      'Personal details, tax profile, pay and project for each person.',
      'editWorker',
      {},
      'Register worker'
    ],
    ...(srv
      ? [
          [
            (LG || []).length > 1,
            'Give people a sign-in',
            'Workers and client contacts get an email to set their own password.',
            'go',
            { p: 'logins' },
            'Open logins'
          ],
          ...(S.role === 'superadmin'
            ? [
                [
                  !!(MS && MS.hasPassword),
                  'Connect the company mailbox',
                  'So payslips, invoices and reminders are sent from your address.',
                  'go',
                  { p: 'email' },
                  'Open email'
                ]
              ]
            : [])
        ]
      : [])
  ];
  if (st.every(x => x[0]) || F.startHide) return '';
  const n = st.filter(x => x[0]).length;
  return `<div class="card sec gs"><div class="ch"><div><h2>Getting started</h2><p class="note" style="margin:4px 0 0">${n} of ${st.length} done. This card goes away once everything is set up.</p></div><button class="sm" data-a="startHide">Hide for now</button></div><ol class="gsl">${st
    .map(
      ([ok, t, d, a, ds, b]) =>
        `<li class="${ok ? 'ok' : ''}"><span class="gsn">${ok ? ic('check') : ''}</span><div><b>${t}</b><small>${d}</small></div>${
          ok
            ? '<span class="pill g">Done</span>'
            : `<button class="sm pri" data-a="${a}"${Object.entries(ds)
                .map(([k, v]) => ` data-${k}="${v}"`)
                .join('')}>${b}</button>`
        }</li>`
    )
    .join('')}</ol></div>`;
}
// Everything that needs someone's attention, oldest date first: [date, title, text, r|a|b].
// Used by the dashboard list and the alerts bell in the top bar.
function attList() {
  const exDocs = D.docs.filter(d => d.expires && days(today, d.expires) <= 30);
  const att = [];
  exDocs.forEach(d =>
    att.push([
      d.expires,
      `${e(d.title)} · ${e(wname(d.workerId))}`,
      d.expires < today ? 'Document expired' : 'Document expires ' + fd(d.expires),
      d.expires < today ? 'r' : 'a'
    ])
  );
  D.cars.forEach(c => {
    [
      ['insurance', 'Insurance'],
      ['inspection', 'Technical inspection']
    ].forEach(([k, l]) => {
      if (c[k] && days(today, c[k]) <= 30)
        att.push([
          c[k],
          `${e(c.plate)} · ${e(c.model)}`,
          `${l} ${c[k] < today ? 'expired' : 'due'} ${fd(c[k])}`,
          c[k] < today ? 'r' : 'a'
        ]);
    });
  });
  D.projects
    .filter(p => (p.reqs || []).length && p.status !== 'finished')
    .forEach(p => {
      const bad = [],
        wr = [];
      D.workers
        .filter(w => w.projectId === p.id && w.status !== 'inactive')
        .forEach(w => {
          const C = compl(w, p);
          const m = C.filter(x => !x.ok);
          if (m.length) bad.push([w, m]);
          else C.filter(x => x.ok && x.warn).forEach(x => wr.push([w, x]));
        });
      if (bad.length)
        att.push([
          today,
          `Site rules · ${e(p.name)}`,
          bad.length === 1
            ? `${wn(bad[0][0])} is missing: ${rL(bad[0][1])}`
            : `${bad.length} workers not cleared: ${bad.map(([w]) => wn(w)).join(', ')}`,
          'r'
        ]);
      if (wr.length)
        att.push([
          today,
          `Site rules · ${e(p.name)}`,
          wr.length === 1 ? `${wn(wr[0][0])}: ${i18nT(wr[0][1].l)} ${wr[0][1].warn}` : `${wr.length} papers run out soon`,
          'a'
        ]);
    });
  d183Att(att);
  if (perm('payslips.manage'))
    D.projects
      .filter(p => isAT(p) && p.status === 'active')
      .forEach(p => {
        const R = atWorkers(p, thisMonth).map(w => atRow(w, p, thisMonth));
        const sh = R.filter(r => r.st === 'short'),
          nk = R.filter(r => r.st === 'nokv');
        if (sh.length)
          att.push([
            today,
            `Austria · ${e(p.name)}`,
            `${sh.length === 1 ? wn(sh[0].w) + ' is' : sh.length + ' workers are'} paid below the KV minimum. Top up ${eur(sum(sh, r => r.short))}.`,
            'r'
          ]);
        if (nk.length)
          att.push([
            today,
            `Austria · ${e(p.name)}`,
            `${nk.length === 1 ? wn(nk[0].w) + ' has' : nk.length + ' workers have'} no Austrian wage group yet.`,
            'a'
          ]);
      });
  if (perm('invoices.manage'))
    D.invoices
      .filter(i => i.check)
      .forEach(i =>
        att.push([
          today,
          `${e(i.number)} · ${e(cname(i.clientId))}`,
          `Check: the lines add up to ${eur(i.check.sum)}, the invoice says ${eur(i.check.printed)}`,
          'a'
        ])
      );
  if (perm('invoices.manage'))
    D.invoices
      .filter(invOldRead)
      .forEach(i =>
        att.push([
          today,
          `${e(i.number)} · ${e(cname(i.clientId))}`,
          'Check: only 1 line was taken from the file. Read the lines again',
          'a'
        ])
      );
  advTodo().forEach(a =>
    att.push([
      a.needBy || a.created || today,
      `${e(wname(a.workerId))} · ${eur(a.amount)}`,
      a.status === 'requested' ? 'Asks for an advance' : 'Advance approved, to be paid',
      'a'
    ])
  );
  if (perm('costs.manage'))
    D.costs
      .filter(c => c.check)
      .forEach(c =>
        att.push([today, `${e(c.supplier)}${c.ref ? ' · ' + e(c.ref) : ''}`, 'Check: ' + (c.check.note || 'the amounts'), 'a'])
      );
  D.invoices
    .filter(i => invSt(i) === 'overdue')
    .forEach(i => att.push([i.due, `${e(i.number)} · ${e(cname(i.clientId))}`, 'Invoice overdue since ' + fd(i.due), 'r']));
  D.stays
    .filter(s => s.checkOut && s.checkOut >= today && days(today, s.checkOut) <= 14)
    .forEach(s =>
      att.push([s.checkOut, `${e(wname(s.workerId))} · ${e(by('houses', s.houseId)?.name)}`, 'Checks out ' + fd(s.checkOut), 'b'])
    );
  D.workers
    .filter(w => w.status !== 'inactive')
    .forEach(w =>
      [
        ['passportExpiry', 'Passport'],
        ['permitExpiry', 'Residence / work permit'],
        ['valttiExpiry', 'Valtti card'],
        ['a1Expiry', 'A1 certificate']
      ].forEach(([k, l]) => {
        if (w[k] && days(today, w[k]) <= 60)
          att.push([w[k], `${l} · ${e(wn(w))}`, `${w[k] < today ? 'Expired' : 'Expires'} ${fd(w[k])}`, w[k] < today ? 'r' : 'a']);
      })
    );
  D.leave
    .filter(l => l.status === 'requested')
    .forEach(l =>
      att.push([
        l.from,
        `${e(LVT[l.type] || 'Time off')} · ${e(wname(l.workerId))}`,
        `Asks for ${fd(l.from)} – ${fd(l.to)}, waiting for approval`,
        'b'
      ])
    );
  D.leave
    .filter(l => lvSt(l) === 'tobook' && days(today, l.from) <= 30)
    .forEach(l =>
      att.push([
        l.from,
        `Book flights · ${e(wname(l.workerId))}`,
        `${e(LVT[l.type] || 'Time off')} from ${fd(l.from)}, tickets not booked yet`,
        days(today, l.from) <= 10 ? 'a' : 'b'
      ])
    );
  D.requests
    .filter(q => q.status === 'submitted')
    .forEach(q =>
      att.push([q.submitted || today, `${e(q.name)} · ${e(wname(q.workerId))}`, 'Uploaded, waiting for your review', 'b'])
    );
  if (perm('payslips.manage')) {
    const tm = prevMonth;
    const tp = taxPack(tm);
    const dn = closeDoc(tm).done || {};
    const left = TAXK.filter(([k]) => !dn[k]);
    if (tp.L.length && left.length && days(today, tp.samDue) <= 10)
      att.push([
        tp.samDue,
        `GPM and Sodra · ${fm(tm)}`,
        `${left.length} of 4 steps left · Sodra ${eur(tp.T.sodra)}, GPM ${eur(tp.T.gpm)} · due ${fd(tp.samDue)}`,
        tp.samDue < today ? 'r' : days(today, tp.samDue) <= 3 ? 'a' : 'b'
      ]);
    [
      ...tp.sd1.filter(w => !w.sodra1At && !ctOf(w.id)),
      ...tp.sd2.filter(w => !w.sodra2At && !D.terms.some(t => t.workerId === w.id && t.status === 'approved'))
    ].forEach(w =>
      att.push([
        w.start,
        `Sodra ${w.end ? '2-SD' : '1-SD'} · ${e(wn(w))}`,
        w.end ? `Leaving ${fd(w.end)}, notice not filed yet` : `Starts ${fd(w.start)}, notice not filed yet`,
        'a'
      ])
    );
  }
  if (perm('workers.edit')) {
    D.terms
      .filter(t => t.status === 'requested')
      .forEach(t =>
        att.push([
          t.lastDay,
          `Ends contract · ${e(wname(t.workerId))}`,
          `Asks to leave on ${fd(t.lastDay)}: ${(TGR[t.ground] || TGR.other)[1]}`,
          'a'
        ])
      );
    sdList()
      .filter(x => x.state !== 'submitted' && days(today, x.due) <= 7)
      .forEach(x =>
        att.push([
          x.due,
          `Sodra ${x.type} · ${e(wn(x.w))}`,
          `${x.type === '1-SD' ? 'Starts' : 'Leaves'} ${fd(x.date)} · file in EDAS by ${fd(x.due)}`,
          x.state === 'overdue' ? 'r' : 'a'
        ])
      );
  }
  if (perm('progress.edit'))
    D.projects.forEach(p => {
      const L = D.issues.filter(x => x.projectId === p.id && x.status !== 'done');
      if (L.length)
        att.push([
          L.map(x => x.raisedOn).sort()[0] || today,
          `Problems on site · ${e(p.name)}`,
          L.length === 1
            ? `${e(L[0].raisedBy || '')}: ${e(L[0].title)}`
            : `${L.length} problems reported, the oldest on ${fd(L.map(x => x.raisedOn).sort()[0])}`,
          'r'
        ]);
    });
  if (billsOn()) {
    const n = billsOpen().length;
    if (n)
      att.push([
        today,
        'Bills to sort',
        n === 1 ? '1 invoice is waiting to be checked' : `${n} invoices are waiting to be checked`,
        'a'
      ]);
  }
  att.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  return att;
}
P.dash = () => {
  const act = D.workers.filter(w => w.status === 'active');
  const mh = D.hours.filter(h => h.date.startsWith(thisMonth));
  const pend = mh.filter(h => h.status === 'pending');
  const pw = pendWeeks();
  const unpaid = D.invoices.filter(i => ['sent', 'overdue'].includes(invSt(i)));
  const exDocs = D.docs.filter(d => d.expires && days(today, d.expires) <= 30);
  const beds = sum(D.houses, h => h.beds),
    used = D.stays.filter(s => stayOn(s, today)).length;
  const att = attList();
  const byP = D.projects
    .filter(p => p.status === 'active')
    .map(p => {
      const es = mh.filter(h => h.projectId === p.id);
      return [p, sum(es, h => h.hours), mixT(es)];
    });
  const mx = Math.max(1, ...byP.map(x => x[1]));
  const fl = D.flights
    .filter(f => f.date >= today)
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .slice(0, 6);
  const who1 =
    window.GTG_ME && GTG_ME.name
      ? String(GTG_ME.name).trim().split(/\s+/)[0]
      : { superadmin: 'Alan', admin: 'Rasa', manager: 'Laura', accountant: 'Vaida' }[S.role] || '';
  return (
    hero(
      `${hello()}, ${e(who1)}`,
      D.clients.length || D.workers.length
        ? `Here is ${fm(thisMonth)} across ${pl(D.clients.length, 'client', 'clients')} and ${pl(D.projects.filter(p => p.status === 'active').length, 'active project', 'active projects')}.`
        : 'Welcome. Follow the steps below to set up the platform for real work.',
      [
        ['Timesheets to approve', pw.length, mixT(pw.flatMap(g => g.es)) + ' to check'],
        ['Worked this month', ...kpiT(mh)],
        ['Active workers', act.length, `on ${new Set(act.map(w => w.projectId)).size} sites`],
        ...(perm('invoices')
          ? [
              [
                'Unpaid by clients',
                eur(sum(unpaid, i => invNet(i) * (1 + i.vatRate / 100))),
                unpaid.length + ' invoices incl. VAT'
              ]
            ]
          : [])
      ],
      xmasGreeting() +
        (pw.length ? `<button class="pri" data-a="go" data-p="hours">${ic('check')}Review timesheets</button>` : '')
    ) +
    startCard() +
    dashViz() +
    liveOps() +
    `<div class="grid k4">${kpi('Beds in use', used + ' / ' + beds, pl(D.houses.length, 'property', 'properties'), 0, 'bed')}${kpi('Cars assigned', D.cars.filter(c => c.workerId).length + ' / ' + D.cars.length, 'fleet vehicles', 0, 'car')}${kpi('Documents to check', D.docs.filter(d => d.status === 'pending').length, exDocs.length + ' expire within 30 days', 0, 'file')}${kpi('Upcoming flights', D.flights.filter(f => f.date >= today).length, fl[0] ? 'next ' + fd(fl[0].date) : 'none booked', 0, 'plane')}</div>
 ${cashCard()}${D.clocks.some(c => (c.in || '').slice(0, 10) === today) ? onSiteCard() : ''}<div class="grid c2 sec"><div class="card"><div class="ch"><h2>Needs attention</h2>${att.some(a => a[3] === 'r') ? `<span class="pill r">${att.filter(a => a[3] === 'r').length} urgent</span>` : '<span class="pill g">Nothing urgent</span>'}</div><div class="list">${
   att.length
     ? att
         .slice(0, F.attAll ? 99 : 9)
         .map(
           a =>
             `<div><div class="li"><span class="ib ${a[3]}">${ic(a[3] === 'b' ? 'info' : 'alert')}</span><div><div class="t">${e(unE(a[1]))}</div><small>${e(a[2])}</small></div></div><span class="pill ${a[3]}">${a[3] === 'r' ? 'Urgent' : a[3] === 'a' ? 'Soon' : 'Info'}</span></div>`
         )
         .join('') +
       (att.length > 9
         ? `<button class="sm attmore" data-a="attAll" aria-expanded="${!!F.attAll}">${F.attAll ? 'Show fewer' : `Show all ${att.length}`}</button>`
         : '')
     : '<div class="note">All clear.</div>'
 }</div></div>
 <div class="card"><div class="ch"><h2>Worked this month by project</h2><button class="sm" data-a="go" data-p="projects">All projects</button></div>${byP.map(([p, h, tx]) => `<div class="hb"><span>${e(p.name)}<small class="note">${e(cname(p.clientId))}</small></span><div class="track"><i style="width:${(h / mx) * 100}%"></i></div><b class="num">${tx}</b></div>`).join('')}
 <h2 style="margin-top:22px">Upcoming flights</h2><div class="list">${fl.map(f => `<div><div class="li"><span class="ib b">${ic('plane')}</span><div><div class="t">${e(wname(f.workerId))}</div><small>${e(f.from)} → ${e(f.to)} · ${e(f.airline)}</small></div></div><b>${fd(f.date)}</b></div>`).join('') || '<div class="note">None booked.</div>'}</div></div></div>`
  );
};

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  startHide: () => {
    F.startHide = 1;
    render();
  },
  attAll: () => {
    F.attAll = !F.attAll;
    render();
  }
});
