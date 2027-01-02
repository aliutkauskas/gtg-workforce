/*
 * money/bank-statement-import.js
 * Bank statement import (Luminor camt.053 XML or CSV) and matching payments to invoices, payslips, bills,
 * flights and rent.
 */
// ---------- bank statement: Luminor camt.053 XML or CSV, matched to invoices, payslips, bills, flights and rent ----------
const BCAT = [
  ['income', 'Other income'],
  ['salary', 'Salaries'],
  ['gpm', 'Income tax (GPM, code 1311)'],
  ['sodra', 'Sodra (code 252)'],
  ['vat', 'VAT'],
  ['rent', 'Rent'],
  ['flights', 'Flights'],
  ['fuel', 'Fuel'],
  ['car', 'Car lease and running costs'],
  ['materials', 'Materials'],
  ['sub', 'Subcontractors'],
  ['fees', 'Bank fees'],
  ['insurance', 'Insurance'],
  ['office', 'Office, phone and software'],
  ['owner', 'Owner money in or out'],
  ['transfer', 'Between own accounts'],
  ['loan', 'Loan'],
  ['expenses', 'Worker expense report paid back'],
  ['other', 'Other cost']
];
const bcatL = k => (BCAT.find(x => x[0] === k) || [, ''])[1];
const bkHash = t => {
  let h = 5381;
  for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) >>> 0;
  return h.toString(36);
};
const nrm = t =>
  String(t || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\b(uab|mb|ab|oy|ltd|sia|as|ou|vsi)\b/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const nameHit = (a, b) => {
  const A = nrm(a),
    B = nrm(b);
  if (!A || !B) return false;
  if (A.includes(B) || B.includes(A)) return true;
  const wa = A.split(' ').filter(x => x.length > 2);
  return wa.length > 0 && wa.filter(x => B.split(' ').includes(x)).length >= Math.min(2, wa.length);
};
const near = (a, b) => Math.abs(Math.abs(a) - Math.abs(b)) < 0.015;
function parseCamt(txt) {
  const doc = new DOMParser().parseFromString(txt, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('This file is not a readable XML statement.');
  const kids = (el, n) => [...el.children].filter(x => x.localName === n);
  const T = (el, path) => {
    let cur = [el];
    for (const q of path.split('/')) {
      cur = cur.flatMap(c => kids(c, q));
      if (!cur.length) return '';
    }
    return cur[0].textContent.trim();
  };
  const all = (el, n) => [...el.getElementsByTagNameNS('*', n)];
  const stm = all(doc, 'Stmt');
  if (!stm.length) throw new Error('No statement found in the file. Export the statement as ISO 20022 XML (camt.053).');
  const lines = [],
    bal = [];
  stm.forEach(st => {
    const acct = T(st, 'Acct/Id/IBAN') || T(st, 'Acct/Id/Othr/Id');
    kids(st, 'Bal').forEach(b =>
      bal.push({
        acct,
        type: T(b, 'Tp/CdOrPrtry/Cd'),
        amount: (T(b, 'CdtDbtInd') === 'DBIT' ? -1 : 1) * (+T(b, 'Amt') || 0),
        date: T(b, 'Dt/Dt') || T(b, 'Dt/DtTm').slice(0, 10)
      })
    );
    kids(st, 'Ntry').forEach(n => {
      const cr = T(n, 'CdtDbtInd') === 'CRDT';
      const amt = +T(n, 'Amt') || 0;
      const tx = all(n, 'TxDtls')[0] || n;
      const P = cr ? 'Dbtr' : 'Cdtr';
      const ustrd = all(tx, 'Ustrd')
        .map(x => x.textContent.trim())
        .join(' ');
      lines.push({
        acct,
        date: T(n, 'BookgDt/Dt') || T(n, 'BookgDt/DtTm').slice(0, 10),
        amount: r2(cr ? amt : -amt),
        ccy: (kids(n, 'Amt')[0] || { getAttribute: () => '' }).getAttribute('Ccy') || 'EUR',
        name: T(tx, 'RltdPties/' + P + '/Nm') || T(tx, 'RltdPties/' + P + '/Pty/Nm'),
        iban: T(tx, 'RltdPties/' + P + 'Acct/Id/IBAN'),
        text: ustrd || T(n, 'AddtlNtryInf'),
        sref: T(tx, 'RmtInf/Strd/CdtrRefInf/Ref'),
        ref: T(tx, 'Refs/AcctSvcrRef') || T(n, 'AcctSvcrRef'),
        e2e: T(tx, 'Refs/EndToEndId')
      });
    });
  });
  return { lines, bal };
}
function parseBankCsv(txt) {
  txt = txt.replace(/^﻿/, '');
  const first = txt.split(/\r?\n/).find(l => l.trim()) || '';
  const dl = [';', ',', '\t'].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows = [];
  let row = [],
    cur = '',
    q = false;
  for (let i = 0; i < txt.length; i++) {
    const ch = txt[i];
    if (q) {
      if (ch === '"') {
        if (txt[i + 1] === '"') {
          cur += '"';
          i++;
        } else q = false;
      } else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === dl) {
      row.push(cur);
      cur = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && txt[i + 1] === '\n') i++;
      row.push(cur);
      cur = '';
      if (row.some(x => x.trim())) rows.push(row);
      row = [];
    } else cur += ch;
  }
  row.push(cur);
  if (row.some(x => x.trim())) rows.push(row);
  const hi = rows.findIndex(r => r.some(c => /data|date/i.test(c)) && r.some(c => /suma|amount/i.test(c)));
  if (hi < 0) throw new Error('Could not find the date and amount columns in this CSV.');
  const H = rows[hi].map(x => x.trim());
  const col = re => H.findIndex(h => re.test(h));
  const cD = col(/^(operacijos )?data$|date|data/i),
    cA = col(/suma|amount/i),
    cK = col(/^d\/?k$|debit.?credit|deb.*kred|^(d|k)$|kryptis|direction/i),
    cN = col(/mok[eė]toj|gav[eė]j|payer|payee|beneficiar|counterpart|partner|pavadinimas|^name/i),
    cI = col(/s[aą]skait|account|iban/i),
    cT = col(/paskirt|detail|descript|purpose|mok[eė]jimo informacija/i),
    cR = col(/archyv|nuoroda|reference|dok|id$/i),
    cC = col(/valiuta|currency|ccy/i);
  const num = v => {
    v = String(v || '').replace(/\s| /g, '');
    if (/,\d{1,2}$/.test(v)) v = v.replace(/\./g, '').replace(',', '.');
    else v = v.replace(/,/g, '');
    return +v || 0;
  };
  const dt = v => {
    v = String(v || '').trim();
    let m = v.match(/^(\d{4})[-.\/](\d{2})[-.\/](\d{2})/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    m = v.match(/^(\d{2})[-.\/](\d{2})[-.\/](\d{4})/);
    return m ? `${m[3]}-${m[2]}-${m[1]}` : '';
  };
  const lines = rows
    .slice(hi + 1)
    .map(r => {
      let a = num(r[cA]);
      const k =
        cK >= 0
          ? String(r[cK] || '')
              .trim()
              .toUpperCase()
          : '';
      if (k.startsWith('D')) a = -Math.abs(a);
      else if (k.startsWith('K') || k.startsWith('C')) a = Math.abs(a);
      return {
        acct: '',
        date: dt(r[cD]),
        amount: r2(a),
        ccy: cC >= 0 ? String(r[cC]).trim() || 'EUR' : 'EUR',
        name: cN >= 0 ? String(r[cN]).trim() : '',
        iban: cI >= 0 ? String(r[cI]).replace(/\s/g, '') : '',
        text: cT >= 0 ? String(r[cT]).trim() : '',
        sref: '',
        ref: cR >= 0 ? String(r[cR]).trim() : '',
        e2e: ''
      };
    })
    .filter(x => x.date && x.amount);
  if (!lines.length) throw new Error('No payments found in this CSV.');
  return { lines, bal: [] };
}
const bkRules = () => (by('settings', setKey('bankRules')) || {}).rules || [];
// An invoice in another currency never brings in exactly the euros booked: within 5% it is paid in full, and the
// difference is an exchange gain or loss.
const bkFxFull = (i, got) => !!i.fxCur && Math.abs(got - invCalc(i).total) <= invCalc(i).total * 0.05;
// find what a statement line pays; returns {mt,mid,lbl} for a record, or {cat}
function bkMatch(l, used) {
  const amt = l.amount,
    txt = l.text + ' ' + l.sref + ' ' + l.e2e,
    who = l.name,
    ib = String(l.iban || '').replace(/\s/g, '');
  const free = (t, id) => !used.has(t + ':' + id);
  if (amt > 0) {
    const U = D.invoices.filter(i => i.status !== 'paid' && i.status !== 'draft' && free('invoices', i.id));
    let i =
      U.find(i => i.number && txt.includes(i.number) && near(invCalc(i).total - (+i.paidAmt || 0), amt)) ||
      U.find(i => near(invCalc(i).total, amt) && nameHit(who, cname(i.clientId))) ||
      U.find(i => i.number && txt.includes(i.number));
    if (i)
      return {
        mt: 'invoices',
        mid: i.id,
        lbl: 'Invoice ' + i.number + ' · ' + cname(i.clientId),
        part: !near(invCalc(i).total - (+i.paidAmt || 0), amt) && !bkFxFull(i, (+i.paidAmt || 0) + amt)
      };
  } else {
    const a = -amt;
    const ps = D.payslips.find(
      p =>
        p.status !== 'paid' &&
        free('payslips', p.id) &&
        near(pay(p).net, a) &&
        (() => {
          const w = by('workers', p.workerId) || {};
          return (ib && String(w.iban || '').replace(/\s/g, '') === ib) || nameHit(who, wn(w));
        })()
    );
    if (ps) return { mt: 'payslips', mid: ps.id, lbl: payWord(ps) + ' ' + fm(ps.period) + ' · ' + wname(ps.workerId) };
    // An advance to a worker: approved and now paid, or already marked paid by hand a few days around this payment.
    const av = D.advances.find(
      x =>
        (x.status === 'approved' || (x.status === 'paid' && x.how === 'bank' && Math.abs(days(x.paidOn, l.date)) <= 10)) &&
        free('advances', x.id) &&
        near(+x.amount, a) &&
        (() => {
          const w = by('workers', x.workerId) || {};
          return (ib && String(w.iban || '').replace(/\s/g, '') === ib) || nameHit(who, wn(w));
        })()
    );
    if (av) return { mt: 'advances', mid: av.id, lbl: 'Advance · ' + wname(av.workerId) };
    const co = D.costs.find(
      c =>
        c.status !== 'paid' &&
        free('costs', c.id) &&
        (near(c.amount + cVat(c).vat, a) || near(c.amount, a)) &&
        (nameHit(who, c.supplier) || (c.ref && txt.includes(c.ref)))
    );
    if (co) return { mt: 'costs', mid: co.id, lbl: 'Bill · ' + co.supplier + (co.ref ? ' · ' + co.ref : '') };
    const fl = D.flights.find(
      f =>
        !f.paid &&
        +f.cost > 0 &&
        free('flights', f.id) &&
        near(+f.cost, a) &&
        (nameHit(who, f.airline) || (f.ref && txt.includes(f.ref)))
    );
    if (fl) return { mt: 'flights', mid: fl.id, lbl: 'Flight ' + fl.ref + ' · ' + wname(fl.workerId) };
    if (/\b1311\b/.test(txt) || /mokesciu inspekc|\bvmi\b/.test(nrm(who))) return { cat: 'gpm' };
    if (/\b252\b/.test(txt) || /sodra|socialinio draudimo/.test(nrm(who))) return { cat: 'sodra' };
    const h = D.houses.find(h => +h.rent && near(+h.rent, a) && nameHit(who, h.landlord));
    if (h) return { cat: 'rent', lbl: 'Rent · ' + h.name };
  }
  const r = bkRules().find(r => (r.iban && r.iban === ib) || (r.name && nrm(who) === r.name));
  if (r) return { cat: r.cat, rule: 1 };
  return null;
}
function bkApply(l, m) {
  const at = new Date().toISOString(),
    hist = x => [...(x.history || []), { at, by: whoName(), what: 'Paid, from the bank statement ' + fd(l.date) }];
  if (m.mt === 'invoices') {
    const i = by('invoices', m.mid);
    if (!i) return;
    const pd = r2((+i.paidAmt || 0) + l.amount);
    const full = pd >= invCalc(i).total - 0.015 || bkFxFull(i, pd);
    put('invoices', { ...i, paidAmt: pd, ...(full ? { status: 'paid', paidOn: l.date } : {}), history: hist(i) });
  }
  if (m.mt === 'payslips') {
    const p = by('payslips', m.mid);
    if (p) put('payslips', { ...p, status: 'paid', paidOn: l.date, history: hist(p) });
  }
  if (m.mt === 'advances') {
    const a = by('advances', m.mid);
    if (a && a.status === 'approved')
      put('advances', { ...a, status: 'paid', how: 'bank', paidOn: l.date, no: a.no || advNo(l.date), byBank: 1 });
  }
  if (m.mt === 'costs') {
    const c = by('costs', m.mid);
    if (c) put('costs', { ...c, status: 'paid', paidOn: l.date });
  }
  if (m.mt === 'flights') {
    const f = by('flights', m.mid);
    if (f) put('flights', { ...f, paid: true, paidOn: l.date });
  }
}
function bkUnapply(l) {
  if (l.mt === 'invoices') {
    const i = by('invoices', l.mid);
    if (i) {
      const pd = r2((+i.paidAmt || 0) - l.amount);
      put('invoices', { ...i, paidAmt: pd > 0.015 ? pd : 0, status: 'sent', paidOn: '' });
    }
  }
  if (l.mt === 'payslips') {
    const p = by('payslips', l.mid);
    if (p) put('payslips', { ...p, status: 'unpaid', paidOn: '' });
  }
  if (l.mt === 'advances') {
    const a = by('advances', l.mid);
    if (a && a.byBank && !advBack(a)) put('advances', { ...a, status: 'approved', how: '', paidOn: '', paidBy: '', byBank: '' });
  }
  if (l.mt === 'costs') {
    const c = by('costs', l.mid);
    if (c) put('costs', { ...c, status: 'unpaid', paidOn: '' });
  }
  if (l.mt === 'flights') {
    const f = by('flights', l.mid);
    if (f) put('flights', { ...f, paid: false, paidOn: '' });
  }
}
async function bkImport(file) {
  const txt = await file.text();
  const isX = /^\s*(<\?xml|<Document)/.test(txt) || /\.xml$/i.test(file.name);
  const r = isX ? parseCamt(txt) : parseBankCsv(txt);
  return bkLines(r, isX ? 'camt' : 'csv', file.name);
}
async function bkLines(r, src, fname) {
  const ex = new Set(D.bank.map(x => x.id));
  const other = new Set(
    D.bank.filter(x => x.src !== src && x.src !== 'cash').map(x => [x.acct, x.date, r2(x.amount), nrm(x.name)].join('|'))
  );
  const used = new Set(D.bank.filter(x => x.mt).map(x => x.mt + ':' + x.mid));
  const out = [];
  let mt = 0,
    cat = 0,
    dup = 0;
  r.lines.forEach(l => {
    const id = 'bk-' + bkHash([l.acct, l.date, l.amount, l.ref, l.e2e, l.text, l.name].join('|'));
    if (ex.has(id) || other.has([l.acct, l.date, r2(l.amount), nrm(l.name)].join('|'))) {
      dup++;
      return;
    }
    ex.add(id);
    const m = bkMatch(l, used) || {};
    const x = {
      id,
      ...l,
      src,
      file: fname,
      importedAt: today,
      status: m.mid ? 'matched' : m.cat ? 'done' : 'review',
      mt: m.mt || '',
      mid: m.mid || '',
      lbl: m.lbl || '',
      cat:
        m.cat ||
        (m.mt === 'payslips' || m.mt === 'advances'
          ? 'salary'
          : m.mt === 'flights'
            ? 'flights'
            : m.mt === 'costs'
              ? ''
              : m.mt === 'invoices'
                ? 'income'
                : ''),
      auto: m.mid || m.cat ? 1 : 0
    };
    if (m.mid) {
      used.add(m.mt + ':' + m.mid);
      bkApply(l, m);
      mt++;
    } else if (m.cat) cat++;
    out.push(x);
  });
  await putMany('bank', out);
  if (r.bal.length) {
    const s0 = by('settings', setKey('bankBal')) || { id: setKey('bankBal') };
    const last = {};
    r.bal.forEach(b => {
      if (b.type === 'CLBD' || b.type === 'CLAV' || !last[b.acct]) last[b.acct] = b;
    });
    put('settings', { ...s0, id: setKey('bankBal'), bal: { ...(s0.bal || {}), ...last } });
  }
  return { n: out.length, mt, cat, dup, rev: out.length - mt - cat };
}
