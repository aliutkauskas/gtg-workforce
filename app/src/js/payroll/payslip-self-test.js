/*
 * payroll/payslip-self-test.js
 * Payroll self-test: reference cases checked against the accountant's register, and checks on each month's
 * payslips.
 */
// ---------- payroll self-test: reference cases (checked against the accountant's B1 register) and checks on each month's payslips ----------
const PAYREF = [
  [
    'A1, full month, pension accumulation 3%',
    { per: '2026-11', share: 1, w: { pension3: 1 }, base: 1910, dnDays: 30, dnRate: 69 },
    { sal: 1910, gpm: 382, sodra: 429.75, emp: 33.81, allow: 2070 }
  ],
  [
    'A1, full month',
    { per: '2026-11', share: 1, w: {}, base: 1910, dnDays: 30, dnRate: 69 },
    { sal: 1910, gpm: 382, sodra: 372.45, emp: 33.81, allow: 2070 }
  ],
  [
    'A1, 95% of the month, 27 days abroad',
    { per: '2026-11', share: 0.95, w: {}, base: 1910, dnDays: 27, dnRate: 69 },
    { sal: 1814.5, gpm: 362.9, sodra: 353.83, emp: 32.11, allow: 1863 }
  ],
  [
    'Minimum wage with tax-free amount (NPD)',
    { per: '2026-11', share: 1, w: { npd: 1 }, base: 1153, dnDays: 0 },
    { sal: 1153, gpm: 81.2, sodra: 224.84, emp: 20.4, allow: 0 }
  ],
  [
    'A1, 20 days abroad, pension accumulation',
    { per: '2026-11', share: 1, w: { pension3: 1 }, base: 1337, dnDays: 20, dnRate: 69 },
    { sal: 1337, gpm: 267.4, sodra: 300.83, emp: 23.67, allow: 1380 }
  ],
  [
    '2027 minimum wage (€1,245) with NPD',
    { per: '2027-01', share: 1, w: { npd: 1 }, base: 1245, dnDays: 0 },
    { sal: 1245, gpm: 99.6, sodra: 242.78, emp: 22.03, allow: 0 }
  ],
  [
    'Part-time pay below the minimum wage',
    { per: '2026-11', share: 1, w: {}, base: 600, dnDays: 0, fShare: 1 },
    { sal: 600, gpm: 120, sodra: 117, emp: 128.24, allow: 0 }
  ]
];
// Basic country payroll: one month by hand for each kind of rule, in the country's currency [gross, income tax, contributions, net].
const PAYREFC = [
  ['PL', 8000, 498.38, 1718.09, 5783.53, 'contributions, then health on what is left, tax credit'],
  ['CZ', 45000, 4180, 5220, 35600, 'yearly tax credit'],
  ['EE', 2000, 270.16, 72, 1657.84, 'tax-free amount after contributions'],
  ['RO', 9000, 585, 3150, 5265, 'flat tax after contributions'],
  ['HU', 700000, 105000, 129500, 465500, 'flat tax on gross pay'],
  ['GB', 2500, 290.5, 116.16, 2093.34, 'contributions above a monthly amount'],
  ['GB', 12000, 4250.25, 407.5, 7342.25, 'the personal allowance running out'],
  ['NO', 50000, 7145.42, 4869.62, 37984.96, 'standard deduction with a ceiling, bracket tax'],
  ['LV', 2000, 316.2, 210, 1473.8, 'tax-free amount']
];
// German income tax 2026 by the formula in the law (section 32a of the income tax act).
const deTax26 = x => {
  const y = (x - 12348) / 1e4,
    z = (x - 17799) / 1e4;
  return x <= 12348
    ? 0
    : x <= 17799
      ? (914.51 * y + 1400) * y
      : x <= 69878
        ? (173.1 * z + 2397) * z + 1034.87
        : x <= 277825
          ? 0.42 * x - 11135.63
          : 0.45 * x - 19470.38;
};
function payTests() {
  const out = [];
  const own = !+COMP().sodraEmp || Math.abs(+COMP().sodraEmp - 1.77) < 1e-9;
  PAYREF.forEach(([n, inp, exp]) => {
    const x = a1Calc({ ...inp, w: { id: 't', contractType: 'Employment contract', ...inp.w } });
    const got = { sal: x.sal, gpm: x.gpm, sodra: r2(x.vsd + x.psd), emp: x.emp, allow: x.allow };
    const bad = Object.keys(exp).filter(k => !(k === 'emp' && !own) && Math.abs(got[k] - exp[k]) > 0.005);
    out.push({ n, ok: !bad.length, bad: bad.map(k => `${k} ${got[k]} (expected ${exp[k]})`) });
  });
  const T = (n, ok, msg) => out.push({ n, ok: !!ok, bad: ok ? [] : [msg] });
  T('Working days in December 2026 (Christmas Eve and Christmas off)', wdOf('2026-12') === 21, 'got ' + wdOf('2026-12'));
  T('Working days in May 2026', wdOf('2026-05') === 20, 'got ' + wdOf('2026-05'));
  T('Personal code check digit', ltPcOk('37801100106') && !ltPcOk('37801100107'), 'check digit test failed');
  PAYREFC.forEach(([c, g, tax, soc, net, n]) => {
    const x = cpCalc(cpStart(c), g, '');
    T(
      `${ctryName(c)}: ${n}`,
      Math.abs(x.tax - tax) < 0.011 && Math.abs(x.soc - soc) < 0.021 && Math.abs(x.net - net) < 0.021,
      `tax ${x.tax}, contributions ${x.soc}, net ${x.net}`
    );
  });
  T(
    'Germany: tax rates that climb match the formula in the law',
    [12000, 15000, 17799, 30000, 45000, 69878, 100000, 300000].every(
      x => Math.abs(cpTax(cpStart('DE').bands, x) - deTax26(x)) < 1.5
    ),
    'more than 1.50 a year apart'
  );
  const kv = KVDEF.groups.find(g => g[0] === '3');
  T(
    'Austria: KV Lohngruppe 3 per hour with 13th and 14th',
    r2(kv[2] / KVDEF.div) === 17.66 && r2((kv[2] * KVDEF.sz) / 12 / KVDEF.div) === 20.6,
    'wrong KV hourly figure'
  );
  return out;
}
function payAudit(m) {
  const ps = D.payslips.filter(p => p.period === m);
  const out = [];
  const add = (lvl, p, t) => out.push({ lvl, p, t });
  const seen = {};
  ps.forEach(p => {
    const w = by('workers', p.workerId);
    if (!w) {
      add('r', p, 'Worker record is missing');
      return;
    }
    const c = pay(p);
    const prof = c.prof;
    if (seen[p.workerId]) add('r', p, 'Two payslips for the same month');
    seen[p.workerId] = 1;
    if (c.net < 0) add('r', p, 'Net pay is below zero');
    if (prof !== 'sub' && prof !== 'fin' && prof !== 'std' && !w.personalCode && !w.sodraNo)
      add('a', p, 'No personal code or Sodra number for the GPM and Sodra reports');
    if (prof !== 'lt') {
      const ah = sum(
        D.hours.filter(h => h.workerId === w.id && String(h.date).startsWith(m) && h.status === 'approved'),
        h => +h.hours || 0
      );
      const ph = (+p.hours || 0) + (+p.ot || 0);
      if (ah && Math.abs(ah - ph) > 0.5 && !p.regPay) add('a', p, `Payslip has ${num(ph)} h, approved timesheets ${num(ah)} h`);
    }
    if (prof === 'lt' && c.a1 && c.a1.sb < c.a1.floor - 0.005)
      add('a', p, 'Salary for the month is below the minimum wage, employer pays Sodra on the minimum');
    const at = typeof atPs === 'function' ? atPs(p) : null;
    if (at && at.short > 0.005) add('r', p, `${eur(at.short)} below the Austrian KV minimum`);
    if (prof === 'std' && !(p.rule && p.rule.ok))
      add('a', p, `The ${ctryName(c.ctry)} payroll figures were not confirmed when this was made`);
    if (c.gross <= 0 && prof !== 'sub') add('a', p, 'Gross pay is zero');
  });
  return out;
}
function payCheckCard(m) {
  const T = payTests();
  const bad = T.filter(x => !x.ok);
  const A = payAudit(m);
  const red = A.filter(x => x.lvl === 'r');
  return `<div class="card"><div class="ch"><h2>Payroll checks · ${fm(m)}</h2><span class="pill ${bad.length || red.length ? 'r' : A.length ? 'a' : 'g'}">${bad.length || red.length ? 'Fix before paying' : A.length ? pl(A.length, 'thing to look at', 'things to look at') : 'All clear'}</span></div>
 <p class="note" style="margin:4px 0 10px">The calculator is tested on ${T.length} reference cases, including payslips checked against the accountant's B1 register. Then every payslip for the month is checked.</p>
 <div class="hock sm" style="grid-template-columns:1fr"><div class="${bad.length ? '' : 'ok'}"><span class="hoi">${bad.length ? '' : ic('check')}</span><span><b>${bad.length ? `${bad.length} of ${T.length} reference cases fail` : `All ${T.length} reference cases pass`}</b><small>${bad.length ? bad.map(x => e(x.n) + ': ' + e(x.bad.join(', '))).join('<br>') : 'Income tax, Sodra, employer Sodra with the Guarantee Fund, NPD, allowances, working days'}</small></span></div>
 ${
   A.length
     ? A.slice(0, 8)
         .map(
           x =>
             `<div><span class="hoi ${x.lvl}"></span><span style="flex:1"><b>${e(wname(x.p.workerId))}</b><small>${e(x.t)}</small></span><button class="sm" data-a="viewPay" data-id="${e(x.p.id)}">View</button></div>`
         )
         .join('') +
       (A.length > 8 ? `<div><span class="hoi"></span><span><small>and ${A.length - 8} more</small></span></div>` : '')
     : `<div class="ok"><span class="hoi">${ic('check')}</span><span><b>${D.payslips.some(p => p.period === m) ? 'Every payslip looks right' : 'No payslips for this month yet'}</b><small>Hours match the approved timesheets, no negative pay, codes in place</small></span></div>`
 }</div></div>`;
}
