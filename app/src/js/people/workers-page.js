/*
 * people/workers-page.js
 * The Workers page and the client users block.
 */
P.workers = () => {
  const r = S.role;
  let L = visWorkers();
  const all = L;
  if (F.q) {
    const q = F.q.toLowerCase();
    L = L.filter(w => (wn(w) + w.position + w.nat).toLowerCase().includes(q));
  }
  if (F.wproj) L = L.filter(w => w.projectId === F.wproj);
  if (F.wty) L = L.filter(w => wkTy(profOf(w)) === F.wty);
  const tyN = t => all.filter(w => wkTy(profOf(w)) === t).length;
  const wst = F.wst || 'active';
  if (wst !== 'all') L = L.filter(w => (w.status || 'active') === wst);
  const nIn = all.filter(w => w.status === 'inactive').length;
  const wprojs = D.projects.filter(p => all.some(w => w.projectId === p.id));
  L = [...L].sort((a, b) => wn(a).localeCompare(wn(b)));
  const client = r === 'client';
  const rows = L.map(w => {
    const st = curStay(w.id),
      car = carOf(w.id);
    const ds = D.docs.filter(d => d.workerId === w.id);
    const bad = ds.filter(d => docSt(d) === 'expired' || (d.expires && days(today, d.expires) <= 30)).length;
    return `<tr><td><div style="display:flex;gap:10px;align-items:center">${av(w)}<div>${client ? `<b>${e(wn(w))}</b><small>${e(w.position)}</small>` : wlink(w.id) + coTag(coOf(w))}</div></div></td><td>${e(pname(w.projectId))}<small>${e(cname(cOfP(w.projectId)))}</small></td>${client ? `<td>${fd(w.start)}</td>${perm('see.billrates') ? `<td class="num">${+rateOf(w.id, w.projectId).bill ? `<b>${eur(rateOf(w.id, w.projectId).bill)}/h</b>` : '<span class="note">—</span><small>In the budget</small>'}</td>` : ''}` : `<td><div class="lgx">${car ? `<span title="${e(car.model)}">${ic('car')}${e(car.plate)}</span>` : ''}${st ? `<span title="since ${fd(st.checkIn)}">${ic('bed')}${e(by('houses', st.houseId)?.name)}</span>` : ''}${!car && !st ? '<span class="note">—</span>' : ''}</div></td><td>${bad ? `<span class="pill a">${bad} expiring</span>` : `<span class="pill g">OK</span>`}</td>${perm('see.wages') ? `<td class="num">${payOff(w.id, w.projectId)}<small>${e(profOf(w) === 'a1' ? 'Salary + allowance' : PAYT[payT(w)])}</small></td>` : ''}${perm('see.billrates') ? `<td class="num">${+rateOf(w.id, w.projectId).bill ? eur(rateOf(w.id, w.projectId).bill) + '/h' : '<span class="note">—</span><small>In the budget</small>'}</td>` : ''}`}<td>${pill(w.status)}<small>${e(txp(profOf(w)).short)}</small></td></tr>`;
  });
  return (
    head(
      client ? 'Workers on site' : 'Workers',
      `${pl(L.length, 'person', 'people')}` + (client ? '' : ' · click a name to see everything about them'),
      perm('workers.edit')
        ? `<button data-a="fiList">${ic('file')}Finland worker list</button><button class="pri" data-a="editWorker">Register worker</button>`
        : ''
    ) +
    `<div class="bar" style="margin-bottom:12px"><input type="search" placeholder="Search name, role, nationality" data-f="q" id="f-q" value="${e(F.q)}">${
      wprojs.length > 1
        ? `<select data-f="wproj" id="f-wproj">${opt(
            wprojs.map(p => [p.id, p.name]),
            F.wproj,
            'All projects'
          )}</select>`
        : ''
    }${
      !client
        ? `<select data-f="wty" id="f-wty" aria-label="Worker type">${opt(
            [
              ['emp', 'Employees (' + tyN('emp') + ')'],
              ['posted', 'Posted (A1) (' + tyN('posted') + ')'],
              ['sub', 'Self-employed (' + tyN('sub') + ')']
            ],
            F.wty || '',
            'All types'
          )}</select>`
        : ''
    }${
      !client && nIn
        ? `<select data-f="wst" id="f-wst">${opt(
            [
              ['active', 'Active'],
              ['inactive', 'Inactive (' + nIn + ')'],
              ['all', 'Everyone']
            ],
            wst
          )}</select>`
        : ''
    }</div>` +
    tbl(
      client
        ? ['Worker', 'Project', 'Started', ...(perm('see.billrates') ? ['#Our rate'] : []), 'Status']
        : [
            'Worker',
            'Project',
            'Car and housing',
            'Documents',
            ...(perm('see.wages') ? ['#Pay rate'] : []),
            ...(perm('see.billrates') ? ['#Client rate'] : []),
            'Status'
          ],
      rows
    )
  );
};
function cuSection() {
  const m = perm('projects.edit');
  return (
    `<div class="sec"><div class="ch"><h2>Client logins</h2>${m ? `<button class="pri" data-a="editCU">${ic('users')}Add client login</button>` : ''}</div><p class="note" style="margin:4px 0 12px">Site managers approve hours only for their own sites and never see rates or invoices. The commercial team sees everything for their company.</p>` +
    tbl(
      ['Person', 'Company', 'Access', 'Sites', ''],
      D.cusers
        .slice()
        .sort((x, y) => (cname(x.clientId) + x.role).localeCompare(cname(y.clientId) + y.role))
        .map(
          x =>
            `<tr><td><b>${e(x.name)}</b><small>${e(x.email || '')}${x.phone ? ' · ' + e(x.phone) : ''}</small></td><td>${e(cname(x.clientId))}</td><td>${x.role === 'site' ? '<span class="pill b">Site manager</span><small>Approves hours · no finances</small>' : '<span class="pill g">Commercial</span><small>Rates, invoices, hours</small>'}</td><td>${x.role === 'site' ? ((x.projectIds || []).length ? x.projectIds.map(pid => e(by('projects', pid)?.site || pname(pid))).join('<br>') : 'All sites') : 'All sites'}</td><td><div class="acts">${m ? `<button class="sm" data-a="editCU" data-id="${e(x.id)}">Edit</button>` : ''}</div></td></tr>`
        ),
      'stack',
      'No client logins yet'
    ) +
    `</div>`
  );
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  editCU: d => {
    const cur = d.id ? by('cusers', d.id) : null;
    const fields = () => [
      { k: 'clientId', t: 'select', l: 'Company', o: D.clients.map(c => [c.id, c.name]), req: 1, full: 1 },
      { k: 'name', l: 'Full name', req: 1 },
      { k: 'jobTitle', l: 'Job title' },
      { k: 'email', t: 'email', l: 'Email (login)', req: 1 },
      { k: 'phone', l: 'Phone' },
      {
        k: 'role',
        t: 'select',
        l: 'Access',
        o: [
          ['site', 'Site / project manager: approves hours, no finances'],
          ['commercial', 'Commercial team: sees everything']
        ],
        req: 1,
        full: 1
      },
      {
        k: 'projectIds',
        t: 'checks',
        l: 'Sites this person approves (site managers)',
        o: D.projects.map(p => [p.id, p.name + ' · ' + (p.site || '') + ' · ' + cname(p.clientId)]),
        hint: 'Leave all unticked for every site of the company. Ignored for the commercial team.'
      }
    ];
    form(
      cur ? 'Edit client login' : 'Add client login',
      fields(),
      cur || { role: 'site', projectIds: [] },
      o => {
        o.projectIds = (o.projectIds || []).filter(pid => cOfP(pid) === o.clientId);
        if (o.role !== 'site') o.projectIds = [];
        put('cusers', { ...(cur || {}), ...o, id: cur ? cur.id : uid('cu') });
        toast((cur ? 'Saved ' : 'Login created for ') + o.name);
      },
      cur ? delBtn('cusers', cur.id) : '',
      1
    );
  }
});
