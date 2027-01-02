/*
 * payroll/finland-worker-list.js
 * Finland: the monthly worker list for the main contractor.
 */
// ---------- Finland: monthly worker list for the main contractor ----------
const isFI = p => p && p.country === 'FI';
function fiList(pid, m) {
  const p = by('projects', pid);
  const c = COMP(coOf(p));
  const hs = D.hours.filter(h => h.projectId === pid && (h.date || '').startsWith(m) && h.status !== 'rejected');
  const ids = [...new Set(hs.map(h => h.workerId))];
  return ids
    .map(id => {
      const w = by('workers', id) || {};
      const H = hs.filter(h => h.workerId === id);
      const ap = H.filter(h => h.status === 'approved');
      const miss = [];
      if (!w.fiTaxNo && !w.fiHetu) miss.push('tax number');
      if (!w.valttiNo) miss.push('Valtti card');
      else if (w.valttiExpiry && w.valttiExpiry < m + '-01') miss.push('Valtti expired');
      if (w.taxProfile === 'a1' && !w.a1Expiry) miss.push('A1 date');
      if (!w.fiHetu && !w.dob) miss.push('date of birth');
      return {
        w,
        days: new Set(ap.map(h => h.date)).size,
        hrs: Math.round(sum(ap, h => +h.hours || 0)),
        pend: H.length - ap.length,
        miss
      };
    })
    .sort((a, b) => wn(a.w).localeCompare(wn(b.w)));
}
function fiCsv(pid, m) {
  const p = by('projects', pid) || {};
  const c = COMP(coOf(p));
  const L = fiList(pid, m);
  return csv([
    [
      'Month',
      'Employer',
      'Employer company code',
      'Employer VAT code',
      'Main contractor',
      'Main contractor business ID',
      'Site',
      'Site number',
      'Last name',
      'First name',
      'Date of birth',
      'Finnish personal ID',
      'Finnish tax number',
      'Nationality',
      'Passport / ID number',
      'Home address',
      'Employment',
      'Contract',
      'A1 certificate',
      'A1 valid until',
      'Valtti card',
      'Valtti valid until',
      'Started',
      'Work days',
      'Work hours'
    ],
    ...L.map(({ w, days: d, hrs }) => [
      m,
      c.name || 'GTGlobal Engineering',
      c.code || '',
      c.vat || '',
      p.mainContractor || '',
      p.mcCode || '',
      p.site || p.name || '',
      p.siteNo || '',
      w.last || '',
      w.first || '',
      w.dob || '',
      w.fiHetu || '',
      w.fiTaxNo || '',
      w.nat || '',
      w.passportNo || '',
      w.homeAddress || '',
      w.taxProfile === 'sub' ? 'Self-employed' : 'Employee',
      w.contractType || '',
      w.a1No || '',
      w.a1Expiry || '',
      w.valttiNo || '',
      w.valttiExpiry || '',
      w.start || '',
      d,
      hrs
    ])
  ]);
}
function fiView(pid, m) {
  const ps = D.projects.filter(x => x.status !== 'finished');
  const p = by('projects', pid) || ps.find(isFI) || ps[0];
  if (!p) return;
  pid = p.id;
  const L = fiList(pid, m);
  const ms = mList(addDays(today, -400).slice(0, 7), thisMonth).reverse();
  const bad = L.filter(x => x.miss.length).length,
    pend = sum(L, x => x.pend);
  modal(
    `<div class="ie-top"><div><h2>Monthly worker list</h2><p class="note">For a Finnish site. The main contractor reports these workers to the Finnish Tax Administration each month. Only approved hours count, because the report needs exact records.</p></div></div>
 <div class="filters" style="margin-top:14px"><select id="fi-p" aria-label="Project">${opt(
   ps.map(x => [x.id, x.name + (isFI(x) ? ' · Finland' : '')]),
   pid
 )}</select><select id="fi-m" aria-label="Month">${opt(
   ms.map(x => [x, fm(x)]),
   m
 )}</select></div>
 ${!isFI(p) ? `<p class="warn a">This project is not marked as a Finnish site. Set its country to Finland under Projects if the list is for Finland.</p>` : ''}
 ${bad ? `<p class="warn a">${bad} worker${bad > 1 ? 's are' : ' is'} missing details. Fill them in on the worker's profile before sending the list.</p>` : ''}${pend ? `<p class="note">${pend} day${pend > 1 ? 's' : ''} still waiting for approval are left out.</p>` : ''}
 ${tbl(
   ['Worker', 'Finnish tax no.', 'Valtti card', '#Days', '#Hours', 'Check'],
   L.map(
     ({ w, days: d, hrs, miss }) =>
       `<tr><td><b>${e(wn(w))}</b><small>${e(w.nat || '')}${w.dob ? ' · born ' + fd(w.dob) : ''}</small></td><td>${e(w.fiTaxNo || w.fiHetu || '—')}</td><td>${e(w.valttiNo || '—')}${w.valttiExpiry ? `<small>until ${fd(w.valttiExpiry)}</small>` : ''}</td><td class="num">${d}</td><td class="num">${num(hrs)}</td><td>${miss.length ? `<span class="pill a">Missing ${e(miss.join(', '))}</span>` : '<span class="pill g">Complete</span>'}</td></tr>`
   ),
   'stack',
   'Nobody has approved hours on this project in ' + fm(m) + '.'
 )}
 <div class="foot"><button data-a="close">Close</button><button class="pri" data-a="fiDl" data-p="${e(pid)}" data-m="${e(m)}"${L.length ? '' : ' disabled'}>${ic('down')}Download for Excel</button></div>`,
    'ie'
  );
}
document.addEventListener('change', ev => {
  if (ev.target.id === 'fi-p' || ev.target.id === 'fi-m') fiView($('#fi-p').value, $('#fi-m').value);
});

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  fiList: () =>
    fiView('', D.hours.some(h => h.status === 'approved' && (h.date || '').startsWith(prevMonth)) ? prevMonth : thisMonth),
  fiDl: d => {
    const p = by('projects', d.p);
    saveText(
      'worker_list_' + String((p && (p.siteNo || p.name)) || 'site').replace(/[^\w-]+/g, '_') + '_' + d.m + '.csv',
      fiCsv(d.p, d.m)
    );
  }
});
