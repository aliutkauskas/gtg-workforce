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
// Numbers as B1 and Excel write them: 1234.56, 1 234,56, 1.234,56 or (1 234,56) for a minus.
const b1Num = s => {
  let v = String(s ?? '')
    .replace(/[\s\u00a0€]/g, '')
    .replace(/^\((.*)\)$/, '-$1');
  if (v.includes(',') && v.includes('.'))
    v = v.lastIndexOf(',') > v.lastIndexOf('.') ? v.replace(/\./g, '').replace(',', '.') : v.replace(/,/g, '');
  else v = v.replace(',', '.');
  return RNUM_B1.test(v) ? +v : 0;
};
const isNumB1 = s =>
  RNUM_B1.test(
    String(s ?? '')
      .replace(/[\s\u00a0€]/g, '')
      .replace(/^\((.*)\)$/, '-$1')
      .replace(/\.(?=\d{3}(\D|$))/g, '')
      .replace(',', '.')
  );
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

// ---------- reading a B1 report saved as Excel, CSV or HTML (when SAF-T is not switched on) ----------
// Returns the rows of the first sheet as arrays of cell texts.
async function b1Rows(file) {
  const buf = new Uint8Array(await file.arrayBuffer());
  if (buf[0] === 0xd0 && buf[1] === 0xcf)
    throw new Error('This is an old Excel file (.xls). Open it in Excel or Numbers and save it as .xlsx, then try again.');
  if (buf[0] === 0x50 && buf[1] === 0x4b) return xlsxRows(buf);
  const txt = new TextDecoder(buf[0] === 0xff && buf[1] === 0xfe ? 'utf-16le' : 'utf-8').decode(buf);
  if (/<table/i.test(txt)) {
    const doc = new DOMParser().parseFromString(txt, 'text/html');
    return [...doc.querySelectorAll('tr')].map(tr => [...tr.children].map(td => td.textContent.trim()));
  }
  const sep =
    (txt.split('\n')[0].match(/;/g) || []).length > (txt.split('\n')[0].match(/,/g) || []).length
      ? ';'
      : txt.includes('\t')
        ? '\t'
        : ',';
  return txt.split(/\r?\n/).map(l => {
    const out = [];
    let cur = '',
      q = false;
    for (const ch of l) {
      if (ch === '"') q = !q;
      else if (ch === sep && !q) {
        out.push(cur.trim());
        cur = '';
      } else cur += ch;
    }
    out.push(cur.trim());
    return out;
  });
}
// A small .xlsx reader: finds the zip entries, unpacks them with the browser's own deflate, reads the first sheet.
async function xlsxRows(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 70000); i--)
    if (dv.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  if (eocd < 0) throw new Error('This Excel file is damaged.');
  const n = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const ent = {};
  for (let k = 0; k < n && dv.getUint32(p, true) === 0x02014b50; k++) {
    const meth = dv.getUint16(p + 10, true),
      csz = dv.getUint32(p + 20, true),
      nl = dv.getUint16(p + 28, true),
      xl = dv.getUint16(p + 30, true),
      cl = dv.getUint16(p + 32, true),
      lh = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(buf.subarray(p + 46, p + 46 + nl));
    ent[name] = { meth, csz, lh };
    p += 46 + nl + xl + cl;
  }
  const read = async name => {
    const z = ent[name];
    if (!z) return '';
    const s = z.lh + 30 + dv.getUint16(z.lh + 26, true) + dv.getUint16(z.lh + 28, true);
    const raw = buf.subarray(s, s + z.csz);
    if (z.meth === 0) return new TextDecoder().decode(raw);
    const ds = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return await new Response(ds).text();
  };
  const X = t => new DOMParser().parseFromString(t, 'application/xml');
  const tag = (el, n) => [...el.getElementsByTagNameNS('*', n)];
  const ss = tag(X((await read('xl/sharedStrings.xml')) || '<a/>'), 'si').map(si =>
    tag(si, 't')
      .map(t => t.textContent)
      .join('')
  );
  const first = Object.keys(ent)
    .filter(x => /^xl\/worksheets\/sheet\d+\.xml$/.test(x))
    .sort((a, b) => +a.replace(/\D/g, '') - +b.replace(/\D/g, ''))[0];
  if (!first) throw new Error('No sheet found in this Excel file.');
  const col = r => {
    const m = /^([A-Z]+)/.exec(r || '');
    return m ? [...m[1]].reduce((s, c) => s * 26 + c.charCodeAt(0) - 64, 0) - 1 : -1;
  };
  return tag(X(await read(first)), 'row').map(r => {
    const out = [];
    tag(r, 'c').forEach((c, i) => {
      const t = c.getAttribute('t'),
        v = tag(c, 'v')[0],
        is = tag(c, 't');
      let x = '';
      if (t === 's') x = ss[+(v ? v.textContent : -1)] || '';
      else if (t === 'inlineStr') x = is.map(z => z.textContent).join('');
      else x = v ? v.textContent : '';
      const k = col(c.getAttribute('r'));
      out[k >= 0 ? k : i] = String(x).trim();
    });
    return Array.from(out, z => z || '');
  });
}
// Dates written as 2026-11-30, 2026.11.30 or 2026/11/30.
const b1Dates = t =>
  [...String(t).matchAll(/(\d{4})[-./](\d{2})[-./](\d{2})/g)].map(m => m[1] + '-' + m[2] + '-' + m[3]).filter(okDateB1);
// "Apyvarta su likučiais laikotarpio pradžioje ir pabaigoje" (turnover with opening and closing balances), or a plain
// trial balance: one row per account, the code first, then its name, then the money columns.
function parseB1Table(rows, fname) {
  const low = v => String(v || '').toLowerCase();
  // Which money column is which, from the header rows when they are there.
  let hi = -1,
    roles = null;
  for (let i = 0; i < Math.min(rows.length, 30); i++) {
    const r = rows[i].map(low);
    if (r.some(c => /debet/.test(c)) && r.some(c => /kredit/.test(c))) {
      hi = i;
      break;
    }
  }
  if (hi >= 0) {
    const above = hi > 0 ? rows[hi - 1].map(low) : [];
    let grp = '';
    roles = rows[hi].map((c, j) => {
      const a = above[j] || '';
      if (/pradž|pradin|open/.test(a)) grp = 'o';
      else if (/apyvart|turn|laikotarp/.test(a) && !/pradž|pabaig/.test(a)) grp = 't';
      else if (/pabaig|galut|clos/.test(a)) grp = 'c';
      const h = low(c);
      const g = /pradž|pradin|open/.test(h) ? 'o' : /pabaig|galut|clos/.test(h) ? 'c' : /apyvart|turn/.test(h) ? 't' : grp;
      if (/debet/.test(h)) return (g || '?') + 'd';
      if (/kredit/.test(h)) return (g || '?') + 'c';
      return '';
    });
    // Columns without a group in the header: first pair opening, then turnover, then closing.
    const pairs = roles.filter(Boolean);
    if (pairs.some(r => r[0] === '?')) {
      const order = pairs.length >= 6 ? ['o', 't', 'c'] : pairs.length >= 4 ? ['o', 'c'] : ['c'];
      let k = 0;
      roles = roles.map(r => (r ? order[Math.min(order.length - 1, Math.floor(k++ / 2))] + r[1] : ''));
    }
  }
  const accounts = [];
  const seen = new Set();
  rows.slice(hi + 1).forEach(r => {
    // The account code: a number in the first three cells followed by the account name (not a row number).
    let ci = -1;
    for (let j = 0; j < 3; j++)
      if (/^\d{1,10}$/.test(String(r[j] || '').trim()) && r[j + 1] && !isNumB1(r[j + 1])) {
        ci = j;
        break;
      }
    if (ci < 0) return;
    const code = String(r[ci]).trim();
    const name = b1Txt(r.slice(ci + 1).find(c => c && !isNumB1(c)) || '');
    const v = { od: 0, oc: 0, td: 0, tc: 0, cd: 0, cc: 0 };
    let got = false;
    if (roles) {
      roles.forEach((ro, j) => {
        if (!ro || j <= ci || !isNumB1(r[j])) return;
        v[ro] += Math.round(b1Num(r[j]) * 100);
        got = true;
      });
    } else {
      const nums = r
        .slice(ci + 1)
        .filter(c => c !== '' && isNumB1(c))
        .map(c => Math.round(b1Num(c) * 100));
      if (nums.length >= 6) [v.od, v.oc, v.td, v.tc, v.cd, v.cc] = nums.slice(-6);
      else if (nums.length >= 2) [v.cd, v.cc] = nums.slice(-2);
      got = nums.length >= 2;
    }
    if (!got || seen.has(code)) return;
    // A sum row for a group (e.g. "24" above "2410") is left out when its sub-accounts are listed too.
    seen.add(code);
    const hasT = !!(roles ? roles.some(x => x && x[0] === 't') : v.td || v.tc);
    const hasC = !!(roles ? roles.some(x => x && x[0] === 'c') : true);
    const open = v.od - v.oc,
      close = hasC ? v.cd - v.cc : open + v.td - v.tc;
    accounts.push({ code, name, type: '', open, close, hasClose: true, turn: hasT ? v.td - v.tc : null });
  });
  // Drop group totals: a code that is the start of another listed code.
  const codes = accounts.map(a => a.code);
  const leaf = accounts.filter(a => !codes.some(c => c !== a.code && c.startsWith(a.code)));
  if (!leaf.length)
    throw new Error(
      'I could not find accounts in this file. Send it to me in the chat and I will make the import read its layout.'
    );
  const top = rows
    .slice(0, Math.max(hi, 8))
    .map(r => r.join(' '))
    .join(' ');
  const ds = b1Dates(top).sort();
  return {
    kind: 'table',
    from: ds[0] || '',
    to: ds.length > 1 ? ds[ds.length - 1] : ds[0] || '',
    company: '',
    regNo: '',
    accounts: leaf,
    tx: [],
    customers: [],
    suppliers: [],
    invoices: 0,
    file: b1Txt(fname).slice(0, 120)
  };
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
  const table = !P.tx.length;
  const diff = P.accounts.filter(a =>
    table ? a.turn != null && a.open + a.turn !== a.close : a.hasClose && a.open + (mv[a.code] || 0) !== a.close
  );
  if (table)
    P.accounts.forEach(a => {
      if (a.close > 0) dr += a.close;
      else cr -= a.close;
    });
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
        l: 'File from B1: balances report (Excel) or SAF-T (XML)',
        full: 1,
        req: 1,
        accept: '.xml,.xlsx,.xls,.csv,.htm,.html,.txt',
        hint: 'In B1 open Ataskaitos → Didžiosios knygos ataskaitos → Apyvarta su likučiais laikotarpio pradžioje ir pabaigoje, choose the period and save it as Excel. A SAF-T file works too.'
      }
    ],
    {},
    async o => {
      if (!o.file) return;
      try {
        const head = new TextDecoder().decode(new Uint8Array(await o.file.slice(0, 4000).arrayBuffer()));
        if (/<AuditFile|<\?xml/.test(head) && !/<table/i.test(head)) {
          B1P = parseSafT(await o.file.text());
          B1P.file = b1Txt(o.file.name).slice(0, 120);
        } else B1P = parseB1Table(await b1Rows(o.file), o.file.name);
        B1P.map = Object.fromEntries(
          [...new Set([...B1P.accounts.map(a => a.code), ...B1P.tx.flatMap(t => t.lines.map(l => l.acc))])].map(c => [
            c,
            b1Guess(c)
          ])
        );
        B1P.mode = B1P.tx.length ? 'full' : 'bal';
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
  <div class="grid k4">${kpi('Accounts', String(P.accounts.length || used.length), 'in the file', 0, 'list')}${
    P.tx.length
      ? kpi('Entries', String(P.tx.length), 'journal entries', 0, 'book') +
        kpi(
          'Clients and suppliers',
          String(P.customers.length + P.suppliers.length),
          P.customers.length + ' clients · ' + P.suppliers.length + ' suppliers',
          0,
          'users'
        )
      : kpi(
          'Bank at the end',
          gEur(
            sum(
              P.accounts.filter(a => /^27/.test(a.code)),
              a => a.close
            )
          ),
          'accounts 27…',
          0,
          'wallet'
        ) +
        kpi(
          'Result',
          gEur(
            -sum(
              P.accounts.filter(a => /^[56]/.test(a.code)),
              a => a.close
            )
          ),
          'income less costs in the file',
          0,
          'chart'
        )
  }${kpi('Debits = credits', gEur(C.dr), C.dr === C.cr ? 'balanced' : 'off by ' + gEur(Math.abs(C.dr - C.cr)), C.dr !== C.cr, 'scale')}</div>
  <h3 class="fh">Checks</h3><ul class="chk-l">
  ${P.tx.length ? ok(C.dr === C.cr && !C.off, C.off ? pl(C.off, 'entry does', 'entries do') + ' not balance on its own' : 'Every entry balances') : ok(C.dr === C.cr, C.dr === C.cr ? 'Debit and credit balances are equal' : 'Debit and credit balances differ by ' + gEur(Math.abs(C.dr - C.cr)))}
  ${
    !P.tx.length && !P.accounts.some(a => a.turn != null)
      ? ''
      : ok(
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
        )
  }
  ${!P.tx.length ? '' : ok(!C.outside, C.outside ? pl(C.outside, 'entry is', 'entries are') + ' dated outside the period or have no date' : 'All entries are inside the period')}
  ${!P.tx.length ? '' : ok(!C.noAcc.length, C.noAcc.length ? pl(C.noAcc.length, 'account is', 'accounts are') + ' used but not listed: ' + e(C.noAcc.slice(0, 6).join(', ')) : 'Every account used is listed')}
  </ul>
  <form id="b1f" class="frm">
  <label>What to bring in<select name="mode">${opt(
    [
      ...(P.tx.length ? [['full', 'Full history: every entry, plus the opening balances']] : []),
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
    P.accounts.forEach(a => (B[a.code] = P.tx.length || !a.hasClose ? a.open : a.close));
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
