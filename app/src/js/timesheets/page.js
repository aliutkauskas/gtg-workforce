/*
 * timesheets/page.js
 * The Timesheets page and the view of one timesheet.
 */
P.hours = () => {
  const r = S.role;
  const inM = g =>
    g.es.some(h => h.date.startsWith(F.month)) || g.s.startsWith(F.month) || (!isMon(g.s) && addDays(g.s, 6).startsWith(F.month));
  const ALLG = weekGroups(scopedHours());
  let G = ALLG.filter(inM);
  if (F.project) G = G.filter(g => g.pids.includes(F.project));
  if (F.status) G = G.filter(g => g.st === F.status);
  if (F.q) {
    const q = F.q.toLowerCase();
    G = G.filter(g => wname(g.w).toLowerCase().includes(q));
  }
  G.sort((a, b) =>
    isMon(a.s) !== isMon(b.s) ? (isMon(a.s) ? -1 : 1) : a.s < b.s ? 1 : a.s > b.s ? -1 : wname(a.w).localeCompare(wname(b.w))
  );
  const appr = perm('hours.approve'),
    edit = perm('hours.edit'),
    log = r === 'worker' && perm('hours.log');
  const DOg = g => dayOnly(by('workers', g.w));
  const DO = r === 'worker' && dayOnly(by('workers', S.id));
  const pend = G.filter(g => g.st === 'pending');
  const projs = r === 'client' ? D.projects.filter(p => okP(p.id)) : r === 'worker' ? [] : D.projects;
  const right = `${mSel('data-f="month" id="f-month" aria-label="Month"', F.month)}${
    projs.length
      ? `<select data-f="project" id="f-proj">${opt(
          projs.map(p => [p.id, p.name]),
          F.project,
          'All projects'
        )}</select>`
      : ''
  }<select data-f="status" id="f-st">${opt(
    [
      ['pending', 'Waiting for approval'],
      ['approved', 'Approved'],
      ['rejected', 'Rejected']
    ],
    F.status,
    'All statuses'
  )}</select>${r !== 'worker' ? `<input type="search" placeholder="Search worker" data-f="q" id="f-q" value="${e(F.q)}">` : ''}`;
  const money = g =>
    r === 'client' && perm('see.billrates')
      ? `<small>${eur(sum(g.es, h => (h.hours - h.ot) * rateOf(h.workerId, h.projectId).bill + h.ot * rateOf(h.workerId, h.projectId).billOt))}</small>`
      : r === 'worker'
        ? `<small>${eur(sum(g.es, h => (h.hours - h.ot) * rateOf(h.workerId, h.projectId).pay + h.ot * rateOf(h.workerId, h.projectId).payOt))} gross</small>`
        : '';
  const strip = g =>
    isMon(g.s)
      ? mstrip(g)
      : `<span class="wk">${DOW.map((d, i) => {
          const day = addDays(g.s, i);
          const h = g.es.find(x => x.date === day);
          if (DOg(g))
            return `<span class="${h ? 'on' : ''}" title="${fd(day)}"><i data-noi18n>${LANG === 'en' ? d[0] : i18nT(d)}</i>${h ? dcell(h) : '·'}</span>`;
          return `<span class="${h ? 'on' : ''}" title="${d} ${fd(day)}${h ? ': ' + num(h.hours) + ' h' : ''}"><i data-noi18n>${LANG === 'en' ? d[0] : i18nT(d)}</i>${h ? (h.dayFrac ? { 0.25: '¼', 0.5: '½', 0.75: '¾', 1: '1d' }[h.dayFrac] || num(h.hours) : num(h.hours)) : '·'}</span>`;
        }).join('')}</span>`;
  const cols = [r !== 'worker' ? 'Worker' : DO ? 'Month' : 'Week', 'Project', 'Calendar', DO ? '#Days' : '#Total', 'Status', ''];
  const grp = r !== 'worker';
  const dLbl = g => {
    const n = g.es.every(h => h.dayFrac) ? +sum(g.es, h => h.dayFrac).toFixed(2) : g.es.length;
    return n + (n === 1 ? ' day' : ' days') + (g.es.every(h => h.dayFrac) ? '' : ' worked');
  };
  const row = g =>
    `<tr>${grp ? `<td>${wlink(g.w)}</td>` : `<td><button class="link" data-a="viewWeek" data-k="${e(g.k)}">${perLabel(g.s)}</button>${DOg(g) ? '' : `<small>${dLbl(g)}</small>`}</td>`}<td>${g.pids.map(pid => e(pname(pid))).join(', ')}<small>${e(cname(cOfP(g.pids[0])))}</small></td><td><button class="wkb" data-a="viewWeek" data-k="${e(g.k)}" title="Open this timesheet">${strip(g)}</button></td><td class="num">${DOg(g) ? `<b>${dtxt(dsum(g.es))}</b>` : `<b>${num(g.hrs)} h</b>${grp ? `<small>${dLbl(g)}</small>` : ''}`}${money(g)}</td><td>${pill(g.st === 'pending' ? 'pending' : g.st)}${g.es.find(h => h.note) ? `<small>${e(g.es.find(h => h.note).note)}</small>` : ''}${wkCmt(g.es)}</td><td><div class="acts">${appr && g.st !== 'approved' ? `<button class="sm ok" data-a="approveWeek" data-k="${e(g.k)}">Approve</button>` : ''}${appr && g.st === 'pending' ? `<button class="sm no" data-a="rejectWeek" data-k="${e(g.k)}">Reject</button>` : ''}${appr && g.st !== 'approved' ? '' : `<button class="sm" data-a="viewWeek" data-k="${e(g.k)}">Open</button>`}</div></td></tr>`;
  const rows = [];
  let lastS = '';
  G.forEach(g => {
    if (grp && g.s !== lastS) {
      lastS = g.s;
      const gs = G.filter(x => x.s === g.s);
      const pn = gs.filter(x => x.st === 'pending');
      rows.push(
        `<tr class="wkh"><td colspan="${cols.length}"><div><b>${perLabel(g.s)}</b><span>${isMon(g.s) ? 'Monthly timesheets · ' : ''}${gs.length} ${gs.length === 1 ? 'person' : 'people'} · ${mixT(gs.flatMap(x => x.es))}${pn.length ? ` · ${pn.length} waiting for approval` : ''}</span>${appr && pn.length > 1 ? `<button class="sm ok" data-a="approveAll" data-s="${e(g.s)}">${ic('check')}${isMon(g.s) ? 'Approve this month' : 'Approve this week'}</button>` : ''}</div></td></tr>`
      );
    }
    rows.push(row(g));
  });

  return (
    head(
      r === 'worker' ? 'My timesheets' : r === 'client' ? 'Approve timesheets' : 'Timesheets',
      `${r === 'worker' ? (DO ? 'One timesheet a month' : 'Weekly timesheets, Monday to Sunday') : 'Monthly for employees, weekly for subcontractors'} · ${pl(G.length, 'timesheet', 'timesheets')} shown · ${pend.length} waiting for approval · ${mixT(G.flatMap(g => g.es))}`,
      (appr && pend.length > 1
        ? `<button class="ok" data-a="approveAll">${ic('check')}Approve all ${pl(pend.length, 'timesheet', 'timesheets')}</button>`
        : '') +
        (log || edit
          ? `<button class="pri" data-a="weekForm">${ic('clock')}${r === 'worker' ? 'Submit a timesheet' : 'New timesheet'}</button>`
          : '')
    ) +
    `<div class="bar" style="margin-bottom:12px">${right}</div>` +
    (() => {
      /* timesheets that need attention in a month other than the one shown */ const want =
        r === 'worker' ? 'rejected' : appr ? 'pending' : '';
      if (!want) return '';
      const O = ALLG.filter(g => g.st === want && !inM(g));
      if (!O.length) return '';
      const ms = [...new Set(O.map(g => (g.es[0] ? g.es[0].date : g.s).slice(0, 7)))].sort().reverse();
      return `<div class="banner tsob">${ic('clock')}<span>${want === 'pending' ? pl(O.length, 'timesheet is', 'timesheets are') + ' waiting for approval in other months' : pl(O.length, 'timesheet was', 'timesheets were') + ' sent back in other months'}</span><span class="tsom">${ms.map(m => `<button class="sm" data-a="tsMonth" data-m="${m}">${fm(m)} · ${O.filter(g => (g.es[0] ? g.es[0].date : g.s).startsWith(m)).length}</button>`).join('')}</span></div>`;
    })() +
    tbl(
      cols,
      rows,
      'stack tsx',
      F.month !== thisMonth ? 'No timesheets in ' + fm(F.month) + ' for this filter' : 'No timesheets this month for this filter'
    )
  );
};
const wkCmt = es => {
  const c = es.find(h => h.wnote)?.wnote;
  const n = es.filter(h => h.dnote).length;
  return c || n
    ? `<div class="cmt">${ic('msg')}<span>${c ? e(c) : ''}${n ? `${c ? ' · ' : ''}<i>${n} day note${n > 1 ? 's' : ''}</i>` : ''}</span></div>`
    : '';
};
function viewWeek(k) {
  const [w, s] = k.split('|');
  const es = perHours(w, s);
  if (!es.length) {
    close();
    return;
  }
  const st = wkStatus(es);
  const appr = perm('hours.approve'),
    canEd = perm('hours.edit') || (S.role === 'worker' && perm('hours.log') && st !== 'approved');
  const DO = dayOnly(by('workers', w));
  if (isMon(s)) {
    const mix = new Set(es.map(h => h.status)).size > 1;
    const dn = es.filter(h => h.dnote);
    const pids = [...new Set(es.map(h => h.projectId))];
    modal(
      `<div class="ch"><div><h2>${e(wname(w))} · ${fm(s)}</h2><p class="note" style="margin:4px 0 0">${dtxt(dsum(es))} worked · ${pids.map(x => e(pname(x))).join(', ')}</p></div>${pill(st)}</div>${es.find(h => h.note) ? `<div class="banner" style="margin:12px 0 0">${e(es.find(h => h.note).note)}</div>` : ''}${es.find(h => h.wnote) ? `<div class="cmtb">${ic('msg')}<div><b>Comment from ${e(wname(w).split(' ')[0])}</b><p>${e(es.find(h => h.wnote).wnote)}</p></div></div>` : ''}
  <div style="margin-top:14px">${monCal(s, (i, day, dow) => {
    const h = es.find(x => x.date === day);
    return `<span class="mday ro${dow > 4 ? ' we' : ''}${h ? ' on ' + e(h.status) : ''}" title="${fd(day)}${h ? ' · ' + (dfr(h) === 1 ? 'Full day' : frl(dfr(h))) + ' · ' + { pending: 'Waiting for approval', approved: 'Approved', rejected: 'Sent back' }[h.status] : ''}"><span><b>${i}</b><em data-noi18n>${h ? FSYM[dfr(h)] || '✓' : ''}</em></span></span>`;
  })}</div>
  ${mix ? `<p class="mleg"><i class="a"></i>Approved<i class="p"></i>Waiting for approval${es.some(h => h.status === 'rejected') ? '<i class="r"></i>Sent back' : ''}</p>` : ''}${dn.length ? `<div class="mdn">${dn.map(h => `<p>${ic('msg')}<b>${fd(h.date).slice(0, 6)}</b> ${e(h.dnote)}</p>`).join('')}</div>` : ''}
  <div class="foot" style="display:flex;justify-content:flex-end;gap:8px;margin-top:16px;flex-wrap:wrap">${canEd ? `<button data-a="weekForm" data-w="${e(w)}" data-s="${e(s)}" style="margin-right:auto">Edit timesheet</button>` : ''}<button data-a="close">Close</button>${appr && st === 'pending' ? `<button class="no" data-a="rejectWeek" data-k="${e(k)}">Reject</button>` : ''}${appr && st !== 'approved' ? `<button class="ok" data-a="approveWeek" data-k="${e(k)}">Approve month</button>` : ''}</div>`,
      1
    );
    return;
  }
  const rows = DOW.map((d, i) => {
    const day = addDays(s, i);
    const h = es.find(x => x.date === day);
    if (DO)
      return `<tr><td><b>${d}</b><small>${fd(day)}</small></td><td>${h ? e(pname(h.projectId)) : '<span class="note">Day off</span>'}${h && h.dnote ? `<small class="dn">${ic('msg')}${e(h.dnote)}</small>` : ''}</td><td>${h ? `<b>${dfr(h) === 1 ? 'Full day' : frl(dfr(h))}</b>` : ''}</td><td>${h ? pill(h.status) : ''}</td></tr>`;
    return `<tr><td><b>${d}</b><small>${fd(day)}</small></td><td>${h ? e(pname(h.projectId)) : '<span class="note">Day off</span>'}${h && h.dnote ? `<small class="dn">${ic('msg')}${e(h.dnote)}</small>` : ''}</td><td>${h ? tspan(h) : ''}</td><td class="num">${h ? `<b>${num(h.hours)} h</b>` : ''}</td><td>${h ? pill(h.status) : ''}</td></tr>`;
  }).join('');
  modal(
    `<div class="ch"><div><h2>${e(wname(w))} · ${wkLabel(s)}</h2><p class="note" style="margin:4px 0 0">${DO ? dtxt(dsum(es)) + ' worked' : `${num(sum(es, h => h.hours))} h total`}</p></div>${pill(st)}</div>${es.find(h => h.note) ? `<div class="banner" style="margin:12px 0 0">${e(es.find(h => h.note).note)}</div>` : ''}${es.find(h => h.wnote) ? `<div class="cmtb">${ic('msg')}<div><b>Comment from ${e(wname(w).split(' ')[0])}</b><p>${e(es.find(h => h.wnote).wnote)}</p></div></div>` : ''}<div class="tbl" style="margin-top:14px"><table><thead><tr>${DO ? '<th>Day</th><th>Project</th><th>Worked</th><th>Status</th>' : '<th>Day</th><th>Project</th><th>Time</th><th class="num">Hours</th><th>Status</th>'}</tr></thead><tbody>${rows}</tbody></table></div>
 <div class="foot" style="display:flex;justify-content:flex-end;gap:8px;margin-top:16px;flex-wrap:wrap">${canEd ? `<button data-a="weekForm" data-w="${e(w)}" data-s="${e(s)}" style="margin-right:auto">Edit timesheet</button>` : ''}<button data-a="close">Close</button>${appr && st === 'pending' ? `<button class="no" data-a="rejectWeek" data-k="${e(k)}">Reject</button>` : ''}${appr && st !== 'approved' ? `<button class="ok" data-a="approveWeek" data-k="${e(k)}">Approve week</button>` : ''}</div>`,
    1
  );
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  setHour: d => {
    const h = by('hours', d.id);
    if (h) put('hours', { ...h, status: d.s, note: '' });
  },
  rejectHour: d => {
    const h = by('hours', d.id);
    if (!h) return;
    form('Reject hours', [{ k: 'note', l: 'Reason (the worker will see this)', full: 1, req: 1 }], {}, o =>
      put('hours', { ...h, status: 'rejected', note: o.note })
    );
  },
  viewWeek: d => viewWeek(d.k),
  approveWeek: async d => {
    const [w, s] = d.k.split('|');
    const es = perHours(w, s).filter(h => h.status !== 'approved');
    close();
    await putMany(
      'hours',
      es.map(h => ({ ...h, status: 'approved', note: '' }))
    );
    toast((isMon(s) ? fm(s) + ' approved for ' : 'Week approved for ') + wname(w));
  },
  rejectWeek: d => {
    const [w, s] = d.k.split('|');
    form(
      'Reject timesheet · ' + wname(w) + ' · ' + perLabel(s),
      [{ k: 'note', l: 'Reason (the worker will see this and can resubmit)', full: 1, req: 1 }],
      {},
      async o => {
        const es = perHours(w, s).filter(h => h.status !== 'approved');
        await putMany(
          'hours',
          es.map(h => ({ ...h, status: 'rejected', note: o.note }))
        );
        toast('Timesheet sent back');
      }
    );
  },
  approveAll: d => {
    const ks = [...new Set([...document.querySelectorAll('[data-a=approveWeek]')].map(b => b.dataset.k))].filter(
      k => !d.s || k.endsWith('|' + d.s)
    );
    const es = D.hours.filter(h => h.status === 'pending' && ks.includes(h.workerId + '|' + perOf(h.workerId, h.date)));
    confirmBox(
      `Approve ${pl(ks.length, 'timesheet', 'timesheets')} (${mixT(es)})?`,
      async () => {
        await putMany(
          'hours',
          es.map(h => ({ ...h, status: 'approved', note: '' }))
        );
        toast(ks.length + ' timesheets approved');
      },
      'Approve all'
    );
  },
  approveAll_old: () => {
    const L = [...document.querySelectorAll('[data-a=setHour][data-s=approved]')]
      .map(b => by('hours', b.dataset.id))
      .filter(h => h && h.status === 'pending');
    confirmBox(
      `Approve ${L.length} pending entries?`,
      async () => {
        await putMany(
          'hours',
          L.map(h => ({ ...h, status: 'approved' }))
        );
        toast(L.length + ' entries approved');
      },
      'Approve all'
    );
  },
  logHours: () => hoursForm(null),
  editHour: d => hoursForm(by('hours', d.id)),
  tsMonth: d => {
    F.month = d.m;
    F.status = '';
    render();
    scrollTo(0, 0);
  }
});
