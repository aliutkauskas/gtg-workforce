/*
 * accounting/general-ledger.js
 * General ledger: Lithuanian chart of accounts and postings built from invoices, payslips, bills, flights and
 * the bank.
 */
// ---------- general ledger: LT chart of accounts, postings built from invoices, payslips, bills, flights and the bank ----------
const COA = [
  [1, '1230', 'Machinery and equipment'],
  [1, '1239', 'Depreciation of machinery (−)'],
  [1, '1240', 'Vehicles'],
  [1, '1249', 'Depreciation of vehicles (−)'],
  [1, '1250', 'Other equipment and tools'],
  [1, '1259', 'Depreciation of other equipment (−)'],
  [2, '2410', 'Trade receivables'],
  [2, '2412', 'Retention held by clients'],
  [2, '2435', 'Advances paid to workers'],
  [2, '2441', 'VAT receivable'],
  [2, '2710', 'Bank'],
  [2, '2720', 'Cash'],
  [3, '3010', "Owners' capital"],
  [3, '3410', 'Profit or loss for the year'],
  [3, '3420', 'Retained earnings'],
  [4, '4210', 'Loans'],
  [4, '4430', 'Payables to suppliers'],
  [4, '4460', 'Profit shares (dividends) payable'],
  [4, '4431', 'Payables to self-employed and subcontractors'],
  [4, '4481', 'Salaries payable'],
  [4, '4482', 'Income tax (GPM) payable'],
  [4, '4483', 'Sodra payable'],
  [4, '4484', 'Holiday pay reserve'],
  [4, '4485', 'Foreign taxes and insurance payable'],
  [4, '4486', 'Owed to workers for expense reports'],
  [4, '4492', 'VAT payable'],
  [4, '4495', "Owner's loan"],
  [4, '4499', 'Bank items to review'],
  [5, '5001', 'Revenue: workforce services'],
  [5, '5002', 'Revenue: subcontracted works'],
  [5, '5800', 'Other income'],
  [5, '5803', 'Currency exchange gains'],
  [6, '6001', 'Wages'],
  [6, '6002', 'Employer social insurance'],
  [6, '6003', 'Secondment daily allowances'],
  [6, '6004', 'Subcontractors and self-employed'],
  [6, '6005', 'Materials'],
  [6, '6006', 'Housing'],
  [6, '6007', 'Flights and travel'],
  [6, '6008', 'Cars, leases and fuel'],
  [6, '6009', 'Holiday pay reserve'],
  [6, '6011', 'Payouts to MB members'],
  [6, '6110', 'Office, phone and software'],
  [6, '6120', 'Insurance'],
  [6, '6130', 'Bank fees'],
  [6, '6190', 'Other costs'],
  [6, '6300', 'Depreciation'],
  [6, '6803', 'Currency exchange losses']
];
const GCLS = { 1: 'Non-current assets', 2: 'Current assets', 3: 'Equity', 4: 'Liabilities', 5: 'Income', 6: 'Expenses' };
const accN = c => {
  const a = COA.find(x => x[1] === c);
  return a ? a[2] : c;
};
const CCAT = {
  Housing: '6006',
  Cars: '6008',
  Fuel: '6008',
  Subcontractor: '6004',
  Materials: '6005',
  Flights: '6007',
  Travel: '6007',
  Insurance: '6120',
  Office: '6110',
  'Bank fees': '6130',
  Software: '6110',
  Tools: '6190',
  Other: '6190'
};
const BKACC = {
  income: '5800',
  salary: '4481',
  gpm: '4482',
  sodra: '4483',
  vat: '4492',
  rent: '6006',
  flights: '6007',
  fuel: '6008',
  car: '6008',
  materials: '6005',
  sub: '6004',
  fees: '6130',
  insurance: '6120',
  office: '6110',
  owner: '4495',
  loan: '4210',
  other: '6190',
  expenses: '4486'
};
const GSRC = {
  inv: 'Sales invoice',
  ipay: 'Invoice paid',
  pay: 'Payslip',
  ppay: 'Pay paid',
  adv: 'Advance paid',
  bill: 'Supplier bill',
  bpay: 'Bill paid',
  fl: 'Flight',
  fpay: 'Flight paid',
  bank: 'Bank',
  man: 'Manual entry',
  cash: 'Cash slip',
  exp: 'Expense report',
  fa: 'Fixed asset',
  dep: 'Depreciation',
  hol: 'Holiday reserve',
  fx: 'Currency',
  own: 'Owner payout'
};
const ct = x => Math.round((+x || 0) * 100);
const gAcc = a =>
  String(a == null ? '' : a)
    .replace(/[^0-9A-Za-z._-]/g, '')
    .slice(0, 16) || '0000';
function glEntry(date, src, ref, memo, L) {
  // A minus amount (a credit note, a refund) is booked on the other side.
  const lines = L.map(([a, dr, cr]) => {
    const n = ct(dr) - ct(cr);
    return [gAcc(a), n > 0 ? n : 0, n < 0 ? -n : 0];
  }).filter(l => l[1] || l[2]);
  const d = lines.reduce((s, l) => s + l[1] - l[2], 0);
  const o = { id: src + '-' + ref, date: String(date || '').slice(0, 10), src, ref, memo, lines };
  if (d && lines.length) {
    const fix = d > 0 ? '5800' : '6190';
    lines.push([fix, d < 0 ? -d : 0, d > 0 ? d : 0]);
    o.fix = d;
  }
  return o;
}
function glBuild() {
  const E = [];
  const yr = x => String(x || '');
  D.invoices
    .filter(i => i.status && i.status !== 'draft' && i.issued)
    .forEach(i => {
      const c = invCalc(i);
      const cl = by('clients', i.clientId);
      const p = by('projects', i.projectId);
      const t = p ? ptype(p) : (cl && cl.type) || 'recruitment';
      const ret = c.ret || 0;
      E.push(
        glEntry(i.issued, 'inv', i.id, `${i.number} · ${cl ? cl.name : ''}`, [
          ['2410', c.total, 0],
          ['2412', ret, 0],
          [t === 'subcontracting' ? '5002' : '5001', 0, c.rev],
          ['4492', 0, c.vat]
        ])
      );
      const pd = i.status === 'paid' ? +i.paidAmt || c.total : +i.paidAmt || 0;
      if (pd)
        E.push(
          glEntry(i.paidOn || [i.due || i.issued, today].sort()[0], 'ipay', i.id, `${i.number} · ${cl ? cl.name : ''}`, [
            ['2710', pd, 0],
            ['2410', 0, pd]
          ])
        );
    });
  D.payslips.forEach(p => {
    const c = pay(p);
    const w = by('workers', p.workerId);
    const nm = w ? wn(w) : '';
    const d =
      p.period + '-' + String(new Date(Date.UTC(+p.period.slice(0, 4), +p.period.slice(5, 7), 0)).getUTCDate()).padStart(2, '0');
    if (c.prof === 'sub') {
      const rc = c.vm === 'rc',
        vat = c.vat || 0,
        self = rc ? r2((c.gross * (+COMP().vatRate || 21)) / 100) : 0;
      E.push(
        glEntry(d, 'pay', p.id, `${p.docNo || 'Self-billing'} · ${nm}`, [
          ['6004', c.gross, 0],
          ['2441', vat + self, 0],
          ['4492', 0, self],
          ['4482', 0, c.gpm || 0],
          [ADV_ACC, 0, advInPay(p)],
          ['5800', 0, r2((c.ded || 0) - advInPay(p))],
          ['4431', 0, r2(c.gross + vat - (c.gpm || 0) - (c.ded || 0))]
        ])
      );
      if (p.status === 'paid')
        E.push(
          glEntry(p.paidOn || d, 'ppay', p.id, nm, [
            ['4431', c.net, 0],
            ['2710', 0, c.net]
          ])
        );
      return;
    }
    const fin = c.prof === 'fin' || c.prof === 'std'; // taxes owed abroad, not to VMI and Sodra
    const gpm = fin ? 0 : c.gpm || 0,
      sod = fin ? 0 : r2((c.vsd || 0) + (c.psd || 0)),
      oth = fin ? c.tax : r2(c.tax - gpm - sod);
    E.push(
      glEntry(d, 'pay', p.id, `Pay ${fm(p.period)} · ${nm}`, [
        ['6001', r2(c.gross - (c.allow || 0)), 0],
        ['6003', c.allow || 0, 0],
        ['4482', 0, gpm],
        ['4483', 0, sod],
        ['4485', 0, oth],
        [ADV_ACC, 0, advInPay(p)],
        ['5800', 0, r2((c.ded || 0) - advInPay(p))],
        ['4481', 0, c.net],
        ['6002', c.emp || 0, 0],
        [fin ? '4485' : '4483', 0, c.emp || 0]
      ])
    );
    if (p.status === 'paid')
      E.push(
        glEntry(p.paidOn || d, 'ppay', p.id, nm, [
          ['4481', c.net, 0],
          ['2710', 0, c.net]
        ])
      );
  });
  // Advances paid by bank. A cash one is booked by its cash slip.
  D.advances
    .filter(a => a.status === 'paid' && a.how !== 'cash')
    .forEach(a =>
      E.push(
        glEntry(a.paidOn, 'adv', a.id, `${a.no || ''} · ${wname(a.workerId)}`, [
          [ADV_ACC, +a.amount, 0],
          ['2710', 0, +a.amount]
        ])
      )
    );
  D.costs.forEach(x => {
    if (!x.date) return;
    const v = cVat(x);
    const acc = CCAT[x.category] || '6190';
    const tot = r2(v.net + v.vat);
    E.push(
      glEntry(x.date, 'bill', x.id, `${x.supplier || ''}${x.ref ? ' · ' + x.ref : ''}`, [
        [acc, v.net, 0],
        ['2441', r2(v.vat + v.self), 0],
        ['4492', 0, r2(v.self)],
        [x.category === 'Subcontractor' ? '4431' : '4430', 0, tot]
      ])
    );
    if (x.status === 'paid')
      E.push(
        glEntry(x.paidOn || [x.due || x.date, today].sort()[0], 'bpay', x.id, x.supplier || '', [
          [x.category === 'Subcontractor' ? '4431' : '4430', tot, 0],
          ['2710', 0, tot]
        ])
      );
  });
  D.flights.forEach(f => {
    const c = +f.cost || 0;
    if (!c) return;
    const dt = f.bookedOn || f.date;
    E.push(
      glEntry(dt, 'fl', f.id, `${f.airline || 'Flight'} · ${wname(f.workerId)}`, [
        ['6007', c, 0],
        ['4430', 0, c]
      ])
    );
    if (f.paid)
      E.push(
        glEntry(f.paidOn || dt, 'fpay', f.id, f.airline || '', [
          ['4430', c, 0],
          ['2710', 0, c]
        ])
      );
  });
  D.bank
    .filter(b => !b.mt && b.cat !== 'transfer')
    .forEach(b => {
      const a = +b.amount || 0;
      const acc = BKACC[b.cat] || '4499';
      const m = `${b.name || ''}${b.text ? ' · ' + b.text : ''}`.slice(0, 90);
      E.push(
        glEntry(
          b.date,
          'bank',
          b.id,
          m,
          a >= 0
            ? [
                ['2710', a, 0],
                [acc, 0, a]
              ]
            : [
                [acc, -a, 0],
                ['2710', 0, -a]
              ]
        )
      );
    });
  glAssetE(E);
  glMoreE(E); // holiday reserve and currencies
  (D.journal || []).forEach(j =>
    E.push(
      glEntry(
        j.date,
        ['cash', 'exp', 'own'].includes(j.kind) ? j.kind : 'man',
        j.id,
        j.memo || '',
        (j.lines || []).map(l => [l.acc, +l.dr || 0, +l.cr || 0])
      )
    )
  );
  return E.filter(x => x.date && x.lines.length).sort((a, b) =>
    a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1
  );
}
function glBal(E, from, to) {
  const B = {};
  E.forEach(x => {
    if ((from && x.date < from) || (to && x.date > to)) return;
    x.lines.forEach(([a, dr, cr]) => {
      const b = B[a] || (B[a] = { dr: 0, cr: 0 });
      b.dr += dr;
      b.cr += cr;
    });
  });
  return B;
}
const gEur = c => eur(c / 100);
const glRange = () => {
  const y = F.gly || today.slice(0, 4),
    m = F.glm || '';
  return m ? [m + '-01', m + '-31', fm(m)] : [y + '-01-01', y + '-12-31', y];
};
P.ledger = () => {
  const E = glBuild();
  const tab = F.glt || 'tb';
  const y = F.gly || today.slice(0, 4);
  if (F.glm && !F.glm.startsWith(y)) F.glm = '';
  const [from, to, lbl] = glRange();
  const years = [...new Set([today.slice(0, 4), ...E.map(x => x.date.slice(0, 4))])].sort().reverse();
  const months = [...new Set(E.filter(x => x.date.startsWith(y)).map(x => x.date.slice(0, 7)))].sort().reverse();
  const B = glBal(E, from, to);
  const Y = glBal(E, y + '-01-01', to);
  const OPEN = glBal(E, '', String(+y - 1) + '-12-31');
  const inc = -sum(
      Object.keys(Y).filter(a => a[0] === '5'),
      a => Y[a].dr - Y[a].cr
    ),
    exp = sum(
      Object.keys(Y).filter(a => a[0] === '6'),
      a => Y[a].dr - Y[a].cr
    );
  const bank = sum(['2710', '2720'], a => {
    const z = glBal(E, '', to)[a];
    return z ? z.dr - z.cr : 0;
  });
  const rv = glBal(E, '', to)['4499'];
  const toRev = D.bank.filter(b => !b.mt && !b.cat).length;
  const ctl = `<select data-f="gly" id="f-gly">${opt(
    years.map(z => [z, z]),
    y
  )}</select><select data-f="glm" id="f-glm">${opt(
    months.map(z => [z, fm(z)]),
    F.glm || '',
    'Whole year'
  )}</select>`;
  const tabs = `<div class="tabs gltabs" role="tablist">${[
    ['tb', 'Trial balance'],
    ['pl', 'Profit and loss'],
    ['bs', 'Balance sheet'],
    ['cf', 'Cash flow'],
    ['bud', 'Budget'],
    ['jr', 'Journal'],
    ['debt', 'Debts'],
    ['cash', 'Cash book'],
    ['exp', 'Expense reports'],
    ['rec', 'Repeating'],
    ['hol', 'Holiday reserve'],
    ['own', 'Owner payouts'],
    ['fx', 'Currencies'],
    ['vat', 'VAT and i.SAF'],
    ['fa', 'Fixed assets'],
    ['ye', 'Year-end'],
    ['coa', 'Chart of accounts']
  ]
    .map(
      ([k, l]) =>
        `<button role="tab" aria-selected="${tab === k}" class="${tab === k ? 'on' : ''}" data-a="glTab" data-t="${k}">${l}</button>`
    )
    .join('')}</div>`;
  let body = '';
  if (tab === 'tb') {
    const acc = COA.map(a => a[1]).concat(Object.keys(B).filter(k => !COA.some(a => a[1] === k)));
    const rows = acc
      .filter(a => B[a])
      .map(a => {
        const b = B[a];
        const n = b.dr - b.cr;
        return `<tr><td><b>${e(a)}</b> <span>${e(accN(a))}</span></td><td class="num">${b.dr ? gEur(b.dr) : ''}</td><td class="num">${b.cr ? gEur(b.cr) : ''}</td><td class="num"><b>${n >= 0 ? gEur(n) + ' Dr' : gEur(-n) + ' Cr'}</b></td><td><div class="acts"><button class="sm" data-a="glAcc" data-c="${e(a)}">Account card</button></div></td></tr>`;
      });
    const td = sum(Object.values(B), b => b.dr),
      tc = sum(Object.values(B), b => b.cr);
    body = tbl(
      ['Account', '#Debit', '#Credit', '#Balance', ''],
      [
        ...rows,
        ...(rows.length
          ? [
              `<tr class="tot"><td><b>Total</b>${td === tc ? ' <span class="pill g">Balanced</span>' : ' <span class="pill r">Not balanced</span>'}</td><td class="num"><b>${gEur(td)}</b></td><td class="num"><b>${gEur(tc)}</b></td><td></td><td></td></tr>`
            ]
          : [])
      ],
      'stack',
      'No postings in this period.'
    );
  }
  if (tab === 'pl') {
    const R = B;
    const ln = (c, neg) =>
      Object.keys(R)
        .filter(a => a[0] === c)
        .sort()
        .map(a => {
          const v = (R[a].dr - R[a].cr) * (neg ? -1 : 1);
          return `<tr><td>${e(a)} <span>${e(accN(a))}</span></td><td class="num">${gEur(v)}</td></tr>`;
        })
        .join('');
    const I = -sum(
        Object.keys(R).filter(a => a[0] === '5'),
        a => R[a].dr - R[a].cr
      ),
      X = sum(
        Object.keys(R).filter(a => a[0] === '6'),
        a => R[a].dr - R[a].cr
      );
    body = `<div class="grid c2"><div class="card"><h2>Income</h2><div class="tbl"><table class="fs"><tbody>${ln('5', 1) || '<tr><td class="note">None</td><td></td></tr>'}<tr class="tot"><td><b>Total income</b></td><td class="num"><b>${gEur(I)}</b></td></tr></tbody></table></div></div>
  <div class="card"><h2>Expenses</h2><div class="tbl"><table class="fs"><tbody>${ln('6') || '<tr><td class="note">None</td><td></td></tr>'}<tr class="tot"><td><b>Total expenses</b></td><td class="num"><b>${gEur(X)}</b></td></tr></tbody></table></div></div></div>
  <div class="card sec glres"><span>${I - X >= 0 ? 'Profit' : 'Loss'} for ${e(lbl)}, before profit tax</span><b class="${I - X < 0 ? 'neg' : ''}">${gEur(I - X)}</b></div>`;
  }
  if (tab === 'bs') {
    const C = glBal(E, '', to);
    const v = a => (C[a] ? C[a].dr - C[a].cr : 0);
    const res = -sum(
      Object.keys(C).filter(a => a[0] === '5' || a[0] === '6'),
      a => C[a].dr - C[a].cr
    );
    const prior = -sum(
      Object.keys(C).filter(a => a[0] === '5' || a[0] === '6'),
      a => {
        const o = OPEN[a];
        return o ? o.dr - o.cr : 0;
      }
    );
    const sec = (t, cls, neg, keep) => {
      const ks = Object.keys(C)
        .filter(a => cls.includes(a[0]) && v(a))
        .sort();
      if (!ks.length && !keep) return '';
      return (
        `<tr class="grp"><td colspan="2"><b>${t}</b></td></tr>` +
        ks
          .map(a => `<tr><td>${e(a)} <span>${e(accN(a))}</span></td><td class="num">${gEur(neg ? -v(a) : v(a))}</td></tr>`)
          .join('')
      );
    };
    const A = sum(
        Object.keys(C).filter(a => '12'.includes(a[0])),
        v
      ),
      Lb = -sum(
        Object.keys(C).filter(a => a[0] === '4'),
        v
      ),
      Eq = -sum(
        Object.keys(C).filter(a => a[0] === '3'),
        v
      );
    body = `<div class="grid c2"><div class="card"><h2>Assets</h2><div class="tbl"><table class="fs"><tbody>${sec('Non-current assets', '1')}${sec('Current assets', '2')}<tr class="tot"><td><b>Total assets</b></td><td class="num"><b>${gEur(A)}</b></td></tr></tbody></table></div></div>
  <div class="card"><h2>Equity and liabilities</h2><div class="tbl"><table class="fs"><tbody>${sec('Equity', '3', 1, 1)}<tr><td>Retained earnings, earlier years</td><td class="num">${gEur(prior)}</td></tr><tr><td>Profit or loss this year</td><td class="num">${gEur(res - prior)}</td></tr>${sec('Liabilities', '4', 1)}<tr class="tot"><td><b>Total equity and liabilities</b></td><td class="num"><b>${gEur(Eq + res + Lb)}</b></td></tr></tbody></table></div></div></div>
  ${Math.abs(A - (Eq + res + Lb)) > 0 ? `<p class="note neg">Assets and equity plus liabilities differ by ${gEur(A - (Eq + res + Lb))}.</p>` : `<p class="note">Balanced on ${fd(to > today ? today : to)}. Opening balances from before the app (bank, capital, old debts) can be added as a manual entry.</p>`}`;
  }
  if (tab === 'jr' && F.gla) body = glCardHtml(E, F.gla, from, to);
  if (tab === 'jr' && !F.gla) {
    const fa = '';
    const L = E.filter(x => x.date >= from && x.date <= to && (!fa || x.lines.some(l => l[0] === fa))).reverse();
    const lim = F.gll || 60;
    body =
      `${fa ? `<div class="banner">Showing entries on ${e(fa)} <span>${e(accN(fa))}</span> <button class="sm" data-a="glAcc" data-c="">Show all</button></div>` : ''}` +
      tbl(
        ['Date', 'Entry', 'Debit', 'Credit', '#Amount'],
        L.slice(0, lim).map(x => {
          const dr = x.lines.filter(l => l[1]),
            cr = x.lines.filter(l => l[2]);
          return `<tr><td class="nw">${fd(x.date)}</td><td><b>${e(GSRC[x.src] || x.src)}</b><small>${e(x.memo)}</small></td><td><small>${dr.map(l => `${e(l[0])} <span>${e(accN(l[0]))}</span> ${gEur(l[1])}`).join('<br>')}</small></td><td><small>${cr.map(l => `${e(l[0])} <span>${e(accN(l[0]))}</span> ${gEur(l[2])}`).join('<br>')}</small></td><td class="num">${gEur(sum(dr, l => l[1]))}${x.src === 'man' && perm('payslips.manage') ? `<div class="acts" style="justify-content:flex-end;margin-top:4px"><button class="sm" data-a="glEdit" data-id="${e(x.ref)}">Edit</button></div>` : ''}</td></tr>`;
        }),
        'stack jrn',
        'No entries in this period.'
      ) +
      (L.length > lim
        ? `<div class="acts" style="margin-top:10px"><button class="sm" data-a="glMore">Show ${pl(Math.min(60, L.length - lim), 'more entry', 'more entries')}</button></div>`
        : '');
  }
  if (tab === 'debt') body = glDebts();
  if (tab === 'cash') body = glCash();
  if (tab === 'exp') body = glExp();
  if (tab === 'cf') body = glCf();
  if (tab === 'bud') body = glBud();
  if (tab === 'rec') body = glRec();
  if (tab === 'hol') body = glHol();
  if (tab === 'own') body = glOwn();
  if (tab === 'fx') body = glFx();
  if (tab === 'vat') body = glVat();
  if (tab === 'fa') body = glAssets();
  if (tab === 'ye') body = glYear();
  if (tab === 'coa')
    body = `<div class="grid c2">${[1, 2, 3, 4, 5, 6]
      .map(
        k =>
          `<div class="card"><h3>${k} · ${GCLS[k]}</h3><div class="list">${COA.filter(a => a[0] === k)
            .map(a => `<div><span><b>${a[1]}</b> ${e(a[2])}</span></div>`)
            .join('')}</div></div>`
      )
      .join(
        ''
      )}</div><p class="note sec">Simplified from the Lithuanian sample chart of accounts. Ask your accountant to check the numbers before the first year-end.</p>`;
  return (
    head(
      'Accounts',
      `Double-entry books built from your invoices, payslips, bills, flights and bank. ${e(lbl)}.`,
      `${ctl}<button data-a="glCsv">${ic('down')}Export (CSV)</button>${perm('payslips.manage') ? `<button class="pri" data-a="glNew">${ic('plus')}Manual entry</button>` : ''}`
    ) +
    (S.ro
      ? `<div class="banner sec">Read-only login: you can look at everything and download, but not change anything.</div>`
      : '') +
    (perm('payslips.manage') && tab !== 'rec' && recAllDue().length
      ? `<div class="banner sec">${pl(recAllDue().length, 'repeating invoice or bill is', 'repeating invoices or bills are')} due. <button class="sm pri" data-a="recMakeAll">Make them now</button> <button class="sm" data-a="glTab" data-t="rec">Show</button></div>`
      : '') +
    `<div class="grid k4">${kpi('Income this year', eur(inc / 100), y, 0, 'up')}${kpi('Expenses this year', eur(exp / 100), y, 0, 'coins')}${kpi(inc - exp >= 0 ? 'Profit this year' : 'Loss this year', eur((inc - exp) / 100), 'before profit tax', 0, 'chart')}${kpi('Bank by the books', eur(bank / 100), toRev || (rv && rv.dr !== rv.cr) ? pl(toRev, 'bank item to sort', 'bank items to sort') : 'all bank items sorted', !!toRev, 'wallet')}</div>` +
    tabs +
    body
  );
};
function glForm(j) {
  const x = j || {
    date: today,
    memo: '',
    lines: [
      { acc: '', dr: '', cr: '' },
      { acc: '', dr: '', cr: '' }
    ]
  };
  const ao = COA.map(a => [a[1], a[1] + ' ' + a[2]]);
  const N = Math.max(4, (x.lines || []).length + 1);
  const f = [
    { k: 'date', t: 'date', l: 'Date', req: 1 },
    { k: 'memo', l: 'What it is', req: 1 },
    ...Array.from({ length: N }, (_, i) => [
      { t: 'h', l: 'Line ' + (i + 1) },
      { k: 'a' + i, t: 'select', l: 'Account', o: ao, blank: '—' },
      { k: 'd' + i, t: 'number', l: 'Debit €', step: '0.01' },
      { k: 'c' + i, t: 'number', l: 'Credit €', step: '0.01' }
    ]).flat()
  ];
  const v = { date: x.date, memo: x.memo };
  (x.lines || []).forEach((l, i) => {
    v['a' + i] = l.acc;
    v['d' + i] = l.dr || '';
    v['c' + i] = l.cr || '';
  });
  form(
    j ? 'Edit manual entry' : 'Manual entry',
    f,
    v,
    async o => {
      const L = Array.from({ length: N }, (_, i) => ({ acc: o['a' + i], dr: +o['d' + i] || 0, cr: +o['c' + i] || 0 })).filter(
        l => l.acc && (l.dr || l.cr)
      );
      if (L.length < 2) {
        toast('Add at least two lines');
        return false;
      }
      const d = sum(L, l => ct(l.dr)) - sum(L, l => ct(l.cr));
      if (d) {
        toast('Debits and credits differ by ' + eur(Math.abs(d) / 100));
        return false;
      }
      if (closeDoc(o.date.slice(0, 7)).closedAt) {
        toast(fm(o.date.slice(0, 7)) + ' is closed');
        return false;
      }
      await put('journal', {
        ...(j || {}),
        id: j ? j.id : uid('je'),
        date: o.date,
        memo: o.memo,
        lines: L,
        by: whoName(),
        at: new Date().toISOString()
      });
      toast('Entry saved');
    },
    j
      ? `<button type="button" class="no" data-a="del" data-col="journal" data-id="${e(j.id)}" style="margin-right:auto">Delete</button>`
      : '<p class="note" style="margin:0 auto 0 0;max-width:320px">Use it for opening balances, owner money, loans, depreciation or corrections.</p>',
    1
  );
}
function glCsv() {
  const E = glBuild();
  const [from, to, lbl] = glRange();
  const rows = [['Date', 'Entry', 'Reference', 'Description', 'Account', 'Account name', 'Debit', 'Credit']];
  E.filter(x => x.date >= from && x.date <= to).forEach(x =>
    x.lines.forEach(l =>
      rows.push([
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
  saveText('journal_' + String(lbl).replace(/\W+/g, '_') + '.csv', csv(rows));
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  glTab: d => {
    F.glt = d.t;
    F.gll = 0;
    render();
  },
  glAcc: d => {
    F.gla = d.c;
    F.glt = 'jr';
    F.gll = 0;
    render();
  },
  glMore: () => {
    F.gll = (F.gll || 60) + 60;
    render();
  },
  glNew: () => glForm(null),
  glEdit: d => glForm((D.journal || []).find(j => j.id === d.id)),
  glCsv: () => glCsv()
});
