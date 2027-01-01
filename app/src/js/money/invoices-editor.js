/*
 * money/invoices-editor.js
 * The invoice editor.
 */
// editor
let IE = null;
let IEC = { cur: '', rate: 0 }; // the currency and rate the prices on the screen are in
let NC = {}; // a new client typed in the invoice editor, saved to the client list with the invoice
// The VAT choices of the company that sends the invoice; a rate already on the invoice stays in the list.
const VATO = (co, v) => {
  const L = vatList(co, '0%', '0%, reverse charge');
  return !v || L.some(x => x[0] === v) ? L : [[v, v + '%'], ...L];
};
// Another company sends it: its own next number and its own VAT.
function ieCo(co) {
  const was = coOf(IE);
  if (co === was) return;
  const c = IE.clientId === '__new' ? { vat: NC.vat } : by('clients', IE.clientId);
  if (!RAW.invoices.some(x => x.id === IE.id) && !IE.creditOf && IE.number === nextInvNo(was)) IE.number = nextInvNo(co);
  IE.co = co;
  IE.rc = rcDef(c, co);
  IE.vatRate = IE.rc ? 0 : vatStd(co);
}
function ieRows() {
  const k = invKind(IE);
  const x = invCalcN(IE);
  const eur = v => cMoney(v, IE.cur);
  const cu = isFx(IE.cur) ? IE.cur : '€';
  const inp = (j, f, t, v, ph, ex = '') =>
    `<input name="l.${j}.${f}" ${t === 'n' ? 'type="number" step="any" inputmode="decimal"' : ''} value="${e(v ?? '')}" placeholder="${ph}" aria-label="${ph}"${ex}>`;
  return k === 'claim'
    ? `<div class="ie-row hd claim"><span>Description</span><span>Contract value ${cu}</span><span>Complete %</span><span class="am">Claimed to date</span><span></span></div>${IE.lines.map((l, j) => `<div class="ie-row claim">${inp(j, 'desc', 't', l.desc, 'Description', ' class="d"')}${inp(j, 'value', 'n', l.value, 'Contract value ' + cu)}${inp(j, 'pct', 'n', l.pct, 'Complete %', ' min="0" max="100"')}<output id="ie-a${j}">${eur(x.rows[j].amt)}</output><button type="button" class="ic" data-a="ieDel" data-j="${j}" aria-label="Remove line">×</button></div>`).join('')}`
    : `<div class="ie-row hd"><span>Description</span><span>Qty</span><span>Unit</span><span>Unit price ${cu}</span><span class="am">Amount</span><span></span></div>${IE.lines.map((l, j) => `<div class="ie-row">${inp(j, 'desc', 't', l.desc, 'Description', ' class="d"')}${inp(j, 'qty', 'n', l.qty, 'Qty')}${inp(j, 'unit', 't', l.unit, 'Unit', ' list="ie-units"')}${inp(j, 'price', 'n', l.price, 'Unit price ' + cu)}<output id="ie-a${j}">${eur(x.rows[j].amt)}</output><button type="button" class="ic" data-a="ieDel" data-j="${j}" aria-label="Remove line">×</button></div>`).join('')}`;
}
function ieSum() {
  const x = invCalcN(IE);
  const eur = v => cMoney(v, IE.cur);
  const own = invFx(IE) ? `<span>In euros <b>${cMoney(invCalc(IE).total)}</b></span>` : '';
  return invKind(IE) === 'claim'
    ? `<span>Claimed to date <b>${eur(x.toDate)}</b></span><span>This claim <b>${eur(x.sub)}</b></span>${x.ret ? `<span>Retention <b>− ${eur(x.ret)}</b></span>` : ''}<span>${e(vatLbl(IE))} <b>${eur(x.vat)}</b></span>${own}<span class="big">Total due <b>${eur(x.total)}</b></span>`
    : `<span>Net <b>${eur(x.net)}</b></span><span>${e(vatLbl(IE))} <b>${eur(x.vat)}</b></span>${own}<span class="big">Total due <b>${eur(x.total)}</b></span>`;
}
function ieRender() {
  const i = IE;
  IEC = { cur: isFx(i.cur) ? i.cur : '', rate: +i.rate || 0 };
  const k = invKind(i);
  const pr = D.projects.filter(p => !i.clientId || p.clientId === i.clientId);
  const isNew = !D.invoices.some(x => x.id === i.id);
  const vsel = i.rc ? 'rc' : String(+i.vatRate || 0);
  const pa = i.projectId && k === 'claim' ? prevClaimed(i.projectId, i.id, i.issued, i.cur, i.rate) : null;
  const lab = (l, h) => `<label>${l}${h}</label>`;
  modal(
    `<div class="ie-top"><div><h2>${i.creditOf ? (isNew ? 'New credit note for invoice ' + e((crOf(i) || {}).number) : 'Edit credit note ' + e(i.number)) : isNew ? 'New invoice' : 'Edit invoice ' + e(i.number)}</h2><p class="note">${e(INVK[k][0])} · ${e(INVK[k][1])}</p></div>${!isNew && i.status !== 'draft' ? `<span class="pill a">Already ${e(invSt(i))}: changes are kept in the history</span>` : ''}</div>
 <form id="ief" autocomplete="off"><div class="ie-h">
 ${coMany() ? lab('Invoice from', `<select name="co"${i.creditOf || (!isNew && i.status !== 'draft') ? ' disabled' : ''}>${opt(coOpts(), coOf(i))}</select>`) : ''}
 ${lab(
   'Client',
   `<select name="clientId" required>${opt(
     [...D.clients.map(c => [c.id, c.name]), ['__new', '+ New client: type the details']],
     i.clientId,
     D.clients.length ? undefined : ''
   )}</select>`
 )}
 ${lab(
   'Project (optional)',
   `<select name="projectId">${opt(
     pr.map(p => [p.id, p.name]),
     i.projectId,
     'Not linked to a project'
   )}</select>`
 )}
 ${i.clientId === '__new' ? `<fieldset class="ie-nc full"><legend>New client (saved to your client list)</legend>${lab('Company name', `<input name="nc.name" value="${e(NC.name || '')}" required>`)}${lab('Company code', `<input name="nc.code" value="${e(NC.code || '')}">`)}${lab('VAT code', `<input name="nc.vat" value="${e(NC.vat || '')}" placeholder="Not LT? Reverse charge is picked">`)}${lab('Invoices go to (email)', `<input name="nc.billingEmail" type="email" value="${e(NC.billingEmail || '')}">`)}<label class="full">Address<textarea name="nc.address" rows="2" placeholder="Street, postcode and town, country">${e(NC.address || '')}</textarea></label></fieldset>` : ''}
 ${lab('Invoice no.', `<input name="number" value="${e(i.number)}" required>`)}
 ${lab('Invoice date', `<input name="issued" type="date" min="1900-01-01" max="2199-12-31" value="${e(i.issued)}" required>`)}
 ${lab('Due date', `<input name="due" type="date" min="1900-01-01" max="2199-12-31" value="${e(i.due)}" required>`)}
 ${lab('Month', `${mSel('name="period"', i.period, 'No month')}`)}
 ${lab('Period as printed', `<input name="periodTxt" value="${e(i.periodTxt || '')}" placeholder="Optional, e.g. 01.12–14.12.2026">`)}
 ${lab('Client reference or PO', `<input name="ref" value="${e(i.ref || '')}" placeholder="Optional">`)}
 ${lab('Reporting to', `<input name="attn" value="${e(i.attn || '')}" placeholder="Person who checks it">`)}
 ${lab('Currency', `<select name="cur">${opt(CURO, i.cur || 'EUR')}</select>`)}
 ${isFx(i.cur) ? lab(`Exchange rate: ${e(i.cur)} for 1 euro`, `<input name="rate" type="number" step="any" min="0" inputmode="decimal" value="${e(+i.rate || '')}" required><small id="ie-rn">${ieRateNote()}</small>`) : ''}
 ${lab('VAT', `<select name="vat">${opt(VATO(coOf(i), vsel), vsel)}</select>`)}
 ${k === 'claim' ? lab('Claim no.', `<input name="claimNo" type="number" min="1" value="${e(i.claimNo || 1)}">`) + lab('Retention %', `<input name="retention" type="number" step="any" value="${e(i.retention ?? 5)}">`) + lab(`Less previous claims ${isFx(i.cur) ? e(i.cur) : '€'}`, `<input name="prev" type="number" step="any" value="${e(i.prev ?? 0)}">${pa != null && Math.abs(pa - (+i.prev || 0)) > 0.005 ? `<button type="button" class="link sm2" data-a="iePrev">Use ${cMoney(pa, i.cur)} from earlier claims</button>` : ''}`) : ''}
 </div>
 <div class="ie-l">${ieRows()}</div>
 <div class="ie-add"><button type="button" data-a="ieAdd">${ic('plus')}Add line</button>${k === 'claim' && i.projectId ? `<button type="button" data-a="ieProg">${ic('chart')}Fill from progress</button>` : ''}${k !== 'claim' ? `<button type="button" data-a="ieHours">${ic('clock')}Add approved hours</button>` : ''}</div>
 <datalist id="ie-units">${['h', 'day', 'pc', 'm', 'lot', 'week', 'month', 'circuit'].map(u => `<option value="${u}">`).join('')}</datalist>
 <label class="ie-n">Notes on the invoice<textarea name="notes" rows="2" placeholder="Optional, printed under the totals">${e(i.notes || '')}</textarea></label>
 <div class="ie-sum" id="ie-sum">${ieSum()}</div>
 <div class="ie-foot">${isNew ? '' : `<input name="why" placeholder="What changed and why (kept in the history)" aria-label="Reason for the change">`}<span class="sp"></span><button type="button" data-a="close">Cancel</button><button class="pri" type="submit">${isNew ? 'Create draft' : 'Save changes'}</button></div></form>`,
    'ie'
  );
  if (isFx(i.cur) && !+i.rate && i.rateBy !== 'hand') ieRate();
}
// ---------- the invoice currency ----------
const ieRateNote = () =>
  !+IE.rate
    ? ''
    : IE.rateOn && IE.rateBy !== 'hand'
      ? `Official rate (ECB) of ${fd(IE.rateOn)}`
      : IE.rateBy === 'hand'
        ? 'Typed by you'
        : '';
// Prices already on the invoice follow when its currency changes.
function ieConvert(f) {
  const c = v => (v === '' || v == null ? v : r2(+v * f));
  IE.lines.forEach(l => {
    if (l.price !== undefined) l.price = c(l.price);
    if (l.value !== undefined) l.value = c(l.value);
  });
  if (+IE.prev) IE.prev = c(IE.prev);
}
// The official rate for the invoice date. conv = the rate the prices on the invoice are in now (1 = euros).
async function ieRate(conv) {
  const i = IE,
    cur = i.cur;
  const r = await fxGet(cur, i.issued || today);
  if (IE !== i || i.cur !== cur) return;
  if (!r) {
    toast('The exchange rate could not be fetched. Type it in.');
    return;
  }
  ieSync();
  i.rate = r.rate;
  i.rateOn = r.date;
  i.rateBy = 'ecb';
  if (conv) {
    const had = i.lines.some(l => +l.price || +l.value);
    ieConvert(r.rate / conv);
    ieRender();
    if (had) toast('Prices converted. ' + fxTxt(cur, r.rate, r.date));
    return;
  }
  IEC.rate = r.rate;
  const f = $('#ief [name=rate]'),
    n = $('#ie-rn'),
    s = $('#ie-sum');
  if (f) f.value = r.rate;
  if (n) n.textContent = ieRateNote();
  if (s) s.innerHTML = ieSum();
}
// Lines worked out in euros (hours, contract values), put into the currency of the invoice.
const ieOwn = L =>
  invFx(IE)
    ? L.map(l => ({
        ...l,
        ...(l.price !== undefined ? { price: r2(+l.price * IE.rate) } : {}),
        ...(l.value !== undefined ? { value: r2(+l.value * IE.rate) } : {})
      }))
    : L;
function ieSync() {
  const f = $('#ief');
  if (!f) return;
  f.querySelectorAll('[name]').forEach(el => {
    const n = el.name,
      v = el.value;
    if (n.startsWith('nc.')) {
      NC[n.slice(3)] = v;
      return;
    }
    if (n.startsWith('l.')) {
      const [, j, k] = n.split('.');
      const l = IE.lines[+j];
      if (!l) return;
      l[k] = ['value', 'pct', 'qty', 'price'].includes(k) ? (v === '' ? '' : +v) : v;
      return;
    }
    if (n === 'vat') {
      IE.rc = v === 'rc';
      IE.vatRate = v === 'rc' ? 0 : +v;
      return;
    }
    if (n === 'why' || n === 'co') return;
    IE[n] = ['retention', 'prev', 'claimNo', 'rate'].includes(n) ? (v === '' ? 0 : +v) : v;
  });
}
document.addEventListener('input', ev => {
  if (!ev.target.closest('#ief')) return;
  ieSync();
  if (ev.target.name === 'rate') {
    IE.rateBy = 'hand';
    IE.rateOn = '';
    IEC.rate = +IE.rate || 0;
    const n = $('#ie-rn');
    if (n) n.textContent = ieRateNote();
  }
  const x = invCalcN(IE);
  x.rows.forEach((r, j) => {
    const o = $('#ie-a' + j);
    if (o) o.textContent = cMoney(r.amt, IE.cur);
  });
  const s = $('#ie-sum');
  if (s) s.innerHTML = ieSum();
});
document.addEventListener('change', ev => {
  if (!ev.target.closest('#ief')) return;
  const n = ev.target.name;
  if (n === 'nc.vat' && IE.clientId === '__new') {
    // set the VAT choice in place (no redraw, so the cursor stays where it is)
    ieSync();
    IE.rc = rcDef({ vat: NC.vat }, coOf(IE));
    IE.vatRate = IE.rc ? 0 : vatStd(coOf(IE));
    const v = $('#ief [name=vat]');
    if (v) v.value = IE.rc ? 'rc' : String(IE.vatRate);
    const su = $('#ie-sum');
    if (su) su.innerHTML = ieSum();
    return;
  }
  if (n === 'cur') {
    const was = IEC.cur ? IEC.rate : 1;
    ieSync();
    IE.rate = 0;
    IE.rateOn = '';
    IE.rateBy = '';
    if (isFx(IE.cur)) {
      IE.rateBy = 'hand'; // the redraw must not ask for the rate a second time
      ieRender();
      IE.rateBy = '';
      ieRate(was || 1);
    } else {
      if (was) ieConvert(1 / was);
      ieRender();
    }
    return;
  }
  if (n === 'issued' && isFx(IE.cur) && IE.rateBy !== 'hand') {
    ieRate();
    return;
  }
  if (n === 'co') {
    ieSync();
    ieCo(ev.target.value);
    const p = by('projects', IE.projectId);
    if (p && coOf(p) !== coOf(IE)) IE.projectId = '';
    ieRender();
    return;
  }
  if (n === 'clientId' || n === 'projectId' || n === 'vat') {
    ieSync();
    if (n !== 'vat' && IE.status === 'draft' && !IE.creditOf && by('projects', IE.projectId)) ieCo(coOfP(IE.projectId));
    if (n === 'clientId') {
      const p = by('projects', IE.projectId);
      if (p && p.clientId !== IE.clientId)
        IE.projectId =
          D.projects.find(q => q.clientId === IE.clientId && (invKind(IE) !== 'claim' || ptype(q) === 'subcontracting'))?.id ||
          '';
      const c = IE.clientId === '__new' ? { vat: NC.vat } : by('clients', IE.clientId);
      if (c) {
        IE.rc = rcDef(c, coOf(IE));
        IE.vatRate = IE.rc ? 0 : vatStd(coOf(IE));
      }
    }
    ieRender();
  }
});
const IEF = [
  'number',
  'clientId',
  'projectId',
  'issued',
  'due',
  'period',
  'periodTxt',
  'cur',
  'rate',
  'ref',
  'attn',
  'vatRate',
  'rc',
  'claimNo',
  'retention',
  'prev',
  'notes',
  'lines'
];
const IEL = {
  number: 'number',
  clientId: 'client',
  projectId: 'project',
  issued: 'invoice date',
  due: 'due date',
  period: 'period',
  periodTxt: 'period',
  cur: 'currency',
  rate: 'exchange rate',
  ref: 'reference',
  attn: 'attention',
  vatRate: 'VAT',
  rc: 'VAT',
  claimNo: 'claim no.',
  retention: 'retention',
  prev: 'previous claims',
  notes: 'notes',
  lines: 'lines'
};
document.addEventListener('submit', async ev => {
  if (ev.target.id !== 'ief') return;
  ev.preventDefault();
  ieSync();
  if (isFx(IE.cur) && !(+IE.rate > 0)) {
    toast('Type the exchange rate', 'bad');
    return;
  }
  if (!isFx(IE.cur)) {
    if (IE.cur && IE.fxCur && (by('invoices', IE.id) || {}).cur) ['fxCur', 'fxAmt'].forEach(k => delete IE[k]);
    ['cur', 'rate', 'rateOn', 'rateBy'].forEach(k => delete IE[k]);
  }
  if (IE.clientId === '__new') {
    const nc = Object.fromEntries(
      Object.entries(NC)
        .map(([a, b]) => [a, String(b || '').trim()])
        .filter(([, b]) => b)
    );
    if (!nc.name) {
      toast('Type the client’s company name', 'bad');
      return;
    }
    const same = D.clients.find(
      c =>
        String(c.name || '')
          .trim()
          .toLowerCase() === nc.name.toLowerCase()
    );
    if (same) IE.clientId = same.id;
    else {
      const cl = { id: uid('c'), ...nc, terms: IE.issued && IE.due ? Math.max(0, days(IE.issued, IE.due)) : 30 };
      if (!(await put('clients', cl))) return;
      IE.clientId = cl.id;
      toast(nc.name + ' added to your clients');
    }
    NC = {};
  }
  const why = (ev.target.why && ev.target.why.value.trim()) || '';
  IE.lines = IE.lines.filter(l => String(l.desc || '').trim() || +l.qty || +l.price || +l.value);
  const old = D.invoices.find(x => x.id === IE.id);
  const now = new Date().toISOString();
  const by_ = whoName();
  if (old) {
    const ch = [...new Set(IEF.filter(k => JSON.stringify(old[k] ?? '') !== JSON.stringify(IE[k] ?? '')).map(k => IEL[k]))];
    if (!ch.length) {
      close();
      toast('Nothing changed');
      return;
    }
    const a = invCalcN(old).total,
      b = invCalcN(IE).total;
    IE.history = [
      ...(old.history || [{ at: old.issued + 'T00:00:00Z', by: '', what: 'Created' }]),
      {
        at: now,
        by: by_,
        what:
          'Changed ' +
          ch.join(', ') +
          (Math.abs(a - b) > 0.004 || (old.cur || '') !== (IE.cur || '')
            ? ` (total ${cMoney(a, old.cur)} → ${cMoney(b, IE.cur)})`
            : ''),
        note: why
      }
    ];
  } else IE.history = [{ at: now, by: by_, what: 'Created as draft' }];
  // A flagged difference is settled once the lines add up to what the invoice says, with no difference line left.
  if (
    IE.check &&
    !IE.lines.some(l => l.desc === 'Difference to the invoice total') &&
    Math.abs(invCalcN(IE).net - +IE.check.printed) <= 0.02
  )
    delete IE.check;
  Object.assign(IE, invFxTags(IE));
  const inv = IE;
  IE = null;
  close();
  put('invoices', inv);
  // Made from a payment certificate: it leaves the list of files to sort.
  const cb = !old && inv.certNo !== undefined && by('bills', inv.billId);
  if (cb && cb.status !== 'done') put('bills', { ...cb, status: 'done', invoiceId: inv.id, doneBy: whoName(), doneAt: today });
  toast(old ? 'Saved. The change is in the history.' : 'Draft ' + inv.number + ' created');
  setTimeout(() => viewInvoice(by('invoices', inv.id)), 60);
});
function invNewDraft(o) {
  const c = by('clients', o.clientId);
  const k = o.kind;
  const p = o.projectId && by('projects', o.projectId);
  const co = p ? coOf(p) : coDef();
  const rc = rcDef(c, co);
  const i = {
    id: uid('inv'),
    co,
    kind: k,
    number: nextInvNo(co),
    clientId: o.clientId,
    projectId: o.projectId || '',
    period: o.period,
    issued: today,
    due: addDays(today, +c?.terms || 30),
    periodTxt: '',
    status: 'draft',
    vatRate: rc ? 0 : vatStd(co),
    rc,
    lines: [],
    attn: c?.contact || ''
  };
  if (k === 'claim') {
    i.claimNo = claimsOf(o.projectId).length + 1;
    i.retention = +(p && p.retention) || +COMP(co).retention || 5;
    const last = claimsOf(o.projectId).pop();
    const pg = claimFromProgress(o.projectId);
    if (last && invFx(last)) i.cur = last.cur;
    i.prev = prevClaimed(o.projectId, i.id, today, i.cur);
    i.lines = last
      ? last.lines.map(l => {
          const g = pg.find(x => x.desc === l.desc);
          return { ...l, pct: g ? Math.max(+l.pct || 0, g.pct) : l.pct };
        })
      : pg;
    if (last) {
      i.retention = last.retention ?? i.retention;
      i.ref = last.ref || '';
      i.attn = last.attn || i.attn;
      i.rc = !!last.rc;
      i.vatRate = last.vatRate;
    }
  } else if (k === 'hours') i.lines = hoursLines(o.clientId, o.period, o.projectId, co);
  if (!i.lines.length) i.lines = [k === 'claim' ? { desc: '', value: '', pct: '' } : { desc: '', qty: 1, unit: '', price: '' }];
  return i;
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  // A credit note starts as a copy of the invoice with minus quantities. Change the lines to credit only part of it.
  invCredit: d => {
    const o = by('invoices', d.id);
    if (!o) return;
    const c = invCalcN(o);
    const base = String(o.number || '') + '-K';
    let no = base;
    for (let n = 2; RAW.invoices.some(x => x.number === no); n++) no = base + n;
    const lines =
      invKind(o) === 'claim'
        ? [{ desc: 'Credit for invoice ' + o.number, qty: -1, unit: '', price: c.net }]
        : c.rows.map(l => ({
            desc: l.desc,
            qty: -(+l.qty || 0),
            unit: l.unit || (invKind(o) === 'hours' ? 'h' : ''),
            price: +l.price || 0
          }));
    IE = {
      id: uid('inv'),
      co: coOf(o),
      kind: 'items',
      creditOf: o.id,
      number: no,
      clientId: o.clientId,
      projectId: o.projectId || '',
      period: o.period || '',
      periodTxt: o.periodTxt || '',
      issued: today,
      due: today,
      status: 'draft',
      vatRate: o.vatRate,
      rc: !!o.rc,
      ref: o.ref || '',
      attn: o.attn || '',
      ...(invFx(o) ? { cur: o.cur, rate: o.rate, rateOn: o.rateOn || '', rateBy: 'hand' } : {}), // the rate of the invoice it corrects
      lines
    };
    close();
    ieRender();
  },
  invEdit: d => {
    const i = by('invoices', d.id);
    if (!i) return;
    IE = JSON.parse(JSON.stringify(i));
    if (!IE.kind) IE.kind = 'hours';
    IE.lines = IE.lines || [];
    ieRender();
  },
  ieAdd: () => {
    ieSync();
    IE.lines.push(invKind(IE) === 'claim' ? { desc: '', value: '', pct: '' } : { desc: '', qty: 1, unit: '', price: '' });
    ieRender();
    const r = document.querySelectorAll('#ief .ie-row:not(.hd) input.d');
    r.length && r[r.length - 1].focus();
  },
  ieDel: d => {
    ieSync();
    IE.lines.splice(+d.j, 1);
    ieRender();
  },
  ieProg: () => {
    ieSync();
    const L = ieOwn(claimFromProgress(IE.projectId));
    if (!L.length) {
      toast('No progress on this project yet');
      return;
    }
    const keep = new Map(IE.lines.filter(l => l.desc).map(l => [l.desc, l]));
    IE.lines = [
      ...L.map(l => (keep.has(l.desc) ? { ...keep.get(l.desc), pct: l.pct, value: +keep.get(l.desc).value || l.value } : l)),
      ...IE.lines.filter(l => l.desc && !L.some(x => x.desc === l.desc))
    ];
    ieRender();
    toast('Percentages updated from the live progress');
  },
  ieHours: () => {
    ieSync();
    const L = ieOwn(hoursLines(IE.clientId, IE.period || thisMonth, IE.projectId, coOf(IE)));
    if (!L.length) {
      toast('No approved hours for ' + fm(IE.period || thisMonth));
      return;
    }
    IE.lines = [...IE.lines.filter(l => String(l.desc || '').trim()), ...L];
    ieRender();
    toast(L.length + ' lines added from approved hours');
  },
  iePrev: () => {
    ieSync();
    IE.prev = prevClaimed(IE.projectId, IE.id, IE.issued, IE.cur, IE.rate);
    ieRender();
  }
});
