/*
 * logistics/crew-planner.js
 * The crew planner: one board for who works where in the coming weeks. Workers down the side, weeks across, each
 * planned stint on site as a bar on its project, time off from Rotations & holidays beside it. For every stint the
 * planner works out what the worker still needs (flight there and back, a bed for those nights, a car) and warns about
 * double bookings, full housing and documents that run out during the stint.
 * Data: plans = {id, workerId, projectId, from, to, note}. Office only (the server sends plans to no worker or client).
 */
// ---------- crew planner ----------
const PL_WEEKS = 12;
const PL_COL = ['#2563eb', '#0e9f6e', '#d97706', '#7c3aed', '#db2777', '#0891b2', '#65a30d', '#dc2626'];
const plColour = pid =>
  PL_COL[
    Math.max(
      0,
      D.projects.findIndex(p => p.id === pid)
    ) % PL_COL.length
  ];
const plActive = () => D.workers.filter(w => w.status !== 'inactive' && !w.erased);
const plOf = wid => D.plans.filter(p => p.workerId === wid).sort((a, b) => (a.from < b.from ? -1 : 1));
const plOverlap = (a1, a2, b1, b2) => a1 <= b2 && b1 <= a2;
// Worker fields that run out; a document that expires before or during a stint is flagged.
const PL_DOCS = [
  ['passportExpiry', 'Passport'],
  ['permitExpiry', 'Residence / work permit'],
  ['valttiExpiry', 'Valtti card'],
  ['a1Expiry', 'A1 certificate']
];
// The house with a free bed on every night of a stint, best first: where the crew of the same project stays, then most room.
function plBeds(p) {
  const nights = Math.max(1, days(p.from, p.to));
  const crew = new Set(D.workers.filter(w => w.projectId === p.projectId && w.id !== p.workerId).map(w => w.id));
  return D.houses
    .map(h => {
      let most = 0;
      for (let i = 0; i < nights; i++) {
        const d = addDays(p.from, i);
        most = Math.max(most, D.stays.filter(s => s.houseId === h.id && s.workerId !== p.workerId && stayOn(s, d)).length);
      }
      const crewHere = D.stays.some(
        s => s.houseId === h.id && crew.has(s.workerId) && plOverlap(s.checkIn, s.checkOut || '9999', p.from, p.to)
      );
      return { h, free: (+h.beds || 0) - most, crewHere };
    })
    .filter(x => x.free > 0)
    .sort((a, b) => b.crewHere - a.crewHere || b.free - a.free);
}
// Everything a stint still needs, and what is wrong with it. Each item: [level r|a|g, text, action, extra data].
function plNeeds(p) {
  const w = by('workers', p.workerId),
    out = [];
  if (!w) return out;
  // A stint that is over needs nothing booked any more.
  if (p.to < today) return out;
  const mine = plOf(p.workerId).filter(x => x.id !== p.id);
  mine
    .filter(x => plOverlap(x.from, x.to, p.from, p.to))
    .forEach(x =>
      out.push(['r', `Double booked: also on ${pname(x.projectId)} ${fd(x.from)} – ${fd(x.to)}`, 'plView', { id: x.id }])
    );
  D.leave
    .filter(
      l => l.workerId === p.workerId && ['approved', 'requested'].includes(l.status) && plOverlap(l.from, l.to, p.from, p.to)
    )
    .forEach(l =>
      out.push([
        l.status === 'approved' ? 'r' : 'a',
        `Overlaps ${(LVT[l.type] || 'time off').toLowerCase()} ${fd(l.from)} – ${fd(l.to)}`,
        'lvView',
        { id: l.id }
      ])
    );
  const pr = by('projects', p.projectId);
  if (pr && pr.end && pr.end < p.to) out.push(['a', `Project ends ${fd(pr.end)}, before this stint does`]);
  // Flights: none needed where the worker comes straight from (or goes straight on to) another stint.
  const fl = D.flights.filter(f => f.workerId === p.workerId);
  const before = mine.some(x => x.to < p.from && days(x.to, p.from) <= 2);
  const after = mine.some(x => x.from > p.to && days(p.to, x.from) <= 2);
  const fOut = fl.find(f => f.date >= addDays(p.from, -4) && f.date <= addDays(p.from, 1));
  const fBack = fl.find(f => f.date >= addDays(p.to, -1) && f.date <= addDays(p.to, 4));
  // A stint that has already started needs no flight out any more.
  if (!before && p.from >= today)
    out.push(
      fOut
        ? ['g', `Flight out ${fd(fOut.date)} · ${fOut.from} → ${fOut.to}`]
        : ['a', 'No flight out booked', 'plFly', { id: p.id, way: 'out' }]
    );
  if (!after)
    out.push(
      fBack
        ? ['g', `Flight back ${fd(fBack.date)} · ${fBack.from} → ${fBack.to}`]
        : ['a', 'No flight back booked', 'plFly', { id: p.id, way: 'back' }]
    );
  // Housing: every night from the first day to the night before the last.
  const nights = Math.max(1, days(p.from, p.to));
  const st = D.stays.filter(s => s.workerId === p.workerId);
  let gap = 0;
  // Nights already slept do not count.
  for (let i = 0; i < nights; i++) {
    const d = addDays(p.from, i);
    if (d >= today && !st.some(s => stayOn(s, d))) gap++;
  }
  const hs = [
    ...new Set(st.filter(s => plOverlap(s.checkIn, s.checkOut || '9999', p.from, p.to)).map(s => by('houses', s.houseId)?.name))
  ];
  if (!gap) out.push(['g', 'Bed booked · ' + hs.join(', ')]);
  else {
    const best = plBeds(p)[0];
    out.push(
      best
        ? ['a', `No bed for ${gap} nights · ${best.h.name} has room`, 'plBed', { id: p.id, h: best.h.id }]
        : ['r', `No bed for ${gap} nights and every house is full`, 'plBed', { id: p.id }]
    );
  }
  // Car: their own, or one with a crew mate on the same project.
  const car = carOf(p.workerId);
  const mate = car ? null : D.cars.find(c => c.workerId && by('workers', c.workerId)?.projectId === p.projectId);
  if (car) out.push(['g', 'Car ' + car.plate]);
  else if (mate) out.push(['g', `Rides with ${wname(mate.workerId)} · ${mate.plate}`]);
  else out.push(['a', 'No car on this site', 'plCar', { id: p.id }]);
  // Documents that run out before the stint ends.
  PL_DOCS.forEach(([k, l]) => {
    if (w[k] && w[k] <= p.to)
      out.push(['r', `${l} ${w[k] < p.from ? 'expired' : 'expires'} ${fd(w[k])}`, 'profile', { id: w.id }]);
  });
  D.docs
    .filter(d => d.workerId === p.workerId && d.expires && d.expires <= p.to && d.status !== 'rejected')
    .forEach(d =>
      out.push([
        'r',
        `${d.name || d.type || 'Document'} ${d.expires < p.from ? 'expired' : 'expires'} ${fd(d.expires)}`,
        'profile',
        { id: w.id }
      ])
    );
  return out;
}
// The same needs for the board and the attention list, worked out once per drawing of the page.
const plNeedsR = p => rmemo('pl:' + p.id, () => plNeeds(p));
const plLevel = p => {
  const n = plNeedsR(p);
  return n.some(x => x[0] === 'r') ? 'r' : n.some(x => x[0] === 'a') ? 'a' : 'g';
};
function plBoard(st, n) {
  const end = addDays(st, n * 7 - 1);
  const pos = d => (Math.max(0, Math.min(n * 7, days(st, d))) / (n * 7)) * 100;
  const pf = F.plP || '';
  let W = plActive();
  if (pf)
    W = W.filter(
      w => w.projectId === pf || D.plans.some(p => p.workerId === w.id && p.projectId === pf && plOverlap(p.from, p.to, st, end))
    );
  const grp = {};
  W.forEach(w => (grp[w.projectId || ''] = grp[w.projectId || ''] || []).push(w));
  const keys = Object.keys(grp).sort((a, b) => (!a ? 1 : !b ? -1 : pname(a).localeCompare(pname(b))));
  const m = perm('plan.edit');
  const tdp = today >= st && today <= end ? `<i class="tlnow" style="left:${pos(today) + 100 / (n * 7) / 2}%"></i>` : '';
  const weeks = Array.from({ length: n }, (_, i) => addDays(st, i * 7));
  const row = w => {
    const bars = plOf(w.id)
      .filter(p => plOverlap(p.from, p.to, st, end))
      .map(p => {
        const a = pos(p.from),
          b = pos(addDays(p.to, 1)),
          lv = plLevel(p);
        return `<button class="plb${lv === 'g' ? '' : ' w' + lv}" style="left:${a}%;width:${Math.max(b - a, 1.2)}%;--pc:${plColour(p.projectId)}" data-a="plView" data-id="${e(p.id)}" title="${e(pname(p.projectId))} ${fd(p.from)} – ${fd(p.to)}">${lv === 'g' ? '' : `<span class="pld">!</span>`}${e(pname(p.projectId))}</button>`;
      })
      .join('');
    const lvs = D.leave
      .filter(l => l.workerId === w.id && ['approved', 'requested'].includes(l.status) && plOverlap(l.from, l.to, st, end))
      .map(l => {
        const a = pos(l.from),
          b = pos(addDays(l.to, 1));
        return `<button class="plv${l.status === 'requested' ? ' req' : ''}" style="left:${a}%;width:${Math.max(b - a, 1.2)}%" data-a="lvView" data-id="${e(l.id)}" title="${e(LVT[l.type] || '')} ${fd(l.from)} – ${fd(l.to)}">${e(LVT[l.type] || '')}</button>`;
      })
      .join('');
    const fls = D.flights
      .filter(f => f.workerId === w.id && f.date >= st && f.date <= end)
      .map(
        f =>
          `<i class="plf" style="left:${pos(f.date) + 100 / (n * 7) / 2}%" title="${e(fd(f.date) + ' ' + f.from + ' → ' + f.to)}">${ic('plane')}</i>`
      )
      .join('');
    const cells = m
      ? weeks
          .map(
            d =>
              `<button class="plc" data-a="plNew" data-w="${e(w.id)}" data-d="${d}" aria-label="Plan ${e(wn(w))} from ${fd(d)}"></button>`
          )
          .join('')
      : '';
    return `<div class="plr"><div class="pln"><button class="link" data-a="profile" data-id="${e(w.id)}">${e(wn(w))}</button><small>${e(w.position || '')}</small></div><div class="plt" style="--n:${n}">${cells}${tdp}${lvs}${bars}${fls}</div></div>`;
  };
  return `<div class="plwrap"><div class="pl"><div class="plr plh"><div></div><div class="plt" style="--n:${n}">${weeks.map(d => `<span${d <= today && today <= addDays(d, 6) ? ' class="on"' : ''}>${fd(d).slice(0, 6)}</span>`).join('')}</div></div>${
    keys
      .map(
        k =>
          `<div class="plg"><i style="background:${k ? plColour(k) : 'var(--mute)'}"></i>${k ? e(pname(k)) : 'No project'}<small>${grp[k].length}</small></div>${grp[k].map(row).join('')}`
      )
      .join('') || '<p class="note">No active workers.</p>'
  }</div></div><div class="tlk plk"><span><i class="plb" style="--pc:#2563eb"></i>On site (planned)</span><span><i class="plb wa" style="--pc:#2563eb"></i>Something to book</span><span><i class="plb wr" style="--pc:#2563eb"></i>Problem</span><span><i class="plv"></i>Rotation or holiday</span><span>${ic('plane')}Flight</span></div>`;
}
P.plan = () => {
  const off = +F.plOff || 0;
  const st = addDays(wkStart(today), (off - 1) * 7);
  const end = addDays(st, PL_WEEKS * 7 - 1);
  const m = perm('plan.edit');
  const next = addDays(wkStart(today), 7),
    nextEnd = addDays(next, 6);
  const free = plActive().filter(
    w =>
      !D.plans.some(p => p.workerId === w.id && plOverlap(p.from, p.to, next, nextEnd)) &&
      !D.leave.some(l => l.workerId === w.id && l.status === 'approved' && plOverlap(l.from, l.to, next, nextEnd))
  );
  const up = D.plans.filter(p => p.to >= today).sort((a, b) => (a.from < b.from ? -1 : 1));
  const att = up.map(p => [p, plNeedsR(p).filter(x => x[0] !== 'g')]).filter(x => x[1].length);
  const red = att.filter(([, n]) => n.some(x => x[0] === 'r')).length;
  const items = att
    .map(
      ([p, n]) =>
        `<div class="pla"><div><button class="link" data-a="plView" data-id="${e(p.id)}">${e(wname(p.workerId))}</button><small>${e(pname(p.projectId))} · ${fd(p.from)} – ${fd(p.to)}${p.from > today ? ' · starts in ' + days(today, p.from) + ' days' : ' · on site now'}</small></div><div class="plw">${n
          .map(([lv, t, a, x]) => `<span class="pill ${lv}">${e(t)}</span>`)
          .join('')}</div></div>`
    )
    .join('');
  const pOpt = D.projects.filter(p => p.status !== 'finished' || p.id === F.plP);
  return (
    head(
      'Crew planner',
      `${pl(up.length, 'stint', 'stints')} planned · ${pl(free.length, 'worker', 'workers')} free next week · ${att.length ? `<b class="${red ? 'warn r' : 'warn a'}">${pl(att.length, 'stint needs', 'stints need')} attention</b>` : 'nothing to book'}`,
      m ? `<button class="pri" data-a="plNew">${ic('plus')}Plan a stint</button>` : ''
    ) +
    `<div class="card sec"><div class="ch plbar"><h2>${fd(st)} – ${fd(end)}</h2><div class="acts"><select class="plpick" aria-label="Project">${opt(
      pOpt.map(p => [p.id, p.name]),
      F.plP,
      'All projects'
    )}</select><button class="sm" data-a="plMove" data-n="-4" aria-label="Earlier">‹</button><button class="sm" data-a="plMove" data-n="0">Today</button><button class="sm" data-a="plMove" data-n="4" aria-label="Later">›</button></div></div>${plBoard(st, PL_WEEKS)}${m ? '<p class="note" style="margin:10px 0 0">Click an empty week on a row to plan that worker from that Monday.</p>' : ''}</div>` +
    `<div class="card sec"><div class="ch"><h2>Needs attention</h2></div>${items || '<p class="note">Every planned stint has its flights, bed and car, and no document runs out.</p>'}</div>` +
    (free.length
      ? `<div class="card sec"><div class="ch"><h2>Free next week</h2></div><div class="plfree">${free
          .map(
            w =>
              `<span class="chip">${e(wn(w))}${m ? `<button class="sm" data-a="plNew" data-w="${e(w.id)}" data-d="${next}">Plan</button>` : ''}</span>`
          )
          .join('')}</div></div>`
      : '')
  );
};
function plForm(p, v) {
  const fs = [
    { k: 'workerId', t: 'select', l: 'Worker', o: plActive().map(w => [w.id, wn(w)]), req: 1 },
    { k: 'projectId', t: 'select', l: 'Project', o: pOpts(), req: 1 },
    { k: 'from', t: 'date', l: 'On site from', req: 1 },
    { k: 'to', t: 'date', l: 'Until (last day on site)', req: 1 },
    { k: 'note', l: 'Note', full: 1 }
  ];
  form(
    p ? 'Edit stint' : 'Plan a stint',
    fs,
    p || v,
    o => {
      if (o.to < o.from) return (toast('The last day is before the first day'), false);
      const r = { ...(p || {}), ...o, id: p ? p.id : uid('pl') };
      put('plans', r);
      setTimeout(() => plView(r), 0);
    },
    p ? delBtn('plans', p.id) : ''
  );
}
function plView(p) {
  if (!p) return;
  const n = plNeeds(p),
    m = perm('plan.edit');
  const btn = (a, x) => {
    if (!m || !a) return '';
    const L = {
      plFly: perm('flights.edit') && 'Book',
      plBed: perm('housing.edit') && 'Book bed',
      plCar: perm('cars.edit') && 'Assign car',
      lvView: 'Open',
      plView: 'Open',
      profile: 'Open profile'
    };
    return L[a]
      ? `<button class="sm" data-a="${a}"${Object.entries(x || {})
          .map(([k, v]) => ` data-${k}="${e(v)}"`)
          .join('')}>${e(L[a])}</button>`
      : '';
  };
  modal(
    `<h2>${e(wname(p.workerId))} · ${e(pname(p.projectId))}</h2><p class="note" style="margin:4px 0 14px">${fd(p.from)} – ${fd(p.to)} · ${days(p.from, p.to) + 1} days on site${p.note ? ' · ' + e(p.note) : ''}</p><h3 class="fh">What this stint needs</h3><div class="list pln2">${
      n
        .map(
          ([lv, t, a, x]) =>
            `<div><div class="t"><span class="pldot ${lv}"></span>${e(t)}</div>${lv === 'g' ? '' : btn(a, x)}</div>`
        )
        .join('') || `<div><div class="t note">${p.to < today ? 'This stint is over.' : 'Nothing to book.'}</div></div>`
    }</div><div class="foot" style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-top:18px">${m ? `<button data-a="plEdit" data-id="${e(p.id)}">${ic('edit')}Edit</button><button data-a="plNextStint" data-id="${e(p.id)}">Plan next stint</button>` : ''}<button data-a="close">Close</button></div>`,
    1
  );
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  plNew: d =>
    plForm(null, {
      workerId: d.w || '',
      projectId: by('workers', d.w)?.projectId || F.plP || '',
      from: d.d || addDays(wkStart(today), 7),
      to: addDays(d.d || addDays(wkStart(today), 7), 41)
    }),
  plEdit: d => plForm(by('plans', d.id)),
  plView: d => plView(by('plans', d.id)),
  plMove: d => {
    F.plOff = +d.n ? (+F.plOff || 0) + +d.n : 0;
    render();
  },
  // Same length again, after as many days off as the last gap (two weeks when there is none).
  plNextStint: d => {
    const p = by('plans', d.id);
    const prev = plOf(p.workerId)
      .filter(x => x.to < p.from)
      .pop();
    const offDays = prev ? Math.max(1, days(prev.to, p.from) - 1) : 14;
    const from = addDays(p.to, offDays + 1);
    plForm(null, { workerId: p.workerId, projectId: p.projectId, from, to: addDays(from, days(p.from, p.to)), note: '' });
  },
  plFly: d => {
    const p = by('plans', d.id);
    const there = d.way === 'out';
    // Home and site airports from the worker's last rotation request, when there is one.
    const lv = D.leave
      .filter(l => l.workerId === p.workerId && (l.fromCity || l.toCity))
      .sort((a, b) => (a.from < b.from ? 1 : -1))[0];
    const home = lv?.toCity || '',
      site = lv?.fromCity || '';
    const day = there ? addDays(p.from, -1) : addDays(p.to, 1);
    if (flReady() && day >= today)
      return flFind({ w: p.workerId, date: day, from: there ? home : site, to: there ? site : home, p: p.projectId });
    form(
      'Book flight ' + (there ? 'out' : 'back') + ' · ' + wname(p.workerId),
      FORMS.flight(),
      {
        workerId: p.workerId,
        billTo: 'company',
        date: there ? addDays(p.from, -1) : addDays(p.to, 1),
        from: there ? home : site,
        to: there ? site : home
      },
      o => saveFlight(null, o)
    );
  },
  plBed: d => {
    const p = by('plans', d.id);
    form(
      'Book a bed · ' + wname(p.workerId),
      FORMS.stay(),
      { workerId: p.workerId, houseId: d.h || plBeds(p)[0]?.h.id || '', checkIn: p.from, checkOut: p.to, deduction: 150 },
      o => {
        const h = by('houses', o.houseId);
        const nights = Math.max(1, days(o.checkIn, o.checkOut || o.checkIn));
        let full = false;
        for (let i = 0; i < nights && !full; i++)
          full =
            D.stays.filter(s => s.houseId === o.houseId && s.workerId !== o.workerId && stayOn(s, addDays(o.checkIn, i)))
              .length >= (+h?.beds || 0);
        if (full) toast('Note: ' + (h?.name || 'that house') + ' is full on some of those nights');
        put('stays', { ...o, id: uid('st') });
      }
    );
  },
  plCar: d => {
    const p = by('plans', d.id);
    const free = D.cars.filter(c => !c.workerId);
    if (!D.cars.length) return toast('No cars yet: add one under Cars first');
    form(
      'Assign a car · ' + wname(p.workerId),
      [
        {
          k: 'carId',
          t: 'select',
          l: 'Car',
          o: (free.length ? free : D.cars).map(c => [
            c.id,
            c.plate + ' · ' + (c.model || '') + (c.workerId ? ' (now with ' + wname(c.workerId) + ')' : '')
          ]),
          req: 1
        }
      ],
      {},
      async o => {
        const c = by('cars', o.carId);
        if (!c) return false;
        for (const x of D.cars.filter(x => x.workerId === p.workerId && x.id !== c.id)) await put('cars', { ...x, workerId: '' });
        put('cars', { ...c, workerId: p.workerId });
        toast(c.plate + ' assigned to ' + wname(p.workerId));
      }
    );
  }
});
// The project filter is a select; it changes the board straight away.
document.addEventListener('change', ev => {
  const t = ev.target;
  if (t && t.matches && t.matches('select.plpick')) {
    F.plP = t.value;
    render();
  }
});
