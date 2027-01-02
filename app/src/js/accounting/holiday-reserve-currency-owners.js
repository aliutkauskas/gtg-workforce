/*
 * accounting/holiday-reserve-currency-owners.js
 * Three parts of the books that are worked out from other records (Alan, 18 Dec 2026):
 * - Holiday reserve (atostoginių kaupiniai): every month each employee earns holiday days; their value is booked as a
 *   cost and a reserve, and holiday pay that is paid out uses the reserve up again.
 * - Currencies: an invoice or bill in another currency keeps its euro amount from the day it was issued; at each
 *   month-end with rates entered, what is still open is valued again and the difference booked (and turned back the
 *   next day). When it is paid, the difference to what really came in or went out is booked.
 * - Owner payouts: profit shares (dividends) with 15% income tax held back, payouts to MB members, and the owner's
 *   loan paid back.
 * The postings go into the general ledger through glMoreE(), called from glBuild().
 */
// ---------- holiday reserve ----------
// Employees on the Lithuanian payroll (LT and A1 posted workers) earn holidays. 20 working days a year (5-day week),
// or the worker's own number of days a year.
const HOLP = ['lt', 'a1'];
const holYear = w => +(w && w.holDays) || 20;
let HOLC = null;
// One line per payslip: days earned and taken, the value earned, the value used, employer Sodra included.
function holRows() {
  const key = D.payslips.length + ':' + D.workers.length + ':' + (D.payslips[D.payslips.length - 1] || {}).id;
  if (HOLC && HOLC.key === key && Date.now() - HOLC.t < 800) return HOLC.rows; // glBuild runs a few times for one page
  const rows = [];
  D.payslips.forEach(p => {
    const w = by('workers', p.workerId);
    if (!w || !p.period) return;
    const c = pay(p);
    if (!HOLP.includes(c.prof)) return;
    const er = 1 + (empRate(w) || 0);
    const base = c.lt ? c.lt.base : (c.a1 && c.a1.base) || c.gross;
    const vdu = (c.lv && c.lv.vdu) || vduDay(w, p.period, base);
    const days = holYear(w) / 12;
    const taken = (c.lv && +c.lv.hd) || 0;
    rows.push({
      id: p.id,
      workerId: w.id,
      name: wn(w),
      per: p.period,
      date: mEnd(p.period),
      days,
      taken,
      vdu,
      earn: r2(days * vdu * er),
      used: r2(((c.lv && c.lv.holPay) || 0) * er)
    });
  });
  HOLC = { key, t: Date.now(), rows };
  return rows;
}
function holE(E) {
  holRows().forEach(r => {
    const n = r2(r.earn - r.used);
    if (n)
      E.push(
        glEntry(r.date, 'hol', r.id, `Holiday reserve ${fm(r.per)} · ${r.name}`, [
          ['6009', n, 0],
          ['4484', 0, n]
        ])
      );
  });
}
function glHol() {
  const [from, to, lbl] = glRange();
  const R = holRows().filter(r => r.date <= to);
  const W = {};
  R.forEach(r => {
    const x = (W[r.workerId] = W[r.workerId] || { name: r.name, days: 0, taken: 0, val: 0, vdu: 0, per: '', inP: 0 });
    x.days += r.days;
    x.taken += r.taken;
    x.val = r2(x.val + r.earn - r.used);
    if (r.date >= from) x.inP = r2(x.inP + r.earn - r.used);
    if (r.per > x.per) {
      x.per = r.per;
      x.vdu = r.vdu;
    }
  });
  const L = Object.values(W).sort((a, b) => a.name.localeCompare(b.name));
  const tot = r2(sum(L, x => x.val));
  const rows = L.map(
    x =>
      `<tr><td><b>${e(x.name)}</b><small>last payslip ${e(fm(x.per))}</small></td><td class="num">${holN(x.days)}</td><td class="num">${holN(x.taken)}</td><td class="num"><b class="${x.days - x.taken < 0 ? 'neg' : ''}">${holN(x.days - x.taken)}</b></td><td class="num">${eur(x.vdu)}</td><td class="num">${eur(x.inP)}</td><td class="num"><b>${eur(x.val)}</b></td></tr>`
  );
  return (
    `<div class="card sec glres"><span>Holiday pay owed to employees on ${fd(to > today ? today : to)}<small class="note" style="display:block">Atostoginių kaupiniai: holidays earned and not taken yet, with employer Sodra.</small></span><b>${eur(tot)}</b></div>` +
    tbl(
      ['Employee', '#Days earned', '#Days taken', '#Days left', '#Daily pay (VDU)', '#Booked in ' + lbl, '#Owed now'],
      rows,
      'stack',
      'No payslips for employees on the Lithuanian payroll yet.'
    ) +
    `<div class="acts sec"><button data-a="holCsv">${ic('down')}Holiday reserve (CSV)</button></div>` +
    `<p class="note sec">Booked by itself at the end of every month from the payslips: each employee earns ${holN(20 / 12)} days a month (20 a year, or the days set on the worker), valued at their average daily pay plus employer Sodra. Holiday pay on a payslip uses the reserve up. Days carried over from before the app are not counted.</p>`
  );
}
const holN = x => (Math.round(x * 10) / 10).toLocaleString('en-GB');
function holCsv() {
  const rows = [['Employee', 'Month', 'Days earned', 'Days taken', 'Daily pay (VDU)', 'Earned €', 'Used €', 'Booked €']];
  holRows()
    .slice()
    .sort((a, b) => (a.name + a.per < b.name + b.per ? -1 : 1))
    .forEach(r => rows.push([r.name, r.per, n2(r.days), n2(r.taken), n2(r.vdu), n2(r.earn), n2(r.used), n2(r.earn - r.used)]));
  return rows;
}

// ---------- currencies ----------
const FXC = ['USD', 'GBP', 'NOK', 'SEK', 'DKK', 'PLN', 'CHF', 'CZK']; // always offered for month-end rates
const fxSet = () => by('settings', setKey('ye-fx')) || { id: setKey('ye-fx'), rates: {} };
// Units of the currency for 1 euro at the end of the month (as the ECB and the Bank of Lithuania give them).
const fxRate = (m, cur) => +(((fxSet().rates || {})[m] || {})[cur] || 0);
// Documents in another currency: client invoices (r) and supplier bills (p), with the euro amount booked when issued.
function fxDocs() {
  const L = [];
  D.invoices
    .filter(i => i.fxCur && +i.fxAmt && i.status && i.status !== 'draft' && i.issued)
    .forEach(i => {
      const c = invCalc(i);
      L.push({
        k: 'r',
        id: i.id,
        col: 'invoices',
        no: i.number || '',
        who: cname(i.clientId),
        date: i.issued,
        cur: i.fxCur,
        amt: +i.fxAmt,
        eur: c.total,
        paid: i.status === 'paid',
        paidOn: i.paidOn || '',
        got: i.status === 'paid' ? +i.paidAmt || c.total : 0,
        acc: '2410'
      });
    });
  D.costs
    .filter(x => x.fxCur && +x.fxAmt && x.date)
    .forEach(x => {
      const v = cVat(x);
      L.push({
        k: 'p',
        id: x.id,
        col: 'costs',
        no: x.ref || '',
        who: x.supplier || '',
        date: x.date,
        cur: x.fxCur,
        amt: +x.fxAmt,
        eur: r2(v.net + v.vat),
        paid: x.status === 'paid',
        paidOn: x.paidOn || '',
        got: x.status === 'paid' ? +x.fxEur || r2(v.net + v.vat) : 0,
        acc: x.category === 'Subcontractor' ? '4431' : '4430'
      });
    });
  return L.sort((a, b) => (a.date < b.date ? 1 : -1));
}
// The euro value of what is still open at the month-end rate, against the euro amount in the books.
function fxRevalue(d, m) {
  const end = mEnd(m);
  if (d.date > end || (d.paid && (d.paidOn || d.date) <= end)) return null;
  const r = fxRate(m, d.cur);
  if (!r) return null;
  const now = r2(d.amt / r);
  return { now, diff: r2(now - d.eur) };
}
function fxE(E) {
  const ms = Object.keys(fxSet().rates || {}).sort();
  fxDocs().forEach(d => {
    ms.forEach(m => {
      const v = fxRevalue(d, m);
      if (!v || !v.diff) return;
      // A receivable worth more is a gain, a payable worth more is a loss.
      const gain = d.k === 'r' ? v.diff > 0 : v.diff < 0;
      const a = Math.abs(v.diff);
      const L =
        d.k === 'r'
          ? gain
            ? [
                [d.acc, a, 0],
                ['5803', 0, a]
              ]
            : [
                ['6803', a, 0],
                [d.acc, 0, a]
              ]
          : gain
            ? [
                [d.acc, a, 0],
                ['5803', 0, a]
              ]
            : [
                ['6803', a, 0],
                [d.acc, 0, a]
              ];
      const memo = `${d.no} · ${d.who} · ${d.cur} at ${fxRate(m, d.cur)}`;
      E.push(glEntry(mEnd(m), 'fx', d.id + '@' + m, 'Revalued ' + memo, L));
      // Turned back on the first day of the next month, so the next valuation starts from the booked amount again.
      E.push(
        glEntry(
          addDays(mEnd(m), 1),
          'fx',
          d.id + '@' + m + '-back',
          'Turned back: ' + memo,
          L.map(([x, dr, cr]) => [x, cr, dr])
        )
      );
    });
    // Paid: what really came in (or went out) against the booked euro amount.
    if (d.paid && d.got && Math.abs(d.got - d.eur) >= 0.01) {
      const diff = r2(d.got - d.eur),
        a = Math.abs(diff),
        on = d.paidOn || d.date;
      if (d.k === 'r')
        E.push(
          glEntry(
            on,
            'fx',
            d.id + '@paid',
            `Exchange difference · ${d.no} · ${d.who}`,
            diff > 0
              ? [
                  [d.acc, a, 0],
                  ['5803', 0, a]
                ]
              : [
                  ['6803', a, 0],
                  [d.acc, 0, a]
                ]
          )
        );
      else
        E.push(
          glEntry(
            on,
            'fx',
            d.id + '@paid',
            `Exchange difference · ${d.no} · ${d.who}`,
            diff > 0
              ? [
                  ['6803', a, 0],
                  ['2710', 0, a]
                ]
              : [
                  ['2710', a, 0],
                  ['5803', 0, a]
                ]
          )
        );
    }
  });
}
function glFx() {
  const L = fxDocs();
  const S_ = fxSet().rates || {};
  const ms = Object.keys(S_).sort().reverse();
  const curs = [...new Set(L.map(d => d.cur))];
  const last = cur => {
    const m = ms.find(x => +(S_[x] || {})[cur]);
    return m ? [m, +S_[m][cur]] : null;
  };
  const rateRows = ms.map(
    m =>
      `<tr><td><b>${e(fm(m))}</b></td><td>${Object.entries(S_[m] || {})
        .filter(([, v]) => +v)
        .map(([c, v]) => `${e(c)} ${e(String(v))}`)
        .join(
          ' · '
        )}</td><td>${perm('payslips.manage') && !closeDoc(m).closedAt ? `<div class="acts"><button class="sm" data-a="fxRate" data-m="${e(m)}">Edit</button></div>` : ''}</td></tr>`
  );
  const docRows = L.map(d => {
    const lr = last(d.cur);
    const v = lr && !d.paid ? { now: r2(d.amt / lr[1]) } : null;
    const diff = d.paid ? r2(d.got - d.eur) * (d.k === 'r' ? 1 : -1) : v ? r2(v.now - d.eur) * (d.k === 'r' ? 1 : -1) : 0;
    return `<tr><td class="nw">${fd(d.date)}</td><td><b>${e(d.no || '—')}</b><small>${d.k === 'r' ? 'Client invoice' : 'Supplier bill'} · ${e(d.who)}</small></td><td class="num">${e(d.cur)} ${n2(d.amt)}</td><td class="num">${eur(d.eur)}<small>rate ${n4(d.amt / (d.eur || 1))}</small></td><td class="num">${d.paid ? `${eur(d.got)}<small>paid ${fd(d.paidOn || d.date)}</small>` : v ? `${eur(v.now)}<small>at ${fm(lr[0])} rate</small>` : '<small>no rate yet</small>'}</td><td class="num"><b class="${diff < 0 ? 'neg' : ''}">${diff ? (diff > 0 ? '+' : '') + eur(diff) : '—'}</b></td><td>${perm('payslips.manage') ? `<div class="acts"><button class="sm" data-a="fxDoc" data-col="${d.col}" data-id="${e(d.id)}">Edit</button></div>` : ''}</td></tr>`;
  });
  const need = curs.filter(c => !fxRate(prevMo(thisMonth), c));
  return (
    (need.length
      ? `<div class="banner sec">Enter the ${fm(prevMo(thisMonth))} month-end rate for ${need.join(', ')} so open documents are valued again.</div>`
      : '') +
    (perm('payslips.manage')
      ? `<div class="acts sec"><button class="pri" data-a="fxDoc">${ic('plus')}Invoice or bill in another currency</button><button data-a="fxRate">${ic('plus')}Month-end rates</button></div>`
      : '') +
    `<div class="card sec"><h2>Documents in other currencies</h2>${tbl(['Date', 'Document', '#Amount', '#Booked in €', '#Now in €', '#Gain or loss', ''], docRows, 'stack', 'None yet. Everything is in euros.')}</div>` +
    `<div class="card sec"><h2>Month-end rates</h2>${tbl(['Month', 'Units for 1 euro', ''], rateRows, 'stack', 'No rates entered yet.')}</div>` +
    `<p class="note sec">Valiutų perkainojimas. Invoices and bills are booked in euros at the rate of the day they were issued. At each month-end with a rate, what is still unpaid is valued again and the gain or loss booked; it is turned back the next day. When it is paid, the difference to the euros that really came in or went out is booked. Take the rates from the Bank of Lithuania (lb.lt) or the ECB for the last day of the month.</p>`
  );
}
const n4 = x => (Math.round(x * 10000) / 10000).toLocaleString('en-GB', { maximumFractionDigits: 4 });
async function fxRateForm(m) {
  const cur = fxSet();
  const mm = m || prevMo(thisMonth);
  const used = [...new Set([...fxDocs().map(d => d.cur), ...Object.values(cur.rates || {}).flatMap(o => Object.keys(o || {}))])];
  const list = [...new Set([...used, ...FXC])];
  const v = { m: mm, ...((cur.rates || {})[mm] || {}) };
  // The official rate of the last day is filled in for the currencies in use that have none yet.
  await Promise.all(
    used
      .filter(c => !v[c])
      .map(async c => {
        const r = mEnd(mm) <= today && (await fxGet(c, mEnd(mm)));
        if (r) v[c] = r.rate;
      })
  );
  form(
    'Month-end rates',
    [
      { k: 'm', t: 'month', l: 'Month', req: 1 },
      { t: 'h', l: 'Units of the currency for 1 euro on the last day (leave empty if not used)' },
      ...list.map(c => ({ k: c, t: 'number', l: c, step: '0.0001' }))
    ],
    v,
    async o => {
      if (closeDoc(o.m).closedAt) {
        toast(fm(o.m) + ' is closed');
        return false;
      }
      const r = {};
      list.forEach(c => {
        if (+o[c] > 0) r[c] = +o[c];
      });
      const rates = { ...(cur.rates || {}) };
      if (Object.keys(r).length) rates[o.m] = r;
      else delete rates[o.m];
      await put('settings', { ...cur, id: setKey('ye-fx'), rates });
      toast('Rates saved');
    }
  );
}
function fxDocForm(col, id) {
  const x = id ? by(col, id) : null;
  const ds = [
    ...D.invoices
      .filter(i => i.status && i.status !== 'draft' && !isFx(i.cur))
      .slice(-150)
      .map(i => ['invoices:' + i.id, `Invoice ${i.number} · ${cname(i.clientId)} · ${eur(invCalc(i).total)}`]),
    ...D.costs
      .slice(-150)
      .map(c => ['costs:' + c.id, `Bill ${c.ref || ''} · ${c.supplier || ''} · ${eur(r2(cVat(c).net + cVat(c).vat))}`])
  ];
  const v = x ? { doc: col + ':' + id, fxCur: x.fxCur, fxAmt: x.fxAmt, fxEur: x.fxEur } : { fxCur: 'USD' };
  form(
    'Invoice or bill in another currency',
    [
      { k: 'doc', t: 'select', l: 'Which document', o: ds, req: 1, full: 1 },
      { k: 'fxCur', t: 'select', l: 'Currency', o: CURO.slice(1), req: 1 },
      { k: 'fxAmt', t: 'number', l: 'Total in that currency (with VAT)', req: 1 },
      {
        k: 'fxEur',
        t: 'number',
        l: 'Bills only: euros that really left the bank',
        hint: 'Fill in once it is paid. For client invoices, the euros received are the paid amount on the invoice.'
      }
    ],
    v,
    async o => {
      const [c, i] = String(o.doc).split(':');
      const d = by(c, i);
      if (!d) return false;
      const dt = c === 'invoices' ? d.issued : d.date;
      if (dt && closeDoc(dt.slice(0, 7)).closedAt) {
        toast(fm(dt.slice(0, 7)) + ' is closed');
        return false;
      }
      const amt = r2(+o.fxAmt || 0);
      const nw = { ...d };
      if (amt > 0) {
        nw.fxCur = o.fxCur;
        nw.fxAmt = amt;
        if (c === 'costs') nw.fxEur = +o.fxEur > 0 ? r2(+o.fxEur) : '';
      } else ['fxCur', 'fxAmt', 'fxEur'].forEach(k => delete nw[k]);
      await put(c, nw);
      toast(amt > 0 ? 'Saved' : 'Back to euros');
    },
    x ? `<p class="note" style="margin:0 auto 0 0">Set the amount to 0 to treat it as euros again.</p>` : ''
  );
}

// ---------- owner payouts: profit shares (dividends), payouts to MB members, owner's loan paid back ----------
const OWNT = {
  div: ['Profit share (dividends)', 'Pelno paskirstymas / dividendai'],
  mb: ['Payout to an MB member', 'Išmoka MB nariui'],
  loan: ["Owner's loan paid back", 'Savininko paskolos grąžinimas'],
  in: ['Owner put money in (loan)', 'Savininko paskola įmonei']
};
const DIVGPM = 15;
const ownJ = () => (D.journal || []).filter(j => j.kind === 'own').sort((a, b) => (a.date < b.date ? 1 : -1));
function ownLines(t, amt, gpm, from) {
  if (t === 'div')
    return [
      { acc: '3420', dr: amt, cr: 0 },
      { acc: from, dr: 0, cr: r2(amt - gpm) },
      { acc: '4482', dr: 0, cr: gpm }
    ];
  if (t === 'mb')
    return [
      { acc: '6011', dr: amt, cr: 0 },
      { acc: from, dr: 0, cr: amt }
    ];
  if (t === 'in')
    return [
      { acc: from, dr: amt, cr: 0 },
      { acc: '4495', dr: 0, cr: amt }
    ];
  return [
    { acc: '4495', dr: amt, cr: 0 },
    { acc: from, dr: 0, cr: amt }
  ];
}
// What an MB member pays themselves on a payout (2026): income tax 20%, Sodra 13.83% and health 6.98% on half of it
// until 30 June 2026 and on 90% from 1 July 2026. An estimate to put money aside; the member declares it.
function mbTax(amt, date) {
  const b = r2(amt * (String(date) >= '2026-07-01' ? 0.9 : 0.5));
  return { gpm: r2(amt * 0.2), vsd: r2(b * 0.1383), psd: r2(b * 0.0698) };
}
function ownForm(j) {
  const x = j || { date: today, t: 'div', from: '2710', gpmRate: DIVGPM };
  form(
    j ? 'Edit owner payout' : 'Owner payout',
    [
      {
        k: 't',
        t: 'select',
        l: 'What it is',
        o: Object.entries(OWNT).map(([k, v]) => [k, v[0] + ' · ' + v[1]]),
        req: 1,
        full: 1
      },
      { k: 'date', t: 'date', l: 'Date paid', req: 1 },
      { k: 'who', l: 'To or from (owner or member)', req: 1 },
      { k: 'amount', t: 'number', l: 'Amount before tax €', req: 1 },
      {
        k: 'gpmRate',
        t: 'number',
        l: 'Income tax held back % (profit share only)',
        hint: '15% for dividends and MB profit shares'
      },
      {
        k: 'from',
        t: 'select',
        l: 'Paid from',
        o: [
          ['2710', 'Bank'],
          ['2720', 'Cash']
        ]
      },
      { k: 'what', l: 'Decision or note', full: 1, hint: "For a profit share: the members' decision and the year of the profit" }
    ],
    x,
    async o => {
      const amt = r2(+o.amount || 0);
      if (amt <= 0) {
        toast('Type an amount above zero');
        return false;
      }
      if (closeDoc(o.date.slice(0, 7)).closedAt) {
        toast(fm(o.date.slice(0, 7)) + ' is closed');
        return false;
      }
      const gpm = o.t === 'div' ? r2((amt * (+o.gpmRate || 0)) / 100) : 0;
      await put('journal', {
        ...(j || {}),
        id: j ? j.id : uid('je'),
        kind: 'own',
        t: o.t,
        date: o.date,
        who: o.who,
        amount: amt,
        gpmRate: o.t === 'div' ? +o.gpmRate || 0 : 0,
        gpm,
        from: o.from || '2710',
        what: o.what || '',
        memo: `${OWNT[o.t][0]} · ${o.who}${o.what ? ' · ' + o.what : ''}`,
        lines: ownLines(o.t, amt, gpm, o.from || '2710'),
        by: whoName(),
        at: new Date().toISOString()
      });
      toast(gpm ? `Saved. Pay ${eur(gpm)} income tax to VMI by ${fd(addDays(mEnd(o.date.slice(0, 7)), 15))}.` : 'Saved');
    },
    j
      ? `<button type="button" class="no" data-a="del" data-col="journal" data-id="${e(j.id)}" style="margin-right:auto">Delete</button>`
      : ''
  );
}
function glOwn() {
  const [from, to, lbl] = glRange();
  const L = ownJ().filter(j => j.date >= from && j.date <= to);
  const out = L.filter(j => j.t !== 'in');
  const rows = L.map(j => {
    const t = mbTax(+j.amount || 0, j.date);
    const tax =
      j.t === 'div'
        ? `${eur(j.gpm)} held back (${j.gpmRate}%)<small>pay to VMI by ${fd(addDays(mEnd(j.date.slice(0, 7)), 15))}, GPM313</small>`
        : j.t === 'mb'
          ? `<small>The member pays about ${eur(t.gpm)} income tax, ${eur(t.vsd)} Sodra and ${eur(t.psd)} health</small>`
          : '<small>No tax</small>';
    return `<tr><td class="nw">${fd(j.date)}</td><td><b>${e(OWNT[j.t] ? OWNT[j.t][0] : j.t)}</b><small>${e(j.who || '')}${j.what ? ' · ' + e(j.what) : ''}</small></td><td class="num">${j.t === 'in' ? '+' : ''}${eur(j.amount)}</td><td>${tax}</td><td class="num">${eur(j.t === 'div' ? r2(j.amount - j.gpm) : j.amount)}</td><td>${perm('payslips.manage') ? `<div class="acts"><button class="sm" data-a="ownEdit" data-id="${e(j.id)}">Edit</button></div>` : ''}</td></tr>`;
  });
  const E = glBuild();
  const C = glBal(E, '', to);
  const v = a => (C[a] ? (C[a].cr - C[a].dr) / 100 : 0);
  return (
    `<div class="grid k4 sec">${kpi('Paid out in ' + lbl, eur(sum(out, j => +j.amount || 0)), pl(out.length, 'payout', 'payouts'), 0, 'wallet')}${kpi('Income tax held back', eur(sum(L, j => +j.gpm || 0)), 'on profit shares', 0, 'coins')}${kpi("Owner's loan to the company", eur(v('4495')), 'on ' + fd(to > today ? today : to), 0, 'chart')}${kpi('Retained earnings', eur(v('3420') + v('3410')), 'before this year', 0, 'up')}</div>` +
    (perm('payslips.manage')
      ? `<div class="acts sec"><button class="pri" data-a="ownNew">${ic('plus')}Owner payout</button></div>`
      : '') +
    tbl(['Date', 'What', '#Amount', 'Tax', '#Paid out', ''], rows, 'stack', 'No owner payouts in this period.') +
    `<p class="note sec">Profit shares (dividends) come only from profit of a year whose statements are approved; the company holds back ${DIVGPM}% income tax and pays it to VMI by the 15th of the next month. A payout to an MB member (not from profit) is a cost of the company; the member pays income tax and Sodra on it in their own return (the row shows an estimate). Paying back the owner's loan has no tax. Check each payout with your accountant.</p>`
  );
}

// ---------- into the ledger ----------
function glMoreE(E) {
  holE(E);
  fxE(E);
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  holCsv: () => saveText('holiday_reserve.csv', csv(holCsv())),
  fxRate: d => fxRateForm(d.m),
  // An invoice made in another currency carries it itself: change it in the invoice.
  fxDoc: d => (d.col === 'invoices' && isFx((by('invoices', d.id) || {}).cur) ? A.invEdit(d) : fxDocForm(d.col, d.id)),
  ownNew: () => ownForm(null),
  ownEdit: d => ownForm((D.journal || []).find(j => j.id === d.id))
});
