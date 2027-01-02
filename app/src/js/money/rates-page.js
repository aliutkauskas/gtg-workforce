/*
 * money/rates-page.js
 * The Rates page.
 */
P.rates = () => {
  const sb = perm('see.billrates'),
    sw = perm('see.wages'),
    ed = perm('rates.edit');
  let L = D.workers.filter(w => w.projectId).map(w => [w.id, w.projectId]);
  D.rates.forEach(r => {
    if (!L.some(x => x[0] === r.workerId && x[1] === r.projectId)) L.push([r.workerId, r.projectId]);
  });
  if (F.project) L = L.filter(x => x[1] === F.project);
  if (F.q) {
    const q = F.q.toLowerCase();
    L = L.filter(x => wname(x[0]).toLowerCase().includes(q));
  }
  L.sort((a, b) => cname(cOfP(a[1])).localeCompare(cname(cOfP(b[1]))) || wname(a[0]).localeCompare(wname(b[0])));
  const rows = L.map(([wid, pid]) => {
    const M = marginOf(wid, pid),
      rt = M.rt;
    const w = by('workers', wid),
      p = by('projects', pid);
    const inBudget = !rt.bill && ptype(p) === 'subcontracting';
    const none = t => `<td class="num">—${t ? `<small>${t}</small>` : ''}</td>`;
    return `<tr><td>${wlink(wid)}</td><td>${e(p?.name)}<small>${e(cname(p?.clientId))}</small></td>${sb ? (inBudget ? none('In the budget') : rt.bill ? `<td class="num"><b>${eur(rt.bill)}</b></td>` : none('Client rate not set')) : ''}${sw ? (M.noCost === 'Pay not set' ? none('Pay not set') : `<td class="num"><b>${payOff(wid, pid)}</b>${profOf(w) === 'a1' ? '<small>Salary + allowance</small>' : ''}</td>`) : ''}${sb && sw ? (M.noCost ? none(M.noCost === 'Pay not set' ? '' : M.noCost) : `<td class="num">${eur(M.cost)}</td>`) + (M.why ? none() : `<td class="num"><b${M.mg < 0 ? ' class="neg"' : ''}>${eur(M.mg)}</b><small>${pct(M.pct)}</small></td>`) : ''}<td>${rt.r ? '<span class="pill b">Own rate</span>' : '<span class="pill n">Default</span>'}</td><td><div class="acts">${ed ? `<button class="sm" data-a="editRate" data-w="${e(wid)}" data-p="${e(pid)}">Edit</button>` : ''}</div></td></tr>`;
  });
  return (
    head(
      'Rates',
      sb
        ? 'What each client pays for each person, and what that person earns. Clients only see their own rate; workers only see their pay.'
        : 'What each person earns on each project.',
      ed ? `<button class="pri" data-a="editRate">Add rate</button>` : ''
    ) +
    `<div class="bar" style="margin-bottom:12px"><select data-f="project" id="f-proj">${opt(
      D.projects.map(p => [p.id, p.name + ' · ' + cname(p.clientId)]),
      F.project,
      'All projects'
    )}</select><input type="search" placeholder="Search worker" data-f="q" id="f-q" value="${e(F.q)}"></div>` +
    tbl(
      [
        'Worker',
        'Project & client',
        ...(sb ? ['#Client pays /h'] : []),
        ...(sw ? ['#Worker gets'] : []),
        ...(sb && sw ? ['#Costs us /h', '#Our margin /h'] : []),
        'Type',
        ''
      ],
      rows
    ) +
    `<p class="note">“Default” means no personal rate is set yet, so the project's client rate and the worker's default pay are used. Rates apply to new invoices and payslips; ones already created keep their amounts.</p>` +
    (sb && sw
      ? `<p class="note">Our margin = client pays − costs us. “Costs us” is the pay plus employer contributions. For posted workers (A1) it is the salary, daily allowance and contributions of an average month this year, divided by its working hours. Housing, cars and flights are not in it; see Budgets for those.</p>`
      : '')
  );
};

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  editRate: d => {
    const wid = d.w,
      pid = d.p;
    const ex = wid && pid ? rateOf(wid, pid) : null;
    const w = wid ? by('workers', wid) : null;
    form(
      ex ? 'Rates for ' + wname(wid) : 'Add rate',
      [
        { k: 'workerId', t: 'select', l: 'Worker', o: wOpts(), req: 1 },
        { k: 'projectId', t: 'select', l: 'Project / client', o: pOpts(), req: 1 },
        ...(perm('see.billrates')
          ? [{ k: 'bill', t: 'number', l: 'Client pays €/h (optional on subcontracting projects)' }]
          : []),
        ...(perm('see.wages')
          ? profOf(w) === 'a1' && w
            ? []
            : payT(w) === 'daily'
              ? [{ k: 'payDay', t: 'number', l: 'Worker gets €/day gross', req: 1 }]
              : payT(w) === 'monthly'
                ? []
                : [{ k: 'pay', t: 'number', l: payTL(w), req: 1 }]
          : [])
      ],
      { workerId: wid, projectId: pid || w?.projectId, bill: ex?.bill, pay: ex?.pay, payDay: ex?.payDay },
      o => {
        const cur = D.rates.find(x => x.workerId === o.workerId && x.projectId === o.projectId) || {};
        const rec = { ...cur, ...o, id: o.workerId + '_' + o.projectId, updated: today };
        delete rec.payOt;
        delete rec.billOt;
        put('rates', rec);
        toast('Rates saved for ' + wname(o.workerId));
      },
      ex?.r ? delBtn('rates', ex.r.id) : ''
    );
  }
});
