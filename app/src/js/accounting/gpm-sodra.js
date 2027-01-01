/*
 * accounting/gpm-sodra.js
 * Lithuanian payroll taxes: the monthly GPM and Sodra figures, cards and files.
 */
// ---------- Lithuanian payroll taxes (GPM and Sodra) ----------
const wkday = d => {
  let x = d;
  for (let i = 0; i < 4; i++) {
    const g = new Date(x + 'T12:00:00Z').getUTCDay();
    if (g && g < 6) return x;
    x = addDays(x, 1);
  }
  return x;
};
function taxPack(m) {
  const co = COMP();
  const pd = Math.min(28, Math.max(1, +co.payDay || 10));
  const n1 = nextM(m),
    n2_ = nextM(n1);
  const payOn = n1 + '-' + pad(pd);
  const LTP = ['a1', 'lt'];
  const PS = D.payslips.filter(p => p.period === m);
  const L = PS.filter(p => LTP.includes(p.profile || profOf(by('workers', p.workerId)))).map(p => {
    const w = by('workers', p.workerId) || {};
    const c = pay(p);
    return {
      p,
      w,
      c,
      base: Math.max(c.taxable, c.floor || 0),
      pen: r2(c.taxable * 0.0872),
      sick: r2(c.taxable * 0.0199),
      mat: r2(c.taxable * 0.0181),
      acc: r2(c.taxable * ((c.a1 && c.a1.p3) || 0)),
      psd: r2(c.psd),
      vsd: r2(c.vsd),
      gpm: r2(c.gpm),
      er: r2(c.emp),
      miss: [!w.personalCode && !w.sodraNo ? 'personal code or Sodra number' : '', !w.dob ? 'date of birth' : ''].filter(Boolean),
      low: c.prof === 'a1' && c.a1 && c.a1.base < a1Min(m)
    };
  });
  // subcontractors: 15% withheld goes on the monthly GPM313; B class payments only on the yearly GPM312
  const SV = [],
    SB = [];
  PS.forEach(p => {
    const c = pay(p);
    if (c.prof !== 'sub') return;
    const w = by('workers', p.workerId) || {};
    const x = { p, w, c, code: c.code, gpm: r2(c.gpm || 0) };
    if (c.gpm) SV.push(x);
    else if (c.code) SB.push(x);
  });
  const chk = [...new Set([...L, ...SV, ...SB].map(x => x.w))].map(w => [w, taxChecks(w)]).filter(x => x[1].length);
  const T = {
    gpm: r2(sum(L, x => x.gpm) + sum(SV, x => x.gpm)),
    svGpm: sum(SV, x => x.gpm),
    vsd: sum(L, x => x.vsd),
    psd: sum(L, x => x.psd),
    er: sum(L, x => x.er),
    taxable: sum(L, x => x.c.taxable),
    allow: sum(L, x => x.c.allow)
  };
  T.sodra = r2(T.vsd + T.psd + T.er);
  const gpmDue = wkday(pd <= 15 ? n1 + '-15' : mEnd(n1));
  // 1-SD / 2-SD: A1 workers starting or leaving around this month
  const lo = m + '-01',
    hi = mEnd(n1);
  const sd1 = ownWs().filter(w => LTP.includes(profOf(w)) && w.start && w.start >= lo && w.start <= hi);
  const sd2 = ownWs().filter(w => LTP.includes(profOf(w)) && w.end && w.end >= lo && w.end <= hi);
  return { m, L, SV, SB, chk, T, payOn, gpmDue, samDue: wkday(n1 + '-15'), g313Due: wkday(n2_ + '-15'), g313M: n1, sd1, sd2 };
}
const TAXK = [
  ['sodraSam', 'Sodra monthly report (SAM) filed'],
  ['sodraPay', 'Sodra contributions paid'],
  ['gpmPay', 'Income tax (GPM) paid'],
  ['gpm313', 'GPM313 declaration filed']
];
function taxCard(m) {
  const t = taxPack(m);
  const dn = closeDoc(m).done || {};
  const pm = perm('payslips.manage');
  if (!t.L.length && !t.SV.length && !t.sd1.length && !t.sd2.length)
    return `<div class="card sec"><h2>GPM and Sodra · ${fm(m)}</h2><p class="note" style="margin-top:6px">No payslips for workers taxed in Lithuania this month${D.payslips.some(p => p.period === m) ? '' : '. Generate payslips first'}.</p></div>`;
  const step = (k, l, due, amt, sub) => {
    const d = dn[k];
    const late = !d && due < today;
    return `<div class="txs${d ? ' ok' : late ? ' late' : ''}"><span class="ib ${d ? 'g' : late ? 'r' : 'a'}">${ic(d ? 'check' : 'clock')}</span><div><b>${l}</b><small>${d ? 'Done ' + fd(d) : `Due ${fd(due)}`}${sub ? ' · ' + sub : ''}</small></div>${amt != null ? `<b class="num">${eur(amt)}</b>` : '<span></span>'}${pm ? (d ? `<button class="sm" data-a="taxUndo" data-k="${k}" data-m="${m}">Undo</button>` : `<button class="sm" data-a="taxDone" data-k="${k}" data-m="${m}">Mark done</button>`) : ''}</div>`;
  };
  const warn = [
    ...t.chk.map(([w, I]) => `${e(wn(w))}: ${e(I.join('; '))}`),
    ...t.L.filter(x => x.low).map(
      x => `${e(wn(x.w))}: taxed salary is below ${eur(a1Min(m))} (1.65 × minimum wage), so the allowance may be taxable`
    )
  ];
  const sd = [
    ...t.sd1.map(w => [w, '1-SD', `starts ${fd(w.start)}`, 'sodra1At', addDays(w.start, -1)]),
    ...t.sd2.map(w => [w, '2-SD', `last day ${fd(w.end)}`, 'sodra2At', addDays(w.end, 1)])
  ];
  return `<div class="card sec txc"><div class="ch"><div><h2>GPM and Sodra · ${fm(m)} payslips</h2><p class="note" style="margin:4px 0 0">${pl(t.L.length, 'worker', 'workers')} taxed in Lithuania · salaries ${eur(t.T.taxable)} · tax-free allowances ${eur(t.T.allow)} · paid out ${fd(t.payOn)}</p></div><span class="pill ${TAXK.every(([k]) => dn[k]) ? 'g' : 'a'}">${TAXK.filter(([k]) => dn[k]).length} of 4 done</span></div>
 <div class="txl">${step('sodraSam', 'Sodra monthly report (SAM) in EDAS', t.samDue, null, `${pl(t.L.length, 'person', 'people')}, salaries ${eur(t.T.taxable)}`)}${step('sodraPay', 'Pay Sodra contributions, payment code 252', t.samDue, t.T.sodra, `employees ${eur(t.T.vsd + t.T.psd)} + employer ${eur(t.T.er)}`)}${step('gpmPay', 'Pay income tax (GPM) to VMI, payment code 1311', t.gpmDue, t.T.gpm, `withheld from wages paid ${fd(t.payOn)}${t.SV.length ? `, incl. ${eur(t.T.svGpm)} from ${t.SV.length} self-employed (code 77)` : ''}`)}${step('gpm313', 'GPM313 declaration in VMI EDS', t.g313Due, null, `covers payments made in ${fm(t.g313M)}`)}</div>
 ${sd.length ? `<div class="txn"><b>Sodra notices for starters and leavers</b>${sd.map(([w, f, l, k, due]) => `<div><span>${f} · ${e(wn(w))} · ${l}</span><small>${w[k] ? 'Filed ' + fd(w[k]) : `due by ${fd(due)}`}</small>${pm && !w[k] ? `<button class="sm" data-a="sdFiled" data-id="${e(w.id)}" data-k="${k}">Mark filed</button>` : ''}</div>`).join('')}</div>` : ''}
 ${warn.length ? `<div class="txw">${warn.map(x => `<p class="warn a">${x}</p>`).join('')}</div>` : ''}
 <div class="acts" style="margin-top:12px"><button data-a="taxDl" data-k="gpm" data-m="${m}">${ic('down')}GPM313 lines (CSV)</button><button data-a="taxDl" data-k="sam" data-m="${m}">${ic('down')}Sodra SAM lines (CSV)</button><button data-a="taxDl" data-k="reg" data-m="${m}">${ic('down')}Payroll register (CSV)</button><button data-a="taxDl" data-k="g312" data-m="${m}">${ic('down')}Yearly GPM312 list ${m.slice(0, 4)} (CSV)</button>${window.GTG_SERVER && S.role === 'superadmin' ? `<label class="chk"><input type="checkbox" id="tx-rem" ${(MS || {}).tax === false ? '' : 'checked'}${!MS && !MSerr && S.role === 'superadmin' ? (setTimeout(msLoad, 0), '') : ''}> Email reminders on the 10th and 14th</label>` : ''}</div>
 <p class="note" style="margin-top:10px">The files list each person with the numbers the forms need, for your accountant or for typing into EDS and EDAS. Filing needs your own or the accountant's login. Rates and the minimum wage are 2026 estimates for the accountant to confirm. Due dates move to the next working day after a weekend, but public holidays are not checked. Income type codes: 01 wages, 93 individual activity certificate and 92 business licence (class B, on the yearly GPM312 due in February), 77 service contract with a private person (class A, 15% withheld) or with a member of our own MB (class B).</p></div>`;
}
function taxCsv(m, k) {
  const t = taxPack(m);
  if (k === 'reg') {
    const P = D.payslips
      .filter(p => p.period === m && !isInvP(p))
      .map(p => {
        const c = pay(p),
          w = by('workers', p.workerId) || {};
        const adds = sum(p.adds || [], a => a.amount);
        const sal = c.a1 ? c.a1.sal : r2(c.gross - adds - (+p.otPay || 0));
        const ot = c.a1 ? c.a1.ot : +p.otPay || 0;
        const oth = r2(c.ded);
        return {
          w,
          c,
          sal,
          ot,
          adds,
          hol: c.lv ? c.lv.holPay : 0,
          sick: c.lv ? c.lv.sickPay : 0,
          allow: c.allow || 0,
          gross: c.gross,
          gpm: c.prof === 'fin' ? r2(c.lines[0][1]) : c.prof === 'std' ? c.itax : r2(c.gpm || 0),
          sod:
            c.prof === 'fin'
              ? r2(c.tax - c.lines[0][1])
              : c.prof === 'std'
                ? r2(c.tax - c.itax)
                : r2((c.vsd || 0) + (c.psd || 0)),
          oth,
          net: c.net,
          er: r2(c.emp || 0)
        };
      });
    const S = f => n2(sum(P, f));
    const sodE = sum(
        P.filter(x => ['a1', 'lt'].includes(x.c.prof)),
        x => x.sod + x.er
      ),
      gpmLT = sum(
        P.filter(x => x.c.prof !== 'fin' && x.c.prof !== 'std'),
        x => x.gpm
      );
    return csv([
      ['Payroll register', fm(m)],
      [],
      [
        'No.',
        'Worker',
        'Tax profile',
        'Basic pay',
        'Extra pay',
        'Holiday pay',
        'Sick pay (days 1–2)',
        'Other additions',
        'Daily allowance',
        'Total accrued',
        'Income tax (GPM)',
        'Sodra employee' + '',
        'Other deductions',
        'Net to pay',
        'Employer Sodra'
      ],
      ...P.map((x, i) => [
        i + 1,
        wn(x.w),
        profName(x.c.prof, x.c.ctry),
        n2(x.sal),
        n2(x.ot),
        n2(x.hol),
        n2(x.sick),
        n2(x.adds),
        n2(x.allow),
        n2(x.gross),
        n2(x.gpm),
        n2(x.sod),
        n2(x.oth),
        n2(x.net),
        n2(x.er)
      ]),
      [
        '',
        'Total',
        '',
        S(x => x.sal),
        S(x => x.ot),
        S(x => x.hol),
        S(x => x.sick),
        S(x => x.adds),
        S(x => x.allow),
        S(x => x.gross),
        S(x => x.gpm),
        S(x => x.sod),
        S(x => x.oth),
        S(x => x.net),
        S(x => x.er)
      ],
      [],
      ['Payment code', 'Amount', 'Purpose'],
      ['252', n2(sodE), 'Sodra: state social insurance for people on employment contracts (employee + employer)'],
      ['1311', n2(gpmLT + t.T.svGpm), 'Personal income tax (GPM)']
    ]);
  }
  if (k === 'g312') {
    const y = m.slice(0, 4);
    const R = [];
    const by_ = {};
    D.payslips
      .filter(p => String(p.period || '').startsWith(y))
      .forEach(p => {
        const c = pay(p);
        if (c.prof !== 'sub' || !c.code || c.gpm) return;
        const w = by('workers', p.workerId) || {};
        const k2 = w.id + '|' + c.code;
        const o = by_[k2] || (by_[k2] = { w, code: c.code, amt: 0, n: 0 });
        o.amt += c.gross;
        o.n++;
      });
    Object.values(by_).forEach(o =>
      R.push([
        y,
        o.w.personalCode || '',
        wn(o.w),
        o.w.dob || '',
        o.w.ivNo || '',
        o.code,
        'B',
        ctryName(resOf(o.w)),
        n2(o.amt),
        o.n
      ])
    );
    return csv([
      [
        'Year',
        'Personal code',
        'Name',
        'Date of birth',
        'Certificate or licence no.',
        'Income type code',
        'Class',
        'Tax residence',
        'Paid in the year',
        'Invoices'
      ],
      ...R
    ]);
  }
  if (k === 'gpm')
    return csv([
      [
        'Payment month',
        'Paid on',
        'Personal code',
        'Name',
        'Date of birth',
        'Tax residence',
        'Income type',
        'Class',
        'Taxable amount',
        'Tax-free amount (NPD)',
        'Income tax withheld',
        'Tax-free daily allowance (not taxed)'
      ],
      ...t.L.map(x => [
        t.g313M,
        t.payOn,
        x.w.personalCode || '',
        wn(x.w),
        x.w.dob || '',
        ctryName(resOf(x.w)),
        '01 employment contract',
        'A',
        n2(x.c.taxable),
        n2(x.c.npd),
        n2(x.gpm),
        n2(x.c.allow)
      ]),
      ...t.SV.map(x => [
        t.g313M,
        x.p.paidOn || t.payOn,
        x.w.personalCode || '',
        wn(x.w),
        x.w.dob || '',
        ctryName(resOf(x.w)),
        x.code + ' service contract',
        'A',
        n2(x.c.gross),
        n2(0),
        n2(x.gpm),
        n2(0)
      ]),
      ['', '', '', 'Total', '', '', '', '', n2(t.T.taxable + sum(t.SV, x => x.c.gross)), '', n2(t.T.gpm), n2(t.T.allow)]
    ]);
  return csv([
    [
      'Month',
      'Personal code',
      'Sodra number',
      'Name',
      'Date of birth',
      'Insured income',
      'Contribution base',
      'Pension 8.72%',
      'Sickness 1.99%',
      'Maternity 1.81%',
      'Pension accumulation 3%',
      'Health 6.98%',
      'Employee total',
      'Employer',
      'Total to Sodra'
    ],
    ...t.L.map(x => [
      m,
      x.w.personalCode || '',
      x.w.sodraNo || '',
      wn(x.w),
      x.w.dob || '',
      n2(x.c.taxable),
      n2(x.base),
      n2(x.pen),
      n2(x.sick),
      n2(x.mat),
      n2(x.acc),
      n2(x.psd),
      n2(x.vsd + x.psd),
      n2(x.er),
      n2(x.vsd + x.psd + x.er)
    ]),
    ['', '', '', 'Total', '', n2(t.T.taxable), '', '', '', '', '', n2(t.T.psd), n2(t.T.vsd + t.T.psd), n2(t.T.er), n2(t.T.sodra)]
  ]);
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  taxDone: d => {
    markClose(d.k, d.m);
    toast('Marked as done');
  },
  taxUndo: d => {
    const c = closeDoc(d.m);
    const dn = { ...(c.done || {}) };
    delete dn[d.k];
    put('settings', { ...c, id: setKey('close-' + d.m), done: dn });
  },
  taxDl: d =>
    saveText(
      (d.k === 'gpm'
        ? 'GPM313_lines_'
        : d.k === 'reg'
          ? 'Payroll_register_'
          : d.k === 'g312'
            ? 'GPM312_B_class_' + d.m.slice(0, 4) + '_'
            : 'Sodra_SAM_lines_') +
        (d.k === 'g312' ? '' : d.m) +
        '.csv',
      taxCsv(d.m, d.k)
    ),
  sdFiled: async d => {
    const w = by('workers', d.id);
    if (!w) return;
    await put('workers', { ...w, [d.k]: today });
    toast((d.k === 'sodra1At' ? '1-SD' : '2-SD') + ' marked as filed for ' + wn(w));
  }
});
