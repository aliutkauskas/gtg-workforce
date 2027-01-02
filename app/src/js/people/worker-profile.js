/*
 * people/worker-profile.js
 * The profile of one worker: everything about them in one view.
 */
function profile(id) {
  const w = by('workers', id);
  if (!w) return;
  if (S.role !== 'worker' && S.role !== 'client') audit('view', id, '');
  const p = by('projects', w.projectId);
  const car = carOf(id);
  const ss = D.stays.filter(s => s.workerId === id).sort((a, b) => (a.checkIn < b.checkIn ? 1 : -1));
  const fl = D.flights.filter(f => f.workerId === id).sort((a, b) => (a.date < b.date ? 1 : -1));
  const ds = D.docs.filter(d => d.workerId === id);
  const mh = D.hours.filter(h => h.workerId === id && h.date.startsWith(thisMonth));
  const ps = D.payslips.filter(x => x.workerId === id).sort((a, b) => (a.period < b.period ? 1 : -1));
  const m = perm('workers.edit'),
    mh_ = perm('housing.edit'),
    mf = perm('flights.edit'),
    md = perm('docs.review');
  const sec = (t, btn, body) =>
    `<div class="card" style="margin-top:12px"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px"><h3>${t}</h3>${btn || ''}</div>${body}</div>`;
  layer.innerHTML = `<div class="ov" data-a="ovClose" style="padding:0"><aside class="drawer" role="dialog" aria-modal="true" aria-label="Worker profile">
 <div class="dh"><div style="display:flex;gap:16px;align-items:center"><span class="av" style="width:60px;height:60px;font-size:19px;background:${hue(w.id)};box-shadow:0 0 0 3px #ffffff26">${e(ini(w))}</span><div style="flex:1"><h2 style="font-size:24px;color:#fff">${e(wn(w))}</h2><p style="margin:4px 0 0">${e(w.position)} · ${e(w.nat)} · since ${fd(w.start)}</p></div><button data-a="close" aria-label="Close">Close</button></div><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:16px"><span class="pill ${isSub(w) ? 'a' : 'n'}">${e(txp(profOf(w)).label)}</span>${S.role !== 'client' && profOf(w) !== 'fin' && profOf(w) !== 'sub' ? `<span class="pill ${w.npd ? 'g' : 'n'}">NPD ${w.npd ? 'yes' : 'no'}</span>` : ''}${p ? `<span class="pill b">${e(p.name)}</span>` : ''}${car ? `<span class="pill n">${e(car.plate)}</span>` : ''}${curStay(id) ? `<span class="pill g">${e(by('houses', curStay(id).houseId)?.name)}</span>` : ''}</div></div><div class="db">
 ${sec('Details', m ? `<button class="sm" data-a="editWorker" data-id="${e(id)}">Edit</button>` : '', `<dl class="dl"><dt>Project</dt><dd>${e(p?.name || 'Not assigned')} · ${e(cname(p?.clientId))}</dd><dt>Site</dt><dd>${e(p?.site || '—')}</dd><dt>Contract</dt><dd>${e(w.contractType || '—')}</dd><dt>Status</dt><dd>${pill(w.status)}</dd></dl>`)}
 ${S.role !== 'client' && p && (p.reqs || []).length ? compSec(w, p, sec) : ''}${S.role !== 'client' && perm('days183') ? d183Card(w, sec) : ''}${S.role !== 'client' ? sec('Personal and right to work', '', `<dl class="dl"><dt>Date of birth</dt><dd>${fd(w.dob)}</dd><dt>Personal code</dt><dd>${e(w.personalCode || '—')}</dd><dt>Passport</dt><dd>${e(w.passportNo || '—')}${w.passportExpiry ? ' · expires ' + exp(w.passportExpiry) : ''}</dd><dt>Right to work</dt><dd>${e(w.permitType || '—')}${w.permitNo ? ' · ' + e(w.permitNo) : ''}${w.permitExpiry ? exp(w.permitExpiry) : ''}</dd>${w.fiTaxNo || w.valttiNo || w.a1No || w.fiHetu || w.taxProfile === 'fin' ? `<dt>Finnish tax no.</dt><dd>${e(w.fiTaxNo || '—')}${w.fiHetu ? ' · ID ' + e(w.fiHetu) : ''}</dd><dt>Valtti card</dt><dd>${e(w.valttiNo || '—')}${w.valttiExpiry ? ' · expires ' + exp(w.valttiExpiry) : ''}</dd><dt>A1 certificate</dt><dd>${e(w.a1No || '—')}${w.a1Expiry ? ' · expires ' + exp(w.a1Expiry) : ''}</dd>` : ''}<dt>Phone</dt><dd>${e(w.phone)}</dd><dt>Email</dt><dd>${e(w.email)}</dd><dt>Home address</dt><dd>${e(w.homeAddress || '—')}</dd><dt>Address while working</dt><dd>${e(w.ltAddress || '—')}</dd><dt>Emergency</dt><dd>${e(w.emergencyName || '—')}${w.emergencyPhone ? ' · ' + e(w.emergencyPhone) : ''}</dd>${perm('see.wages') ? `<dt>Bank</dt><dd>${e(w.iban || '—')}${w.bank ? ' · ' + e(w.bank) : ''}</dd>` : ''}<dt>Licence</dt><dd>${e(w.licence || '—')}</dd><dt>Skills</dt><dd>${e(w.skills || '—')}</dd><dt>Sizes</dt><dd>${e(w.sizes || '—')}</dd></dl>`) : ''}
 ${
   perm('see.wages') || perm('see.billrates')
     ? sec(
         'Rates',
         perm('rates.edit') ? `<button class="sm" data-a="editRate" data-w="${e(id)}">Add rate</button>` : '',
         `<div class="list">${
           [...new Set([w.projectId, ...D.rates.filter(x => x.workerId === id).map(x => x.projectId)])]
             .filter(Boolean)
             .map(pid => {
               const M = marginOf(id, pid),
                 rt = M.rt;
               const pr = by('projects', pid);
               return `<div><div><div class="t">${e(pr?.name)} · ${e(cname(pr?.clientId))}</div><small>${perm('see.billrates') ? `Client pays ${eur(rt.bill)}/h` : ''}${perm('see.billrates') && perm('see.wages') ? ' · ' : ''}${perm('see.wages') ? `${e(w.first)} gets ${payOff(id, pid)}` : ''}${rt.r ? '' : ' · default rates'}</small></div><span style="display:flex;gap:8px;align-items:center">${perm('see.billrates') && perm('see.wages') && !M.why ? `<span class="pill ${M.mg < 0 ? 'r' : 'g'}">${Math.round(M.pct)}% margin</span>` : ''}${perm('rates.edit') ? `<button class="sm" data-a="editRate" data-w="${e(id)}" data-p="${e(pid)}">Edit</button>` : ''}</span></div>`;
             })
             .join('') || '<div class="note">Not assigned to a project.</div>'
         }</div>`
       )
     : ''
 }
 ${sec(
   dayOnly(w) ? 'Days this month' : 'Hours this month',
   `<span class="note">${mixT(mh)} · ${mh.filter(h => h.status === 'pending').length} pending</span>`,
   `<div class="list">${
     mh
       .slice(-5)
       .reverse()
       .map(
         h =>
           `<div><span>${fd(h.date)}${dayOnly(w) ? '' : ' · ' + tspan(h)}</span><span>${dayOnly(w) ? (dfr(h) === 1 ? 'Full day' : frl(dfr(h))) : num(h.hours) + ' h'} ${pill(h.status)}</span></div>`
       )
       .join('') || '<div class="note">None yet.</div>'
   }</div>`
 )}
 ${sec('Car', perm('cars.edit') && !car ? `<button class="sm" data-a="go" data-p="cars">Assign a car</button>` : '', car ? `<dl class="dl"><dt>Car</dt><dd>${e(car.plate)} · ${e(car.model)}</dd><dt>Insurance</dt><dd>${exp(car.insurance)}</dd><dt>Inspection</dt><dd>${exp(car.inspection)}</dd></dl>` : '<p class="note">No car assigned.</p>')}
 ${sec('Housing', mh_ ? `<button class="sm pri" data-a="checkin" data-w="${e(id)}">Check in</button>` : '', `<div class="list">${ss.map(s => `<div><div><div class="t">${e(by('houses', s.houseId)?.address)}</div><small>${fd(s.checkIn)} → ${s.checkOut ? fd(s.checkOut) : 'open'} · ${eur(s.deduction)}/mo deduction</small></div>${pill(stayStatus(s))}</div>`).join('') || '<div class="note">No company housing.</div>'}</div>`)}
 ${sec('Flights', mf ? `<button class="sm" data-a="editFlight" data-w="${e(id)}">Book flight</button>` : '', `<div class="list">${fl.map(f => `<div><div><div class="t">${e(f.from)} → ${e(f.to)}</div><small>${e(f.airline)} · ${e(f.ref)} · ${f.cost ? eur(f.cost) : 'return leg'}</small></div><b>${fd(f.date)}</b></div>`).join('') || '<div class="note">No flights.</div>'}</div>`)}
 ${sec(
   'Documents',
   (md ? `<button class="sm" data-a="editDoc" data-w="${e(id)}">Add</button>` : '') +
     (perm('docs.request') ? `<button class="sm pri" data-a="reqNew" data-w="${e(id)}">Request document</button>` : ''),
   `<div class="list">${D.requests
     .filter(q => q.workerId === id && ['open', 'submitted', 'rejected'].includes(q.status))
     .map(
       q =>
         `<div><div><div class="t">${e(q.name)}</div><small>Requested ${fd(q.created)}</small></div><span style="display:flex;gap:6px;align-items:center">${pill(reqSt(q))}<button class="sm" data-a="reqView" data-id="${e(q.id)}">Open</button></span></div>`
     )
     .join(
       ''
     )}${ds.map(d => `<div><div><div class="t">${e(d.title)}</div><small>${e(d.type)}${d.expires ? ' · valid to ' + fd(d.expires) : ''}</small></div><span style="display:flex;gap:6px;align-items:center">${pill(docSt(d))}${docFileOk(d) ? `<button class="sm" data-a="docFile" data-id="${e(d.id)}">Open</button>` : ''}</span></div>`).join('') || '<div class="note">None.</div>'}</div>`
 )}
 ${
   perm('see.wages')
     ? (() => {
         const I = taxChecks(w);
         const pr = profOf(w);
         const res = resOf(w);
         const st = pr === 'sub' ? subTax(w, p) : null;
         return sec(
           'Tax and Sodra codes',
           I.length ? `<span class="pill a">${I.length} to fix</span>` : '<span class="pill g">All set</span>',
           `<dl class="dl"><dt>Tax residence</dt><dd>${e(ctryName(res))}${w.resCountry ? '' : res ? ' <small>from the home address</small>' : ''}</dd>${pr === 'a1' || pr === 'lt' ? `<dt>Income tax</dt><dd>GPM313 code 01 · class A${pr === 'a1' ? ' · allowance tax-free' : ''}</dd><dt>NPD</dt><dd>${w.npd ? 'Yes, applied' : 'No'}</dd><dt>Pension accumulation</dt><dd>${w.pension3 ? 'Yes, +3%' : 'No'}</dd><dt>Occupation code</dt><dd>${e(w.profCode || '—')}</dd>` : ''}${st ? `<dt>Registration</dt><dd>${e(SREG[w.selfReg] || 'Not chosen')}</dd><dt>Income tax</dt><dd>${st.code ? `Code ${st.code} · class ${st.cls}${st.wh ? ' · ' + Math.round(st.wh * 100) + '% withheld' : ''}` : 'No Lithuanian code'}<small>${e(st.txt)}</small></dd>` : ''}</dl>${I.map(x => `<p class="warn a">${e(x[0].toUpperCase() + x.slice(1))}</p>`).join('')}`
         );
       })()
     : ''
 }
 ${
   perm('workers.edit')
     ? sec(
         'Contract and Sodra',
         `<span class="acts"><button class="sm" data-a="tmNew" data-w="${e(id)}">End contract</button><button class="sm pri" data-a="ctNew" data-w="${e(id)}">Send contract</button></span>`,
         (() => {
           const q = ctOf(id);
           const T = D.terms.filter(t => t.workerId === id && ['requested', 'approved'].includes(t.status));
           const N = sdList().filter(x => x.w.id === id);
           return `<div class="list">${q ? `<div><div><div class="t">Work contract</div><small>Starts ${fd(q.cStart)}${q.signedAt ? ' · signed ' + fd(q.signedAt) : ''}</small></div>${pill(reqSt(q))}</div>` : ''}${T.map(t => `<div><div><div class="t">Contract ends ${fd(t.lastDay)}</div><small>${e((TGR[t.ground] || TGR.other)[1])}</small></div>${tmPill(t)}</div>`).join('')}${N.map(x => `<div><div><div class="t">${x.type} · ${fd(x.date)}</div><small>due ${fd(x.due)}</small></div><button class="sm" data-a="sdView" data-id="${e(x.id)}">${x.state === 'submitted' ? 'View' : 'Prepare'}</button></div>`).join('')}${!q && !T.length && !N.length ? '<div class="note">No contract sent through the app yet.</div>' : ''}</div>`;
         })()
       )
     : ''
 }
 ${perm('see.wages') ? sec('Payslips', '', `<div class="list">${ps.map(x => `<div><span>${fm(x.period)}</span><span><b>${eur(pay(x).net)}</b> net <button class="sm" data-a="viewPay" data-id="${e(x.id)}">View</button></span></div>`).join('') || '<div class="note">None yet.</div>'}</div>`) : ''}
 ${
   ['superadmin', 'admin'].includes(S.role)
     ? (() => {
         const a = ackOf(id);
         const ok = ackOk(id);
         const rq = D.dsr.filter(x => x.workerId === id && x.status === 'open').length;
         return sec(
           'Personal data',
           `<span class="acts"><button class="sm" data-a="wExport" data-id="${e(id)}">Download all data</button>${w.status === 'inactive' && !w.erased ? `<button class="sm no" data-a="wErase" data-id="${e(id)}">Erase</button>` : ''}</span>`,
           `<dl class="dl"><dt>Privacy notice</dt><dd>${ok ? `<span class="pill g">Read</span> ${fd((a.at || '').slice(0, 10))}` : a ? '<span class="pill a">Read an older version</span>' : '<span class="pill a">Not read yet</span>'}</dd><dt>Open requests</dt><dd>${rq ? `<span class="pill a">${rq}</span> <button class="sm" data-a="go" data-p="privacy">Open</button>` : 'None'}</dd></dl>${w.status !== 'inactive' ? '<p class="note" style="margin-top:6px">Erasing is possible once the worker is set to Inactive. Signed contracts are kept.</p>' : ''}`
         );
       })()
     : ''
 }
 </div></aside></div>`;
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  profile: d => profile(d.id)
});
