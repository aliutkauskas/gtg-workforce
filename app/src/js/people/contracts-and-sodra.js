/*
 * people/contracts-and-sodra.js
 * Work contracts, terminations and the Sodra notices (1-SD, 2-SD).
 */
// ---------- work contracts, terminations and Sodra notices (1-SD, 2-SD) ----------
const TGR = {
  dk55: ['worker', 'Own notice (DK 55 str.)', 'The worker leaves on their own notice, usually 20 calendar days.'],
  dk56: ['worker', 'Important reasons (DK 56 str.)', "For example illness, or wages not paid. 5 working days' notice."],
  dk54: ['both', 'Mutual agreement (DK 54 str.)', 'Both sides agree in writing on the last day.'],
  dk57: [
    'company',
    "Employer's initiative, no fault of the worker (DK 57 str.)",
    'For example the job is no longer needed. Notice and severance pay apply.'
  ],
  dk58: ['company', "Worker's fault (DK 58 str.)", 'A gross breach, or the same breach twice within 12 months.'],
  dk59: ['company', "Employer's will (DK 59 str.)", "At least 3 working days' notice and at least 6 months' average pay."],
  dk69: ['company', 'Fixed-term contract ended (DK 69 str.)', 'The agreed end date has come.'],
  dk36: ['company', 'Probation not passed (DK 36 str.)', "3 working days' notice during the probation period."],
  other: ['both', 'Other ground', 'Write the Labour Code article in the reason.']
};
const tgOpts = who =>
  Object.entries(TGR)
    .filter(([k, v]) => v[0] === who || v[0] === 'both')
    .map(([k, v]) => [k, v[1]]);
const isWd = d => {
  const g = new Date(d + 'T12:00:00Z').getUTCDay();
  return g > 0 && g < 6;
};
const prevWd = d => {
  if (!isDt(d)) return d;
  let x = addDays(d, -1),
    k = 0;
  while (!isWd(x) && k++ < 10) x = addDays(x, -1);
  return x;
};
const nextWd = d => {
  if (!isDt(d)) return d;
  let x = addDays(d, 1),
    k = 0;
  while (!isWd(x) && k++ < 10) x = addDays(x, 1);
  return x;
};
const ctOf = wid =>
  D.requests
    .filter(q => q.isContract && q.workerId === wid && q.status !== 'cancelled')
    .sort((a, b) => (a.created < b.created ? 1 : -1))[0];
function sdList() {
  const L = [];
  D.requests
    .filter(q => q.isContract && ['signed', 'approved'].includes(q.status) && q.cStart)
    .forEach(q => {
      const w = by('workers', q.workerId);
      if (!w || isSub(w)) return;
      const id = 'sd1-' + q.id;
      const n = by('sdn', id);
      L.push({
        id,
        type: '1-SD',
        w,
        date: q.cStart,
        due: prevWd(q.cStart),
        code: '01',
        why: 'Hired (work contract signed ' + fd(q.signedAt) + ')',
        q,
        n
      });
    });
  D.terms
    .filter(t => t.status === 'approved' && t.lastDay)
    .forEach(t => {
      const w = by('workers', t.workerId);
      if (!w || isSub(w)) return;
      const id = 'sd2-' + t.id;
      const n = by('sdn', id);
      L.push({
        id,
        type: '2-SD',
        w,
        date: t.lastDay,
        due: nextWd(t.lastDay),
        code: t.ground,
        why: (TGR[t.ground] || TGR.other)[1],
        t,
        n
      });
    });
  L.forEach(x => (x.state = x.n && x.n.status === 'submitted' ? 'submitted' : x.due < today ? 'overdue' : 'tofile'));
  return L.sort((a, b) => (a.state === 'submitted') - (b.state === 'submitted') || (a.due < b.due ? -1 : 1));
}
const sdPill = x =>
  x.state === 'submitted'
    ? `<span class="pill g">Submitted ${fd(x.n.at)}</span>`
    : x.state === 'overdue'
      ? '<span class="pill r">Overdue</span>'
      : '<span class="pill a">To file</span>';
const tmPill = t =>
  ({
    requested: '<span class="pill a">Waiting for you</span>',
    approved: '<span class="pill g">Approved</span>',
    rejected: '<span class="pill r">Rejected</span>',
    cancelled: '<span class="pill n">Cancelled</span>'
  })[t.status] || '';
function sdMissing(w) {
  const m = [];
  if (!w.personalCode && !w.sodraNo) m.push('personal code or Sodra number');
  if (!w.dob) m.push('date of birth');
  if (!/^\d{4}$/.test(String(w.profCode || '').trim())) m.push('4-digit occupation code');
  return m;
}
// Labour Code article and part for the 2-SD (A30, A31), and months of average pay as severance (A33). A guide for the accountant.
const TGA = {
  dk55: [55, 1, 0],
  dk56: [56, 1, null],
  dk54: [54, 1, null],
  dk57: [57, 1, null],
  dk58: [58, 1, 0],
  dk59: [59, 1, 6],
  dk69: [69, 1, 0],
  dk36: [36, 3, 0]
};
const isForeign = w => {
  const n = String((w && w.nat) || '').trim();
  return !!n && !/^(lt|ltu|lithuania|lithuanian|lietuva|lietuvos)$/i.test(n);
};
function sdSheet(x) {
  const co = COMP(coOf(x.w));
  const w = x.w;
  const row = (k, v) => `<tr><td>${k}</td><td><b>${v || '<span class="note">missing</span>'}</b></td></tr>`;
  const t = x.t,
    q = x.q;
  return `<div class="ch"><div><h2>${x.type} · ${e(wn(w))}</h2><p class="note" style="margin:4px 0 0">${x.type === '1-SD' ? 'Notice that insurance starts' : 'Notice that insurance ends'} · file in EDAS by ${fd(x.due)}</p></div>${sdPill(x)}</div>
 <div class="tbl"><table class="sdt"><tbody>
 ${row('Employer', e(co.name || 'GTGlobal Engineering'))}${row('Employer code', e(co.code || ''))}${row('Sodra employer (draudėjo) code', e(co.sodraCode || ''))}
 ${row('A2 · Personal code', e(w.personalCode || ''))}${row('A3 · Sodra insurance number', e(w.sodraNo || ''))}${row('A4 · Name', e(wn(w)))}${row('Date of birth', w.dob ? fd(w.dob) : '')}
 ${
   x.type === '1-SD'
     ? row('U1 · Foreign national', isForeign(w) ? 'U1.2 · Yes (also file the LDU notice)' : 'U1.1 · No') +
       row('A5 · Reason code', '01 · employment contract') +
       row(
         'A7 · Contract type',
         e(q.cType === 'fixed' ? 'Fixed-term' + (q.cEnd ? ' until ' + fd(q.cEnd) : '') : 'Open-ended') +
           ' <small>choose the same in the EDAS list</small>'
       ) +
       row('A9 · Insurance starts', fd(x.date)) +
       row('K6 · Occupation code', e(w.profCode || '')) +
       row('Position', e(q.cPos || w.position || ''))
     : row('A5 · Reason code', '02 · dismissal') +
       row('A7 · Legal act', 'Darbo kodeksas <small>choose it in the EDAS list</small>') +
       (() => {
         const a = TGA[t.ground];
         return a
           ? row(
               'A30–A32 · Article, part, point',
               `${a[0]} str. ${a[1]} d.${a[2] === null && t.ground !== 'dk54' ? ' · add the point' : ''}`
             ) +
               row(
                 'A33 · Severance, months of average pay',
                 a[2] === null ? (t.ground === 'dk54' ? 'as agreed' : '2, or 0.5 if employed under a year') : String(a[2])
               )
           : row('A30–A32 · Article, part, point', '');
       })() +
       row('A10 · Insurance ends (last working day)', fd(x.date)) +
       row('Ground', e((TGR[t.ground] || TGR.other)[1])) +
       row('Reason', e(t.reason || '')) +
       row('Asked by', t.by === 'worker' ? 'The worker' : 'The company') +
       row('Approved', `${fd(t.decidedAt)} · ${e(t.decidedBy || '')}`)
 }
 </tbody></table></div>
 ${sdMissing(w).length ? `<div class="banner">Add the worker's ${sdMissing(w).join(' and ')} before filing.</div>` : ''}
 <p class="note" style="margin-top:10px">${x.type === '2-SD' ? 'In EDAS also fill in pay for unused holidays and any severance pay, from the final payslip. ' : ''}The ground codes are a guide: the accountant should confirm them.</p>
 <div class="foot" style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:14px"><button data-a="close">Close</button><button data-a="invPrint">${ic('print')}Print</button><a class="btn" href="https://draudejai.sodra.lt/" target="_blank" rel="noopener">Open EDAS</a>${x.state !== 'submitted' ? `<button class="pri" data-a="sdDone" data-id="${e(x.id)}">${ic('check')}Mark as submitted</button>` : `<button data-a="sdUndo" data-id="${e(x.id)}">Undo</button>`}</div>`;
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  sdView: d => {
    const x = sdList().find(y => y.id === d.id);
    if (x) modal(sdSheet(x), 1);
  },
  sdDone: async d => {
    const x = sdList().find(y => y.id === d.id);
    if (!x) return;
    await put('sdn', { id: x.id, status: 'submitted', at: today, by: whoName(), type: x.type, workerId: x.w.id });
    await put('workers', { ...x.w, [x.type === '1-SD' ? 'sodra1At' : 'sodra2At']: today });
    close();
    toast(x.type + ' marked as submitted');
  },
  sdUndo: async d => {
    const n = by('sdn', d.id);
    if (n) await put('sdn', { ...n, status: 'prepared' });
    close();
  }
});
