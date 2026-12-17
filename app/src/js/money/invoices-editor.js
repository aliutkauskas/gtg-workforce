/*
 * money/invoices-editor.js
 * The invoice editor.
 */
// editor
let IE = null;
let NC = {}; // a new client typed in the invoice editor, saved to the client list with the invoice
const VATO = [
  ['21', '21%'],
  ['9', '9%'],
  ['5', '5%'],
  ['0', '0%'],
  ['rc', '0%, reverse charge']
];
function ieRows() {
  const k = invKind(IE);
  const x = invCalc(IE);
  const inp = (j, f, t, v, ph, ex = '') =>
    `<input name="l.${j}.${f}" ${t === 'n' ? 'type="number" step="any" inputmode="decimal"' : ''} value="${e(v ?? '')}" placeholder="${ph}" aria-label="${ph}"${ex}>`;
  return k === 'claim'
    ? `<div class="ie-row hd claim"><span>Description</span><span>Contract value €</span><span>Complete %</span><span class="am">Claimed to date</span><span></span></div>${IE.lines.map((l, j) => `<div class="ie-row claim">${inp(j, 'desc', 't', l.desc, 'Description', ' class="d"')}${inp(j, 'value', 'n', l.value, 'Contract value €')}${inp(j, 'pct', 'n', l.pct, 'Complete %', ' min="0" max="100"')}<output id="ie-a${j}">${eur(x.rows[j].amt)}</output><button type="button" class="ic" data-a="ieDel" data-j="${j}" aria-label="Remove line">×</button></div>`).join('')}`
    : `<div class="ie-row hd"><span>Description</span><span>Qty</span><span>Unit</span><span>Unit price €</span><span class="am">Amount</span><span></span></div>${IE.lines.map((l, j) => `<div class="ie-row">${inp(j, 'desc', 't', l.desc, 'Description', ' class="d"')}${inp(j, 'qty', 'n', l.qty, 'Qty')}${inp(j, 'unit', 't', l.unit, 'Unit', ' list="ie-units"')}${inp(j, 'price', 'n', l.price, 'Unit price €')}<output id="ie-a${j}">${eur(x.rows[j].amt)}</output><button type="button" class="ic" data-a="ieDel" data-j="${j}" aria-label="Remove line">×</button></div>`).join('')}`;
}
function ieSum() {
  const x = invCalc(IE);
  return invKind(IE) === 'claim'
    ? `<span>Claimed to date <b>${eur(x.toDate)}</b></span><span>This claim <b>${eur(x.sub)}</b></span>${x.ret ? `<span>Retention <b>− ${eur(x.ret)}</b></span>` : ''}<span>${e(vatLbl(IE))} <b>${eur(x.vat)}</b></span><span class="big">Total due <b>${eur(x.total)}</b></span>`
    : `<span>Net <b>${eur(x.net)}</b></span><span>${e(vatLbl(IE))} <b>${eur(x.vat)}</b></span><span class="big">Total due <b>${eur(x.total)}</b></span>`;
}
function ieRender() {
  const i = IE;
  const k = invKind(i);
  const pr = D.projects.filter(p => !i.clientId || p.clientId === i.clientId);
  const isNew = !D.invoices.some(x => x.id === i.id);
  const vsel = i.rc ? 'rc' : String(+i.vatRate || 0);
  const pa = i.projectId && k === 'claim' ? prevClaimed(i.projectId, i.id, i.issued) : null;
  const lab = (l, h) => `<label>${l}${h}</label>`;
  modal(
    `<div class="ie-top"><div><h2>${i.creditOf ? (isNew ? 'New credit note for invoice ' + e((crOf(i) || {}).number) : 'Edit credit note ' + e(i.number)) : isNew ? 'New invoice' : 'Edit invoice ' + e(i.number)}</h2><p class="note">${e(INVK[k][0])} · ${e(INVK[k][1])}</p></div>${!isNew && i.status !== 'draft' ? `<span class="pill a">Already ${e(invSt(i))}: changes are kept in the history</span>` : ''}</div>
 <form id="ief" autocomplete="off"><div class="ie-h">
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
 ${lab('VAT', `<select name="vat">${opt(VATO, vsel)}</select>`)}
 ${k === 'claim' ? lab('Claim no.', `<input name="claimNo" type="number" min="1" value="${e(i.claimNo || 1)}">`) + lab('Retention %', `<input name="retention" type="number" step="any" value="${e(i.retention ?? 5)}">`) + lab(`Less previous claims €`, `<input name="prev" type="number" step="any" value="${e(i.prev ?? 0)}">${pa != null && Math.abs(pa - (+i.prev || 0)) > 0.005 ? `<button type="button" class="link sm2" data-a="iePrev">Use ${eur(pa)} from earlier claims</button>` : ''}`) : ''}
 </div>
 <div class="ie-l">${ieRows()}</div>
 <div class="ie-add"><button type="button" data-a="ieAdd">${ic('plus')}Add line</button>${k === 'claim' && i.projectId ? `<button type="button" data-a="ieProg">${ic('chart')}Fill from progress</button>` : ''}${k !== 'claim' ? `<button type="button" data-a="ieHours">${ic('clock')}Add approved hours</button>` : ''}</div>
 <datalist id="ie-units">${['h', 'day', 'pc', 'm', 'lot', 'week', 'month', 'circuit'].map(u => `<option value="${u}">`).join('')}</datalist>
 <label class="ie-n">Notes on the invoice<textarea name="notes" rows="2" placeholder="Optional, printed under the totals">${e(i.notes || '')}</textarea></label>
 <div class="ie-sum" id="ie-sum">${ieSum()}</div>
 <div class="ie-foot">${isNew ? '' : `<input name="why" placeholder="What changed and why (kept in the history)" aria-label="Reason for the change">`}<span class="sp"></span><button type="button" data-a="close">Cancel</button><button class="pri" type="submit">${isNew ? 'Create draft' : 'Save changes'}</button></div></form>`,
    'ie'
  );
}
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
    if (n === 'why') return;
    IE[n] = ['retention', 'prev', 'claimNo'].includes(n) ? (v === '' ? 0 : +v) : v;
  });
}
document.addEventListener('input', ev => {
  if (!ev.target.closest('#ief')) return;
  ieSync();
  const x = invCalc(IE);
  x.rows.forEach((r, j) => {
    const o = $('#ie-a' + j);
    if (o) o.textContent = eur(r.amt);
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
    IE.rc = rcDef({ vat: NC.vat });
    IE.vatRate = IE.rc ? 0 : 21;
    const v = $('#ief [name=vat]');
    if (v) v.value = IE.rc ? 'rc' : '21';
    const su = $('#ie-sum');
    if (su) su.innerHTML = ieSum();
    return;
  }
  if (n === 'clientId' || n === 'projectId' || n === 'vat') {
    ieSync();
    if (n === 'clientId') {
      const p = by('projects', IE.projectId);
      if (p && p.clientId !== IE.clientId)
        IE.projectId =
          D.projects.find(q => q.clientId === IE.clientId && (invKind(IE) !== 'claim' || ptype(q) === 'subcontracting'))?.id ||
          '';
      const c = IE.clientId === '__new' ? { vat: NC.vat } : by('clients', IE.clientId);
      if (c) {
        IE.rc = rcDef(c);
        IE.vatRate = IE.rc ? 0 : 21;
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
    const a = invCalc(old).total,
      b = invCalc(IE).total;
    IE.history = [
      ...(old.history || [{ at: old.issued + 'T00:00:00Z', by: '', what: 'Created' }]),
      {
        at: now,
        by: by_,
        what: 'Changed ' + ch.join(', ') + (Math.abs(a - b) > 0.004 ? ` (total ${eur(a)} → ${eur(b)})` : ''),
        note: why
      }
    ];
  } else IE.history = [{ at: now, by: by_, what: 'Created as draft' }];
  // A flagged difference is settled once the lines add up to what the invoice says, with no difference line left.
  if (
    IE.check &&
    !IE.lines.some(l => l.desc === 'Difference to the invoice total') &&
    Math.abs(invCalc(IE).net - +IE.check.printed) <= 0.02
  )
    delete IE.check;
  const inv = IE;
  IE = null;
  close();
  put('invoices', inv);
  toast(old ? 'Saved. The change is in the history.' : 'Draft ' + inv.number + ' created');
  setTimeout(() => viewInvoice(by('invoices', inv.id)), 60);
});
function invNewDraft(o) {
  const c = by('clients', o.clientId);
  const k = o.kind;
  const p = o.projectId && by('projects', o.projectId);
  const rc = rcDef(c);
  const i = {
    id: uid('inv'),
    kind: k,
    number: nextInvNo(),
    clientId: o.clientId,
    projectId: o.projectId || '',
    period: o.period,
    issued: today,
    due: addDays(today, +c?.terms || 30),
    periodTxt: '',
    status: 'draft',
    vatRate: rc ? 0 : 21,
    rc,
    lines: [],
    attn: c?.contact || ''
  };
  if (k === 'claim') {
    i.claimNo = claimsOf(o.projectId).length + 1;
    i.retention = +(p && p.retention) || +COMP().retention || 5;
    i.prev = prevClaimed(o.projectId, i.id, today);
    const last = claimsOf(o.projectId).pop();
    const pg = claimFromProgress(o.projectId);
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
  } else if (k === 'hours') i.lines = hoursLines(o.clientId, o.period, o.projectId);
  if (!i.lines.length) i.lines = [k === 'claim' ? { desc: '', value: '', pct: '' } : { desc: '', qty: 1, unit: '', price: '' }];
  return i;
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  // A credit note starts as a copy of the invoice with minus quantities. Change the lines to credit only part of it.
  invCredit: d => {
    const o = by('invoices', d.id);
    if (!o) return;
    const c = invCalc(o);
    const base = String(o.number || '') + '-K';
    let no = base;
    for (let n = 2; D.invoices.some(x => x.number === no); n++) no = base + n;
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
    const L = claimFromProgress(IE.projectId);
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
    const L = hoursLines(IE.clientId, IE.period || thisMonth, IE.projectId);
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
    IE.prev = prevClaimed(IE.projectId, IE.id, IE.issued);
    ieRender();
  }
});
