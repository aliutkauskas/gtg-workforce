/*
 * accounting/vat-assets-year-end.js
 * VAT (i.SAF file), fixed assets and the year-end statements.
 */
// ---------- VAT (i.SAF), fixed assets, year-end ----------
const xe = v =>
  String(v == null ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
const ctry = v => {
  const m = String(v || '')
    .trim()
    .toUpperCase()
    .match(/^([A-Z]{2})/);
  return m ? (m[1] === 'EL' ? 'GR' : m[1]) : 'LT';
};
function supInfo(name) {
  const L = D.costs
    .filter(c => c.supplier === name && (c.supplierVat || c.supplierCode))
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  const c = L[0] || {};
  return {
    vat: c.supplierVat || '',
    code: c.supplierCode || '',
    country: c.supplierCountry || (c.supplierVat ? ctry(c.supplierVat) : 'LT')
  };
}
function vatRows(m) {
  const S = [],
    P = [],
    skip = [];
  D.invoices
    .filter(i => i.status && i.status !== 'draft' && (i.issued || '').startsWith(m))
    .forEach(i => {
      const c = invCalc(i);
      const cl = by('clients', i.clientId) || {};
      const vr = +i.vatRate || 0;
      const lt = !cl.vat || /^LT/i.test(String(cl.vat).trim());
      const code = i.rc ? (lt ? 'PVM25' : 'PVM15') : vr === 21 ? 'PVM1' : vr === 9 ? 'PVM2' : vr === 5 ? 'PVM3' : 'PVM5';
      S.push({
        no: i.number,
        date: i.issued,
        name: cl.name || '',
        vat: cl.vat || 'ND',
        code_: cl.code || '',
        country: cl.vat ? ctry(cl.vat) : 'LT',
        net: c.net,
        code,
        pct: i.rc ? 0 : vr,
        vatAmt: i.rc ? 0 : c.vat,
        ref: i.id,
        cr: i.creditOf ? crOf(i) : null,
        miss: !cl.code && !cl.vat
      });
    });
  D.costs
    .filter(x => (x.date || '').startsWith(m))
    .forEach(x => {
      const v = cVat(x);
      const si = {
        vat: x.supplierVat || '',
        code: x.supplierCode || '',
        country: x.supplierCountry || '',
        ...(!x.supplierVat && !x.supplierCode ? supInfo(x.supplier) : {})
      };
      if (!si.country) si.country = si.vat ? ctry(si.vat) : 'LT';
      if (!v.rc && !v.vat) {
        skip.push({ no: x.ref || x.id, name: x.supplier, why: 'no VAT on the bill' });
        return;
      }
      const code = v.rc
        ? si.country === 'LT'
          ? 'PVM25'
          : 'PVM21'
        : v.rate === 21
          ? 'PVM1'
          : v.rate === 9
            ? 'PVM2'
            : v.rate === 5
              ? 'PVM3'
              : 'PVM5';
      P.push({
        no: x.ref || x.id,
        date: x.date,
        name: x.supplier || '',
        vat: si.vat || 'ND',
        code_: si.code,
        country: si.country,
        net: v.net,
        code,
        pct: v.rc ? 21 : v.rate,
        vatAmt: v.rc ? r2(v.self) : r2(v.vat),
        rc: v.rc,
        ref: x.id,
        miss: !si.vat
      });
    });
  D.payslips
    .filter(p => p.period === m)
    .forEach(p => {
      const c = pay(p);
      if (c.prof !== 'sub') return;
      const w = by('workers', p.workerId) || {};
      if (!c.vat && c.vm !== 'rc') return;
      const rc = c.vm === 'rc';
      const co = w.vatNo ? ctry(w.vatNo) : 'LT';
      P.push({
        no: p.docNo || p.id,
        date: p.period + '-28',
        name: wn(w),
        vat: w.vatNo || 'ND',
        code_: w.personalCode || '',
        country: co,
        net: c.gross,
        code: rc ? (co === 'LT' ? 'PVM25' : 'PVM21') : 'PVM1',
        pct: 21,
        vatAmt: rc ? r2(c.gross * 0.21) : c.vat,
        rc,
        ref: p.id,
        miss: !w.vatNo
      });
    });
  return { S, P, skip };
}
function vatSum(R) {
  const g = (L, f) => {
    const o = {};
    L.forEach(x => {
      const k = x.code;
      const z = o[k] || (o[k] = { code: k, net: 0, vat: 0, n: 0 });
      z.net += ct(x.net);
      z.vat += ct(x.vatAmt);
      z.n++;
    });
    return Object.values(o).sort((a, b) => (a.code < b.code ? -1 : 1));
  };
  const S = g(R.S),
    P = g(R.P);
  const out =
    sum(
      R.S.filter(x => !['PVM25', 'PVM15'].includes(x.code)),
      x => ct(x.vatAmt)
    ) +
    sum(
      R.P.filter(x => x.rc),
      x => ct(x.vatAmt)
    );
  const inp = sum(R.P, x => ct(x.vatAmt));
  return { S, P, out, inp, due: out - inp };
}
const PVMN = {
  PVM1: '21% in Lithuania',
  PVM2: '9%',
  PVM3: '5%',
  PVM5: 'Not taxed (exempt)',
  PVM15: 'Services where the place of supply is not Lithuania (EU client pays the VAT)',
  PVM21: 'Services bought from EU suppliers, VAT self-assessed',
  PVM25: 'Domestic reverse charge (construction), buyer pays the VAT'
};
function isafXml(m) {
  const R = vatRows(m);
  const co = COMP();
  const end = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).toISOString().slice(0, 10);
  const party = (t, x) =>
    `<${t}><VATRegistrationNumber>${xe(x.vat || 'ND')}</VATRegistrationNumber><RegistrationNumber>${xe(x.code_ || 'ND')}</RegistrationNumber><Country>${xe(x.country || 'LT')}</Country><Name>${xe(x.name || 'ND')}</Name></${t}>`;
  const tot = (x, sale) =>
    `<DocumentTotals><DocumentTotal><TaxableValue>${(+x.net || 0).toFixed(2)}</TaxableValue><TaxCode>${xe(x.code)}</TaxCode><TaxPercentage>${x.pct}</TaxPercentage><Amount>${(+x.vatAmt || 0).toFixed(2)}</Amount>${sale ? '' : ''}</DocumentTotal></DocumentTotals>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<iSAFFile xmlns="http://www.vmi.lt/cms/imas/isaf" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
<Header><FileDescription><FileVersion>iSAF1.2</FileVersion><FileDateCreated>${new Date().toISOString().slice(0, 19)}</FileDateCreated><DataType>F</DataType><SoftwareCompanyName>${xe(co.name || 'GTGlobal Engineering')}</SoftwareCompanyName><SoftwareName>GTG Workforce</SoftwareName><SoftwareVersion>1.0</SoftwareVersion><RegistrationNumber>${xe(String(co.code || '').replace(/\D/g, ''))}</RegistrationNumber><NumberOfParts>1</NumberOfParts><PartNumber>1</PartNumber><SelectionCriteria><SelectionStartDate>${m}-01</SelectionStartDate><SelectionEndDate>${end}</SelectionEndDate></SelectionCriteria></FileDescription></Header>
<SourceDocuments>
<PurchaseInvoices>${R.P.map(
    x => `
<Invoice><InvoiceNo>${xe(x.no)}</InvoiceNo>${party('SupplierInfo', x)}<InvoiceDate>${xe(x.date)}</InvoiceDate><InvoiceType>SF</InvoiceType><SpecialTaxation/><References/><VATPointDate>${xe(x.date)}</VATPointDate><RegistrationAccountDate>${xe(x.date)}</RegistrationAccountDate>${tot(x)}</Invoice>`
  ).join('')}
</PurchaseInvoices>
<SalesInvoices>${R.S.map(
    x => `
<Invoice><InvoiceNo>${xe(x.no)}</InvoiceNo>${party('CustomerInfo', x)}<InvoiceDate>${xe(x.date)}</InvoiceDate><InvoiceType>${x.cr ? 'KS' : 'SF'}</InvoiceType><SpecialTaxation/>${x.cr ? `<References><Reference><ReferenceNo>${xe(x.cr.number)}</ReferenceNo><ReferenceDate>${xe(x.cr.issued)}</ReferenceDate></Reference></References>` : '<References/>'}<VATPointDate>${x.date}</VATPointDate>${tot(x, 1)}</Invoice>`
  ).join('')}
</SalesInvoices>
</SourceDocuments>
</iSAFFile>
`;
}
// The VAT return FR0600: which box each line of the month goes to (VMI's table of i.SAF codes and FR0600 boxes).
const FRB = [
  ['11', 'Sales taxed in Lithuania, without VAT'],
  ['12', 'Sales where the buyer pays the VAT (reverse charge)'],
  ['13', 'Sales without VAT (exempt)'],
  ['20', 'Services where the VAT is paid in another country'],
  ['23', 'Services bought from abroad'],
  ['24', 'Of them, from EU VAT payers'],
  ['25', 'Purchases, without VAT'],
  ['29', 'VAT on sales at 21%'],
  ['30', 'VAT on sales at 9%'],
  ['31', 'VAT on sales at 5%'],
  ['32', 'VAT you work out on services from abroad'],
  ['33', 'VAT you work out on reverse charge purchases'],
  ['35', 'VAT you can deduct'],
  ['36', 'VAT to pay (minus: to get back)']
];
function fr0600(R) {
  const b = {};
  const add = (k, v) => (b[k] = (b[k] || 0) + ct(v));
  R.S.forEach(x => {
    const vb = { PVM1: '29', PVM2: '30', PVM3: '31' }[x.code];
    if (vb) {
      add('11', x.net);
      add(vb, x.vatAmt);
    } else if (x.code === 'PVM5') add('13', x.net);
    else if (x.code === 'PVM25') add('12', x.net);
    else if (x.code === 'PVM15') add('20', x.net);
  });
  R.P.forEach(x => {
    add('25', x.net);
    add('35', x.vatAmt);
    if (x.code === 'PVM25') add('33', x.vatAmt);
    if (x.code === 'PVM21') {
      add('23', x.net);
      add('24', x.net);
      add('32', x.vatAmt);
    }
  });
  b['36'] = ['29', '30', '31', '32', '33', '34'].reduce((t, k) => t + (b[k] || 0), 0) - (b['35'] || 0);
  return b;
}
function glVat() {
  const m = F.glm || prevMonth;
  const R = vatRows(m);
  const V = vatSum(R);
  const miss = [...R.S, ...R.P].filter(x => x.miss);
  const co = COMP();
  const tb = (t, L) =>
    `<div class="card"><h2>${t}</h2><div class="tbl"><table class="fs"><tbody>${L.map(z => `<tr><td><b>${e(z.code)}</b><small>${e(PVMN[z.code] || '')} · ${pl(z.n, 'invoice', 'invoices')}</small></td><td class="num">${gEur(z.net)}<small>VAT ${gEur(z.vat)}</small></td></tr>`).join('') || '<tr><td class="note">None this month</td><td></td></tr>'}</tbody></table></div></div>`;
  return `<div class="card sec glres"><span>${V.due < 0 ? 'VAT refund' : 'VAT to pay'} for ${e(fm(m))}<small class="note" style="display:block">Upload i.SAF by ${fd(nextM(m) + '-20')}. File FR0600 and pay by ${fd(nextM(m) + '-25')}.</small></span><b class="${V.due < 0 ? 'neg' : ''}">${gEur(Math.abs(V.due))}</b></div>
 ${!F.glm ? `<p class="note">Showing ${e(fm(m))}. Pick another month at the top.</p>` : ''}
 <div class="grid c2 sec">${tb('Sales (issued invoices)', V.S)}${tb('Purchases (received invoices)', V.P)}</div>
 <div class="card sec"><dl class="dl"><dt>Output VAT</dt><dd>${gEur(V.out)} <small class="note">incl. reverse charge you self-assess</small></dd><dt>Input VAT you can deduct</dt><dd>${gEur(V.inp)}</dd><dt>${V.due < 0 ? 'VAT refund' : 'VAT to pay'}</dt><dd><b>${gEur(Math.abs(V.due))}</b></dd></dl>
 ${
   miss.length
     ? `<div class="banner" style="margin-top:12px">${pl(miss.length, 'invoice is', 'invoices are')} missing the other side's VAT or company code. i.SAF writes "ND" for them: ${e(
         miss
           .slice(0, 6)
           .map(x => x.name + ' ' + x.no)
           .join(', ')
       )}${miss.length > 6 ? '…' : ''}. Add the codes to the client, or on the supplier bill.</div>`
     : ''
 }
 ${
   R.skip.length
     ? `<p class="note" style="margin-top:8px">Left out of i.SAF (no VAT charged): ${e(
         R.skip
           .map(x => x.name)
           .filter((v, i, a) => a.indexOf(v) === i)
           .join(', ')
       )}.</p>`
     : ''
 }
 ${!co.code ? '<div class="banner">Add your company code in company details first: i.SAF needs it.</div>' : ''}
 <div class="acts" style="margin-top:12px"><button class="pri" data-a="isafDl" data-m="${m}">${ic('down')}Download i.SAF file (XML)</button><a class="btn" href="https://www.vmi.lt/evmi/i.saf" target="_blank" rel="noopener">Open i.SAF at VMI</a></div>
 <p class="note" style="margin-top:10px">Upload the file in VMI i.SAF with your own login, then fill the FR0600 return in My VMI with the totals above. The tax codes follow the VMI classifier; PVM15 for services to EU clients and PVM25 for construction reverse charge are worth confirming with your accountant once.</p></div>
 <div class="card sec"><h2>VAT return (FR0600)</h2><p class="note" style="margin:-4px 0 10px">The figures for each box. My VMI often fills them in from your i.SAF file: check they match before you send.</p><div class="tbl"><table class="fs"><tbody>${(() => {
   const b = fr0600(R);
   const L = FRB.filter(([k]) => b[k] || ['11', '25', '35', '36'].includes(k));
   return L.map(
     ([k, l]) =>
       `<tr${k === '36' ? ' class="tot"' : ''}><td><b>${k}</b> ${e(l)}</td><td class="num">${k === '36' ? '<b>' + gEur(b[k] || 0) + '</b>' : gEur(b[k] || 0)}</td></tr>`
   ).join('');
 })()}</tbody></table></div></div>`;
}
// Fixed assets: straight-line depreciation, posted monthly.
const FACC = {
  '1230': ['Machinery and equipment', '1239'],
  '1240': ['Vehicles', '1249'],
  '1250': ['Other equipment and tools', '1259']
};
function faDep(a, to) {
  const c = ct(a.cost),
    res = ct(a.residual || 0),
    n = Math.min(1200, Math.max(1, +a.life || 60));
  const per = Math.floor((c - res) / n);
  const out = [];
  const m0 = String(a.inUse || a.date || '').slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(m0) || !/^\d{4}-\d{2}/.test(String(to || ''))) return out;
  let m = nextM(m0),
    k = 0,
    acc = 0;
  while (m && m <= to.slice(0, 7) && k < n && k < 1200 && (!a.disposed || m <= a.disposed.slice(0, 7))) {
    k++;
    const amt = k === n ? c - res - acc : per;
    acc += amt;
    out.push([m, amt]);
    m = nextM(m);
  }
  return out;
}
function faNbv(a, to) {
  const d = faDep(a, to);
  return ct(a.cost) - sum(d, x => x[1]);
}
function glAssets() {
  const L = [...(D.assets || [])].sort((a, b) => (a.inUse < b.inUse ? -1 : 1));
  const ed = perm('payslips.manage');
  const t = today;
  return `<div class="card sec"><div class="ch"><div><h2>Fixed assets</h2><p class="note" style="margin:4px 0 0">Vans, machines and tools that last more than a year. Depreciation is booked at the end of every month, straight-line.</p></div>${ed ? `<button class="pri sm" data-a="faNew">${ic('plus')}Add asset</button>` : ''}</div>
 ${tbl(
   ['Asset', 'In use', '#Cost', '#Depreciated', '#Book value', ''],
   L.map(a => {
     const d = faDep(a, prevMonth + '-01');
     const dep = sum(d, x => x[1]);
     return `<tr><td><b>${e(a.name)}</b><small>${e(a.acc)} ${e((FACC[a.acc] || [''])[0])} · ${pl(+a.life || 60, 'month', 'months')}${a.disposed ? ' · disposed ' + fd(a.disposed) : ''}</small></td><td class="nw">${fd(a.inUse)}</td><td class="num">${eur(a.cost)}</td><td class="num">${gEur(dep)}<small>${gEur(d.length ? d[d.length - 1][1] : 0)} a month</small></td><td class="num"><b>${gEur(ct(a.cost) - dep)}</b></td><td>${ed ? `<div class="acts"><button class="sm" data-a="faEdit" data-id="${e(a.id)}">Edit</button></div>` : ''}</td></tr>`;
   }),
   'stack',
   'No assets yet. Add a van, a machine or expensive tools here instead of as a supplier bill.'
 )}</div>`;
}
function faForm(a) {
  form(
    a ? 'Edit asset' : 'Add fixed asset',
    [
      { k: 'name', l: 'What it is', req: 1, full: 1 },
      { k: 'acc', t: 'select', l: 'Type', o: Object.entries(FACC).map(([k, v]) => [k, k + ' ' + v[0]]) },
      { k: 'cost', t: 'number', l: 'Cost € excl. VAT', req: 1 },
      { k: 'inUse', t: 'date', l: 'In use from', req: 1 },
      { k: 'life', t: 'number', l: 'Useful life, months', req: 1 },
      { k: 'residual', t: 'number', l: 'Value at the end €' },
      {
        k: 'paidFrom',
        t: 'select',
        l: 'How it was paid',
        o: [
          ['4430', 'Supplier invoice, still to pay'],
          ['2710', 'Paid from the bank'],
          ['4210', 'Loan or leasing'],
          ['4495', 'Owner paid']
        ]
      },
      { k: 'disposed', t: 'date', l: 'Sold or scrapped on (if so)' }
    ],
    a || { acc: '1240', life: 60, inUse: today, paidFrom: '2710' },
    async o => {
      await put('assets', {
        ...(a || {}),
        ...o,
        id: a ? a.id : uid('fa'),
        cost: +o.cost || 0,
        life: +o.life || 60,
        residual: +o.residual || 0
      });
      toast('Asset saved');
    },
    a
      ? `<button type="button" class="no" data-a="del" data-col="assets" data-id="${e(a.id)}" style="margin-right:auto">Delete</button>`
      : '<p class="note" style="margin:0 auto 0 0;max-width:300px">Do not also add it as a supplier bill, or the cost is counted twice. Lithuanian minimum lives: cars 6 years, vans and machines 5, computers 3.</p>',
    1
  );
}
function glAssetE(E) {
  (D.assets || []).forEach(a => {
    if (!a.inUse || !a.cost) return;
    const pa = FACC[a.acc] || FACC['1250'];
    E.push(
      glEntry(a.inUse, 'fa', a.id, a.name, [
        [a.acc || '1250', +a.cost, 0],
        [a.paidFrom || '2710', 0, +a.cost]
      ])
    );
    faDep(a, prevMonth + '-01').forEach(([m, c]) => {
      const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).toISOString().slice(0, 10);
      E.push({
        id: 'dep-' + a.id + '-' + m,
        date: d,
        src: 'dep',
        ref: a.id,
        memo: a.name,
        lines: [
          ['6300', c, 0],
          [pa[1], 0, c]
        ]
      });
    });
  });
}
// Year-end: checklist and statements.
function glYear() {
  const y = F.gly || today.slice(0, 4);
  const E = glBuild();
  const C = glBal(E, '', y + '-12-31');
  const R = glBal(E, y + '-01-01', y + '-12-31');
  const v = (B, a) => (B[a] ? B[a].dr - B[a].cr : 0);
  const ms = Array.from({ length: 12 }, (_, i) => y + '-' + String(i + 1).padStart(2, '0')).filter(
    m => m < today.slice(0, 7) && E.some(x => x.date.startsWith(m))
  );
  const open = ms.filter(m => !closeDoc(m).closedAt);
  const st = by('settings', setKey('ye-' + y)) || {};
  const inc = -sum(
      Object.keys(R).filter(a => a[0] === '5'),
      a => v(R, a)
    ),
    exp = sum(
      Object.keys(R).filter(a => a[0] === '6'),
      a => v(R, a)
    );
  const bank = v(C, '2710');
  const sb = st.bankStmt != null && st.bankStmt !== '' ? ct(st.bankStmt) : null;
  const steps = [
    [
      !open.length,
      'Close every month',
      open.length ? `Still open: ${open.map(fm).join(', ')}` : 'All months closed',
      'go',
      'close'
    ],
    [
      sb != null && sb === bank,
      'Bank agrees with the statement',
      sb == null
        ? 'Enter the Luminor balance on 31 December'
        : sb === bank
          ? 'Matches ' + gEur(bank)
          : `Books ${gEur(bank)}, statement ${gEur(sb)}: difference ${gEur(bank - sb)}`,
      'yeBank',
      ''
    ],
    [
      !(D.bank || []).some(b => !b.mt && !b.cat && (b.date || '').startsWith(y)),
      'Sort every bank line',
      'Nothing left in "To review"',
      'go',
      'bank'
    ],
    [(D.assets || []).length > 0 || !!st.noAssets, 'Check fixed assets', 'Depreciation is booked to December', 'glTab', 'fa'],
    [!!st.sent, 'Send to the accountant', 'Statements and journal for the year-end check and the profit tax return', 'yeSent', '']
  ];
  return `<div class="card sec gs"><div class="ch"><h2>Year-end ${y}</h2><span class="pill ${steps.every(s => s[0]) ? 'g' : 'a'}">${steps.filter(s => s[0]).length} of ${steps.length} done</span></div><ol class="gsl">${steps.map(([ok, t, d, a, p]) => `<li class="${ok ? 'ok' : ''}"><span class="gsn">${ok ? ic('check') : ''}</span><div><b>${t}</b><small>${e(d)}</small></div>${ok ? '<span class="pill g">Done</span>' : `<button class="sm pri" data-a="${a}"${p ? ` data-p="${p}" data-t="${p}"` : ''} data-y="${y}">${a === 'yeBank' ? 'Enter balance' : a === 'yeSent' ? 'Mark sent' : 'Open'}</button>`}</li>`).join('')}</ol></div>
 ${ptCard(y, inc, exp, st)}
 <div class="acts sec"><button class="pri" data-a="yeDl" data-y="${y}">${ic('down')}Financial statements ${y} (HTML)</button><button data-a="glCsv">${ic('down')}Journal (CSV)</button><button class="pri" data-a="packDl" data-y="${y}">${ic('down')}Year-end pack ${y} (ZIP)</button></div>
 <p class="note">The statements follow the short form for small companies (balance sheet and profit and loss). Profit tax (PLN204) and the filing to the Registry Centre are done by your accountant from these. The year-end pack holds everything the accountant needs in one file; you can also give them a read-only login (Logins, accountant, “Read only”).</p>`;
}
// Profit tax (pelno mokestis) for the year: an estimate for the PLN204 return. Rates by year: standard and small company.
const PTR = y => (+y >= 2026 ? [17, 7] : +y === 2025 ? [16, 6] : [15, 5]);
function ptCalc(y, inc, exp, st) {
  const [std, small] = PTR(y);
  const rate = st.ptRate != null && st.ptRate !== '' ? +st.ptRate : inc < 30000000 ? small : std;
  const profit = inc - exp;
  const nd = ct(st.ptNonDed);
  const base = profit + nd;
  // Losses of earlier years reduce the taxable profit by at most 70%, except for companies on the small rate.
  const cap = base > 0 ? (rate < std ? base : Math.round(base * 0.7)) : 0;
  const loss = Math.min(ct(st.ptLoss), cap);
  const taxable = Math.max(0, base - loss);
  return {
    std,
    small,
    rate,
    profit,
    nd,
    loss,
    taxable,
    tax: Math.round((taxable * rate) / 100),
    set: st.ptRate != null && st.ptRate !== ''
  };
}
function ptCard(y, inc, exp, st) {
  const T = ptCalc(y, inc, exp, st);
  return `<div class="card sec"><div class="ch"><h2>Profit tax ${y}</h2><button class="sm" data-a="ptEdit" data-y="${y}">Adjust</button></div>
 <dl class="dl"><dt>Profit before tax by the books</dt><dd>${gEur(T.profit)}</dd><dt>Plus costs that are not deductible</dt><dd>${gEur(T.nd)} <small class="note">fines, half of entertainment, gifts over the limit…</small></dd><dt>Less tax losses of earlier years</dt><dd>${gEur(T.loss)}</dd><dt>Taxable profit</dt><dd>${gEur(T.taxable)}</dd><dt>Rate</dt><dd>${T.rate}% <small class="note">${T.rate === T.std ? 'standard rate' : T.rate === T.small ? 'small company rate' : ''}${T.set ? '' : ', guessed from the income'}</small></dd><dt>Profit tax</dt><dd><b>${gEur(T.tax)}</b></dd></dl>
 <p class="note" style="margin-top:8px">An estimate for the PLN204 return, due by ${fd(+y + 1 + '-06-15')}. The ${T.small}% rate is for companies with income under €300,000 and fewer than 10 employees, owned by people. Check the figures with your accountant before filing.</p></div>`;
}
function yeHtml(y) {
  const E = glBuild();
  const C = glBal(E, '', y + '-12-31');
  const R = glBal(E, y + '-01-01', y + '-12-31');
  const v = (B, a) => (B[a] ? B[a].dr - B[a].cr : 0);
  const co = COMP();
  const rows = (B, cls, neg) =>
    Object.keys(B)
      .filter(a => cls.includes(a[0]) && v(B, a))
      .sort()
      .map(a => `<tr><td>${a}</td><td>${xe(accN(a))}</td><td class="n">${n2((neg ? -v(B, a) : v(B, a)) / 100)}</td></tr>`)
      .join('');
  const tot = (B, cls, neg) =>
    n2(
      sum(
        Object.keys(B).filter(a => cls.includes(a[0])),
        a => (neg ? -v(B, a) : v(B, a))
      ) / 100
    );
  const res = -sum(
    Object.keys(C).filter(a => '56'.includes(a[0])),
    a => v(C, a)
  );
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>Financial statements ${y}</title><style>body{font:13px/1.5 Arial,sans-serif;max-width:820px;margin:32px auto;color:#111}h1{font-size:20px;margin:0}h2{font-size:15px;margin:24px 0 6px;border-bottom:2px solid #111}table{width:100%;border-collapse:collapse}td{padding:4px 6px;border-bottom:1px solid #ddd}td.n{text-align:right;white-space:nowrap}tr.t td{font-weight:bold;border-top:2px solid #111}small{color:#555}</style>
<h1>${xe(co.name || '')}</h1><small>Company code ${xe(co.code || '')} · VAT ${xe(co.vat || '')} · ${xe(co.address || '')}</small>
<h2>Balance sheet, 31 December ${y} (EUR)</h2><table>${rows(C, '1')}${rows(C, '2')}<tr class="t"><td></td><td>Total assets</td><td class="n">${tot(C, '12')}</td></tr>${rows(C, '3', 1)}<tr><td></td><td>Retained earnings and result</td><td class="n">${n2(res / 100)}</td></tr>${rows(C, '4', 1)}<tr class="t"><td></td><td>Total equity and liabilities</td><td class="n">${n2(
    (-sum(
      Object.keys(C).filter(a => '34'.includes(a[0])),
      a => v(C, a)
    ) +
      res) /
      100
  )}</td></tr></table>
<h2>Profit and loss, 1 January to 31 December ${y} (EUR)</h2><table>${rows(R, '5', 1)}<tr class="t"><td></td><td>Total income</td><td class="n">${tot(R, '5', 1)}</td></tr>${rows(R, '6')}<tr class="t"><td></td><td>Total expenses</td><td class="n">${tot(R, '6')}</td></tr><tr class="t"><td></td><td>Profit or loss before profit tax</td><td class="n">${n2(
    -sum(
      Object.keys(R).filter(a => '56'.includes(a[0])),
      a => v(R, a)
    ) / 100
  )}</td></tr></table>
<p><small>Prepared from GTG Workforce on ${today}. Draft for the accountant's review.</small></p></html>`;
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  isafDl: d =>
    saveText('iSAF_' + String(COMP().code || '').replace(/\D/g, '') + '_' + d.m + '.xml', isafXml(d.m), 'application/xml'),
  faNew: () => faForm(null),
  faEdit: d => faForm((D.assets || []).find(a => a.id === d.id)),
  yeBank: d => {
    const c = by('settings', setKey('ye-' + d.y)) || { id: setKey('ye-' + d.y) };
    form(
      'Bank balance on 31 December ' + d.y,
      [{ k: 'bankStmt', t: 'number', l: 'Balance on the Luminor statement €', req: 1 }],
      c,
      async o => {
        await put('settings', { ...c, id: setKey('ye-' + d.y), bankStmt: o.bankStmt });
        toast('Saved');
      }
    );
  },
  yeSent: d => {
    const c = by('settings', setKey('ye-' + d.y)) || { id: setKey('ye-' + d.y) };
    put('settings', { ...c, id: setKey('ye-' + d.y), sent: today });
    toast('Marked sent');
  },
  ptEdit: d => {
    const c = by('settings', setKey('ye-' + d.y)) || { id: setKey('ye-' + d.y) };
    const [std, small] = PTR(d.y);
    form(
      'Profit tax ' + d.y,
      [
        {
          k: 'ptRate',
          t: 'select',
          l: 'Rate',
          o: [
            [String(std), std + '% standard rate'],
            [String(small), small + '% small company'],
            ['0', '0% first two years of a small company']
          ],
          blank: 'Guess from the income'
        },
        { k: 'ptNonDed', t: 'number', l: 'Costs that are not deductible €', step: '0.01' },
        { k: 'ptLoss', t: 'number', l: 'Tax losses of earlier years to use €', step: '0.01' }
      ],
      c,
      async o => {
        await put('settings', { ...c, id: setKey('ye-' + d.y), ptRate: o.ptRate, ptNonDed: o.ptNonDed, ptLoss: o.ptLoss });
        toast('Saved');
      }
    );
  },
  yeDl: d => saveText('Financial_statements_' + d.y + '.html', yeHtml(d.y), 'text/html')
});
