/*
 * projects/quotes.js
 * Quotes and tenders: priced section by section; a won quote becomes a project with its budget.
 */
// ---------- quotes and tenders: priced section by section, a won quote becomes a project with its budget ----------
const QST = { draft: ['Draft', 'n'], sent: ['Sent', 'b'], expired: ['Expired', 'a'], won: ['Won', 'g'], lost: ['Lost', 'r'] };
const qNo = () => {
  const y = today.slice(0, 4);
  const n =
    Math.max(
      0,
      ...D.quotes.filter(q => String(q.no || '').startsWith('Q-' + y + '-')).map(q => +String(q.no).split('-')[2] || 0)
    ) + 1;
  return `Q-${y}-${String(n).padStart(3, '0')}`;
};
function qCalc(q) {
  const ss = q.sections || [];
  const lr = +q.labourRate || 0;
  const val = sum(ss, s => +s.value || 0),
    hrs = sum(ss, s => +s.hours || 0),
    mat = sum(ss, s => +s.materials || 0),
    lab = hrs * lr;
  const ovh = (+q.oCars || 0) + (+q.oHousing || 0) + (+q.oFlights || 0) + (+q.oOther || 0);
  const cost = lab + mat + ovh;
  return { val, hrs, mat, lab, ovh, cost, mg: val - cost, mp: val ? ((val - cost) / val) * 100 : 0, ph: hrs ? val / hrs : 0 };
}
const qClient = q => (q.clientId ? cname(q.clientId) : q.prospect || '—');
const qSt = q => (q.status === 'sent' && q.validUntil && q.validUntil < today ? 'expired' : q.status || 'draft');
const qPill = q => {
  const s = QST[qSt(q)] || QST.draft;
  return `<span class="pill ${s[1]}">${s[0]}</span>`;
};
P.quotes = () => {
  const L = D.quotes
    .slice()
    .sort(
      (a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.no || '').localeCompare(String(a.no || ''))
    );
  const ed = perm('quotes.edit');
  const y = today.slice(0, 4);
  const open = L.filter(q => ['draft', 'sent'].includes(q.status)),
    won = L.filter(q => q.status === 'won' && String(q.wonOn || q.date || '').startsWith(y)),
    dec = L.filter(q => ['won', 'lost'].includes(q.status));
  const wr = dec.length ? (dec.filter(q => q.status === 'won').length / dec.length) * 100 : 0;
  const mq = L.filter(q => qCalc(q).val);
  const am = mq.length ? sum(mq, q => qCalc(q).mp) / mq.length : 0;
  const row = q => {
    const c = qCalc(q);
    const p = q.projectId && by('projects', q.projectId);
    return `<tr><td><button class="link" data-a="qOpen" data-id="${e(q.id)}"><b>${e(q.no)}</b></button> <b>${e(q.title)}</b><small>${e(qClient(q))}${q.site ? ' · ' + e(q.site) : ''}</small></td><td>${fd(q.date)}${q.validUntil ? `<small>valid to ${fd(q.validUntil)}</small>` : ''}</td><td class="num"><b>${eur(c.val)}</b><small>${num(c.hrs)} h</small></td><td class="num"><b class="${c.mg < 0 ? 'neg' : ''}">${c.val ? pct(c.mp) : '—'}</b><small>${eur(c.mg)}</small></td><td>${qPill(q)}${p ? `<small>Project: ${e(p.name)}</small>` : q.status === 'lost' && q.lostWhy ? `<small>${e(q.lostWhy)}</small>` : ''}</td><td><div class="acts"><button class="sm" data-a="qOpen" data-id="${e(q.id)}">Open</button>${ed && ['draft', 'sent'].includes(q.status) ? `<button class="sm" data-a="qEdit" data-id="${e(q.id)}">Edit</button>` : ''}</div></td></tr>`;
  };
  return (
    head(
      'Quotes',
      'Prices you send to clients. A won quote becomes a project, with its contract value, budget and sections filled in.',
      ed ? `<button class="pri" data-a="qEdit">${ic('plus')}New quote</button>` : ''
    ) +
    `<div class="grid k4">${kpi('Open quotes', eur(sum(open, q => qCalc(q).val)), `${open.length} draft or sent`, 0, 'clock')}${kpi('Won this year', eur(sum(won, q => qCalc(q).val)), `${won.length} quote${won.length === 1 ? '' : 's'}`, 0, 'check')}${kpi('Win rate', dec.length ? pct(wr) : '—', `of ${dec.length} decided`, 0, 'chart')}${kpi('Average margin quoted', mq.length ? pct(am) : '—', 'after labour, materials and site costs', 0, 'euro')}</div>` +
    (L.length
      ? `<div class="sec">` + tbl(['Quote', 'Date', '#Value', '#Margin', 'Status', ''], L.map(row), 'stack') + `</div>`
      : `<div class="sec"><div class="card empty"><p class="note">No quotes yet. Price a job section by section: the price to the client, labour hours and materials. When the client says yes, mark it won and the project is set up with its budget.</p></div></div>`)
  );
};
// quote editor
let QE = null;
const QNUM = ['labourRate', 'oCars', 'oHousing', 'oFlights', 'oOther', 'retention', 'payDays'];
function qeOpen(id, copy) {
  const cur = id ? by('quotes', id) : null;
  const q = cur
    ? { ...cur, sections: (cur.sections || []).map(s => ({ ...s })) }
    : {
        type: 'subcontracting',
        co: coDef(),
        date: today,
        validUntil: addDays(today, 30),
        labourRate: 20,
        retention: +COMP(coDef()).retention || 5,
        payDays: 30,
        status: 'draft',
        sections: [{ name: '', value: '', hours: '', materials: '' }]
      };
  if (copy) {
    ['id', 'no', 'projectId', 'wonOn', 'sentOn', 'lostWhy', 'lostOn'].forEach(k => delete q[k]);
    q.status = 'draft';
    q.date = today;
    q.validUntil = addDays(today, 30);
    q.sections = q.sections.map(s => ({ ...s, id: '' }));
  }
  QE = q;
  qeRender();
}
function qeRender() {
  const q = QE;
  const F_ = (k, l, t = 'text', cls = '') =>
    `<label class="${cls}">${l}<input name="${k}" type="${t}"${t === 'number' ? ' step="any" inputmode="decimal"' : ''} value="${e(q[k] ?? '')}"></label>`;
  const rows = (q.sections || [])
    .map(
      (r, j) =>
        `<div class="ie-row qe"><input class="d" name="s.${j}.name" value="${e(r.name || '')}" placeholder="Section, e.g. Level 1 cable containment" aria-label="Section"><input name="s.${j}.value" type="number" step="any" inputmode="decimal" value="${e(r.value ?? '')}" placeholder="Price €" aria-label="Price to the client €"><input name="s.${j}.hours" type="number" step="any" inputmode="decimal" value="${e(r.hours ?? '')}" placeholder="Hours" aria-label="Labour hours"><input name="s.${j}.materials" type="number" step="any" inputmode="decimal" value="${e(r.materials ?? '')}" placeholder="Materials €" aria-label="Materials and plant €"><button type="button" class="ic" data-a="qeDel" data-j="${j}" aria-label="Remove section">×</button></div>`
    )
    .join('');
  modal(
    `<div class="ie-top"><div><h2>${q.id ? 'Edit quote ' + e(q.no) : 'New quote'}</h2><p class="note">Price the job section by section. The client sees the sections and prices, never your hours, materials or margin.</p></div></div>
 <form id="qef" autocomplete="off"><div class="qgrid">
 <label class="full">What is the job?<input name="title" value="${e(q.title || '')}" placeholder="e.g. Fire alarm and smoke control, Hall C"></label>
 ${coMany() ? `<label class="full">Company that gives the price<select name="co">${opt(coOpts(), coOf(q))}</select></label>` : ''}
 <label>Client<select name="clientId">${opt(
   D.clients.map(c => [c.id, c.name]),
   q.clientId || '',
   'New client, not registered yet'
 )}</select></label>
 ${F_('prospect', 'New client: company name', 'text', 'qnew' + (q.clientId ? ' hide' : ''))}${F_('site', 'Site / address')}
 <label>Type of work<select name="type">${opt(Object.entries(ETY), q.type || 'subcontracting')}</select></label>
 ${F_('date', 'Quote date', 'date')}${F_('validUntil', 'Valid until', 'date')}${F_('start', 'Work would start', 'date')}${F_('end', 'Work would end', 'date')}</div>
 <h3 class="fh">Sections</h3>
 <div class="ie-l"><div class="ie-row qe hd"><span>Section</span><span class="am">Price €</span><span class="am">Hours</span><span class="am">Materials €</span><span></span></div>${rows || '<p class="note" style="padding:12px">No sections yet.</p>'}</div>
 <div class="ie-add"><button type="button" class="sm" data-a="qeAdd">${ic('plus')}Add section</button></div>
 <h3 class="fh">Our costs (not shown to the client)</h3>
 <div class="qgrid">${F_('labourRate', 'Labour cost €/h, wages and employer tax', 'number')}${F_('oCars', 'Cars for the job €', 'number')}${F_('oHousing', 'Housing €', 'number')}${F_('oFlights', 'Flights €', 'number')}${F_('oOther', 'Other site costs €', 'number')}</div>
 <h3 class="fh">Terms for the client</h3>
 <div class="qgrid">${F_('retention', 'Retention %', 'number')}${F_('payDays', 'Payment within (days)', 'number')}<label class="full">Scope, exclusions and notes<textarea name="notes" rows="3">${e(q.notes || '')}</textarea></label></div>
 <div class="ie-sum" id="qe-sum">${qeSum()}</div>
 <div class="ie-foot">${q.id && q.status === 'draft' ? `<button type="button" class="no" data-a="del" data-col="quotes" data-id="${e(q.id)}">Delete</button>` : ''}<span class="sp"></span><button type="button" data-a="close">Cancel</button><button class="pri" type="submit">Save quote</button></div></form>`,
    'ie'
  );
}
function qeSum() {
  const c = qCalc(QE);
  return `<span>Labour<b>${num(c.hrs)} h · ${eur(c.lab)}</b></span><span>Materials and site costs<b>${eur(c.mat + c.ovh)}</b></span><span>Margin<b class="${c.mg < 0 ? 'neg' : ''}">${eur(c.mg)}${c.val ? ' · ' + pct(c.mp) : ''}</b></span><span>Price per hour<b>${c.hrs ? eur(c.ph) : '—'}</b></span><span class="big">Quote total<b>${eur(c.val)}</b></span>`;
}
function qeSync() {
  const f = $('#qef');
  if (!f) return;
  f.querySelectorAll('[name]').forEach(el => {
    const n = el.name,
      v = el.value;
    if (n.startsWith('s.')) {
      const [, j, k] = n.split('.');
      const r = QE.sections[+j];
      if (r) r[k] = k === 'name' ? v : v === '' ? '' : +v;
      return;
    }
    QE[n] = QNUM.includes(n) ? (v === '' ? '' : +v) : v;
  });
  const pn = f.querySelector('.qnew');
  if (pn) pn.classList.toggle('hide', !!QE.clientId);
}
document.addEventListener('input', ev => {
  if (!ev.target.closest('#qef')) return;
  qeSync();
  const s = $('#qe-sum');
  if (s) s.innerHTML = qeSum();
});
document.addEventListener('change', ev => {
  if (ev.target.closest('#qef')) qeSync();
});
document.addEventListener('submit', async ev => {
  if (ev.target.id !== 'qef') return;
  ev.preventDefault();
  qeSync();
  const q = QE;
  if (!String(q.title || '').trim()) {
    toast('Say what the job is');
    return;
  }
  if (!q.clientId && !String(q.prospect || '').trim()) {
    toast('Choose the client, or type the new client company name');
    return;
  }
  const ss = (q.sections || []).filter(s => String(s.name || '').trim() || +s.value);
  if (!ss.length) {
    toast('Add at least one section with a price');
    return;
  }
  if (ss.some(s => !String(s.name || '').trim())) {
    toast('Give every section a name');
    return;
  }
  const rec = {
    ...q,
    id: q.id || uid('qt'),
    no: q.no || qNo(),
    title: String(q.title).trim(),
    prospect: q.clientId ? '' : String(q.prospect || '').trim(),
    sections: ss.map(s => ({
      id: s.id || uid('qs'),
      name: String(s.name).trim(),
      value: +s.value || 0,
      hours: +s.hours || 0,
      materials: +s.materials || 0
    }))
  };
  QNUM.forEach(k => (rec[k] = +rec[k] || 0));
  await put('quotes', rec);
  close();
  QE = null;
  toast(q.id ? 'Quote saved' : `Quote ${rec.no} added`);
  qView(rec);
});
// the client's copy
function qDoc(q, forFile) {
  const c = q.clientId ? by('clients', q.clientId) || {} : { name: q.prospect };
  const co = COMP(coOf(q));
  const x = qCalc(q);
  const nm = co.name || (BR().name && BR().name + ' Engineering') || 'GTGlobal Engineering';
  const ln = (...a) => a.filter(Boolean).map(e).join('<br>');
  const meta = [
    ['Quote date', fd(q.date)],
    ['Valid until', q.validUntil ? fd(q.validUntil) : ''],
    ['Site', q.site],
    ['Work period', q.start ? fd(q.start) + (q.end ? ' – ' + fd(q.end) : '') : '']
  ].filter(m => m[1] && m[1] !== '—');
  const ret = +q.retention || 0;
  return `<article class="ivd"><header class="ih"><div class="ifrom"><img class="ilogo" src="${logoSrc(forFile)}" alt=""><div><b>${e(nm)}</b><span>${e(co.tagline || 'Electrical engineering and workforce')}</span></div></div><div class="it"><h1>Quote</h1><div class="no">${e(q.no || 'Draft')}</div></div></header><div class="rule"></div>
 <section class="parties"><div><h4>From</h4><b>${e(nm)}</b><p>${ln(co.address)}${co.code ? `<br>Company code ${e(co.code)}` : ''}${co.vat ? `<br>VAT code ${e(co.vat)}` : ''}</p></div><div><h4>For</h4><b>${e(c.name || '')}</b><p>${ln(c.address)}${c.code ? `<br>Company code ${e(c.code)}` : ''}</p></div><div><dl class="meta">${meta.map(([a, b]) => `<dt>${a}</dt><dd>${e(b)}</dd>`).join('')}</dl></div></section>
 <div class="proj"><span><b>${e(q.title || '')}</b></span></div>
 <div class="tw"><table><thead><tr><th>Scope</th><th class="am">Price</th></tr></thead><tbody>${(q.sections || []).map(s => `<tr><td>${e(s.name)}</td><td class="am">${eur(+s.value || 0)}</td></tr>`).join('') || '<tr><td colspan="2" class="mu">No sections yet</td></tr>'}</tbody></table></div>
 <div class="tot"><table><tbody><tr class="due"><td>Total excl. VAT</td><td class="am">${eur(x.val)}</td></tr></tbody></table></div>
 ${q.notes ? `<p class="nt">${e(q.notes).replace(/\n/g, '<br>')}</p>` : ''}
 <section class="pay"><div class="bank"><h4>Terms</h4><p>Prices are in euro and exclude VAT. We invoice monthly progress claims for the work done${+q.payDays ? `, payable within ${num(+q.payDays)} days` : ''}.${ret ? ` ${num(ret)}% of each claim is held as retention: half is released at handover and half at the end of the defects period.` : ''} Extra work outside this scope is priced as a variation and needs your written approval first.</p></div>
 <div class="terms qsign"><h4>Accepted for the client</h4><p>Name</p><p>Signature</p><p>Date</p></div></section>
 <footer class="if"><span>${e(nm)}</span><span>${[co.email, co.phone, co.web].filter(Boolean).map(e).join(' · ')}</span></footer></article>`;
}
const docFile = (title, body) =>
  `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(title)}</title><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&family=Manrope:wght@700;800&display=swap"><style>@page{size:A4;margin:14mm}body{margin:0;background:#eef1f5;padding:24px}@media print{body{background:#fff;padding:0}}${IVD_CSS}</style></head><body>${body}</body></html>`;
function qView(q) {
  if (typeof q === 'string') q = by('quotes', q);
  if (!q) return;
  const ed = perm('quotes.edit');
  const c = qCalc(q);
  const p = q.projectId && by('projects', q.projectId);
  const live = ['draft', 'sent'].includes(q.status);
  modal(
    `<div class="ivwrap">${qDoc(q)}</div><div class="ivbar noprint">${qPill(q)}<span class="note">Margin <b class="${c.mg < 0 ? 'neg' : ''}">${eur(c.mg)}</b>${c.val ? ' · ' + pct(c.mp) : ''} · ${num(c.hrs)} h · ${e(qClient(q))}</span><span class="sp"></span>
 ${ed && live ? `<button data-a="qEdit" data-id="${e(q.id)}">${ic('edit')}Edit</button>` : ''}<button data-a="qDl" data-id="${e(q.id)}">${ic('down')}Download</button><button data-a="invPrint">${ic('print')}Print or PDF</button>${ed ? `<button data-a="qCopy" data-id="${e(q.id)}">Copy</button>` : ''}
 ${ed && q.status === 'draft' ? `<button data-a="qSent" data-id="${e(q.id)}">Mark as sent</button>` : ''}${ed && live ? `<button class="no" data-a="qLost" data-id="${e(q.id)}">Lost</button><button class="ok" data-a="qWon" data-id="${e(q.id)}">${ic('check')}Won</button>` : ''}
 ${p ? `<button class="pri" data-a="qProj" data-id="${e(p.id)}">Open the project</button>` : `<button class="pri" data-a="close">Close</button>`}</div>
 ${q.status === 'lost' && q.lostWhy ? `<p class="note noprint" style="margin:10px 2px 0">Lost: ${e(q.lostWhy)}</p>` : ''}`,
    'inv'
  );
}
async function qWin(q) {
  const c = qCalc(q);
  const lr = +q.labourRate || 0;
  let cid = q.clientId;
  if (!cid) {
    cid = uid('c');
    await put('clients', { id: cid, name: q.prospect, type: q.type || 'subcontracting' });
  }
  const pid = uid('p');
  await put('projects', {
    id: pid,
    co: coOf(q),
    name: q.title,
    clientId: cid,
    site: q.site || '',
    start: q.start || '',
    end: q.end || '',
    status: 'planned',
    type: q.type || 'subcontracting',
    contractValue: Math.round(c.val * 100) / 100,
    targetMargin: Math.round(c.mp * 10) / 10,
    bWages: Math.round(c.lab),
    bCars: +q.oCars || 0,
    bHousing: +q.oHousing || 0,
    bFlights: +q.oFlights || 0,
    bOther: Math.round(c.mat + (+q.oOther || 0)),
    retention: +q.retention || 0,
    quoteId: q.id,
    sections: (q.sections || []).map(s => ({
      id: uid('sc'),
      name: s.name,
      value: +s.value || 0,
      budget: Math.round((+s.hours || 0) * lr + (+s.materials || 0)),
      hours: +s.hours || 0,
      phase: '',
      done: 0
    }))
  });
  await put('quotes', { ...q, clientId: cid, prospect: '', status: 'won', wonOn: today, projectId: pid });
  close();
  F.bp = pid;
  toast(`Project set up from ${q.no}. Add its circuits, workers and rates next.`);
  if (location.hash.slice(1) !== 'budget') location.hash = 'budget';
  else render();
  scrollTo(0, 0);
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  qOpen: d => qView(d.id),
  qEdit: d => {
    close();
    qeOpen(d.id);
  },
  qCopy: d => {
    close();
    qeOpen(d.id, 1);
  },
  qeAdd: () => {
    qeSync();
    QE.sections.push({ name: '', value: '', hours: '', materials: '' });
    qeRender();
    const r = document.querySelectorAll('#qef .ie-row.qe:not(.hd) .d');
    r.length && r[r.length - 1].focus();
  },
  qeDel: d => {
    qeSync();
    QE.sections.splice(+d.j, 1);
    qeRender();
  },
  qDl: d => {
    const q = by('quotes', d.id);
    saveText(
      'Quote_' + String(q.no || 'draft').replace(/[^\w-]+/g, '_') + '.html',
      docFile('Quote ' + (q.no || ''), qDoc(q, 1)),
      'text/html'
    );
  },
  qSent: async d => {
    const q = by('quotes', d.id);
    await put('quotes', { ...q, status: 'sent', sentOn: today });
    toast(`${q.no} marked as sent`);
    qView(by('quotes', d.id) || { ...q, status: 'sent' });
  },
  qLost: d => {
    const q = by('quotes', d.id);
    form(
      `Lost: ${q.no}`,
      [{ k: 'lostWhy', l: 'Why did we lose it? (price, timing, went to another contractor…)', full: 1 }],
      {},
      o => {
        put('quotes', { ...q, status: 'lost', lostOn: today, lostWhy: o.lostWhy });
        toast(`${q.no} marked as lost`);
      },
      '',
      0,
      'Mark as lost'
    );
  },
  qWon: d => {
    const q = by('quotes', d.id);
    const c = qCalc(q);
    confirmBox(
      `Won ${q.no}? This sets up a new project with contract value ${eur(c.val)}, cost budget ${eur(c.cost)} and ${(q.sections || []).length} section${(q.sections || []).length === 1 ? '' : 's'}.`,
      () => qWin(q),
      'Set up the project'
    );
  },
  qProj: d => {
    close();
    F.bp = d.id;
    if (location.hash.slice(1) !== 'budget') location.hash = 'budget';
    else render();
    scrollTo(0, 0);
  }
});
