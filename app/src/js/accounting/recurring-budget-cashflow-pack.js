/*
 * accounting/recurring-budget-cashflow-pack.js
 * Four more parts of the books (Alan, 18 Dec 2026):
 * - Repeating invoices and bills (for example the monthly rent): kept in settings "ye-recur"; when one is due, a draft
 *   invoice or an unpaid bill is made with one press, and marked with recurId and recurPer so it is never made twice.
 * - Cash flow statement (pinigų srautų ataskaita), direct method: every bank and cash movement sorted by what is on the
 *   other side of the entry into day-to-day business, investing and financing.
 * - Company budget against actual, by month: plans per group of accounts in settings "ye-budget-<year>".
 * - Year-end pack: one ZIP with the statements, journal, trial balance, cash flow, debts, holiday reserve, owner
 *   payouts, budget and the i.SAF files, for the accountant.
 */
// ---------- repeating invoices and bills ----------
const recSet = () => by('settings', setKey('ye-recur')) || { id: setKey('ye-recur'), items: [] };
const recItems = () => recSet().items || [];
const mAdd = (m, n) => {
  let [y, mo] = m.split('-').map(Number);
  mo += n;
  y += Math.floor((mo - 1) / 12);
  mo = ((((mo - 1) % 12) + 12) % 12) + 1;
  return y + '-' + String(mo).padStart(2, '0');
};
const recMade = (r, m) => (r.kind === 'bill' ? D.costs : D.invoices).find(x => x.recurId === r.id && x.recurPer === m);
// Months up to this one that should have a document and do not yet.
function recDue(r) {
  if (r.off || !r.from) return [];
  const L = [];
  for (let m = r.from, i = 0; m <= thisMonth && i < 60; m = mAdd(m, +r.every || 1), i++) {
    if (r.to && m > r.to) break;
    if (!recMade(r, m)) L.push(m);
  }
  return L;
}
const recAllDue = () => recItems().flatMap(r => recDue(r).map(m => [r, m]));
const recDay = (r, m) => m + '-' + String(Math.min(+r.day || 1, dim(m))).padStart(2, '0');
const recNet = r => r2(sum(r.lines || [], l => (+l.qty || 0) * (+l.price || 0)));
async function recMake(r, m) {
  const d = recDay(r, m);
  if (closeDoc(m).closedAt) return false;
  if (r.kind === 'bill') {
    await put('costs', {
      id: uid('c'),
      supplier: r.supplier || r.name,
      supplierCode: r.supplierCode || '',
      supplierVat: r.supplierVat || '',
      category: r.category || 'Other',
      ref: `${r.name} · ${fm(m)}`,
      date: d,
      due: addDays(d, +r.terms || 14),
      amount: r2(+r.amount || 0),
      vatRate: r.vatRate ?? String(vatStd(coDef())),
      status: 'unpaid',
      projectId: r.projectId || '',
      recurId: r.id,
      recurPer: m
    });
    return true;
  }
  const c = by('clients', r.clientId);
  if (!c) return false;
  const rco = r.projectId ? coOfP(r.projectId) : coDef();
  const rc = rcDef(c, rco);
  await put('invoices', {
    id: uid('inv'),
    kind: 'items',
    number: nextInvNo(rco),
    clientId: r.clientId,
    projectId: r.projectId || '',
    period: m,
    issued: d,
    due: addDays(d, +c.terms || 30),
    periodTxt: fm(m),
    status: 'draft',
    vatRate: rc ? 0 : r.vatRate != null && r.vatRate !== '' ? +r.vatRate : vatStd(rco),
    rc,
    lines: (r.lines || []).map(l => ({ desc: l.desc, qty: +l.qty || 1, unit: l.unit || '', price: +l.price || 0 })),
    attn: c.contact || '',
    recurId: r.id,
    recurPer: m
  });
  return true;
}
async function recMakeAll() {
  const L = recAllDue();
  let n = 0;
  for (const [r, m] of L) if (await recMake(r, m)) n++;
  toast(
    n
      ? `Made ${pl(n, 'document', 'documents')}. Invoices are drafts: check them and send.`
      : 'Nothing made: the month is closed or the client is missing'
  );
  render();
}
function recForm(r, kind) {
  const x = r || {
    kind: kind || 'inv',
    from: thisMonth,
    day: 1,
    every: 1,
    vatRate: String(vatStd(coDef())),
    lines: [{ qty: 1 }]
  };
  const k = x.kind;
  const v = { ...x, off: x.off ? '1' : '', every: String(x.every || 1) };
  (x.lines || []).forEach((l, i) => {
    v['d' + i] = l.desc;
    v['q' + i] = l.qty;
    v['p' + i] = l.price;
  });
  const lines =
    k === 'bill'
      ? [
          { k: 'supplier', l: 'Supplier', req: 1 },
          { k: 'category', t: 'select', l: 'Category', o: BCATS.map(c => [c, c]) },
          { k: 'amount', t: 'number', l: 'Amount € excl. VAT', req: 1 },
          { k: 'vatRate', t: 'select', l: 'VAT', o: VATR() },
          { k: 'terms', t: 'number', l: 'Days to pay', d: 14 },
          { k: 'supplierCode', l: 'Supplier company code' }
        ]
      : [
          { k: 'clientId', t: 'select', l: 'Client', o: D.clients.map(c => [c.id, c.name]), req: 1 },
          { k: 'vatRate', t: 'select', l: 'VAT (reverse charge is set by the client)', o: VATR() },
          ...[0, 1, 2].flatMap(i => [
            { t: 'h', l: 'Line ' + (i + 1) },
            { k: 'd' + i, l: 'Description', full: 1, req: !i },
            { k: 'q' + i, t: 'number', l: 'Qty' },
            { k: 'p' + i, t: 'number', l: 'Unit price €' }
          ])
        ];
  form(
    r ? 'Edit repeating ' + (k === 'bill' ? 'bill' : 'invoice') : 'Repeating ' + (k === 'bill' ? 'bill' : 'invoice'),
    [
      { k: 'name', l: 'Name', req: 1, hint: k === 'bill' ? 'For example: Office rent' : 'For example: Monthly service fee' },
      {
        k: 'every',
        t: 'select',
        l: 'How often',
        o: [
          ['1', 'Every month'],
          ['3', 'Every 3 months'],
          ['12', 'Every year']
        ]
      },
      { k: 'day', t: 'number', l: 'Day of the month', req: 1 },
      { k: 'from', t: 'month', l: 'First month', req: 1 },
      { k: 'to', t: 'month', l: 'Last month (empty: no end)' },
      { k: 'projectId', t: 'select', l: 'Project', o: pOpts(), blank: 'No project', full: 1 },
      ...lines,
      {
        k: 'off',
        t: 'select',
        l: 'Status',
        o: [
          ['', 'On'],
          ['1', 'Paused']
        ]
      }
    ],
    v,
    async o => {
      const day = Math.round(+o.day || 0);
      if (day < 1 || day > 31) {
        toast('Day of the month: 1 to 31');
        return false;
      }
      if (o.to && o.to < o.from) {
        toast('The last month is before the first');
        return false;
      }
      const it = {
        id: r ? r.id : uid('rc'),
        kind: k,
        name: o.name,
        every: +o.every || 1,
        day,
        from: o.from,
        to: o.to || '',
        projectId: o.projectId || '',
        off: !!o.off,
        vatRate: o.vatRate
      };
      if (k === 'bill')
        Object.assign(it, {
          supplier: o.supplier,
          category: o.category,
          amount: r2(+o.amount || 0),
          terms: +o.terms || 14,
          supplierCode: o.supplierCode || ''
        });
      else {
        it.clientId = o.clientId;
        it.lines = [0, 1, 2]
          .map(i => ({
            desc: String(o['d' + i] || '').trim(),
            qty: +o['q' + i] || 1,
            price: +o['p' + i] || 0
          }))
          .filter(l => l.desc);
        if (!it.lines.length) {
          toast('Add at least one line');
          return false;
        }
      }
      const cur = recSet();
      const items = (cur.items || []).filter(z => z.id !== it.id).concat(it);
      await put('settings', { ...cur, id: setKey('ye-recur'), items });
      toast('Saved');
    },
    r ? `<button type="button" class="no" data-a="recDel" data-id="${e(r.id)}" style="margin-right:auto">Delete</button>` : '',
    k === 'inv'
  );
}
function glRec() {
  const L = recItems();
  const due = recAllDue();
  const ed = perm('payslips.manage');
  const nextOf = r => {
    if (r.off) return 'Paused';
    let m = r.from;
    for (let i = 0; i < 400 && (m <= thisMonth || recMade(r, m)); i++) m = mAdd(m, +r.every || 1);
    return r.to && m > r.to ? 'Ended' : fd(recDay(r, m));
  };
  const rows = L.map(r => {
    const amt = r.kind === 'bill' ? +r.amount || 0 : recNet(r);
    const dn = recDue(r).length;
    return `<tr><td><b>${e(r.name)}</b><small>${r.kind === 'bill' ? 'Supplier bill' : 'Client invoice'} · ${e(r.kind === 'bill' ? r.supplier || '' : cname(r.clientId))}</small></td><td>${{ 1: 'Every month', 3: 'Every 3 months', 12: 'Every year' }[+r.every || 1]}<small>on day ${+r.day || 1}</small></td><td class="num">${eur(amt)}<small>excl. VAT</small></td><td>${dn ? `<span class="pill a">${pl(dn, 'due now', 'due now')}</span>` : e(nextOf(r))}</td><td>${ed ? `<div class="acts"><button class="sm" data-a="recEdit" data-id="${e(r.id)}">Edit</button></div>` : ''}</td></tr>`;
  });
  return (
    (due.length && ed
      ? `<div class="banner sec">${pl(due.length, 'repeating document is', 'repeating documents are')} due: ${due
          .slice(0, 6)
          .map(([r, m]) => e(r.name) + ' ' + fm(m))
          .join(', ')}${due.length > 6 ? '…' : ''}. <button class="sm pri" data-a="recMakeAll">Make them now</button></div>`
      : '') +
    (ed
      ? `<div class="acts sec"><button class="pri" data-a="recNew" data-k="inv">${ic('plus')}Repeating invoice</button><button class="pri" data-a="recNew" data-k="bill">${ic('plus')}Repeating bill</button></div>`
      : '') +
    tbl(
      ['Name', 'How often', '#Amount', 'Next', ''],
      rows,
      'stack',
      'Nothing repeats yet. Add the monthly rent, leases or a fixed monthly fee.'
    ) +
    `<p class="note sec">Periodinės sąskaitos. When one is due, press “Make them now”: invoices are made as drafts for you to check and send, bills as unpaid bills. Each month is made only once.</p>`
  );
}

// ---------- cash flow statement (direct method) ----------
const CASHA = ['2710', '2720'];
// [group, label, test on the other account]
const CFL = [
  ['op', 'Received from clients', a => ['2410', '2412'].includes(a) || a[0] === '5'],
  [
    'op',
    'Paid to suppliers',
    a => ['4430', '2441'].includes(a) || (a[0] === '6' && !['6001', '6002', '6003', '6004', '6011'].includes(a))
  ],
  ['op', 'Paid to subcontractors and the self-employed', a => ['4431', '6004'].includes(a)],
  ['op', 'Wages paid', a => ['4481', ADV_ACC, '6001', '6002', '6003'].includes(a)],
  ['op', 'Expense reports paid back to workers', a => a === '4486'],
  ['op', 'Taxes paid (income tax, Sodra, VAT)', a => ['4482', '4483', '4485', '4492'].includes(a)],
  ['op', 'Payouts to MB members', a => a === '6011'],
  ['inv', 'Fixed assets bought or sold', a => a[0] === '1'],
  ['fin', 'Loans', a => a === '4210'],
  ['fin', "Owner's money in and out", a => ['4495', '3010'].includes(a)],
  ['fin', 'Profit shares (dividends) paid', a => ['3420', '3410', '4460'].includes(a)],
  ['op', 'Other', () => true]
];
const CFG = { op: 'Day-to-day business', inv: 'Investing', fin: 'Financing' };
const CFN = { op: 'Net cash from day-to-day business', inv: 'Net cash from investing', fin: 'Net cash from financing' };
function cfCalc(E, from, to) {
  const T = CFL.map(() => ({ in: 0, out: 0 }));
  E.forEach(x => {
    if (x.date < from || x.date > to) return;
    const c = sum(
      x.lines.filter(l => CASHA.includes(l[0])),
      l => l[1] - l[2]
    );
    if (!c) return;
    // Cash out is shared over the debits on the other side, cash in over the credits, so a profit share paid with tax
    // held back shows as one payout (not a payout and a tax coming in).
    const O = x.lines.filter(l => !CASHA.includes(l[0]) && (c > 0 ? l[2] : l[1]));
    const tot = sum(O, l => (c > 0 ? l[2] : l[1]));
    let left = Math.abs(c);
    O.forEach((l, k) => {
      const part = k === O.length - 1 ? left : Math.round((Math.abs(c) * (c > 0 ? l[2] : l[1])) / tot);
      left -= part;
      const i = CFL.findIndex(z => z[2](l[0]));
      if (c > 0) T[i].in += part;
      else T[i].out += part;
    });
  });
  const B = glBal(E, '', prevDay(from)),
    C = glBal(E, '', to);
  const cash = Z => sum(CASHA, a => (Z[a] ? Z[a].dr - Z[a].cr : 0));
  return { T, open: cash(B), close: cash(C) };
}
function glCf() {
  const [from, to, lbl] = glRange();
  const E = glBuild();
  const { T, open, close } = cfCalc(E, from, to);
  const sec = g => {
    const ix = CFL.map((z, i) => i).filter(i => CFL[i][0] === g && (T[i].in || T[i].out));
    const net = sum(ix, i => T[i].in - T[i].out);
    return (
      `<tr class="grp"><td colspan="4"><b>${CFG[g]}</b></td></tr>` +
      ix
        .map(
          i =>
            `<tr><td>${e(CFL[i][1])}</td><td class="num">${T[i].in ? gEur(T[i].in) : ''}</td><td class="num">${T[i].out ? gEur(-T[i].out) : ''}</td><td class="num">${gEur(T[i].in - T[i].out)}</td></tr>`
        )
        .join('') +
      `<tr class="tot"><td><b>${CFN[g]}</b></td><td></td><td></td><td class="num"><b class="${net < 0 ? 'neg' : ''}">${gEur(net)}</b></td></tr>`
    );
  };
  const net = sum(T, t => t.in - t.out);
  return (
    `<div class="card sec"><div class="tbl"><table class="fs"><thead><tr><th>${e(lbl)}</th><th class="num">In</th><th class="num">Out</th><th class="num">Net</th></tr></thead><tbody>
 <tr><td><b>Bank and cash at the start</b></td><td></td><td></td><td class="num"><b>${gEur(open)}</b></td></tr>${sec('op')}${sec('inv')}${sec('fin')}
 <tr class="tot"><td><b>Change in bank and cash</b></td><td></td><td></td><td class="num"><b class="${net < 0 ? 'neg' : ''}">${gEur(net)}</b></td></tr>
 <tr class="tot"><td><b>Bank and cash at the end</b> ${open + net === close ? '<span class="pill g">Agrees with the books</span>' : '<span class="pill r">Differs from the books</span>'}</td><td></td><td></td><td class="num"><b>${gEur(close)}</b></td></tr></tbody></table></div></div>` +
    `<div class="acts sec"><button data-a="cfCsv">${ic('down')}Cash flow (CSV)</button></div>` +
    `<p class="note sec">Pinigų srautų ataskaita (direct method): every bank and cash movement, sorted by what it was for. Day-to-day business should bring cash in over the year; investing is equipment and vehicles; financing is loans, owner money and profit shares.</p>`
  );
}
function cfRows(E, from, to, lbl) {
  const { T, open, close } = cfCalc(E, from, to);
  const rows = [
    ['Cash flow ' + lbl, 'Group', 'In', 'Out', 'Net'],
    ['Bank and cash at the start', '', '', '', n2(open / 100)]
  ];
  CFL.forEach((z, i) => {
    if (T[i].in || T[i].out) rows.push([z[1], CFG[z[0]], n2(T[i].in / 100), n2(T[i].out / 100), n2((T[i].in - T[i].out) / 100)]);
  });
  rows.push(['Bank and cash at the end', '', '', '', n2(close / 100)]);
  return rows;
}

// ---------- company budget against actual ----------
const BGR = [
  ['inc', 'Income', a => a[0] === '5', 1],
  ['wage', 'Wages and Sodra', a => ['6001', '6002', '6003', '6009'].includes(a)],
  ['sub', 'Subcontractors and self-employed', a => a === '6004'],
  ['mat', 'Materials', a => a === '6005'],
  ['house', 'Housing', a => a === '6006'],
  ['trav', 'Flights and travel', a => a === '6007'],
  ['car', 'Cars, leases and fuel', a => a === '6008'],
  ['off', 'Office, insurance and bank fees', a => ['6110', '6120', '6130'].includes(a)],
  ['oth', 'Other costs', a => a[0] === '6']
];
const budSet = y => by('settings', setKey('ye-budget-' + y)) || { id: setKey('ye-budget-' + y), rows: {} };
const bgOf = a => BGR.find(g => g[2](a));
// Actual by group and month (euros) for the year.
function budActual(E, y) {
  const R = {};
  BGR.forEach(g => (R[g[0]] = Array(12).fill(0)));
  E.forEach(x => {
    if (!x.date.startsWith(y)) return;
    const mi = +x.date.slice(5, 7) - 1;
    x.lines.forEach(([a, dr, cr]) => {
      const g = '56'.includes(a[0]) && bgOf(a);
      if (g) R[g[0]][mi] += ((g[3] ? cr - dr : dr - cr) || 0) / 100;
    });
  });
  return R;
}
function glBud() {
  const y = F.gly || today.slice(0, 4);
  const m = F.glm || '';
  const E = glBuild();
  const A_ = budActual(E, y);
  const B_ = budSet(y).rows || {};
  const mi = m ? +m.slice(5, 7) - 1 : 11;
  const pick = (arr, only) => (only ? +(arr || [])[mi] || 0 : sum((arr || []).slice(0, mi + 1), v => +v || 0));
  const cols = only =>
    BGR.map(g => {
      const b = pick(B_[g[0]], only),
        a = pick(A_[g[0]], only);
      return { g, b, a, d: g[3] ? a - b : b - a };
    });
  const row = (x, ed) =>
    `<tr><td><b>${e(x.g[1])}</b></td><td class="num">${eur(x.b)}</td><td class="num">${eur(x.a)}</td><td class="num"><b class="${x.d < -0.004 ? 'neg' : ''}">${x.d >= 0 ? '+' : ''}${eur(x.d)}</b></td>${ed ? `<td><div class="acts"><button class="sm" data-a="budEdit" data-g="${x.g[0]}" data-y="${y}">Plan</button></div></td>` : ''}</tr>`;
  const res = L => {
    const b = sum(L, x => (x.g[3] ? x.b : -x.b)),
      a = sum(L, x => (x.g[3] ? x.a : -x.a));
    return `<tr class="tot"><td><b>Profit</b></td><td class="num"><b>${eur(b)}</b></td><td class="num"><b>${eur(a)}</b></td><td class="num"><b class="${a - b < 0 ? 'neg' : ''}">${a - b >= 0 ? '+' : ''}${eur(a - b)}</b></td>${perm('payslips.manage') ? '<td></td>' : ''}</tr>`;
  };
  const ed = perm('payslips.manage');
  const one = L =>
    tbl(['', '#Plan', '#Actual', '#Better (+) or worse (−)', ...(ed ? [''] : [])], [...L.map(x => row(x, ed)), res(L)], 'stack');
  const any = Object.values(B_).some(v => (v || []).some(Number));
  // Month by month: actual profit against planned profit.
  const pm = Array.from({ length: 12 }, (_, i) => {
    const p = sum(BGR, g => (g[3] ? 1 : -1) * (+(B_[g[0]] || [])[i] || 0)),
      a = sum(BGR, g => (g[3] ? 1 : -1) * (A_[g[0]][i] || 0));
    return `<tr><td>${fm(y + '-' + String(i + 1).padStart(2, '0'))}</td><td class="num">${eur(p)}</td><td class="num">${eur(a)}</td><td class="num"><b class="${a - p < -0.004 ? 'neg' : ''}">${a - p >= 0 ? '+' : ''}${eur(a - p)}</b></td></tr>`;
  });
  return (
    (!any && ed
      ? `<div class="banner sec">No plan for ${y} yet. Start from last year's figures and change what will be different. <button class="sm pri" data-a="budCopy" data-y="${y}">Use ${+y - 1} actual as the plan</button></div>`
      : '') +
    `<div class="grid c2"><div class="card"><h2>${m ? e(fm(m)) : 'Whole year ' + y}</h2>${one(cols(!!m))}</div>${m ? `<div class="card"><h2>Year to date, January to ${e(fm(m))}</h2>${one(cols(false))}</div>` : `<div class="card"><h2>Profit by month</h2>${tbl(['Month', '#Plan', '#Actual', '#Difference'], pm, 'stack')}</div>`}</div>` +
    `<div class="acts sec"><button data-a="budCsv" data-y="${y}">${ic('down')}Budget against actual (CSV)</button>${ed && any ? `<button data-a="budCopy" data-y="${y}">Use ${+y - 1} actual as the plan</button>` : ''}</div>` +
    `<p class="note sec">Biudžetas ir faktas. Plan income and costs for each month; the actual comes from the books. Pick a month above to see it and the year to date.</p>`
  );
}
function budForm(g, y) {
  const G = BGR.find(x => x[0] === g);
  if (!G) return;
  const cur = budSet(y);
  const v = { all: '' };
  (cur.rows[g] || []).forEach((x, i) => (v['m' + i] = x || ''));
  form(
    `Plan: ${G[1]} ${y}`,
    [
      { k: 'all', l: 'Same every month € (fills all 12; leave empty to set each month)', full: 1 },
      ...Array.from({ length: 12 }, (_, i) => ({
        k: 'm' + i,
        t: 'number',
        l: fm(y + '-' + String(i + 1).padStart(2, '0')) + ' €'
      }))
    ],
    v,
    async o => {
      const all = String(o.all || '')
        .replace(/\s/g, '')
        .replace(',', '.');
      if (all && !isFinite(+all)) {
        toast('Type a number');
        return false;
      }
      const arr = Array.from({ length: 12 }, (_, i) => r2(all ? +all : +o['m' + i] || 0));
      await put('settings', { ...cur, id: setKey('ye-budget-' + y), rows: { ...(cur.rows || {}), [g]: arr } });
      toast('Plan saved');
    },
    '',
    1
  );
}
async function budCopy(y) {
  const A_ = budActual(glBuild(), String(+y - 1));
  const rows = {};
  BGR.forEach(g => (rows[g[0]] = A_[g[0]].map(v => Math.round(v))));
  const cur = budSet(y);
  await put('settings', { ...cur, id: setKey('ye-budget-' + y), rows });
  toast(`Plan ${y} filled from ${+y - 1}. Change what will be different.`);
}
function budRows(E, y) {
  const A_ = budActual(E, y),
    B_ = budSet(y).rows || {};
  const rows = [['Group', 'Month', 'Plan', 'Actual', 'Difference']];
  BGR.forEach(g =>
    A_[g[0]].forEach((a, i) => {
      const b = +(B_[g[0]] || [])[i] || 0;
      rows.push([g[1], y + '-' + String(i + 1).padStart(2, '0'), n2(b), n2(a), n2(g[3] ? a - b : b - a)]);
    })
  );
  return rows;
}

// ---------- year-end pack: one ZIP for the accountant ----------
// A plain ZIP (stored, not compressed) made in the browser: no outside library.
const CRCT = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
const crc32 = b => {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRCT[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function zipMake(files) {
  const te = new TextEncoder();
  const parts = [],
    cen = [];
  let off = 0;
  const d = new Date();
  const dt = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
    tm = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  files.forEach(([name, text]) => {
    const nb = te.encode(name),
      db = typeof text === 'string' ? te.encode(text) : text,
      crc = crc32(db);
    const h = new DataView(new ArrayBuffer(30));
    [
      [0, 0x04034b50, 4],
      [4, 20, 2],
      [6, 0x0800, 2],
      [8, 0, 2],
      [10, tm, 2],
      [12, dt, 2],
      [14, crc, 4],
      [18, db.length, 4],
      [22, db.length, 4],
      [26, nb.length, 2],
      [28, 0, 2]
    ].forEach(([o, v, s]) => (s === 4 ? h.setUint32(o, v, true) : h.setUint16(o, v, true)));
    const c = new DataView(new ArrayBuffer(46));
    [
      [0, 0x02014b50, 4],
      [4, 20, 2],
      [6, 20, 2],
      [8, 0x0800, 2],
      [10, 0, 2],
      [12, tm, 2],
      [14, dt, 2],
      [16, crc, 4],
      [20, db.length, 4],
      [24, db.length, 4],
      [28, nb.length, 2],
      [30, 0, 2],
      [32, 0, 2],
      [34, 0, 2],
      [36, 0, 2],
      [38, 0, 4],
      [42, off, 4]
    ].forEach(([o, v, s]) => (s === 4 ? c.setUint32(o, v, true) : c.setUint16(o, v, true)));
    parts.push(new Uint8Array(h.buffer), nb, db);
    cen.push(new Uint8Array(c.buffer), nb);
    off += 30 + nb.length + db.length;
  });
  const cl = sum(cen, b => b.length);
  const z = new DataView(new ArrayBuffer(22));
  [
    [0, 0x06054b50, 4],
    [4, 0, 2],
    [6, 0, 2],
    [8, files.length, 2],
    [10, files.length, 2],
    [12, cl, 4],
    [16, off, 4],
    [20, 0, 2]
  ].forEach(([o, v, s]) => (s === 4 ? z.setUint32(o, v, true) : z.setUint16(o, v, true)));
  return new Blob([...parts, ...cen, new Uint8Array(z.buffer)], { type: 'application/zip' });
}
function packFiles(y) {
  const E = glBuild();
  const from = y + '-01-01',
    to = y + '-12-31';
  const B = glBal(E, from, to);
  const tb = [['Account', 'Name', 'Debit', 'Credit', 'Balance']];
  Object.keys(B)
    .sort()
    .forEach(a => tb.push([a, accN(a), n2(B[a].dr / 100), n2(B[a].cr / 100), n2((B[a].dr - B[a].cr) / 100)]));
  const jr = [['Date', 'Entry', 'Reference', 'Description', 'Account', 'Account name', 'Debit', 'Credit']];
  E.filter(x => x.date >= from && x.date <= to).forEach(x =>
    x.lines.forEach(l =>
      jr.push([
        x.date,
        GSRC[x.src] || x.src,
        x.ref,
        x.memo,
        l[0],
        accN(l[0]),
        l[1] ? n2(l[1] / 100) : '',
        l[2] ? n2(l[2] / 100) : ''
      ])
    )
  );
  const debts = kind => {
    const rows = [['Who', 'Company code', 'Document', 'Number', 'Date', 'Due', 'Total', 'Paid', 'Open']];
    dbGroups(kind, to).forEach(g =>
      g.docs.forEach(x =>
        rows.push([g.name, g.info.code || '', x.type, x.no, x.date, x.due, n2(x.total), n2(x.paid), n2(x.open)])
      )
    );
    return rows;
  };
  const own = [['Date', 'What', 'To or from', 'Amount', 'Income tax held back', 'Paid out', 'Note']];
  ownJ()
    .filter(j => j.date.startsWith(y))
    .reverse()
    .forEach(j =>
      own.push([
        j.date,
        OWNT[j.t] ? OWNT[j.t][0] : j.t,
        j.who || '',
        n2(j.amount),
        n2(j.gpm || 0),
        n2(j.t === 'div' ? j.amount - (j.gpm || 0) : j.amount),
        j.what || ''
      ])
    );
  const fa = [['Asset', 'Bought', 'Cost', 'Account']];
  (D.assets || []).forEach(a => fa.push([a.name || '', a.date || a.bought || '', n2(+a.cost || 0), a.acc || '']));
  const hol = holCsv().filter((r, i) => !i || String(r[1]).startsWith(y));
  const ms = Array.from({ length: 12 }, (_, i) => y + '-' + String(i + 1).padStart(2, '0')).filter(
    m =>
      D.invoices.some(i => (i.issued || '').startsWith(m) && i.status !== 'draft') ||
      D.costs.some(c => (c.date || '').startsWith(m))
  );
  const co = COMP();
  const files = [
    [
      'README.txt',
      `Year-end pack ${y}\r\n${co.name || ''} (company code ${co.code || ''})\r\nMade in GTG Workforce on ${today}.\r\n\r\n` +
        `financial_statements_${y}.html  balance sheet and profit and loss (open in a browser, print to PDF)\r\n` +
        `trial_balance_${y}.csv, journal_${y}.csv  every posting of the year\r\n` +
        `cash_flow_${y}.csv  cash flow statement (direct method)\r\n` +
        `receivables_${y}-12-31.csv, payables_${y}-12-31.csv  open debts on 31 December\r\n` +
        `holiday_reserve_${y}.csv  holidays earned and taken, the reserve booked\r\n` +
        `owner_payouts_${y}.csv  profit shares, member payouts, owner's loan\r\n` +
        `fixed_assets.csv  the asset register\r\n` +
        `budget_${y}.csv  plan against actual by month\r\n` +
        `isaf/  i.SAF VAT files by month\r\n\r\nCSV files use ; between columns and a comma for decimals (open in Excel).\r\n`
    ],
    [`financial_statements_${y}.html`, yeHtml(y)],
    [`trial_balance_${y}.csv`, csv(tb)],
    [`journal_${y}.csv`, csv(jr)],
    [`cash_flow_${y}.csv`, csv(cfRows(E, from, to, y))],
    [`receivables_${y}-12-31.csv`, csv(debts('r'))],
    [`payables_${y}-12-31.csv`, csv(debts('p'))],
    [`holiday_reserve_${y}.csv`, csv(hol)],
    [`owner_payouts_${y}.csv`, csv(own)],
    ['fixed_assets.csv', csv(fa)],
    [`budget_${y}.csv`, csv(budRows(E, y))],
    ...ms.map(m => [`isaf/iSAF_${m}.xml`, isafXml(m)])
  ];
  return files;
}
async function packDl(y) {
  const name = `year_end_pack_${y}.zip`;
  let blob;
  try {
    blob = zipMake(packFiles(y));
  } catch (er) {
    toast('Could not make the pack: ' + ((er && er.message) || er), 'bad');
    return;
  }
  audit('export', '', name);
  const dl = await getDl();
  if (!dl) {
    toast("Downloads aren't available here. Open the app in a browser to download the pack.", 'bad');
    return;
  }
  try {
    await dl.save({ filename: name, data: blob });
    toast('Saved ' + name);
  } catch (er) {
    toast('Download cancelled or not allowed');
  }
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  recNew: d => recForm(null, d.k),
  recEdit: d => recForm(recItems().find(r => r.id === d.id)),
  recDel: async d => {
    const cur = recSet();
    await put('settings', { ...cur, id: setKey('ye-recur'), items: (cur.items || []).filter(r => r.id !== d.id) });
    close();
    toast('Deleted. Documents already made stay.');
  },
  recMakeAll: () => recMakeAll(),
  cfCsv: () => {
    const [from, to, lbl] = glRange();
    saveText('cash_flow_' + String(lbl).replace(/\W+/g, '_') + '.csv', csv(cfRows(glBuild(), from, to, lbl)));
  },
  budEdit: d => budForm(d.g, d.y),
  budCopy: d => budCopy(d.y),
  budCsv: d => saveText('budget_' + d.y + '.csv', csv(budRows(glBuild(), d.y))),
  packDl: d => packDl(d.y || F.gly || today.slice(0, 4))
});
