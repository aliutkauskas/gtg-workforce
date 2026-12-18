/*
 * accounting/debts-and-account-card.js
 * Debts (like B1's "Skolos"): who owes us and whom we owe on a date, by age, and the debt reconciliation act
 * (skolų suderinimo aktas) for one client or supplier. Also the account card: one account's entries with the
 * opening balance and a running balance.
 */
// ---------- debts: open documents on a date ----------
const DAGE = [
  ['Not due yet', -1e9, 0],
  ['1–30 days late', 1, 30],
  ['31–60 days late', 31, 60],
  ['61–90 days late', 61, 90],
  ['Over 90 days late', 91, 1e9]
];
const dbKey = s =>
  String(s || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
// What was paid on a document by the date: a payment with a later date is not counted yet.
const dbPaid = (st, paidOn, paidAmt, total, asof) => {
  if (paidOn && paidOn > asof) return 0;
  return st === 'paid' || st === true ? +paidAmt || total : +paidAmt || 0;
};
// Every open document on the date. kind 'r': what clients owe us; kind 'p': what we owe suppliers and the self-employed.
function dbDocs(kind, asof) {
  const L = [];
  const add = (key, name, info, doc) => {
    const open = r2(doc.total - doc.paid);
    if (Math.abs(open) >= 0.01) L.push({ key, name, info, ...doc, open });
  };
  if (kind === 'r') {
    const R = D.invoices.filter(i => i.status && i.status !== 'draft' && i.issued && i.issued <= asof);
    // A credit note that is not refunded yet lowers what is open on the invoice it corrects.
    const cred = {};
    R.forEach(i => {
      if (!i.creditOf || !R.some(x => x.id === i.creditOf)) return;
      const c = invCalc(i);
      if (dbPaid(i.status, i.paidOn, i.paidAmt, c.total, asof)) return;
      cred[i.creditOf] = r2((cred[i.creditOf] || 0) - c.total);
      cred[i.id] = c.total;
    });
    R.forEach(i => {
      const c = invCalc(i);
      const cl = by('clients', i.clientId) || {};
      add(
        'c:' + (i.clientId || dbKey(cl.name)),
        cl.name || '—',
        { code: cl.code, vat: cl.vat, address: cl.address },
        {
          type: i.creditOf ? 'Credit note' : 'Sales invoice',
          no: i.number || '',
          date: i.issued,
          due: i.due || i.issued,
          total: c.total,
          // In another currency and paid: the difference to the euros received is an exchange gain or loss, not a debt.
          paid: r2(
            (i.fxCur && +i.fxAmt && i.status === 'paid' && !(i.paidOn && i.paidOn > asof)
              ? c.total
              : dbPaid(i.status, i.paidOn, i.paidAmt, c.total, asof)) + (cred[i.id] || 0)
          ),
          id: i.id
        }
      );
    });
    return L;
  }
  D.costs
    .filter(x => x.date && x.date <= asof)
    .forEach(x => {
      const v = cVat(x);
      const tot = r2(v.net + v.vat);
      add(
        's:' + dbKey(x.supplier),
        x.supplier || '—',
        { code: x.supplierCode, vat: x.supplierVat },
        {
          type: 'Supplier bill',
          no: x.ref || '',
          date: x.date,
          due: x.due || x.date,
          total: tot,
          paid: x.status === 'paid' && !(x.paidOn && x.paidOn > asof) ? tot : 0,
          id: x.id
        }
      );
    });
  D.flights.forEach(f => {
    const c = +f.cost || 0;
    const dt = f.bookedOn || f.date;
    if (!c || !dt || dt > asof) return;
    const nm = f.airline || 'Flights';
    add(
      's:' + dbKey(nm),
      nm,
      {},
      {
        type: 'Flight',
        no: [f.ref, wname(f.workerId)].filter(Boolean).join(' · '),
        date: dt,
        due: dt,
        total: c,
        paid: f.paid && !(f.paidOn && f.paidOn > asof) ? c : 0,
        id: f.id
      }
    );
  });
  expJ().forEach(j => {
    if (j.date > asof) return;
    const c = expCash(j);
    const pd = c ? c.date : j.paidOn;
    const w = by('workers', j.workerId) || {};
    add(
      'w:' + j.workerId,
      w.id ? wn(w) : '—',
      {},
      {
        type: 'Expense report',
        no: j.no,
        date: j.date,
        due: j.date,
        total: expTot(j),
        paid: pd && pd <= asof ? expTot(j) : 0,
        id: j.id
      }
    );
  });
  D.payslips.forEach(p => {
    const c = pay(p);
    if (c.prof !== 'sub') return;
    const d =
      p.period + '-' + String(new Date(Date.UTC(+p.period.slice(0, 4), +p.period.slice(5, 7), 0)).getUTCDate()).padStart(2, '0');
    if (d > asof) return;
    const w = by('workers', p.workerId) || {};
    add(
      'w:' + p.workerId,
      w.id ? wn(w) : '—',
      { vat: w.vatNo || '' },
      {
        type: 'Self-billing invoice',
        no: p.docNo || fm(p.period),
        date: d,
        due: d,
        total: c.net,
        paid: p.status === 'paid' && !(p.paidOn && p.paidOn > asof) ? c.net : 0,
        id: p.id
      }
    );
  });
  return L;
}
// Open documents grouped by client or supplier, with the amounts by age on the date.
function dbGroups(kind, asof) {
  const G = {};
  dbDocs(kind, asof).forEach(x => {
    const g = G[x.key] || (G[x.key] = { key: x.key, name: x.name, info: x.info, docs: [], age: DAGE.map(() => 0), open: 0 });
    const late = days(x.due, asof);
    const k = DAGE.findIndex(([, a, b]) => late >= a && late <= b);
    g.age[k < 0 ? 0 : k] = r2(g.age[k < 0 ? 0 : k] + x.open);
    g.open = r2(g.open + x.open);
    g.docs.push(x);
  });
  return Object.values(G).sort((a, b) => b.open - a.open);
}
function glDebts() {
  const kind = F.dbk === 'p' ? 'p' : 'r';
  const asof = F.dbd && /^\d{4}-\d\d-\d\d$/.test(F.dbd) ? F.dbd : today;
  const G = dbGroups(kind, asof);
  const tot = DAGE.map((_, i) => r2(sum(G, g => g.age[i])));
  const all = r2(sum(G, g => g.open));
  const late = r2(all - tot[0]);
  // What the books say on the same date, as a check.
  const C = glBal(glBuild(), '', asof);
  const bv = a => (C[a] ? C[a].dr - C[a].cr : 0);
  const books = kind === 'r' ? bv('2410') : -(bv('4430') + bv('4431') + bv('4486'));
  const diff = ct(all) - books;
  const ctl = `<div class="acts" style="margin-bottom:12px;align-items:center;flex-wrap:wrap"><div class="tabs" role="tablist" style="margin:0">${[
    ['r', 'Clients owe us'],
    ['p', 'We owe suppliers']
  ]
    .map(
      ([k, l]) =>
        `<button role="tab" aria-selected="${kind === k}" class="${kind === k ? 'on' : ''}" data-a="dbKind" data-k="${k}">${l}</button>`
    )
    .join(
      ''
    )}</div><label class="note" style="display:flex;gap:6px;align-items:center;margin-left:auto">On <input type="date" data-f="dbd" id="f-dbd" value="${e(asof)}"></label><button data-a="dbCsv">${ic('down')}Export (CSV)</button></div>`;
  const rows = G.map(
    g =>
      `<tr><td><button class="link" data-a="dbOpen" data-k="${e(g.key)}"><b>${e(g.name)}</b></button><small>${pl(g.docs.length, 'open document', 'open documents')}</small></td>${g.age
        .map((v, i) => `<td class="num${i && v ? ' neg' : ''}">${v ? eur(v) : ''}</td>`)
        .join(
          ''
        )}<td class="num"><b>${eur(g.open)}</b></td><td><div class="acts"><button class="sm" data-a="dbAct" data-k="${e(g.key)}" title="Debt reconciliation act">${ic('down')}Act</button></div></td></tr>`
  );
  const table = tbl(
    ['Who', ...DAGE.map(a => '#' + a[0]), '#Total', ''],
    [
      ...rows,
      ...(rows.length
        ? [
            `<tr class="tot"><td><b>Total</b></td>${tot.map(v => `<td class="num"><b>${v ? eur(v) : ''}</b></td>`).join('')}<td class="num"><b>${eur(all)}</b></td><td></td></tr>`
          ]
        : [])
    ],
    'stack',
    kind === 'r' ? 'No client owes anything on this date.' : 'Nothing is owed to suppliers on this date.'
  );
  return (
    ctl +
    `<div class="grid k4">${kpi(kind === 'r' ? 'Clients owe us' : 'We owe', eur(all), fd(asof), 0, 'coins')}${kpi('Of it late', eur(late), all ? Math.round((late / all) * 100) + '%' : '', late > 0, 'clock')}${kpi('Over 90 days late', eur(tot[4]), pl(G.filter(g => g.age[4]).length, kind === 'r' ? 'client' : 'supplier', kind === 'r' ? 'clients' : 'suppliers'), tot[4] > 0, 'alert')}${kpi(kind === 'r' ? 'By the books (2410)' : 'By the books (4430, 4431, 4486)', gEur(books), Math.abs(diff) < 1 ? 'agrees' : 'differs by ' + gEur(Math.abs(diff)), Math.abs(diff) >= 1, 'chart')}</div>` +
    table +
    `<p class="note sec">Built from invoices${kind === 'p' ? ', supplier bills, flights, expense reports and self-billing invoices' : ' and credit notes'} and their payments up to ${fd(asof)}. ${Math.abs(diff) >= 1 ? `The books differ: a bank line sorted to a category instead of matched to its ${kind === 'r' ? 'invoice' : 'bill'}, or a manual entry, is the usual reason.` : ''} The reconciliation act is in Lithuanian and English, ready to send for signing.</p>`
  );
}
function dbCsv() {
  const kind = F.dbk === 'p' ? 'p' : 'r';
  const asof = F.dbd || today;
  const rows = [['Who', 'Company code', 'VAT code', 'Document', 'Number', 'Date', 'Due', 'Days late', 'Total', 'Paid', 'Open']];
  dbGroups(kind, asof).forEach(g =>
    g.docs.forEach(x =>
      rows.push([
        g.name,
        g.info.code || '',
        g.info.vat || '',
        x.type,
        x.no,
        x.date,
        x.due,
        Math.max(0, days(x.due, asof)),
        n2(x.total),
        n2(x.paid),
        n2(x.open)
      ])
    )
  );
  saveText((kind === 'r' ? 'receivables_' : 'payables_') + asof + '.csv', csv(rows));
}
function dbList(key) {
  const kind = F.dbk === 'p' ? 'p' : 'r';
  const asof = F.dbd || today;
  const g = dbGroups(kind, asof).find(x => x.key === key);
  if (!g) return;
  modal(
    `<h2>${e(g.name)}</h2><p class="note" style="margin:4px 0 10px">Open on ${fd(asof)}: <b>${eur(g.open)}</b></p>${tbl(
      ['Document', 'Date', 'Due', '#Total', '#Paid', '#Open'],
      g.docs
        .sort((a, b) => (a.date < b.date ? -1 : 1))
        .map(
          x =>
            `<tr><td><b>${e(x.no || '—')}</b><small>${e(x.type)}</small></td><td class="nw">${fd(x.date)}</td><td class="nw${days(x.due, asof) > 0 ? ' neg' : ''}">${fd(x.due)}</td><td class="num">${eur(x.total)}</td><td class="num">${x.paid ? eur(x.paid) : ''}</td><td class="num"><b>${eur(x.open)}</b></td></tr>`
        ),
      'stack'
    )}<div class="foot"><button data-a="close">Close</button><button class="pri" data-a="dbAct" data-k="${e(key)}">${ic('down')}Reconciliation act</button></div>`,
    1
  );
}
// The debt reconciliation act, in Lithuanian and English, for both sides to sign.
function dbActHtml(key) {
  const kind = F.dbk === 'p' ? 'p' : 'r';
  const asof = F.dbd || today;
  const g = dbGroups(kind, asof).find(x => x.key === key);
  if (!g) return '';
  const co = COMP();
  const no = 'SSA-' + asof.replace(/-/g, '') + '-' + (g.key.replace(/[^a-z0-9]/gi, '').slice(-4) || '1').toUpperCase();
  const party = (n, x) =>
    `<td><b>${xe(n || '')}</b><br>${x.code ? 'Įm. kodas / Company code ' + xe(x.code) + '<br>' : ''}${x.vat ? 'PVM kodas / VAT code ' + xe(x.vat) + '<br>' : ''}${xe(x.address || '')}</td>`;
  const us = { code: co.code, vat: co.vat, address: co.address };
  const docs = g.docs.sort((a, b) => (a.date < b.date ? -1 : 1));
  const ty = {
    'Credit note': 'Kreditinė sąskaita faktūra',
    'Expense report': 'Avansinė apyskaita',
    'Sales invoice': 'PVM sąskaita faktūra',
    'Supplier bill': 'Gauta sąskaita',
    Flight: 'Skrydis',
    'Self-billing invoice': 'Savitarnos sąskaita'
  };
  const owes = kind === 'r' ? [g.name, co.name, 'skolingas', 'owes'] : [co.name, g.name, 'skolinga', 'owes'];
  return `<!doctype html><html lang="lt"><meta charset="utf-8"><title>Skolų suderinimo aktas ${xe(no)}</title><style>body{font:13px/1.5 Arial,sans-serif;max-width:820px;margin:32px auto;color:#111}h1{font-size:19px;margin:0 0 2px;text-align:center}p.c{text-align:center;margin:0 0 18px;color:#444}table{width:100%;border-collapse:collapse}td,th{padding:5px 6px;border-bottom:1px solid #ccc;text-align:left;vertical-align:top}th{border-bottom:2px solid #111;font-size:12px}.n{text-align:right;white-space:nowrap}tr.t td{font-weight:bold;border-top:2px solid #111}.pt td{border:0;width:50%}.big{font-size:15px;margin:18px 0;padding:10px 12px;border:2px solid #111}.sg td{border:0;width:50%;padding-top:34px}.ln{border-top:1px solid #111;padding-top:4px;margin-top:40px;font-size:12px;color:#444}small{color:#555}@media print{body{margin:12mm}}</style>
<h1>SKOLŲ SUDERINIMO AKTAS</h1><p class="c">Debt reconciliation act · Nr. ${xe(no)} · ${xe(asof)}</p>
<table class="pt"><tr>${party(co.name, us)}${party(g.name, g.info)}</tr></table>
<p>Suderiname tarpusavio atsiskaitymus ${xe(asof)} dienai. Žemiau nurodyti neapmokėti dokumentai pagal mūsų apskaitą.<br><small>We confirm the balance between us on ${xe(asof)}. Below are the documents still unpaid in our books.</small></p>
<table><tr><th>Dokumentas / Document</th><th>Nr. / No.</th><th>Data / Date</th><th>Apmokėti iki / Due</th><th class="n">Suma / Total</th><th class="n">Apmokėta / Paid</th><th class="n">Likutis / Open</th></tr>
${docs
  .map(
    x =>
      `<tr><td>${xe(ty[x.type] || x.type)}<br><small>${xe(x.type)}</small></td><td>${xe(x.no || '')}</td><td>${xe(x.date)}</td><td>${xe(x.due)}</td><td class="n">${n2(x.total)}</td><td class="n">${n2(x.paid)}</td><td class="n">${n2(x.open)}</td></tr>`
  )
  .join('')}
<tr class="t"><td colspan="6">Iš viso / Total, EUR</td><td class="n">${n2(g.open)}</td></tr></table>
<p class="big">${xe(asof)} dienai ${xe(owes[0])} ${owes[2]} ${xe(owes[1])} <b>${n2(g.open)} EUR</b>.<br><small>On ${xe(asof)}, ${xe(owes[0])} ${owes[3]} ${xe(owes[1])} EUR ${n2(g.open)}.</small></p>
<p>Prašome patikrinti, pasirašyti ir grąžinti vieną egzempliorių per 10 dienų. Jei likutis nesutampa, nurodykite savo apskaitos likutį ir skirtumą lemiančius dokumentus.<br><small>Please check, sign and return one copy within 10 days. If the balance does not agree, write the balance in your books and the documents that make the difference.</small></p>
<p>Likutis pagal ${xe(g.name)} apskaitą / Balance in the books of ${xe(g.name)}: ____________ EUR</p>
<table class="sg"><tr><td><b>${xe(co.name || '')}</b><div class="ln">Vardas, pavardė, pareigos, parašas / Name, position, signature</div></td><td><b>${xe(g.name)}</b><div class="ln">Vardas, pavardė, pareigos, parašas / Name, position, signature</div></td></tr></table>
<p><small>Parengta GTG Workforce ${xe(today)} / Prepared in GTG Workforce.</small></p></html>`;
}

// ---------- account card: one account with the opening balance and a running balance ----------
function glCard(E, acc, from, to) {
  const O = glBal(E, '', prevDay(from))[acc];
  let bal = O ? O.dr - O.cr : 0;
  const open = bal;
  const L = E.filter(x => x.date >= from && x.date <= to && x.lines.some(l => l[0] === acc)).map(x => {
    const dr = sum(
        x.lines.filter(l => l[0] === acc),
        l => l[1]
      ),
      cr = sum(
        x.lines.filter(l => l[0] === acc),
        l => l[2]
      );
    bal += dr - cr;
    const other = [...new Set(x.lines.filter(l => l[0] !== acc).map(l => l[0]))];
    return { x, dr, cr, bal, other };
  });
  return { open, L, close: bal, dr: sum(L, r => r.dr), cr: sum(L, r => r.cr) };
}
const prevDay = d => (d ? new Date(Date.parse(d + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10) : '');
const drcr = n => (n >= 0 ? gEur(n) + ' Dr' : gEur(-n) + ' Cr');
function glCardHtml(E, acc, from, to) {
  const K = glCard(E, acc, from, to);
  const lim = F.gll || 60;
  const R = K.L.slice(-lim);
  return (
    `<div class="banner">Account card ${e(acc)} <span>${e(accN(acc))}</span> <button class="sm" data-a="glCardCsv" data-c="${e(acc)}">${ic('down')}Export (CSV)</button> <button class="sm" data-a="glAcc" data-c="">Show all entries</button></div>` +
    tbl(
      ['Date', 'Entry', 'Other account', '#Debit', '#Credit', '#Balance'],
      [
        `<tr class="grp"><td class="nw">${fd(from)}</td><td><b>Opening balance</b></td><td></td><td></td><td></td><td class="num"><b>${drcr(K.open)}</b></td></tr>`,
        ...(K.L.length > lim
          ? [
              `<tr><td></td><td class="note" colspan="5">${pl(K.L.length - lim, 'earlier entry is', 'earlier entries are')} in the balance. Export the card to see them all.</td></tr>`
            ]
          : []),
        ...R.map(
          r =>
            `<tr><td class="nw">${fd(r.x.date)}</td><td><b>${e(GSRC[r.x.src] || r.x.src)}</b><small>${e(r.x.memo)}</small></td><td><small>${r.other.map(a => `${e(a)} <span>${e(accN(a))}</span>`).join('<br>')}</small></td><td class="num">${r.dr ? gEur(r.dr) : ''}</td><td class="num">${r.cr ? gEur(r.cr) : ''}</td><td class="num">${drcr(r.bal)}</td></tr>`
        ),
        `<tr class="tot"><td class="nw">${fd(to > today ? today : to)}</td><td><b>Closing balance</b></td><td></td><td class="num"><b>${gEur(K.dr)}</b></td><td class="num"><b>${gEur(K.cr)}</b></td><td class="num"><b>${drcr(K.close)}</b></td></tr>`
      ],
      'stack jrn'
    )
  );
}
function glCardCsv(acc) {
  const [from, to, lbl] = glRange();
  const K = glCard(glBuild(), acc, from, to);
  const rows = [['Date', 'Entry', 'Reference', 'Description', 'Other account', 'Debit', 'Credit', 'Balance']];
  rows.push([from, 'Opening balance', '', '', '', '', '', n2(K.open / 100)]);
  K.L.forEach(r =>
    rows.push([
      r.x.date,
      GSRC[r.x.src] || r.x.src,
      r.x.ref,
      r.x.memo,
      r.other.join(' '),
      r.dr ? n2(r.dr / 100) : '',
      r.cr ? n2(r.cr / 100) : '',
      n2(r.bal / 100)
    ])
  );
  rows.push([to, 'Closing balance', '', '', '', n2(K.dr / 100), n2(K.cr / 100), n2(K.close / 100)]);
  saveText('account_' + acc + '_' + String(lbl).replace(/\W+/g, '_') + '.csv', csv(rows));
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  dbKind: d => {
    F.dbk = d.k;
    render();
  },
  dbOpen: d => dbList(d.k),
  dbAct: d => {
    const h = dbActHtml(d.k);
    if (h) saveText('Skolu_suderinimo_aktas_' + (F.dbd || today) + '.html', h, 'text/html');
  },
  dbCsv: () => dbCsv(),
  glCardCsv: d => glCardCsv(d.c)
});
