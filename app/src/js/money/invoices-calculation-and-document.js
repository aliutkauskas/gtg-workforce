/*
 * money/invoices-calculation-and-document.js
 * Client invoices: kinds, totals, numbering, progress claims, lines from hours, and the printed invoice.
 */
// ---------- invoices: calculation, document, editor ----------
const r2 = x => {
  const v = +((+x || 0) * 100).toFixed(6);
  return (Math.sign(v) * Math.round(Math.abs(v))) / 100 || 0;
};
const INVK = {
  claim: ['Progress claim', 'Contract value × % complete, less previous claims and retention. For subcontracting work.'],
  items: ['Free lines', 'Any lines you type: quantity × unit price. For fixed prices, extras and variations.'],
  hours: ['Approved hours', 'Client-approved hours × the client rate. For recruitment.']
};
const invKind = i => i.kind || 'hours';
// The invoice as printed, in its own currency.
function invCalcN(i) {
  const L = i.lines || [];
  const vr = +i.vatRate || 0;
  if (invKind(i) === 'claim') {
    const rows = L.map(l => ({ ...l, amt: r2(((+l.value || 0) * (+l.pct || 0)) / 100) }));
    const cv = sum(rows, x => +x.value || 0),
      toDate = sum(rows, x => x.amt),
      prev = +i.prev || 0,
      sub = r2(toDate - prev),
      ret = r2((sub * (+i.retention || 0)) / 100),
      net = r2(sub - ret),
      vat = r2((net * vr) / 100);
    return { rows, cv, toDate, prev, sub, ret, net, vat, total: r2(net + vat), rev: sub };
  }
  const rows = L.map(l => ({ ...l, amt: r2((+l.qty || 0) * (+l.price || 0)) }));
  const net = r2(sum(rows, x => x.amt)),
    vat = r2((net * vr) / 100);
  return { rows, net, vat, total: r2(net + vat), rev: net };
}
// The same in euros, for the books and every total in the app. In euros already unless the invoice has a currency.
const invFx = i => (isFx(i.cur) && +i.rate > 0 ? +i.rate : 0);
function invCalc(i) {
  const x = invCalcN(i),
    r = invFx(i);
  if (!r) return x;
  const o = { ...x };
  ['cv', 'toDate', 'prev', 'sub', 'ret', 'net', 'vat'].forEach(k => {
    if (x[k] !== undefined) o[k] = r2(x[k] / r);
  });
  o.total = r2(o.net + o.vat);
  o.rev = o.sub !== undefined ? o.sub : o.net;
  o.rows = x.rows.map(l => ({
    ...l,
    amt: r2(l.amt / r),
    ...(l.price !== undefined ? { price: (+l.price || 0) / r } : {}),
    ...(l.value !== undefined ? { value: r2((+l.value || 0) / r) } : {})
  }));
  return o;
}
// The two fields the Currencies page and the ledger use: the currency and the total in it.
const invFxTags = i => (invFx(i) ? { fxCur: i.cur, fxAmt: invCalcN(i).total } : {});
// VAT has to be shown in euros too when the invoice is in another currency.
const invFxNote = i =>
  invFx(i) && invCalc(i).vat ? `VAT in euros: ${eur(invCalc(i).vat)} · ${fxTxt(i.cur, i.rate, i.rateOn)}` : '';
const invNet = i => invCalc(i).net;
// The details of a company: of the one given, else of the one picked in the menu.
const COMP = id => coDoc(id || coDef());
// Reverse charge by default when the client's VAT code is from another country than our company.
const rcDef = (c, co) => {
  const k = coCtry(co || coDef()),
    pre = k === 'GR' ? 'EL' : k;
  return !!(c && c.vat && pre && !String(c.vat).trim().toUpperCase().startsWith(pre));
};
const vatLbl = i => (i.rc ? 'VAT 0%, reverse charge' : `VAT ${+i.vatRate || 0}%`);
// Invoice numbers: GTG-<year>-0001 by default. When "Next invoice number" is set in the company details (for example
// 00280, to carry on the numbering of invoices made before the app), plain numbers are used and padded to the same width.
// Each company has its own numbers; a company in another country starts with its country code (or what is typed for it).
const nextInvNo = co0 => {
  const co = co0 || coDef(),
    INV = RAW.invoices.filter(i => coOf(i) === co);
  const st = String(COMP(co).invNext || '').trim();
  if (/^\d+$/.test(st)) {
    const top = Math.max(0, ...INV.filter(i => /^\d+$/.test(String(i.number || '').trim())).map(i => +i.number));
    return String(Math.max(+st, top + 1)).padStart(st.length, '0');
  }
  const yr = today.slice(0, 4);
  const nmax = Math.max(0, ...INV.filter(i => String(i.number).includes(yr)).map(i => +String(i.number).split('-').pop() || 0));
  return `${co === MAIN_CO ? 'GTG' : String(COMP(co).invPre || coCtry(co)).trim() || 'INV'}-${yr}-${String(nmax + 1).padStart(4, '0')}`;
};
const claimsOf = (pid, exId) =>
  (pid ? D.invoices : [])
    .filter(i => invKind(i) === 'claim' && i.projectId === pid && i.id !== exId)
    .sort((a, b) =>
      (a.issued || '') < (b.issued || '') ? -1 : (a.issued || '') > (b.issued || '') ? 1 : (+a.claimNo || 0) - (+b.claimNo || 0)
    );
// Claimed before on this project, in the currency of the new claim.
const prevClaimed = (pid, exId, before, cur, rate) => {
  const L = claimsOf(pid, exId).filter(i => !before || (i.issued || '') <= before);
  const l = L[L.length - 1];
  if (!l) return 0;
  return (isFx(l.cur) ? l.cur : 'EUR') === (isFx(cur) ? cur : 'EUR') ? invCalcN(l).toDate : r2(invCalc(l).toDate * (+rate || 1));
};
function claimFromProgress(pid) {
  const p = by('projects', pid);
  if (!p) return [];
  const cv = +p.contractValue || 0;
  const g = progOf(pid);
  if (secsOf(p).length) return secsOf(p).map(x => ({ desc: x.name, value: +x.value || 0, pct: Math.round(secDone(x, g)) }));
  if (!g.T.length) return [{ desc: p.name, value: cv, pct: Math.round(g.act || 0) }];
  const n = g.T.length;
  return g.ph.map(([k, T]) => ({
    desc: k,
    value: r2((cv * T.length) / n),
    pct: Math.round(sum(T, t => cPct(t, g.S_)) / T.length)
  }));
}
function hoursLines(clientId, period, pid, co) {
  const ids = pid ? [pid] : D.projects.filter(p => p.clientId === clientId && (!co || coOf(p) === co)).map(p => p.id);
  const hs = D.hours.filter(h => h.status === 'approved' && (h.date || '').startsWith(period) && ids.includes(h.projectId));
  const g = {};
  hs.forEach(h => {
    const k = h.projectId + '|' + h.workerId;
    g[k] = g[k] || { reg: 0 };
    g[k].reg += +h.hours || 0;
  });
  const lines = [];
  Object.entries(g).forEach(([k, v]) => {
    const [p_, wid] = k.split('|');
    const p = by('projects', p_);
    const rt = rateOf(wid, p_);
    if (v.reg) lines.push({ desc: `${wname(wid)} · ${p.name} · hours`, qty: v.reg, unit: 'h', price: rt.bill, projectId: p_ });
  });
  D.flights
    .filter(
      f =>
        f.billTo === 'client' &&
        f.cost &&
        (f.date || '').startsWith(period) &&
        ids.includes(f.projectId || by('workers', f.workerId)?.projectId)
    )
    .forEach(f =>
      lines.push({
        desc: `Flight rebill · ${wname(f.workerId)} · ${f.from.split(' ')[0]}–${f.to.split(' ')[0]}`,
        qty: 1,
        unit: 'pc',
        price: f.cost
      })
    );
  return lines;
}
const logoSrc = forFile => {
  const u = String(BR().logoUrl || '');
  return /^data:image\/[a-z+]+;base64,[A-Za-z0-9+\/=]+$/.test(u) || (!forFile && /^\/_blob\/[a-z0-9]+$/.test(u)) ? u : LOGO_MARK;
};
// A credit note (kreditinė sąskaita) corrects an invoice: minus lines, and nothing to pay.
const crOf = i => (i && i.creditOf ? by('invoices', i.creditOf) || { number: '?', issued: '' } : null);
const crText = i => {
  const o = crOf(i);
  return o
    ? `This credit note corrects invoice ${o.number}${o.issued ? ' of ' + fd(o.issued) : ''}. Nothing to pay: the amount is taken off what you owe us, or paid back to you.`
    : '';
};
function invDoc(i, forFile) {
  if (COMP(coOf(i)).invLook !== 'modern') return invDocClassic(i, forFile);
  const c = by('clients', i.clientId) || {};
  const co = COMP(coOf(i));
  const p = i.projectId && by('projects', i.projectId);
  const eur = v => cMoney(v, i.cur);
  const x = invCalcN(i);
  const k = invKind(i);
  const nm = co.name || (BR().name && BR().name + ' Engineering') || 'GTGlobal Engineering';
  const ln = (...a) => a.filter(Boolean).map(e).join('<br>');
  const termD = i.issued && i.due ? days(i.issued, i.due) : 0;
  const meta = [
    ['Invoice date', fd(i.issued)],
    ['Due date', fd(i.due)],
    ['Period', i.periodTxt || (i.period ? fm(i.period) : '')],
    ['Your reference', i.ref],
    ['Attention', i.attn]
  ].filter(m => m[1] && m[1] !== '—');
  const tb =
    k === 'claim'
      ? `<table><thead><tr><th>Description</th><th class="am cv">Contract value</th><th class="am">Complete</th><th class="am">Claimed to date</th></tr></thead><tbody>${x.rows.map(l => `<tr><td>${e(l.desc)}${l.note ? `<small>${e(l.note)}</small>` : ''}</td><td class="am cv">${eur(l.value)}</td><td class="am">${num(+l.pct || 0)}%</td><td class="am">${eur(l.amt)}</td></tr>`).join('')}<tr class="st"><td>Total</td><td class="am cv">${eur(x.cv)}</td><td class="am">${x.cv ? num(Math.round((x.toDate / x.cv) * 1000) / 10) + '%' : ''}</td><td class="am">${eur(x.toDate)}</td></tr></tbody></table>`
      : `<table><thead><tr><th>Description</th><th class="am">Quantity</th><th class="am">Unit price</th><th class="am">Amount</th></tr></thead><tbody>${x.rows.map(l => `<tr><td>${e(l.desc)}${l.note ? `<small>${e(l.note)}</small>` : ''}</td><td class="am">${num(+l.qty || 0)}${l.unit || (k === 'hours' ? 'h' : '') ? ' ' + e(l.unit || 'h') : ''}</td><td class="am">${eur(l.price)}</td><td class="am">${eur(l.amt)}</td></tr>`).join('') || '<tr><td colspan="4" class="mu">No lines yet</td></tr>'}</tbody></table>`;
  const tr = (l, v, cl = '') => `<tr class="${cl}"><td>${l}</td><td class="am">${v}</td></tr>`;
  const tot =
    (k === 'claim'
      ? tr('Claimed to date', eur(x.toDate)) +
        tr('Less previous claims', '− ' + eur(x.prev)) +
        tr('This claim', eur(x.sub), 'sb') +
        (x.ret ? tr(`Less retention ${num(+i.retention || 0)}%`, '− ' + eur(x.ret)) : '') +
        tr('Net amount', eur(x.net), 'sb')
      : tr('Net amount', eur(x.net))) +
    tr(e(vatLbl(i)), eur(x.vat)) +
    tr(i.creditOf ? 'Total credited' : 'Total due', eur(x.total), 'due');
  const bank = [
    co.bank && ['Bank', co.bank],
    co.iban && ['IBAN', co.iban],
    co.bic && ['BIC / SWIFT', co.bic],
    ['Reference', i.number]
  ].filter(Boolean);
  return `<article class="ivd"><header class="ih"><div class="ifrom"><img class="ilogo" src="${logoSrc(forFile)}" alt=""><div><b>${e(nm)}</b><span>${e(co.tagline || 'Electrical engineering and workforce')}</span></div></div><div class="it"><h1>${i.creditOf ? 'Credit note' : 'Invoice'}</h1><div class="no">${e(i.number)}</div>${k === 'claim' ? `<div class="sub">Progress claim no. ${e(i.claimNo || 1)}</div>` : ''}</div></header><div class="rule"></div>
 <section class="parties"><div><h4>From</h4><b>${e(nm)}</b><p>${ln(co.address)}${co.code ? `<br>Company code ${e(co.code)}` : ''}${co.vat ? `<br>VAT code ${e(co.vat)}` : ''}</p></div><div><h4>Bill to</h4><b>${e(c.name || '')}</b><p>${ln(c.address)}${c.code ? `<br>Company code ${e(c.code)}` : ''}${c.vat ? `<br>VAT code ${e(c.vat)}` : ''}</p></div><div><dl class="meta">${meta.map(([a, b]) => `<dt>${a}</dt><dd>${e(b)}</dd>`).join('')}</dl></div></section>
 ${p ? `<div class="proj"><span><b>${e(p.name)}</b>${p.site ? ` · ${e(p.site)}` : ''}</span>${c.contractNo ? `<span>Contract ${e(c.contractNo)}</span>` : ''}</div>` : ''}
 <div class="tw">${tb}</div><div class="tot"><table><tbody>${tot}</tbody></table></div>
 ${invFxNote(i) ? `<p class="nt">${e(invFxNote(i))}</p>` : ''}${i.notes ? `<p class="nt">${e(i.notes).replace(/\n/g, '<br>')}</p>` : ''}
 ${i.creditOf ? `<section class="pay"><div class="terms"><p><b>${e(crText(i))}</b></p></div></section>` : `<section class="pay"><div class="bank"><h4>Please pay by bank transfer</h4><dl class="meta">${bank.map(([a, b]) => `<dt>${a}</dt><dd>${e(b)}</dd>`).join('')}</dl></div><div class="terms"><p>${termD > 0 ? `Payment is due within ${termD} days, by ${fd(i.due)}.` : `Payment is due by ${fd(i.due)}.`}</p>${i.rc ? '<p>Reverse charge: the customer accounts for the VAT.</p>' : ''}${co.payNote ? `<p>${e(co.payNote)}</p>` : ''}</div></section>`}
 <footer class="if"><span>${e(nm)}</span><span>${[co.email, co.phone, co.web].filter(Boolean).map(e).join(' · ')}</span></footer></article>`;
}
// The classic look: laid out like the Excel invoices GTG sent before the app (logo and invoice details on top, From and
// To side by side, a grey-banded table, VAT and total at the bottom right, bank details and a contact line at the foot).
const dmy = d => (/^\d{4}-\d{2}-\d{2}/.test(d || '') ? d.slice(8, 10) + '.' + d.slice(5, 7) + '.' + d.slice(0, 4) : d || '');
function invDocClassic(i, forFile) {
  const c = by('clients', i.clientId) || {};
  const co = COMP(coOf(i));
  const eur = v => cMoney(v, i.cur);
  const x = invCalcN(i);
  const k = invKind(i);
  const nm = co.name || (BR().name && BR().name + ' Engineering') || 'GTGlobal Engineering';
  const lines = v =>
    String(v || '')
      .split(/\n+/)
      .map(t => t.trim())
      .filter(Boolean)
      .map(t => `<p>${e(t)}</p>`)
      .join('');
  const termD = i.issued && i.due ? days(i.issued, i.due) : 0;
  const per = i.periodTxt || (i.period ? fm(i.period) : '');
  const meta = [
    [i.creditOf ? 'Credit note no.' : 'Invoice no.', `<b>${e(i.number)}</b>`],
    ...(i.creditOf ? [['Corrects invoice:', `<b>${e(crOf(i).number)}</b> ${e(dmy(crOf(i).issued))}`]] : []),
    ['Invoice date', e(dmy(i.issued))],
    ['Reference:', e(i.ref || 'N/A')],
    ['Period:', e(per)],
    ['Reporting to:', e(i.attn || '')]
  ];
  const p = i.projectId && by('projects', i.projectId);
  const tb =
    k === 'claim'
      ? `<table class="cl"><thead><tr><th>Description</th><th class="am">Contract value</th><th class="am">Complete</th><th class="am">Claim to date</th></tr></thead><tbody>${x.rows.map(l => `<tr><td><b>${e(l.desc)}</b>${l.note ? `<small>${e(l.note)}</small>` : ''}</td><td class="am">${eur(l.value)}</td><td class="am">${num(+l.pct || 0)}%</td><td class="am">${eur(l.amt)}</td></tr>`).join('')}<tr class="st"><td>Total</td><td class="am">${eur(x.cv)}</td><td class="am">${x.cv ? num(Math.round((x.toDate / x.cv) * 1000) / 10) + '%' : ''}</td><td class="am">${eur(x.toDate)}</td></tr></tbody></table>`
      : `<table><thead><tr><th>Description</th><th class="am">Price</th><th class="ivc-ct">Qty</th><th class="am">Amount</th></tr></thead><tbody>${x.rows.map(l => `<tr><td><b>${e(l.desc)}</b>${l.note ? `<small>${e(l.note)}</small>` : ''}</td><td class="am">${eur(l.price)}</td><td class="ivc-ct">${num(+l.qty || 0)}${l.unit || (k === 'hours' ? 'h' : '') ? ' ' + e(l.unit || 'h') : ''}</td><td class="am">${eur(l.amt)}</td></tr>`).join('') || '<tr><td colspan="4" class="mu">No lines yet</td></tr>'}</tbody></table>`;
  const row = (l, v, cl = '') => `<tr class="${cl}"><td>${l}</td><td class="am">${v}</td></tr>`;
  const claimSum =
    k === 'claim'
      ? `<table class="ivc-cs"><tbody>${row('Claimed to date', eur(x.toDate))}${row('Less previous', eur(x.prev))}${row('Sub total', eur(x.sub))}${x.ret ? row(`Less retention ${num(+i.retention || 0)}%`, eur(x.ret)) : ''}${row('Requested total', eur(x.net), 'ivc-b')}</tbody></table>`
      : '';
  const vatL = i.rc ? 'Reversed charge VAT - 0.0%' : `VAT ${num(+i.vatRate || 0)}%`;
  const due = i.creditOf
    ? ''
    : termD > 0
      ? `Payment is due within ${termD} days`
      : i.due
        ? `Payment is due by ${dmy(i.due)}`
        : '';
  const foot = [co.phone && 'Mobile ' + co.phone, co.email && 'Email: ' + co.email, co.web || nm].filter(Boolean);
  return `<article class="ivd ivc"><header class="ivc-ch"><img class="ivc-clogo" src="${logoSrc(forFile)}" alt=""><dl class="ivc-cm">${meta.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl></header>
 <section class="ivc-cp"><div><h4>From</h4><p class="ivc-n">${e(nm)}</p>${lines(co.address)}${co.code ? `<p>Company code: ${e(co.code)}</p>` : ''}${co.vat ? `<p>VAT code: ${e(co.vat)}</p>` : ''}${co.iban ? `<p>IBAN: ${e(co.iban)}</p>` : ''}${co.bic ? `<p>BIC: ${e(co.bic)}</p>` : ''}</div><div><h4>To</h4><p class="ivc-n">${e(c.name || '')}</p>${c.code ? `<p>Company code: ${e(c.code)}</p>` : ''}${lines(c.address)}${c.vat ? `<p>VAT code: ${e(c.vat)}</p>` : ''}</div></section>
 ${p ? `<p class="ivc-cpj">${e(p.name)}${p.site ? ' · ' + e(p.site) : ''}${c.contractNo ? ' · Contract ' + e(c.contractNo) : ''}</p>` : ''}
 <div class="tw">${tb}</div>${claimSum}
 <section class="ivc-cb"><p class="ivc-due">${e(due)}</p><table class="ivc-ct2"><tbody>${i.rc ? '' : row('Subtotal', eur(x.net))}${row(`<b>${e(vatL)}</b>`, eur(x.vat))}${row('Total:', eur(x.total), 'ivc-tt')}</tbody></table></section>
 ${invFxNote(i) ? `<p class="nt">${e(invFxNote(i))}</p>` : ''}${i.notes ? `<p class="nt">${e(i.notes).replace(/\n/g, '<br>')}</p>` : ''}
 ${i.creditOf ? `<section class="ivc-cpay"><p><b>${e(crText(i))}</b></p></section>` : `<section class="ivc-cpay"><p>Please pay by bank transfer to ${e(nm)}</p>${co.bank ? `<p>Bank: ${e(co.bank)}</p>` : ''}${co.iban ? `<p>IBAN: ${e(co.iban)}</p>` : ''}${co.bic ? `<p>BIC: ${e(co.bic)}</p>` : ''}<p>Payment reference: ${e(i.number)}</p>${co.payNote ? `<p>${e(co.payNote)}</p>` : ''}</section>`}
 <footer class="ivc-cf">${foot.map(t => `<span>${e(t)}</span>`).join('')}</footer></article>`;
}
const IVD_CSS = `.ivd{--in:#0b1d33;--ib:#2563eb;--ic:#22d3ee;--im:#5b6577;--il:#e3e8f0;background:#fff;color:#0f1726;font:13px/1.55 Inter,system-ui,-apple-system,Segoe UI,sans-serif;padding:44px 46px 30px;max-width:840px;margin:0 auto;border-radius:4px;color-scheme:light;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.ivd *{box-sizing:border-box}.ivd p{margin:4px 0 0}.ivd small{display:block;color:var(--im);font-size:11.5px}
.ivd .ih{display:flex;justify-content:space-between;align-items:flex-start;gap:24px}
.ivd .ifrom{display:flex;gap:12px;align-items:center}.ivd .ilogo{width:52px;height:52px;object-fit:contain}.ivd .ifrom b{display:block;font:800 17px/1.2 Manrope,Inter,sans-serif;color:var(--in);letter-spacing:-.01em}.ivd .ifrom span{color:var(--im);font-size:12px}
.ivd .it{text-align:right}.ivd .it h1{font:800 34px/1 Manrope,Inter,sans-serif;letter-spacing:-.035em;color:var(--in);margin:0}.ivd .it .no{font:700 15px Manrope,Inter,sans-serif;color:var(--ib);margin-top:8px}.ivd .it .sub{color:var(--im);font-size:12px}
.ivd .rule{height:3px;border-radius:3px;background:linear-gradient(90deg,var(--in),var(--ib) 60%,var(--ic));margin:24px 0 26px}
.ivd .parties{display:grid;grid-template-columns:1fr 1fr minmax(200px,.9fr);gap:26px}
.ivd h4{font:600 12px Inter,sans-serif;color:var(--im);margin:0 0 6px}.ivd .parties b{display:block;font:700 14px Manrope,Inter,sans-serif;color:var(--in)}
.ivd dl.meta{display:grid;grid-template-columns:auto 1fr;gap:4px 14px;margin:0}.ivd dl.meta dt{color:var(--im)}.ivd dl.meta dd{margin:0;text-align:right;font-weight:600;overflow-wrap:anywhere}
.ivd .proj{margin:28px 0 4px;padding:10px 14px;background:#f3f6fb;border-radius:8px;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;color:var(--im)}.ivd .proj b{color:var(--in)}
.ivd .tw{overflow-x:auto}.ivd table{width:100%;border-collapse:collapse;margin-top:8px}
.ivd th{font:600 12px Inter,sans-serif;color:var(--im);text-align:left;padding:9px 10px;border-bottom:1.5px solid var(--in);background:none}
.ivd td{padding:10px;border-bottom:1px solid var(--il);vertical-align:top;color:#0f1726;background:none}
.ivd .am{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}.ivd .mu{color:var(--im);text-align:center}
.ivd tr.st td{font-weight:700;border-bottom:0}
.ivd .tot{display:flex;justify-content:flex-end;margin-top:12px}.ivd .tot table{width:min(100%,360px);margin:0}.ivd .tot td{border:0;padding:5px 12px}
.ivd .tot tr.sb td{font-weight:700;border-top:1px solid var(--il)}
.ivd .tot tr.due td{background:var(--in);color:#fff;font:800 17px Manrope,Inter,sans-serif;padding:13px 12px}.ivd .tot tr.due td:first-child{border-radius:8px 0 0 8px}.ivd .tot tr.due td:last-child{border-radius:0 8px 8px 0}
.ivd .nt{margin-top:22px;color:#33405a}.ivd .dsec{margin-top:18px}.ivd .dsec h4{margin:0 0 6px;font-size:11px;color:var(--im);letter-spacing:.02em}.ivd dl.meta.de{display:grid;grid-template-columns:minmax(150px,38%) 1fr;gap:4px 14px;margin:0}.ivd dl.meta.de dt{color:var(--im);text-align:left}.ivd dl.meta.de dd{margin:0;font-weight:600;text-align:left}.ivd .miss{color:#b42318;font-weight:600}.ivd .sigs{display:grid;grid-template-columns:1fr 1fr;gap:40px;margin-top:46px}.ivd .sigs div{border-top:1px solid #9aa4b5;padding-top:6px;color:var(--im);font-size:12px}.pgbr{break-after:page;height:24px}
.ivd .pay{display:grid;grid-template-columns:1.1fr 1fr;gap:22px;margin-top:30px}
.ivd .bank{background:#f3f6fb;border-radius:10px;padding:14px 16px;border-left:3px solid var(--ib)}.ivd .terms{color:#33405a;align-self:center}
.ivd .if{margin-top:30px;padding-top:14px;border-top:1px solid var(--il);color:var(--im);font-size:11.5px;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}
.ivd .hdh{margin:26px 0 0;font:700 13px Manrope,Inter,sans-serif;color:var(--in)}.ivd tr.st td{background:#f3f6fb}
.ivd .vsig{max-width:240px;max-height:90px;margin-top:8px;display:block;background:#fff}.ivd .qsign p{border-bottom:1px solid var(--il);padding:16px 0 4px;color:var(--im);font-size:11.5px;margin:0}.ivd .qsign h4{margin-bottom:0}
@media(max-width:640px){.ivd .cv{display:none}.ivd{padding:22px 16px;font-size:12.5px}.ivd th,.ivd td{padding:8px 6px}.ivd th{font-size:11px}.ivd .parties,.ivd .pay{grid-template-columns:1fr;gap:16px}.ivd .ih{flex-direction:column-reverse;gap:14px}.ivd .it{text-align:left}.ivd .it h1{font-size:28px}}
@media print{.ivd{padding:0;max-width:none;box-shadow:none}.ivd .tw{overflow:visible}}
.ivc{font:12.5px/1.45 Archivo,Arial,Helvetica,sans-serif;color:#000;padding:40px 44px 26px}.ivc p{margin:0}
.ivc .ivc-ch{display:flex;justify-content:space-between;align-items:flex-start;gap:24px}.ivc .ivc-clogo{height:74px;max-width:240px;object-fit:contain}
.ivc .ivc-cm{display:grid;grid-template-columns:auto auto;gap:3px 18px;margin:0;font-size:11.5px}.ivc .ivc-cm dt{text-transform:uppercase;letter-spacing:.02em}.ivc .ivc-cm dd{margin:0;min-width:120px;font-size:12.5px}.ivc .ivc-cm dt:first-child{font-weight:700;font-size:12.5px}
.ivc .ivc-cp{display:grid;grid-template-columns:1fr 1fr;gap:30px;margin:34px 0 8px;font-size:13px}.ivc .ivc-cp h4{font:700 13.5px Archivo,Arial,sans-serif;color:#000;margin:0 0 4px;text-transform:uppercase}.ivc .ivc-cp p{margin:1px 0}
.ivc .ivc-cpj{margin:16px 0 0;color:#444}
.ivc table{margin-top:26px}.ivc th{background:#d8d8d8;color:#000;font:700 12.5px Archivo,Arial,sans-serif;text-transform:uppercase;padding:9px 10px;border:0}
.ivc td{border:0;padding:12px 10px;font-size:12px;color:#595959}.ivc td b{color:#171717}.ivc tbody tr:nth-child(even) td{background:#efefef}.ivc .ivc-ct{text-align:center;color:#000;font-weight:700}
.ivc tr.st td{background:#d8d8d8!important;color:#000;font-weight:700}
.ivc .ivc-cs{width:min(100%,380px);margin:18px 0 0}.ivc .ivc-cs td{padding:5px 10px;background:none!important;color:#000;border-bottom:1px solid #bdbdbd}.ivc .ivc-cs tr.ivc-b td{font-weight:700}
.ivc .ivc-cb{display:flex;justify-content:space-between;align-items:flex-start;gap:20px;margin-top:26px}.ivc .ivc-due{font-weight:700;color:#171717;padding-top:6px}
.ivc .ivc-ct2{width:min(100%,340px);margin:0}.ivc .ivc-ct2 td{padding:5px 10px;background:none!important;color:#323232}.ivc .ivc-ct2 td:first-child{text-align:right}
.ivc .ivc-ct2 tr.ivc-tt td{color:#000;font-weight:700;font-size:13.5px;border-top:1.5px solid #000;padding-top:9px}
.ivc .ivc-cpay{margin-top:26px;font-size:12px}.ivc .ivc-cpay p:first-child{margin-bottom:6px}.ivc .nt{margin-top:18px}
.ivc .ivc-cf{margin-top:34px;padding-top:10px;border-top:1px solid #bdbdbd;display:flex;justify-content:space-around;gap:12px;flex-wrap:wrap;font:700 11px Archivo,Arial,sans-serif;color:#000}
@media(max-width:640px){.ivc{padding:20px 14px}.ivc .ivc-ch{flex-direction:column}.ivc .ivc-cp{grid-template-columns:1fr;gap:16px}.ivc .ivc-cb{flex-direction:column}.ivc .ivc-cm dd{min-width:0}}
@media print{.ivc{padding:0}}`;
document.head.insertAdjacentHTML('beforeend', '<style>' + IVD_CSS + '</style>');
function invFile(i) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Invoice ${e(i.number)}</title><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wght@400;700&family=Inter:wght@400;600;700&family=Manrope:wght@700;800&display=swap"><style>@page{size:A4;margin:14mm}body{margin:0;background:#eef1f5;padding:24px}@media print{body{background:#fff;padding:0}}${IVD_CSS}</style></head><body>${invDoc(i, 1)}</body></html>`;
}
const histTxt = h =>
  `${fd((h.at || '').slice(0, 10))} · ${e(h.by || '')}: ${e(h.what || '')}${h.note ? ` <i>“${e(h.note)}”</i>` : ''}`;
const histBox = L =>
  L && L.length
    ? `<details class="hist noprint"><summary>${L.length > 1 ? `Edited ${L.length - 1}×, last by ${e(L[L.length - 1].by || '')} on ${fd((L[L.length - 1].at || '').slice(0, 10))}` : `${e(L[0].what || 'Created')} by ${e(L[0].by || '')} on ${fd((L[0].at || '').slice(0, 10))}`}</summary><ol>${L.slice()
        .reverse()
        .map(h => `<li>${histTxt(h)}</li>`)
        .join('')}</ol></details>`
    : '';
function viewInvoice(i) {
  if (!i) return;
  const fin = perm('invoices.manage');
  const co = COMP(coOf(i));
  const miss = fin ? [!co.code && 'company code', !co.iban && 'bank account (IBAN)'].filter(Boolean) : [];
  const dl = (i.lines || []).some(l => l.desc === 'Difference to the invoice total');
  const chk =
    fin && i.check
      ? `<div class="ivchk noprint"><span class="ib a">${ic('alert')}</span><div><b>Check this invoice</b><p>The lines add up to ${cMoney(i.check.sum, i.cur)}, the invoice says ${cMoney(i.check.printed, i.cur)}.${dl ? ' A difference line keeps the invoice total.' : ''}</p></div><div class="acts"><button class="sm pri" data-a="invChkKeep" data-id="${e(i.id)}">Mark as checked</button>${dl ? `<button class="sm" data-a="invChkLines" data-id="${e(i.id)}">Use the lines total</button>` : ''}<button class="sm" data-a="invEdit" data-id="${e(i.id)}">${ic('edit')}Change the lines</button></div></div>`
      : fin && invOldRead(i)
        ? `<div class="ivchk noprint"><span class="ib a">${ic('alert')}</span><div><b>Check this invoice</b><p>Only one line was taken from the file when it was added. Read it again to take every line, the period and the reference, and see if the lines match the total.</p></div><div class="acts">${aiSrv() ? `<button class="sm pri" data-a="invReread" data-id="${e(i.id)}">${ic('file')}Read the lines again</button>` : ''}<button class="sm" data-a="invOldOk" data-id="${e(i.id)}">It is right as it is</button><button class="sm" data-a="invEdit" data-id="${e(i.id)}">${ic('edit')}Change the lines</button></div></div>`
        : '';
  modal(
    `${chk}<div class="ivwrap">${invDoc(i)}</div><div class="ivbar noprint">${pill(invSt(i))}${S.role !== 'client' ? histBox(i.history) : ''}<span class="sp"></span>${fin && i.status === 'draft' ? `<button data-a="invDrop" data-id="${e(i.id)}">${ic('trash')}Delete</button>` : ''}${fin ? `<button data-a="invEdit" data-id="${e(i.id)}">${ic('edit')}Edit</button>` : ''}${fin && i.imported && i.fileUrl && aiSrv() ? `<button data-a="invReread" data-id="${e(i.id)}" title="Take every line, the period and the reference from the file again">${ic('file')}Read the lines again</button>` : ''}${i.fileUrl && S.role !== 'client' ? fileBtn(i.fileUrl, i.fileName || 'invoice', i.fileType, 'Original file') : ''}<button data-a="invDl" data-id="${e(i.id)}">${ic('down')}Download</button>${fin ? `<button data-a="invMail" data-id="${e(i.id)}">${ic('mail')}Email</button>` : ''}${fin && !i.creditOf && i.status !== 'draft' ? `<button data-a="invCredit" data-id="${e(i.id)}" title="Make a credit note that corrects this invoice">${ic('receipt')}Credit note</button>` : ''}<button data-a="invPrint">${ic('print')}Print or PDF</button><button class="pri" data-a="close">Close</button></div>${miss.length ? `<p class="note noprint" style="margin:10px 2px 0">${miss.length > 1 ? 'Your company code and bank account (IBAN) are' : 'Your ' + miss[0] + ' is'} not on the invoice yet. <button class="link" data-a="coEdit">Add company details</button></p>` : ''}`,
    'inv'
  );
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  invDl: d => {
    const i = by('invoices', d.id);
    saveText('Invoice_' + String(i.number).replace(/[^\w-]+/g, '_') + '.html', invFile(i), 'text/html');
  },
  invPrint: () => {
    try {
      window.print();
    } catch {
      toast('Printing is blocked here. Download the invoice and print it from your browser.');
    }
  }
});
