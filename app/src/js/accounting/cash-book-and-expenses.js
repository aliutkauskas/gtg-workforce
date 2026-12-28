/*
 * accounting/cash-book-and-expenses.js
 * Cash book (kasos knyga): cash in and cash out slips (KPO and KIO) with a running balance and printable slips.
 * Expense reports (avansinės apyskaitos): receipts a worker paid with their own money, booked as costs and owed back to
 * the worker until paid back in cash or by bank transfer. Both are kept in the journal collection, with their postings
 * in `lines`, so the general ledger books them like any manual entry.
 */
// ---------- cash book ----------
// What the cash went for, in plain words, and the account it is booked to.
const CASH_IN = [
  ['2710', 'Cash taken out of the bank'],
  ['2410', 'A client paid in cash'],
  ['4495', 'The owner put money in'],
  ['5800', 'Other income']
];
const CASH_OUT = [
  ['2710', 'Cash put into the bank'],
  ['4430', 'Paid a supplier bill'],
  ['4486', "Paid back a worker's expense report"],
  ['4481', 'Paid salary'],
  ['2435', 'Paid an advance to a worker', 1], // only from the Advances page
  ['6005', 'Bought materials'],
  ['6008', 'Fuel, parking, car costs'],
  ['6110', 'Office, phone and software'],
  ['6190', 'Other cost'],
  ['4495', 'The owner took money out']
];
const cashJ = () =>
  (D.journal || []).filter(j => j.kind === 'cash').sort((a, b) => (a.date + (a.at || '') < b.date + (b.at || '') ? -1 : 1));
const cashBal = to =>
  sum(
    cashJ().filter(j => !to || j.date <= to),
    j => (j.dir === 'in' ? 1 : -1) * (+j.amount || 0)
  );
// Slip numbers run per year: KPO-2026-001 for cash in, KIO-2026-001 for cash out.
const cashNo = (dir, date) => {
  const p = (dir === 'in' ? 'KPO-' : 'KIO-') + String(date || today).slice(0, 4) + '-';
  const n = Math.max(
    0,
    ...cashJ()
      .filter(j => String(j.no || '').startsWith(p))
      .map(j => +String(j.no).slice(p.length) || 0)
  );
  return p + String(n + 1).padStart(3, '0');
};
function cashLines(dir, acc, amt) {
  return dir === 'in'
    ? [
        { acc: '2720', dr: amt, cr: 0 },
        { acc, dr: 0, cr: amt }
      ]
    : [
        { acc, dr: amt, cr: 0 },
        { acc: '2720', dr: 0, cr: amt }
      ];
}
function cashForm(dir, j, pre) {
  const x = j || { dir, date: today, ...(pre || {}) };
  const o = ((x.dir || dir) === 'in' ? CASH_IN : CASH_OUT).filter(z => !z[2]);
  form(
    j ? `Edit ${j.no}` : (x.dir || dir) === 'in' ? 'Cash in (KPO)' : 'Cash out (KIO)',
    [
      { k: 'date', t: 'date', l: 'Date', req: 1 },
      { k: 'amount', t: 'number', l: 'Amount €', req: 1 },
      { k: 'acc', t: 'select', l: (x.dir || dir) === 'in' ? 'Where the cash came from' : 'What the cash was for', o, req: 1 },
      { k: 'who', l: (x.dir || dir) === 'in' ? 'Received from' : 'Paid to', req: 1 },
      { k: 'what', l: 'What it is', full: 1, hint: 'For example: fuel for the van, receipt no. 1234' }
    ],
    x,
    async v => {
      const amt = r2(+v.amount || 0);
      if (amt <= 0) {
        toast('Type an amount above zero');
        return false;
      }
      if (closeDoc(v.date.slice(0, 7)).closedAt) {
        toast(fm(v.date.slice(0, 7)) + ' is closed');
        return false;
      }
      const d = x.dir || dir;
      const was = j && j.dir === 'out' ? +j.amount || 0 : 0;
      if (d === 'out' && amt > cashBal(v.date) + was + 0.004) {
        toast(`Only ${eur(cashBal(v.date) + was)} in the cash box on ${fd(v.date)}. Add the cash in first.`);
        return false;
      }
      await put('journal', {
        ...(j || {}),
        ...(pre || {}),
        id: j ? j.id : uid('je'),
        kind: 'cash',
        dir: d,
        no: j ? j.no : cashNo(d, v.date),
        date: v.date,
        amount: amt,
        acc: v.acc,
        who: v.who,
        what: v.what,
        memo: `${j ? j.no : cashNo(d, v.date)} · ${v.who}${v.what ? ' · ' + v.what : ''}`,
        lines: cashLines(d, v.acc, amt),
        by: whoName(),
        at: new Date().toISOString()
      });
      toast(d === 'in' ? 'Cash in saved' : 'Cash out saved');
    },
    j
      ? `<button type="button" class="no" data-a="del" data-col="journal" data-id="${e(j.id)}" style="margin-right:auto">Delete</button>`
      : ''
  );
}
function glCash() {
  const [from, to] = glRange();
  const L = cashJ();
  const open = cashBal(prevDay(from));
  let bal = open;
  const rows = L.filter(j => j.date >= from && j.date <= to).map(j => {
    const a = +j.amount || 0;
    bal = r2(bal + (j.dir === 'in' ? a : -a));
    const lab = ((j.dir === 'in' ? CASH_IN : CASH_OUT).find(z => z[0] === j.acc) || [, ''])[1];
    return `<tr><td class="nw">${fd(j.date)}</td><td><b>${e(j.no)}</b><small>${e(lab)}</small></td><td>${e(j.who || '')}<small>${e(j.what || '')}</small></td><td class="num">${j.dir === 'in' ? eur(a) : ''}</td><td class="num">${j.dir === 'out' ? eur(a) : ''}</td><td class="num"><b>${eur(bal)}</b></td><td><div class="acts"><button class="sm" data-a="cashSlip" data-id="${e(j.id)}">${ic('down')}Slip</button>${perm('payslips.manage') ? `<button class="sm" data-a="cashEdit" data-id="${e(j.id)}">Edit</button>` : ''}</div></td></tr>`;
  });
  const now = cashBal(today);
  return (
    `<div class="card sec glres"><span>Cash in the box now<small class="note" style="display:block">Count the cash at the end of each month: it must match this.</small></span><b class="${now < 0 ? 'neg' : ''}">${eur(now)}</b></div>` +
    `<div class="acts sec"><button class="pri" data-a="cashNew" data-d="in">${ic('plus')}Cash in</button><button class="pri" data-a="cashNew" data-d="out">${ic('plus')}Cash out</button><button data-a="cashCsv">${ic('down')}Cash book (CSV)</button></div>` +
    tbl(
      ['Date', 'Slip', 'Who and what', '#In', '#Out', '#Balance', ''],
      [
        `<tr class="grp"><td class="nw">${fd(from)}</td><td colspan="4"><b>Opening balance</b></td><td class="num"><b>${eur(open)}</b></td><td></td></tr>`,
        ...rows
      ],
      'stack jrn'
    ) +
    `<p class="note sec">Every time cash comes in or goes out, add a slip. Cash in is a KPO (kasos pajamų orderis), cash out a KIO (kasos išlaidų orderis). Print the slip, sign it and keep it with the receipt.</p>`
  );
}
function cashSlipHtml(j) {
  const co = COMP();
  const inn = j.dir === 'in';
  const lab = ((inn ? CASH_IN : CASH_OUT).find(z => z[0] === j.acc) || [, ''])[1];
  return `<!doctype html><html lang="lt"><meta charset="utf-8"><title>${xe(j.no)}</title><style>body{font:13px/1.6 Arial,sans-serif;max-width:720px;margin:32px auto;color:#111}h1{font-size:18px;margin:0;text-align:center}p.c{text-align:center;color:#444;margin:0 0 20px}table{width:100%;border-collapse:collapse}td{padding:7px 8px;border:1px solid #bbb;vertical-align:top}td:first-child{width:38%;color:#333}.big{font-size:17px;font-weight:bold}.sg{margin-top:40px;display:flex;gap:30px}.sg div{flex:1;border-top:1px solid #111;padding-top:4px;font-size:12px;color:#444}small{color:#555}</style>
<p><b>${xe(co.name || '')}</b><br><small>Įm. kodas ${xe(co.code || '')} · ${xe(co.address || '')}</small></p>
<h1>KASOS ${inn ? 'PAJAMŲ' : 'IŠLAIDŲ'} ORDERIS</h1><p class="c">${inn ? 'Cash receipt slip' : 'Cash payment slip'} · Nr. ${xe(j.no)} · ${xe(j.date)}</p>
<table><tr><td>${inn ? 'Priimta iš / Received from' : 'Išmokėta / Paid to'}</td><td>${xe(j.who || '')}</td></tr>
<tr><td>Pagrindas / What for</td><td>${xe(lab)}${j.what ? '<br>' + xe(j.what) : ''}</td></tr>
<tr><td>Suma / Amount</td><td class="big">${n2(j.amount)} EUR</td></tr>
<tr><td>Sąskaita / Account</td><td>${xe(j.acc)} ${xe(accN(j.acc))}</td></tr></table>
<div class="sg"><div>${inn ? 'Pinigus priėmė (kasininkas) / Received by' : 'Pinigus išmokėjo (kasininkas) / Paid by'}</div><div>${inn ? 'Pinigus įmokėjo / Paid in by' : 'Pinigus gavo / Received by'}</div></div>
<p><small>Parengta GTG Workforce ${xe(today)}.</small></p></html>`;
}
function cashCsv() {
  const [from, to, lbl] = glRange();
  let bal = cashBal(prevDay(from));
  const rows = [
    ['Date', 'Slip', 'Received from / paid to', 'What', 'Account', 'In', 'Out', 'Balance'],
    [from, 'Opening balance', '', '', '', '', '', n2(bal)]
  ];
  cashJ()
    .filter(j => j.date >= from && j.date <= to)
    .forEach(j => {
      const a = +j.amount || 0;
      bal += j.dir === 'in' ? a : -a;
      rows.push([
        j.date,
        j.no,
        j.who || '',
        j.what || '',
        j.acc,
        j.dir === 'in' ? n2(a) : '',
        j.dir === 'out' ? n2(a) : '',
        n2(bal)
      ]);
    });
  saveText('cash_book_' + String(lbl).replace(/\W+/g, '_') + '.csv', csv(rows));
}

// ---------- expense reports (avansinės apyskaitos) ----------
const EXCAT = [
  ['6005', 'Materials and tools'],
  ['6008', 'Fuel, parking, car costs'],
  ['6007', 'Travel and tickets'],
  ['6006', 'Housing'],
  ['6110', 'Office, phone and software'],
  ['6190', 'Other']
];
const expJ = () => (D.journal || []).filter(j => j.kind === 'exp').sort((a, b) => (a.date < b.date ? 1 : -1));
const expTot = j => r2(sum(j.items || [], i => (+i.net || 0) + (+i.vat || 0)));
const expNo = date => {
  const p = 'AA-' + String(date || today).slice(0, 4) + '-';
  const n = Math.max(
    0,
    ...expJ()
      .filter(j => String(j.no || '').startsWith(p))
      .map(j => +String(j.no).slice(p.length) || 0)
  );
  return p + String(n + 1).padStart(3, '0');
};
// Paid back in cash: the cash slip that paid it. By bank: marked by hand, the bank line is sorted to "Worker expense report".
const expCash = j => (D.journal || []).find(c => c.kind === 'cash' && c.expId === j.id);
const expPaid = j => !!(j.paidOn || expCash(j));
function expLines(items) {
  const L = [];
  items.forEach(i => {
    const z = L.find(l => l.acc === i.acc && l.dr);
    if (z) z.dr = r2(z.dr + (+i.net || 0));
    else L.push({ acc: i.acc, dr: r2(+i.net || 0), cr: 0 });
  });
  const vat = r2(sum(items, i => +i.vat || 0));
  if (vat) L.push({ acc: '2441', dr: vat, cr: 0 });
  L.push({ acc: '4486', dr: 0, cr: r2(sum(items, i => (+i.net || 0) + (+i.vat || 0))) });
  return L.filter(l => l.dr || l.cr);
}
function expForm(j) {
  const x = j || { date: today, items: [] };
  const N = Math.max(3, (x.items || []).length + 1);
  const v = { workerId: x.workerId, date: x.date, note: x.note };
  (x.items || []).forEach((it, i) => {
    v['d' + i] = it.date;
    v['s' + i] = it.supplier;
    v['a' + i] = it.acc;
    v['t' + i] = r2((+it.net || 0) + (+it.vat || 0));
    v['v' + i] = it.vat || '';
  });
  form(
    j ? `Edit expense report ${j.no}` : 'New expense report',
    [
      { k: 'workerId', t: 'select', l: 'Who paid with their own money', o: wOpts(), req: 1 },
      { k: 'date', t: 'date', l: 'Date of the report', req: 1 },
      { k: 'note', l: 'Note (optional)', full: 1 },
      ...Array.from({ length: N }, (_, i) => [
        { t: 'h', l: 'Receipt ' + (i + 1) },
        { k: 'd' + i, t: 'date', l: 'Date on the receipt' },
        { k: 's' + i, l: 'Shop or supplier' },
        { k: 'a' + i, t: 'select', l: 'What for', o: EXCAT, blank: '—' },
        { k: 't' + i, t: 'number', l: 'Total paid € (with VAT)' },
        { k: 'v' + i, t: 'number', l: 'Of it VAT € (if on the receipt)' }
      ]).flat()
    ],
    v,
    async o => {
      const items = Array.from({ length: N }, (_, i) => {
        const tot = r2(+o['t' + i] || 0),
          vat = r2(+o['v' + i] || 0);
        return { date: o['d' + i] || o.date, supplier: o['s' + i] || '', acc: o['a' + i] || '6190', net: r2(tot - vat), vat };
      }).filter((it, i) => +o['t' + i]);
      if (!items.length) {
        toast('Add at least one receipt with its total');
        return false;
      }
      if (items.some(it => it.net < 0)) {
        toast('VAT can’t be more than the total');
        return false;
      }
      if (closeDoc(o.date.slice(0, 7)).closedAt) {
        toast(fm(o.date.slice(0, 7)) + ' is closed');
        return false;
      }
      const no = j ? j.no : expNo(o.date);
      await put('journal', {
        ...(j || {}),
        id: j ? j.id : uid('je'),
        kind: 'exp',
        no,
        workerId: o.workerId,
        date: o.date,
        note: o.note,
        items,
        memo: `${no} · ${wname(o.workerId)}`,
        lines: expLines(items),
        by: whoName(),
        at: new Date().toISOString()
      });
      toast('Expense report saved');
    },
    j
      ? `<button type="button" class="no" data-a="del" data-col="journal" data-id="${e(j.id)}" style="margin-right:auto">Delete</button>`
      : '<p class="note" style="margin:0 auto 0 0;max-width:330px">For receipts a worker paid with their own money. Keep the paper receipts with the printed report.</p>',
    1
  );
}
function glExp() {
  const L = expJ();
  const owed = sum(
    L.filter(j => !expPaid(j)),
    expTot
  );
  const rows = L.map(j => {
    const c = expCash(j);
    return `<tr><td class="nw">${fd(j.date)}</td><td><b>${e(j.no)}</b><small>${e(wname(j.workerId))}</small></td><td><small>${(
      j.items || []
    )
      .map(i => e(i.supplier || (EXCAT.find(z => z[0] === i.acc) || [, ''])[1]))
      .join(
        ', '
      )}</small></td><td class="num"><b>${eur(expTot(j))}</b></td><td>${expPaid(j) ? `<span class="pill g">Paid back ${c ? 'in cash' : 'by bank'}</span>` : '<span class="pill a">To pay back</span>'}</td><td><div class="acts"><button class="sm" data-a="expPrint" data-id="${e(j.id)}">${ic('down')}Report</button>${!expPaid(j) ? `<button class="sm pri" data-a="expPay" data-id="${e(j.id)}">Pay back</button>` : ''}<button class="sm" data-a="expEdit" data-id="${e(j.id)}">Edit</button></div></td></tr>`;
  });
  return (
    `<div class="card sec glres"><span>Owed back to workers<small class="note" style="display:block">Receipts they paid with their own money</small></span><b>${eur(owed)}</b></div>` +
    `<div class="acts sec"><button class="pri" data-a="expNew">${ic('plus')}New expense report</button></div>` +
    tbl(['Date', 'Report', 'Receipts', '#Total', 'Status', ''], rows, 'stack', 'No expense reports yet.') +
    `<p class="note sec">Each receipt goes to its cost account, its VAT to deductible VAT, and the total is owed to the worker (4486) until you pay it back. When you pay by bank transfer, sort the bank line as "Worker expense report paid back".</p>`
  );
}
function expHtml(j) {
  const co = COMP();
  const w = by('workers', j.workerId) || {};
  return `<!doctype html><html lang="lt"><meta charset="utf-8"><title>${xe(j.no)}</title><style>body{font:13px/1.5 Arial,sans-serif;max-width:820px;margin:32px auto;color:#111}h1{font-size:18px;margin:0;text-align:center}p.c{text-align:center;color:#444;margin:0 0 20px}table{width:100%;border-collapse:collapse}td,th{padding:6px;border-bottom:1px solid #ccc;text-align:left}th{border-bottom:2px solid #111;font-size:12px}.n{text-align:right;white-space:nowrap}tr.t td{font-weight:bold;border-top:2px solid #111}.sg{margin-top:44px;display:flex;gap:30px}.sg div{flex:1;border-top:1px solid #111;padding-top:4px;font-size:12px;color:#444}small{color:#555}</style>
<p><b>${xe(co.name || '')}</b><br><small>Įm. kodas ${xe(co.code || '')} · ${xe(co.address || '')}</small></p>
<h1>AVANSINĖ APYSKAITA</h1><p class="c">Expense report · Nr. ${xe(j.no)} · ${xe(j.date)}</p>
<p>Atskaitingas asmuo / Person: <b>${xe(wn(w) || '')}</b>${w.position ? ', ' + xe(w.position) : ''}</p>
<table><tr><th>Data / Date</th><th>Tiekėjas / Supplier</th><th>Paskirtis / What for</th><th class="n">Be PVM / Net</th><th class="n">PVM / VAT</th><th class="n">Iš viso / Total</th></tr>
${(j.items || [])
  .map(
    i =>
      `<tr><td>${xe(i.date || '')}</td><td>${xe(i.supplier || '')}</td><td>${xe((EXCAT.find(z => z[0] === i.acc) || [, ''])[1])}</td><td class="n">${n2(i.net)}</td><td class="n">${n2(i.vat)}</td><td class="n">${n2((+i.net || 0) + (+i.vat || 0))}</td></tr>`
  )
  .join('')}
<tr class="t"><td colspan="5">Iš viso grąžintina / Total to pay back, EUR</td><td class="n">${n2(expTot(j))}</td></tr></table>
${j.note ? `<p>${xe(j.note)}</p>` : ''}
<p><small>Pridedami ${(j.items || []).length} apmokėjimo dokumentai (kvitai, sąskaitos). / ${(j.items || []).length} receipts attached.</small></p>
<div class="sg"><div>Atskaitingas asmuo / Person</div><div>Patvirtino / Approved by</div></div>
<p><small>Parengta GTG Workforce ${xe(today)}.</small></p></html>`;
}
function expPayBox(j) {
  modal(
    `<h2>Pay back ${e(j.no)}</h2><p class="note" style="margin:4px 0 14px">${e(wname(j.workerId))} gets <b>${eur(expTot(j))}</b>.</p><div class="acts"><button class="pri" data-a="expPayCash" data-id="${e(j.id)}">In cash (adds a cash out slip)</button><button data-a="expPayBank" data-id="${e(j.id)}">By bank transfer</button></div><div class="foot"><button data-a="close">Cancel</button></div>`
  );
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  cashNew: d => cashForm(d.d, null),
  cashEdit: d => {
    const j = (D.journal || []).find(x => x.id === d.id);
    if (j && j.advId) toast('This slip belongs to an advance. Change it on the Advances page.');
    else if (j) cashForm(j.dir, j);
  },
  cashSlip: d => {
    const j = (D.journal || []).find(x => x.id === d.id);
    if (j) saveText(j.no + '.html', cashSlipHtml(j), 'text/html');
  },
  cashCsv: () => cashCsv(),
  expNew: () => expForm(null),
  expEdit: d => expForm((D.journal || []).find(x => x.id === d.id)),
  expPrint: d => {
    const j = (D.journal || []).find(x => x.id === d.id);
    if (j) saveText(j.no + '.html', expHtml(j), 'text/html');
  },
  expPay: d => expPayBox((D.journal || []).find(x => x.id === d.id)),
  expPayCash: d => {
    const j = (D.journal || []).find(x => x.id === d.id);
    if (j)
      cashForm('out', null, {
        expId: j.id,
        acc: '4486',
        amount: expTot(j),
        who: wname(j.workerId),
        what: 'Expense report ' + j.no
      });
  },
  expPayBank: async d => {
    const j = (D.journal || []).find(x => x.id === d.id);
    if (!j) return;
    await put('journal', { ...j, paidOn: today, paidBy: 'bank' });
    close();
    toast('Marked as paid back by bank');
  }
});
