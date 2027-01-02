/*
 * projects/projects-page.js
 * The Projects and clients page.
 */
P.projects = () => {
  const mh = D.hours.filter(h => h.date.startsWith(thisMonth));
  return (
    head(
      'Projects & clients',
      `${pl(D.projects.length, 'project', 'projects')} for ${pl(D.clients.length, 'client', 'clients')}`,
      perm('projects.edit')
        ? `<button data-a="editClient">Register client</button><button class="pri" data-a="editProject">Add project</button>`
        : ''
    ) +
    `<div class="grid c2">${D.projects
      .map(p => {
        const pw = D.workers.filter(w => w.projectId === p.id);
        const h = mh.filter(x => x.projectId === p.id);
        return `<div class="card"><div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start"><div><h2>${e(p.name)}${coTag(coOf(p))}</h2><p class="note" style="margin:4px 0 0">${e(cname(p.clientId))} · ${e(p.site)}${pinOf(p) ? ' · pinned on the map' : ''}</p></div><div class="pills">${tpill(ptype(p))}${pill(p.status)}</div></div>
 <dl class="dl" style="margin:14px 0"><dt>Period</dt><dd>${fd(p.start)} – ${fd(p.end)}</dd>${
   seeVal() && subP(p)
     ? (() => {
         const v = pValue(p);
         return `<dt>Contract value</dt><dd>${v.cv ? `${eur(v.cv)}${v.ap ? ` + ${eur(v.ap)} variations` : ''}<small class="note" style="display:block">${eur(v.earned)} earned (${Math.round(v.pct)}%) · ${eur(v.claimed)} claimed</small>` : perm('budget.edit') ? `<button class="link" data-a="pvSet" data-id="${e(p.id)}">Add contract value</button>` : 'Not set'}</dd>${+p.rate ? `<dt>Rate for extra hourly work</dt><dd>${eur(p.rate)}/h</dd>` : ''}`;
       })()
     : perm('see.billrates')
       ? `<dt>Default client rate</dt><dd>${eur(p.rate)}/h<small class="note" style="display:block">Each person can have their own rate on the Rates page</small></dd>`
       : ''
 }<dt>This month</dt><dd>${mixT(h)} logged · ${h.filter(x => x.status === 'pending').length} pending</dd></dl>
 <div>${pw.map(w => `<button class="chip${(p.reqs || []).length && w.status !== 'inactive' && !cleared(w, p) ? ' bad' : ''}" data-a="profile" data-id="${e(w.id)}"${(p.reqs || []).length && !cleared(w, p) ? ` title="Missing: ${e(rL(compl(w, p).filter(x => !x.ok)))}"` : ''}>${av(w)}${e(wn(w))}</button>`).join('') || '<span class="note">No workers assigned.</span>'}</div>
 ${
   (p.reqs || []).length
     ? (() => {
         const bad = pw.filter(w => w.status !== 'inactive' && !cleared(w, p)).length;
         return `<div class="sitereq"><small>Site rules</small>${(p.reqs || []).map(k => `<span class="chip sm">${e(reqLbl(k))}</span>`).join('')}${pw.length ? (bad ? `<span class="pill r">${bad} not cleared</span>` : '<span class="pill g">All cleared</span>') : ''}${(() => {
           const n =
             (p.reqs || []).includes('induction') && perm('workers.edit')
               ? pw.filter(w => w.status !== 'inactive' && !((w.clear || {})[p.id] || {}).ind).length
               : 0;
           return n
             ? `<button class="sm" data-a="clrIndAll" data-id="${e(p.id)}">${ic('check')}Record induction (${n})</button>`
             : '';
         })()}</div>`;
       })()
     : ''
 }
 ${
   isAT(p)
     ? (() => {
         const R = atWorkers(p, thisMonth).map(w => atRow(w, p, thisMonth));
         const sh = R.filter(r => r.st === 'short').length,
           nk = R.filter(r => r.st === 'nokv').length;
         return `<div class="sitereq"><small>Austria</small><span class="chip sm">KV ${e(String(KV().kv).split(' (')[0])}</span><span class="chip sm">${p.buak ? 'BUAK on' : 'BUAK off'}</span>${!perm('payslips.manage') ? '' : sh ? `<span class="pill r">${sh} below the KV minimum</span>` : nk ? `<span class="pill a">${nk} without a wage group</span>` : R.length ? '<span class="pill g">Pay at or above the KV minimum</span>' : ''}</div>`;
       })()
     : ''
 }
 ${perm('projects.edit') ? `<div class="acts" style="margin-top:12px">${isAT(p) && perm('payslips.manage') ? `<button class="sm" data-a="atOpen" data-id="${e(p.id)}">Austria papers</button>` : ''}<button class="sm" data-a="reqEdit" data-id="${e(p.id)}">Site rules</button><button class="sm" data-a="siteMap" data-id="${e(p.id)}">${ic('pin')}${pinOf(p) ? 'Site on the map' : 'Set site on the map'}</button><button class="sm" data-a="editProject" data-id="${e(p.id)}">Edit project</button></div>` : ''}</div>`;
      })
      .join('')}</div>
 <div class="sec"><h2>Clients</h2>` +
    tbl(
      ['Company', 'Type', 'Contact', 'Payment terms', 'Client logins', ''],
      D.clients.map(
        c =>
          `<tr><td><b>${e(c.name)}</b><small>Code ${e(c.code)}${c.vat ? ' · VAT ' + e(c.vat) : ''}</small><small>${pl(D.projects.filter(p => p.clientId === c.id).length, 'project', 'projects')}</small></td><td>${tpill(c.type || 'recruitment')}</td><td>${e(c.contact)}${c.contactRole ? ' · ' + e(c.contactRole) : ''}<small>${e(c.email)} · ${e(c.phone)}</small></td><td>${c.terms ? e(c.terms) + ' days' : '—'}<small>${e(c.billingEmail || '')}</small></td><td>${(() => {
            const us = D.cusers.filter(x => x.clientId === c.id);
            return us.length
              ? `${us.filter(x => x.role === 'commercial').length} commercial<small>${(n => n + (n === 1 ? ' site manager' : ' site managers'))(us.filter(x => x.role === 'site').length)}</small>`
              : '<span class="note">None yet</span>';
          })()}</td><td><div class="acts">${perm('projects.edit') ? `<button class="sm" data-a="editClient" data-id="${e(c.id)}">Edit</button>` : ''}</div></td></tr>`
      )
    ) +
    `</div>` +
    cuSection()
  );
};
