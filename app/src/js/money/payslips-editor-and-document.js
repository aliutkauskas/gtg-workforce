/*
 * money/payslips-editor-and-document.js
 * The payslip editor, self-billing invoice numbers, and the printed payslip and self-employed invoice.
 */
// payslip editor
let PE = null;
const peLines = (key, lbl) =>
  `<div class="pe-l"><div class="pe-lh"><b>${lbl}</b><button type="button" class="sm" data-a="peAdd" data-k="${key}">${ic('plus')}Add</button></div>${(PE[key] || []).map((l, j) => `<div class="pe-row"><input name="${key}.${j}.desc" value="${e(l.desc || '')}" placeholder="Description" aria-label="Description"><input name="${key}.${j}.amount" type="number" step="any" inputmode="decimal" value="${e(l.amount ?? '')}" placeholder="€" aria-label="Amount €"><button type="button" class="ic" data-a="peDel" data-k="${key}" data-j="${j}" aria-label="Remove">×</button></div>`).join('') || '<p class="note">None</p>'}</div>`;
function peSum() {
  const c = pay(PE);
  return `<span>Gross <b>${eur(c.gross)}</b></span><span>Tax and social <b>− ${eur(c.tax)}</b></span><span>Deductions <b>− ${eur(c.ded)}</b></span>${c.lt ? `<span>Net a day <b>${eur(c.lt.netDay)}</b></span>` : ''}<span class="big">Net pay <b>${eur(c.net)}</b></span>`;
}
function peRender() {
  const p = PE;
  const w = by('workers', p.workerId) || {};
  modal(
    `<div class="ie-top"><div><h2>Edit ${payWord(p).toLowerCase()} · ${e(wn(w))}</h2><p class="note">${fm(p.period)} · ${e(profName(p.profile || profOf(w), p.ctry || w.workC))}. Taxes are recalculated from the amounts.</p></div>${p.status === 'paid' ? '<span class="pill a">Already paid: changes are kept in the history</span>' : ''}</div>
 <form id="pef" autocomplete="off"><div class="ie-h">
 ${
   (p.profile || profOf(w)) === 'lt'
     ? `<label>Monthly gross salary €<input name="ltSalary" type="number" step="any" value="${e(p.ltSalary ?? w.salary ?? '')}"></label><label>Days worked<input name="wDays" type="number" step="any" value="${e(p.wDays ?? ltDays(w, p.period))}"></label><label>Working days in the month<input name="wdTotal" type="number" step="any" value="${e(p.wdTotal ?? wdOf(p.period))}"></label><label>Extra pay €<input name="otPay" type="number" step="any" value="${e(p.otPay || 0)}"></label>`
     : `${isSub(w) ? `<label>Hours<input name="hours" type="number" step="any" value="${e(p.hours)}"></label>` : `<label>Days worked<input name="eDays" type="number" step="any" value="${e(Math.round(((+p.hours || 0) / DAYH) * 100) / 100)}"></label>`}<label>${isSub(w) ? 'Pay €' : 'Regular pay €'}<input name="regPay" type="number" step="any" value="${e(p.regPay)}"></label>
 ${isSub(w) ? '' : `<label>Extra pay €<input name="otPay" type="number" step="any" value="${e(p.otPay)}"></label>`}`
 }${['lt', 'a1'].includes(p.profile || profOf(w)) ? `<label>Holiday days (paid)<input name="hDays" type="number" step="any" value="${e(p.hDays ?? 0)}"></label><label>Sick days paid by GTG (days 1–2)<input name="sDays" type="number" step="any" value="${e(p.sDays ?? 0)}"></label><label>Average daily pay (VDU) €<input name="vdu" type="number" step="any" value="${e(p.vdu ?? '')}" placeholder="from the last 3 months"></label>` : ''}${(p.profile || profOf(w)) === 'sub' ? `<label>Income tax withheld %<input name="whPct" type="number" step="any" value="${e(Math.round(pay(p).wh * 100))}"></label>` : ''}
 ${(p.profile || profOf(w)) === 'a1' ? `<label>Base salary, full month €<input name="a1Base" type="number" step="any" value="${e(p.a1Base ?? a1Base(w, p.period))}"></label><label>Days abroad (allowance)<input name="dnDays" type="number" step="any" value="${e(p.dnDays ?? postDays(w, p.period))}"></label><label>Allowance €/day<input name="dnRate" type="number" step="any" value="${e(p.dnRate ?? dnRateOf(w))}"></label>` : ''}${(p.profile || profOf(w)) === 'std' ? `<label>Income tax rate % (empty = from the country’s rates)<input name="taxPct" type="number" step="any" min="0" max="100" value="${e(p.taxPct ?? '')}"></label>` : ''}<label>Housing deduction €<input name="deduction" type="number" step="any" value="${e(p.deduction || 0)}"></label><label>Paid on<input name="paidOn" type="date" min="1900-01-01" max="2199-12-31" value="${e(p.paidOn || '')}"></label></div>
 <div class="pe-two">${peLines('adds', 'Additions to gross pay (bonus, per diem, correction)')}${peLines('deds', 'Deductions from net pay (advance, fine, equipment)')}</div>
 <label class="ie-n">Note on the payslip<textarea name="note" rows="2" placeholder="Optional, the worker sees it">${e(p.note || '')}</textarea></label>
 <div class="ie-sum" id="pe-sum">${peSum()}</div>
 <div class="ie-foot"><input name="why" placeholder="What changed and why (kept in the history)" aria-label="Reason for the change"><span class="sp"></span><button type="button" data-a="close">Cancel</button><button class="pri" type="submit">Save changes</button></div></form>`,
    'ie'
  );
}
function peSync() {
  const f = $('#pef');
  if (!f) return;
  f.querySelectorAll('[name]').forEach(el => {
    const n = el.name,
      v = el.value;
    if (n === 'why') return;
    if (/^(adds|deds)\./.test(n)) {
      const [k, j, fl] = n.split('.');
      const l = PE[k][+j];
      if (l) l[fl] = fl === 'amount' ? (v === '' ? '' : +v) : v;
      return;
    }
    if (n === 'whPct') {
      PE.whRate = v === '' ? '' : (+v || 0) / 100;
      return;
    }
    if (n === 'taxPct') {
      PE.taxPct = v === '' ? '' : +v || 0;
      return;
    }
    if (n === 'eDays') {
      PE.hours = (+v || 0) * DAYH;
      return;
    }
    PE[n] =
      [
        'hours',
        'ot',
        'regPay',
        'otPay',
        'deduction',
        'a1Base',
        'dnDays',
        'dnRate',
        'ltSalary',
        'wDays',
        'wdTotal',
        'hDays',
        'sDays'
      ].includes(n) ||
      (n === 'vdu' && v !== '')
        ? v === ''
          ? 0
          : +v
        : v;
    if (n === 'wDays') PE.hours = (+v || 0) * DAYH;
  });
}
document.addEventListener('input', ev => {
  if (!ev.target.closest('#pef')) return;
  peSync();
  const s = $('#pe-sum');
  if (s) s.innerHTML = peSum();
});
document.addEventListener('submit', ev => {
  if (ev.target.id !== 'pef') return;
  ev.preventDefault();
  peSync();
  const why = ev.target.why.value.trim();
  ['adds', 'deds'].forEach(k => (PE[k] = (PE[k] || []).filter(l => String(l.desc || '').trim() || +l.amount)));
  const old = by('payslips', PE.id);
  const o2 = { ...old };
  if (o2.regPay == null) {
    o2.regPay = r2(o2.hours * o2.wage);
    o2.otPay = r2(o2.ot * o2.wage);
  }
  const F_ = {
    a1Base: 'base salary',
    dnDays: 'days abroad',
    dnRate: 'allowance per day',
    taxPct: 'income tax rate',
    hours: 'hours',
    ot: 'extra hours',
    regPay: 'pay',
    otPay: 'extra pay',
    deduction: 'housing deduction',
    adds: 'additions',
    deds: 'deductions',
    note: 'note',
    paidOn: 'paid date'
  };
  const ch = Object.keys(F_)
    .filter(k => JSON.stringify(o2[k] ?? (k === 'adds' || k === 'deds' ? [] : '')) !== JSON.stringify(PE[k] ?? ''))
    .map(k => F_[k]);
  if (!ch.length) {
    close();
    toast('Nothing changed');
    return;
  }
  const a = pay(old).net,
    b = pay(PE).net;
  PE.history = [
    ...(old.history || []),
    {
      at: new Date().toISOString(),
      by: whoName(),
      what: 'Changed ' + ch.join(', ') + (Math.abs(a - b) > 0.004 ? ` (net ${eur(a)} → ${eur(b)})` : ''),
      note: why
    }
  ];
  const p = PE;
  PE = null;
  close();
  put('payslips', p);
  toast('Payslip saved. The change is in the history.');
  setTimeout(() => viewPayslip(by('payslips', p.id)), 60);
});
const sinvNo = (per, k) => {
  const pre = 'SB-' + per.replace('-', '') + '-';
  const used = RAW.payslips.filter(p => (p.docNo || '').startsWith(pre)).map(p => +p.docNo.slice(pre.length) || 0);
  return pre + String(Math.max(0, ...used) + 1 + k).padStart(3, '0');
};
const docNoOf = p =>
  p.docNo ||
  'SB-' +
    (p.period || '').replace('-', '') +
    '-' +
    String(p.workerId || '')
      .replace(/\W/g, '')
      .toUpperCase();
const isInvP = p => {
  const c = pay(p);
  return c.prof === 'sub' && !c.svc;
};
const payWord = p => (isInvP(p) ? 'Invoice' : pay(p).svc ? 'Payment statement' : 'Payslip');
function sinvDoc(p) {
  const w = by('workers', p.workerId) || {};
  const c = pay(p);
  const co = COMP(coOf(p));
  const pr = by('projects', p.projectId || w.projectId);
  const row = (a, b, cc, d, cl = '') =>
    `<tr class="${cl}"><td>${a}</td><td class="am">${b}</td><td class="am">${cc}</td><td class="am">${d}</td></tr>`;
  const [y, m] = (p.period || '').split('-');
  const end = p.period ? p.period + '-' + pad(new Date(+y, +m, 0).getDate()) : '';
  const iss = p.issued || end;
  const due = p.paidOn || (iss ? addDays(iss, +co.subTerms || 14) : '');
  const job = `${e(w.position || 'Work')} · ${e(pr ? pr.name : '')}${pr && pr.site ? ' · ' + e(pr.site) : ''}<small>Work done in ${fm(p.period)}</small>`;
  let L = '';
  if (p.regPay != null) {
    if (p.payType === 'daily')
      L += row(job, eur(p.days ? p.regPay / p.days : 0) + ' / day', num(p.days) + ' days', eur(p.regPay));
    else if (p.payType === 'monthly') L += row(job + '<small>Fixed monthly fee</small>', '', ' ', eur(p.regPay));
    else L += row(job, eur(pHrs(p) ? pBase(p) / pHrs(p) : p.wage), num(pHrs(p)) + ' h', eur(pBase(p)));
    if (+p.otPay && (p.payType === 'daily' || p.payType === 'monthly'))
      L += row('Additional hours', p.ot ? eur(p.otPay / p.ot) : '', p.ot ? num(p.ot) + ' h' : ' ', eur(p.otPay));
  } else {
    L += row(job, eur(p.wage), num(pHrs(p)) + ' h', eur(pBase(p)));
  }
  L += (p.adds || []).map(a => row(e(a.desc || 'Addition'), '', '', eur(a.amount))).join('');
  const vtxt =
    c.vm === 'lt'
      ? `VAT ${Math.round(c.vr * 100)}%`
      : c.vm === 'rc'
        ? 'VAT 0%, reverse charge (Art. 196, Directive 2006/112/EC)'
        : 'VAT 0%, the supplier is not VAT registered';
  const ded = (+p.deduction || 0 ? [['Less: accommodation', +p.deduction]] : []).concat(
    (p.deds || []).map(a => [a.desc || 'Less: deduction', +a.amount || 0])
  );

  return `<article class="ivd sinv"><header class="ih"><div class="ifrom"><img class="ilogo" src="${logoSrc()}" alt=""><div><b>${e(co.name || 'GTGlobal Engineering')}</b><span>Self-billing invoice</span></div></div><div class="it"><h1>Invoice</h1><div class="no">${e(docNoOf(p))}</div><div class="sub">${fm(p.period)}</div></div></header><div class="rule"></div>
 <section class="parties"><div><h4>From (supplier)</h4><b>${e(wn(w))}</b><p>${[w.personalCode && 'Personal code ' + e(w.personalCode), w.dob && 'Date of birth ' + fd(w.dob), w.homeAddress && e(w.homeAddress), w.ivNo && ({ iv: 'Individual activity certificate ', vl: 'Business licence ', abroad: 'Business registration ' }[w.selfReg] || 'Business certificate ') + e(w.ivNo), w.foreignTaxNo && 'Tax no. ' + e(w.foreignTaxNo), resOf(w) && resOf(w) !== 'LT' && 'Tax resident in ' + e(ctryName(resOf(w))), w.vatNo && 'VAT no. ' + e(w.vatNo), w.email && e(w.email), w.phone && e(w.phone)].filter(Boolean).join('<br>')}</p></div><div><h4>To (customer)</h4><b>${e(co.name || 'GTGlobal Engineering')}</b><p>${[co.address && e(co.address), co.code && 'Company code ' + e(co.code), co.vat && 'VAT code ' + e(co.vat)].filter(Boolean).join('<br>') || '<span class="mu">Add the company details under Invoices, Company details</span>'}</p></div><div><dl class="meta"><dt>Invoice date</dt><dd>${fd(iss)}</dd><dt>${p.status === 'paid' ? 'Paid' : 'Pay by'}</dt><dd>${fd(due)}</dd>${w.iban ? `<dt>Pay to</dt><dd>${e(w.iban)}${w.bank ? `<small>${e(w.bank)}${w.bic ? ' · ' + e(w.bic) : ''}</small>` : ''}</dd>` : ''}</dl></div></section>
 <div class="tw"><table><thead><tr><th>Description</th><th class="am">Price</th><th class="am">Hours</th><th class="am">Amount</th></tr></thead><tbody>${L}</tbody></table></div>
 <div class="tot"><table><tbody><tr><td>Subtotal</td><td class="am">${eur(c.gross)}</td></tr><tr><td>${vtxt}</td><td class="am">${eur(c.vat)}</td></tr><tr class="st"><td>Invoice total</td><td class="am">${eur(c.total)}</td></tr>${c.gpm ? `<tr><td>Less: income tax ${Math.round(c.wh * 100)}% withheld by GTG</td><td class="am">− ${eur(c.gpm)}</td></tr>` : ''}${ded.map(([k, v]) => `<tr><td>${e(k)}</td><td class="am">− ${eur(v)}</td></tr>`).join('')}<tr class="due"><td>${ded.length || c.gpm ? 'To be paid' : 'Total to pay'}</td><td class="am">${eur(c.net)}</td></tr></tbody></table></div>
 ${p.note ? `<p class="nt">${e(p.note).replace(/\n/g, '<br>')}</p>` : ''}
 <footer class="if"><span>Self-billing invoice: issued by ${e(co.name || 'GTGlobal Engineering')} on behalf of the supplier, as agreed with them. ${c.gpm ? e(c.st.txt) + '.' : 'The supplier pays their own taxes and social insurance.'}${p.status === 'paid' && p.paidOn ? ' Paid on ' + fd(p.paidOn) + '.' : ''}</span><span>${[co.phone, co.email, co.web].filter(Boolean).map(e).join(' · ')}</span></footer></article>`;
}
const lvRows = (c, row) => {
  const v = c.lv;
  if (!v) return '';
  return (
    (v.hd ? row(`Holiday pay · ${num(v.hd)} days × ${eur(v.vdu)} average daily pay`, eur(v.holPay)) : '') +
    (v.sd ? row(`Sick pay, days 1–2 · ${num(v.sd)} days × 62.06% of ${eur(v.vdu)} (no Sodra on it)`, eur(v.sickPay)) : '')
  );
};
function payDoc(p, emp) {
  const w = by('workers', p.workerId) || {};
  const c = pay(p);
  if (c.prof === 'sub' && !c.svc) return sinvDoc(p);
  const co = COMP(coOf(p));
  const row = (l, v, cl = '') => `<tr class="${cl}"><td>${l}</td><td class="am">${v}</td></tr>`;
  const pm = perm('payslips.manage');
  const sub_ = c.prof === 'sub',
    fix_ = p.payType === 'monthly' || p.payType === 'daily',
    xp_ = p.regPay != null ? +p.otPay || 0 : (+p.ot || 0) * (+p.wage || 0);
  const earn =
    (fix_ && p.regPay != null
      ? row(
          p.payType === 'monthly'
            ? `Monthly salary${p.share ? ` · ${Math.round(p.share * 100)}% of the month` : ''}`
            : `Day rate · ${num(p.days)} days${p.days ? ' × ' + eur(p.regPay / p.days) : ''}`,
          eur(p.regPay)
        )
      : sub_
        ? row(`Hours · ${num(pHrs(p))} h${pHrs(p) ? ' × ' + eur(pBase(p) / pHrs(p)) : ''}`, eur(pBase(p)))
        : row(
            `Days worked · ${num(Math.round((p.hours / DAYH) * 100) / 100)} days${p.regPay != null ? (p.hours ? ' × ' + eur((p.regPay / p.hours) * DAYH) : '') : ' × ' + eur(p.wage * DAYH)}`,
            eur(p.regPay != null ? p.regPay : p.hours * p.wage)
          )) +
    (xp_ && !(sub_ && !(fix_ && p.regPay != null))
      ? row(sub_ ? 'Additional hours' + (p.ot ? ` · ${num(p.ot)} h` : '') : 'Extra pay', eur(xp_))
      : '') +
    (p.adds || []).map(a => row(e(a.desc || 'Addition'), eur(a.amount))).join('');
  return `<article class="ivd"><header class="ih"><div class="ifrom"><img class="ilogo" src="${logoSrc()}" alt=""><div><b>${e(co.name || 'GTGlobal Engineering')}</b><span>${c.svc ? 'Payment statement' : 'Payslip'}</span>${co.code || co.address ? `<small class="ico">${[co.code && 'Company code ' + e(co.code), co.address && e(co.address)].filter(Boolean).join(' · ')}</small>` : ''}</div></div><div class="it"><h1>${fm(p.period)}</h1><div class="no">${e(wn(w))}</div><div class="sub">${e(w.position || '')}</div></div></header><div class="rule"></div>
 <section class="parties"><div><h4>${c.svc ? 'Paid to' : 'Employee'}</h4><b>${e(wn(w))}</b><p>${e(w.position || '')}${w.personalCode ? `<br>Personal code ${e(w.personalCode)}` : ''}</p></div><div><h4>Project</h4><b>${e(pname(w.projectId))}</b><p>${e(by('projects', w.projectId)?.site || '')}</p></div><div><dl class="meta"><dt>Tax profile</dt><dd>${e(c.svc ? SREG.none : profName(c.prof, c.ctry))}</dd><dt>Status</dt><dd>${p.status === 'paid' ? 'Paid' + (p.paidOn ? ' ' + fd(p.paidOn) : '') : 'Not paid yet'}</dd>${w.iban ? `<dt>Paid to</dt><dd>${e(w.iban)}</dd>` : ''}</dl></div></section>
 ${
   c.lt
     ? (() => {
         const x = c.a1,
           l = c.lt;
         return `<div class="tw"><table><thead><tr><th>Earnings</th><th class="am">Amount</th></tr></thead><tbody>${row(`Monthly salary ${eur(l.base)} gross · ${num(l.days)} of ${num(l.wd)} working days`, eur(x.sal))}${lvRows(c, row)}${x.ot ? row('Extra pay', eur(x.ot)) : ''}${(p.adds || []).map(a => row(e(a.desc || 'Addition'), eur(a.amount))).join('')}${row('Gross pay', eur(c.gross), 'st')}</tbody></table></div>
 `;
       })()
     : c.prof === 'a1'
       ? (() => {
           const x = c.a1;
           const ctry = { FI: 'Finland', LT: 'Lithuania' }[by('projects', w.projectId)?.country] || '';
           return `<div class="tw"><table><thead><tr><th>Earnings</th><th class="am">Amount</th></tr></thead><tbody>${row(`Base salary · ${num(Math.round(((+p.hours || 0) / 8) * 10) / 10)} days${x.share < 0.999 ? ` · ${Math.round(x.share * 100)}% of ${eur(x.base)}` : ''}`, eur(x.sal))}${lvRows(c, row)}${x.ot ? row('Extra pay', eur(x.ot)) : ''}${(p.adds || []).map(a => row(e(a.desc || 'Addition'), eur(a.amount))).join('')}${row(`Secondment allowance${ctry ? ', ' + ctry : ''} · ${num(x.dd)} days × ${eur(x.rate)}, tax-free`, eur(x.allow))}${row('Total accrued', eur(c.gross), 'st')}</tbody></table></div>
 <p class="nt">Tax-free amount (NPD) applied: ${eur(x.npd)}.${x.npd ? '' : ' Applied only when the worker asks for it.'}</p>`;
         })()
       : `<div class="tw"><table><thead><tr><th>Earnings</th><th class="am">Amount</th></tr></thead><tbody>${earn}${cpEarn(c, row)}${row('Gross pay', eur(c.gross), 'st')}</tbody></table></div>`
 }
 <div class="tw"><table><thead><tr><th>Deductions</th><th class="am">Amount</th></tr></thead><tbody>${c.lines.map(([l, v]) => row(e(l), '− ' + eur(v))).join('')}${+p.deduction || 0 ? row('Accommodation', '− ' + eur(p.deduction)) : ''}${(p.deds || []).map(a => row(e(a.desc || 'Deduction'), '− ' + eur(a.amount))).join('')}${c.lines.length || c.ded ? '' : row('None', '—')}${c.prof === 'a1' ? row('Deducted, paid', '− ' + eur(c.tax + c.ded), 'st') : ''}</tbody></table></div>
 <div class="tot"><table><tbody>${row(c.prof === 'a1' ? 'Remaining to be paid' : 'Net pay', eur(c.net), 'due')}</tbody></table></div>
 ${p.note ? `<p class="nt">${e(p.note).replace(/\n/g, '<br>')}</p>` : ''}
 ${c.st || c.cp || (c.empLines.length && emp) ? `<footer class="if"><span>${c.st ? e(c.st.txt + '.') : ''}${cpFoot(c)}${c.empLines.length && emp ? ` Employer pays on top: ${c.empLines.map(([l, v]) => e(i18nT(l)) + ' ' + eur(v)).join(', ')}.` : ''}</span></footer>` : ''}</article>`;
}
function payFile(p) {
  const w = by('workers', p.workerId) || {};
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${payWord(p)} ${e(isInvP(p) ? docNoOf(p) : wn(w))} ${e(p.period)}</title><style>@page{size:A4;margin:14mm}body{margin:0;background:#eef1f5;padding:24px;font-family:Inter,Arial,sans-serif}@media print{body{background:#fff;padding:0}}${IVD_CSS}</style></head><body>${payDoc(p, false)}</body></html>`;
}
function viewPayslip(p) {
  if (!p) return;
  const pm = perm('payslips.manage');
  modal(
    `<div class="ivwrap">${payDoc(p, S.role !== 'worker')}</div>
 <div class="ivbar noprint">${pill(p.status)}${S.role !== 'worker' ? histBox(p.history) + atShortPill(p) : ''}<span class="sp"></span>${pm ? `${payDelOk(p) ? `<button data-a="payDel" data-id="${e(p.id)}">${ic('trash')}Delete</button>` : ''}<button data-a="payEdit" data-id="${e(p.id)}">${ic('edit')}Edit</button><button data-a="payMail" data-id="${e(p.id)}">${ic('mail')}Email</button>` : ''}${S.role !== 'worker' && isAT(by('projects', (by('workers', p.workerId) || {}).projectId)) ? `<button data-a="payDe" data-id="${e(p.id)}">Deutsch</button>` : ''}<button data-a="payDl" data-id="${e(p.id)}">${ic('down')}Download</button><button data-a="invPrint">${ic('print')}Print or PDF</button><button class="pri" data-a="close">Close</button></div>`,
    'inv'
  );
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  viewPay: d => viewPayslip(by('payslips', d.id)),
  payDl: d => {
    const p = by('payslips', d.id);
    if (p) saveText(payFName(p, by('workers', p.workerId) || {}), payFile(p), 'text/html');
  },
  payDe: d => {
    const ps = by('payslips', d.id);
    modal(
      `<div class="ivwrap">${payDocDe(ps)}</div><div class="ivbar noprint"><span class="sp"></span><button data-a="viewPay" data-id="${e(ps.id)}">English</button><button data-a="invPrint">${ic('print')}Print or PDF</button><button class="pri" data-a="close">Close</button></div>`,
      'inv'
    );
  },
  payEdit: d => {
    const p = by('payslips', d.id);
    if (!p) return;
    if (closeDoc(p.period, coOf(p)).closedAt) {
      toast(`${fm(p.period)} is closed, so its payslips and invoices stay as they are`, 'bad');
      return;
    }
    PE = JSON.parse(JSON.stringify(p));
    if (PE.regPay == null) {
      PE.regPay = r2(PE.hours * PE.wage);
      PE.otPay = r2(PE.ot * PE.wage);
    }
    if (
      (PE.profile || profOf(by('workers', PE.workerId))) === 'sub' &&
      (PE.payType || 'hourly') === 'hourly' &&
      (+PE.ot || +PE.otPay)
    ) {
      PE.regPay = r2((+PE.regPay || 0) + (+PE.otPay || 0));
      PE.hours = pHrs(PE);
      PE.ot = 0;
      PE.otPay = 0;
    }
    PE.adds = PE.adds || [];
    PE.deds = PE.deds || [];
    peRender();
  },
  peAdd: d => {
    peSync();
    PE[d.k].push({ desc: '', amount: '' });
    peRender();
  },
  peDel: d => {
    peSync();
    PE[d.k].splice(+d.j, 1);
    peRender();
  },
  payMail: d => payMailForm(by('payslips', d.id))
});
