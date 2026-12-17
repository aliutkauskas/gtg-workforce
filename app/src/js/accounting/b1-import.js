/*
 * accounting/b1-import.js
 * Bringing the books over from B1 (b1.lt / Site.pro), the accountant's old system (Alan, 17 Dec).
 * Reads the SAF-T XML file B1 makes (Deklaravimas → SAF-T), shows what is in it, maps the B1 accounts to the
 * app's chart and saves the history as locked journal records, one per month (id b1-YYYY-MM). The settings
 * record "b1-import" holds the cut-off date: up to that day the ledger shows only B1, from the next day only
 * the app's own postings, so nothing is counted twice.
 */
// ---------- reading the SAF-T file ----------
let B1P = null; // the file read last, waiting on the preview screen
const b1Txt = s =>
  String(s || '')
    .replace(/[<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300);
const b1Num = s => {
  const v = String(s || '')
    .replace(/\s/g, '')
    .replace(',', '.');
  return RNUM_B1.test(v) ? +v : 0;
};
const RNUM_B1 = /^-?\d+(\.\d+)?$/;
function parseSafT(txt) {
  const doc = new DOMParser().parseFromString(txt, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('This file is not a readable XML file.');
  const kids = (el, n) => [...el.children].filter(x => x.localName === n);
  const kid = (el, n) => kids(el, n)[0];
  const T = (el, n) => {
    const k = el && kid(el, n);
    return k ? k.textContent.trim() : '';
  };
  const all = (el, n) => [...el.getElementsByTagNameNS('*', n)];
  // A money field is either plain text or holds an <Amount> inside (SAF-T 2.0).
  const M = (el, n) => {
    const k = el && kid(el, n);
    if (!k) return 0;
    const a = kid(k, 'Amount');
    return b1Num((a || k).textContent);
  };
  const root = doc.documentElement;
  if (!root || root.localName !== 'AuditFile')
    throw new Error('This is not a SAF-T file. In B1 open Deklaravimas → SAF-T and press “Sugeneruoti SAF-T”.');
  const hd = all(root, 'Header')[0];
  const sc = hd && all(hd, 'SelectionCriteria')[0];
  let from = (sc && (T(sc, 'SelectionStartDate') || '')) || '',
    to = (sc && (T(sc, 'SelectionEndDate') || '')) || '';
  if (sc && !from && T(sc, 'PeriodStartYear'))
    from = T(sc, 'PeriodStartYear') + '-' + String(T(sc, 'PeriodStart') || 1).padStart(2, '0') + '-01';
  if (sc && !to && T(sc, 'PeriodEndYear')) {
    const y = +T(sc, 'PeriodEndYear'),
      m = +T(sc, 'PeriodEnd') || 12;
    to = y + '-' + String(m).padStart(2, '0') + '-' + String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0');
  }
  const company = hd ? b1Txt(T(all(hd, 'Company')[0] || hd, 'Name')) : '';
  const regNo = hd ? b1Txt(T(all(hd, 'Company')[0] || hd, 'RegistrationNumber')) : '';
  const accounts = all(root, 'Account')
    .filter(a => T(a, 'AccountID'))
    .map(a => ({
      code: b1Txt(T(a, 'AccountID')).slice(0, 16),
      name: b1Txt(T(a, 'AccountDescription')),
      type: b1Txt(T(a, 'AccountType')),
      open: Math.round((M(a, 'OpeningDebitBalance') - M(a, 'OpeningCreditBalance')) * 100),
      close: Math.round((M(a, 'ClosingDebitBalance') - M(a, 'ClosingCreditBalance')) * 100),
      hasClose: !!(kid(a, 'ClosingDebitBalance') || kid(a, 'ClosingCreditBalance'))
    }));
  const tx = [];
  all(root, 'Transaction').forEach(t => {
    const date = (T(t, 'TransactionDate') || T(t, 'GLPostingDate') || T(t, 'SystemEntryDate')).slice(0, 10);
    const lines = [...t.getElementsByTagNameNS('*', '*')]
      .filter(l => kid(l, 'AccountID') && (kid(l, 'DebitAmount') || kid(l, 'CreditAmount')))
      .map(l => ({ acc: b1Txt(T(l, 'AccountID')).slice(0, 16), dr: M(l, 'DebitAmount'), cr: M(l, 'CreditAmount') }))
      .filter(l => l.dr || l.cr);
    if (!lines.length) return;
    const memo = b1Txt(T(t, 'Description'));
    tx.push({ date, no: b1Txt(T(t, 'TransactionID') || T(t, 'SourceDocumentID')).slice(0, 60), memo, lines });
  });
  const parties = n =>
    all(root, n).map(c => ({
      name: b1Txt(T(c, 'Name') || T(c, 'CompanyName')),
      code: b1Txt(T(c, 'RegistrationNumber')),
      vat: b1Txt(T(c, 'VATRegistrationNumber'))
    }));
  const customers = parties('Customer'),
    suppliers = parties('Supplier');
  const invoices = all(root, 'Invoice').length;
  if (!accounts.length && !tx.length) throw new Error('No accounts or entries found in this file.');
  if (!from && tx.length) from = tx.map(x => x.date).sort()[0];
  if (!to && tx.length)
    to = tx
      .map(x => x.date)
      .sort()
      .slice(-1)[0];
  return { from, to, company, regNo, accounts, tx, customers, suppliers, invoices };
}

// ---------- checks: is the file complete and does it add up? ----------
function b1Check(P) {
  const mv = {};
  let dr = 0,
    cr = 0,
    off = 0,
    outside = 0;
  P.tx.forEach(t => {
    let d = 0;
    t.lines.forEach(l => {
      const c = ct(l.dr) - ct(l.cr);
      mv[l.acc] = (mv[l.acc] || 0) + c;
      dr += ct(l.dr);
      cr += ct(l.cr);
      d += c;
    });
    if (d) off++;
    if (!okDateB1(t.date) || (P.from && t.date < P.from) || (P.to && t.date > P.to)) outside++;
  });
  // Each account: opening balance + this period's entries should give the closing balance in the file.
  const diff = P.accounts.filter(a => a.hasClose && a.open + (mv[a.code] || 0) !== a.close);
  const noAcc = [...new Set(Object.keys(mv))].filter(c => !P.accounts.some(a => a.code === c));
  const openSum = sum(P.accounts, a => a.open),
    closeSum = sum(P.accounts, a => a.close);
  return { dr, cr, off, outside, diff, noAcc, openSum, closeSum, mv };
}
const okDateB1 = v => /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));

// ---------- matching B1 accounts to the app's chart ----------
// Same number → that account; B1 "271" → app "2710"; B1 "24101" → app "2410"; otherwise keep the B1 account as it is.
function b1Guess(code) {
  const c = String(code);
  if (COA.some(a => a[1] === c)) return c;
  const longer = COA.find(a => a[1].startsWith(c) && c.length >= 3);
  if (longer) return longer[1];
  const shorter = COA.filter(a => c.startsWith(a[1])).sort((a, b) => b[1].length - a[1].length)[0];
  if (shorter) return shorter[1];
  return '';
}
const b1Set = () => by('settings', 'b1-import') || null;
const b1Cut = () => {
  const s = b1Set();
  return s && s.cutoff ? s.cutoff : '';
};
const b1Name = c => {
  const s = b1Set();
  return s && s.names && s.names[c] ? s.names[c] : '';
};

// ---------- the import screens ----------
function b1Open() {
  form(
    'Import the books from B1',
    [
      {
        k: 'file',
        t: 'file',
        l: 'SAF-T file from B1 (XML)',
        full: 1,
        req: 1,
        accept: '.xml,text/xml,application/xml',
        hint: 'In B1 open Deklaravimas → SAF-T, choose the whole period you kept books in B1, press “Sugeneruoti SAF-T” and save the file.'
      }
    ],
    {},
    async o => {
      if (!o.file) return;
      try {
        const txt = await o.file.text();
        B1P = parseSafT(txt);
        B1P.file = b1Txt(o.file.name).slice(0, 120);
        B1P.map = Object.fromEntries(
          [...new Set([...B1P.accounts.map(a => a.code), ...B1P.tx.flatMap(t => t.lines.map(l => l.acc))])].map(c => [
            c,
            b1Guess(c)
          ])
        );
        B1P.mode = 'full';
        B1P.cutoff = B1P.to;
        setTimeout(b1Preview, 0);
      } catch (er) {
        toast((er && er.message) || 'Could not read the file', 'bad');
        return false;
      }
    },
    '',
    false,
    'Read the file'
  );
}
function b1Preview() {
  const P = B1P;
  if (!P) return;
  const C = b1Check(P);
  const used = Object.keys(P.map).sort();
  const nm = c => (P.accounts.find(a => a.code === c) || {}).name || '';
  const ao = [['', 'Keep the B1 account'], ...COA.map(a => [a[1], a[1] + ' ' + a[2]])];
  const bal = c => {
    const a = P.accounts.find(x => x.code === c);
    const v = a && a.hasClose ? a.close : (a ? a.open : 0) + (C.mv[c] || 0);
    return v ? gEur(Math.abs(v)) + (v > 0 ? ' Dr' : ' Cr') : '';
  };
  const ok = (good, t) => `<li class="${good ? '' : 'neg'}">${good ? '✓' : '✗'} ${t}</li>`;
  const later = D.invoices.concat(D.payslips).length;
  modal(
    `<h2>Import the books from B1</h2>
  <p class="note">${e(P.company || 'Company')}${P.regNo ? ' · ' + e(P.regNo) : ''} · ${e(P.file || '')} · ${P.from ? fd(P.from) : '?'} to ${P.to ? fd(P.to) : '?'}</p>
  <div class="grid k4">${kpi('Accounts', String(P.accounts.length || used.length), 'in the file', 0, 'list')}${kpi('Entries', String(P.tx.length), 'journal entries', 0, 'book')}${kpi('Clients and suppliers', String(P.customers.length + P.suppliers.length), P.customers.length + ' clients · ' + P.suppliers.length + ' suppliers', 0, 'users')}${kpi('Debits = credits', gEur(C.dr), C.dr === C.cr ? 'balanced' : 'off by ' + gEur(Math.abs(C.dr - C.cr)), C.dr !== C.cr, 'scale')}</div>
  <h3 class="fh">Checks</h3><ul class="chk-l">
  ${ok(C.dr === C.cr && !C.off, C.off ? pl(C.off, 'entry does', 'entries do') + ' not balance on its own' : 'Every entry balances')}
  ${ok(
    !C.diff.length,
    C.diff.length
      ? pl(C.diff.length, 'account does', 'accounts do') +
          ' not reach the closing balance in the file: ' +
          e(
            C.diff
              .slice(0, 6)
              .map(a => a.code)
              .join(', ')
          )
      : 'Opening balance plus entries gives the closing balance on every account'
  )}
  ${ok(!C.outside, C.outside ? pl(C.outside, 'entry is', 'entries are') + ' dated outside the period or have no date' : 'All entries are inside the period')}
  ${ok(!C.noAcc.length, C.noAcc.length ? pl(C.noAcc.length, 'account is', 'accounts are') + ' used but not listed: ' + e(C.noAcc.slice(0, 6).join(', ')) : 'Every account used is listed')}
  </ul>
  <form id="b1f" class="frm">
  <label>What to bring in<select name="mode">${opt(
    [
      ['full', 'Full history: every entry, plus the opening balances'],
      ['bal', 'Balances only: one opening entry on the cut-off date']
    ],
    P.mode
  )}</select></label>
  <label>Cut-off date (last day kept in B1)<input type="date" name="cutoff" value="${e(P.cutoff || '')}" min="1900-01-01" max="2199-12-31" required><small class="note fhint">From the next day the app keeps the books. Up to this day the accounts show only B1${later ? ', and the app’s own invoices, payslips and bills from that time are left out of the accounts so nothing counts twice' : ''}.</small></label>
  <h3 class="fh full">Accounts: where each B1 account goes</h3>
  <div class="tbl full"><table class="fs"><thead><tr><th>B1 account</th><th class="num">Balance at the end</th><th>In the app</th></tr></thead><tbody>${used
    .map(
      c =>
        `<tr><td><b>${e(c)}</b> <span>${e(nm(c))}</span></td><td class="num">${bal(c)}</td><td><select name="m_${e(c)}" aria-label="App account for ${e(c)}">${opt(ao, P.map[c] || '')}</select></td></tr>`
    )
    .join('')}</tbody></table></div>
  <div class="foot full"><button type="button" data-a="close">Cancel</button><button type="button" class="pri" data-a="b1Go">Import</button></div></form>`,
    'wide'
  );
}
// Builds the journal records for the chosen mode. Amounts in euro with 2 decimals, as the manual entries.
function b1Records(P, mode, cutoff, map, imp) {
  const acc = c => map[c] || c;
  const eu = c => Math.round(c) / 100;
  const tx = [];
  if (mode === 'bal') {
    // One opening entry: each account's balance on the cut-off date.
    const B = {};
    P.accounts.forEach(a => (B[a.code] = a.open));
    P.tx.filter(t => t.date <= cutoff).forEach(t => t.lines.forEach(l => (B[l.acc] = (B[l.acc] || 0) + ct(l.dr) - ct(l.cr))));
    const L = {};
    Object.keys(B).forEach(c => (L[acc(c)] = (L[acc(c)] || 0) + B[c]));
    const lines = Object.keys(L)
      .filter(c => L[c])
      .sort()
      .map(c => ({ acc: c, dr: L[c] > 0 ? eu(L[c]) : 0, cr: L[c] < 0 ? eu(-L[c]) : 0 }));
    if (lines.length) tx.push({ date: cutoff, no: 'OPEN', memo: 'Balances from B1 on ' + cutoff, lines });
  } else {
    const ob = P.accounts.filter(a => a.open);
    if (ob.length && P.from) {
      const L = {};
      ob.forEach(a => (L[acc(a.code)] = (L[acc(a.code)] || 0) + a.open));
      const lines = Object.keys(L)
        .filter(c => L[c])
        .sort()
        .map(c => ({ acc: c, dr: L[c] > 0 ? eu(L[c]) : 0, cr: L[c] < 0 ? eu(-L[c]) : 0 }));
      if (lines.length) tx.push({ date: P.from, no: 'OPEN', memo: 'Opening balances from B1', lines });
    }
    P.tx
      .filter(t => okDateB1(t.date) && t.date <= cutoff)
      .forEach(t =>
        tx.push({
          date: t.date,
          no: t.no,
          memo: t.memo,
          lines: t.lines.map(l => ({ acc: acc(l.acc), dr: l.dr, cr: l.cr }))
        })
      );
  }
  const byM = {};
  tx.forEach(t => (byM[t.date.slice(0, 7)] = byM[t.date.slice(0, 7)] || []).push(t));
  return Object.keys(byM)
    .sort()
    .map(m => {
      const y = +m.slice(0, 4),
        mo = +m.slice(5, 7);
      return {
        id: 'b1-' + m,
        b1: 1,
        imp,
        date: m + '-' + String(new Date(Date.UTC(y, mo, 0)).getUTCDate()).padStart(2, '0'),
        memo: 'B1 history ' + m,
        tx: byM[m].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
      };
    });
}
async function b1Go() {
  const P = B1P,
    f = $('#b1f');
  if (!P || !f) return;
  const mode = f.mode.value,
    cutoff = f.cutoff.value;
  if (!okDateB1(cutoff)) return toast('Choose the cut-off date');
  const map = {};
  Object.keys(P.map).forEach(c => {
    const s = f.querySelector(`[name="m_${CSS.escape(c)}"]`);
    map[c] = s ? s.value : P.map[c];
  });
  const imp = uid('b1');
  const R = b1Records(P, mode, cutoff, map, imp);
  const busy = toast('Importing ' + pl(R.length, 'month', 'months') + ' from B1…', 'busy');
  // An earlier import is replaced as a whole.
  for (const j of (D.journal || []).filter(j => j.b1)) await del('journal', j.id);
  let ok = 0;
  for (const r of R) if (await put('journal', r)) ok++;
  const names = {};
  P.accounts.forEach(a => {
    const to = map[a.code] || a.code;
    if (!COA.some(x => x[1] === to) && a.name) names[to] = a.name;
  });
  await put('settings', {
    id: 'b1-import',
    cutoff,
    from: P.from,
    to: P.to,
    mode,
    file: P.file,
    company: P.company,
    imp,
    names,
    map,
    months: ok,
    entries: sum(R, r => r.tx.length),
    customers: P.customers.length,
    suppliers: P.suppliers.length,
    by: whoName(),
    at: new Date().toISOString()
  });
  busy.remove();
  close();
  B1P = null;
  toast(
    ok === R.length
      ? `Imported ${pl(
          sum(R, r => r.tx.length),
          'entry',
          'entries'
        )} from B1`
      : `Only ${ok} of ${R.length} months were saved`,
    ok === R.length ? '' : 'bad'
  );
  F.glt = 'tb';
  F.gly = cutoff.slice(0, 4);
  F.glm = '';
  render();
}
function b1Undo() {
  const s = b1Set();
  if (!s) return;
  confirmBox(`Remove all ${pl(s.entries || 0, 'entry', 'entries')} imported from B1? The app’s own records stay.`, async () => {
    for (const j of (D.journal || []).filter(j => j.b1)) await del('journal', j.id);
    await del('settings', 'b1-import');
    toast('The B1 import was removed');
    render();
  });
}
// The banner on the Accounts page while B1 history is in the books.
function b1Banner() {
  const s = b1Set();
  if (!s) return '';
  const ed = perm('payslips.manage');
  return `<div class="banner">Up to ${fd(s.cutoff)} these books come from B1 (${pl(s.entries || 0, 'entry', 'entries')}, ${s.mode === 'bal' ? 'balances only' : 'full history'}, imported ${fd(String(s.at || '').slice(0, 10))}). The app keeps the books from the next day.${ed ? ` <button class="sm" data-a="b1Open">Import again</button> <button class="sm no" data-a="b1Undo">Remove</button>` : ''}</div>`;
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  b1Open: () => b1Open(),
  b1Go: () => b1Go(),
  b1Undo: () => b1Undo()
});
