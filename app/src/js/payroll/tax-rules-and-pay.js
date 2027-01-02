/*
 * payroll/tax-rules-and-pay.js
 * Tax profiles (A1, LT, FIN, self-employed), Lithuanian working days and holidays, leave and sick pay, tax
 * residency, and pay(): the one place that works out a payslip.
 */
const TAXP = {
  a1: {
    label: 'Employee A1',
    short: 'Posted (A1)',
    desc: 'Posted worker with an A1 certificate. Base salary taxed at home, plus a tax-free secondment allowance for each day abroad.'
  },
  fin: {
    label: 'Employee FIN',
    short: 'Employee · FI tax card',
    desc: 'All Finnish taxes and contributions.',
    tyel: 0.073,
    unemp: 0.0089,
    health: 0.0198,
    wht: 0.25,
    eTyel: 0.171,
    eUnemp: 0.0031,
    eHealth: 0.0191,
    eIns: 0.008
  },
  sub: {
    label: 'Subcontractor',
    short: 'Self-employed',
    desc: 'Invoices GTG with 0% VAT, reverse charge. No payroll taxes.'
  },
  lt: {
    label: 'Employee LT',
    short: 'Employee',
    desc: 'Works in Lithuania without an A1. Monthly gross salary paid by working days, with Lithuanian income tax and Sodra.'
  },
  // Any other country: basic payroll from the setup on the Country payroll page (payroll/country-payroll.js).
  std: {
    label: 'Employee, country payroll',
    short: 'Employee',
    desc: 'Income tax and contributions of the country they are employed in.'
  }
};
// Lithuanian public holidays (Labour Code art. 123): fixed dates plus Easter Monday
const LTH = {};
const ltHol = y =>
  LTH[y] ||
  (LTH[y] = (() => {
    const a = y % 19,
      b = Math.floor(y / 100),
      c = y % 100,
      d = Math.floor(b / 4),
      f = Math.floor((b + 8) / 25),
      g = Math.floor((b - f + 1) / 3),
      h = (19 * a + b - d - g + 15) % 30,
      i = Math.floor(c / 4),
      k = c % 4,
      l = (32 + 2 * (b % 4) + 2 * i - h - k) % 7,
      mm = Math.floor((a + 11 * h + 22 * l) / 451),
      mo = Math.floor((h + l - 7 * mm + 114) / 31),
      da = ((h + l - 7 * mm + 114) % 31) + 1;
    return new Set(
      ['01-01', '02-16', '03-11', '05-01', '06-24', '07-06', '08-15', '11-01', '11-02', '12-24', '12-25', '12-26']
        .map(x => y + '-' + x)
        .concat([addDays(y + '-' + pad(mo) + '-' + pad(da), 1)])
    );
  })());
const isLtWd = d => {
  const g = new Date(d + 'T12:00:00Z').getUTCDay();
  return g > 0 && g < 6 && !ltHol(+d.slice(0, 4)).has(d);
};
const isDt = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(dnum(s));
const ltWd = (a, b) => {
  if (!isDt(a) || !isDt(b)) return 0;
  let n = 0,
    k = 0;
  for (let x = a; x <= b && k < 4000; x = addDays(x, 1), k++) if (isLtWd(x)) n++;
  return n;
};
const wdOf = per => ltWd(per + '-01', mEnd(per));
// days worked in a month: working days while employed, less approved unpaid leave
function ltDays(w, per) {
  if (!w) return 0;
  const a = per + '-01',
    b = mEnd(per);
  const s0 = w.start && w.start > a ? w.start : a,
    e0 = w.end && w.end < b ? w.end : b;
  if (e0 < s0) return 0;
  let n = ltWd(s0, e0);
  D.leave
    .filter(l => l.workerId === w.id && l.status === 'approved' && l.type === 'unpaid')
    .forEach(l => {
      const x = l.from > s0 ? l.from : s0,
        y = l.to < e0 ? l.to : e0;
      if (y >= x) n -= ltWd(x, y);
    });
  return Math.max(0, n);
}
// paid holiday, sick and unpaid leave (Lithuanian working days, within the month and the employment)
function lvWd(w, per, type) {
  if (!w) return 0;
  const a = per + '-01',
    b = mEnd(per);
  const s0 = w.start && w.start > a ? w.start : a,
    e0 = w.end && w.end < b ? w.end : b;
  if (e0 < s0) return 0;
  let n = 0;
  D.leave
    .filter(l => l.workerId === w.id && l.status === 'approved' && l.type === type)
    .forEach(l => {
      const x = l.from > s0 ? l.from : s0,
        y = l.to < e0 ? l.to : e0;
      if (y >= x) n += ltWd(x, y);
    });
  return n;
}
// GTG pays the first 2 days of each sickness (working days among the first two calendar days); Sodra pays from day 3
function sickWd(w, per) {
  if (!w) return 0;
  const a = per + '-01',
    b = mEnd(per);
  let n = 0;
  D.leave
    .filter(l => l.workerId === w.id && l.status === 'approved' && l.type === 'sick')
    .forEach(l => {
      for (let i = 0; i < 2; i++) {
        const d = addDays(l.from, i);
        if (d <= l.to && d >= a && d <= b && isLtWd(d)) n++;
      }
    });
  return n;
}
const SICKR = 0.6206;
const prevMo = m => {
  let [y, mo] = m.split('-').map(Number);
  mo--;
  if (!mo) {
    mo = 12;
    y--;
  }
  return y + '-' + pad(mo);
};
// average daily pay (VDU) from the last 3 months of payslips; without history, the monthly base / working days
function vduDay(w, per, base) {
  const ms = [];
  let m = per;
  for (let i = 0; i < 3; i++) {
    m = prevMo(m);
    ms.push(m);
  }
  let amt = 0,
    dd = 0;
  D.payslips
    .filter(p => p.workerId === w.id && ms.includes(p.period))
    .forEach(p => {
      const c = pay(p);
      if (!c.a1) return;
      amt += c.a1.sb;
      dd += (c.lt ? c.lt.days : Math.round((+p.hours || 0) / DAYH)) + (+p.hDays || 0);
    });
  return dd ? r2(amt / dd) : r2((base || 0) / (wdOf(per) || 21));
}
// tax residency: from the home address country, unless set by hand
const CTRY = [
  ['LT', 'Lithuania'],
  ['FI', 'Finland'],
  ['LV', 'Latvia'],
  ['EE', 'Estonia'],
  ['PL', 'Poland'],
  ['UA', 'Ukraine'],
  ['GB', 'United Kingdom'],
  ['IE', 'Ireland'],
  ['NO', 'Norway'],
  ['SE', 'Sweden'],
  ['DE', 'Germany'],
  ['AT', 'Austria'],
  ['DK', 'Denmark'],
  ['NL', 'Netherlands'],
  ['BE', 'Belgium'],
  ['FR', 'France'],
  ['IT', 'Italy'],
  ['ES', 'Spain'],
  ['CZ', 'Czechia'],
  ['CH', 'Switzerland'],
  ['UZ', 'Uzbekistan'],
  ['IN', 'India'],
  ['PH', 'Philippines'],
  ['XX', 'Other country']
];
const CTRYW = {
  LT: /lithuania|lietuv|vilnius|kaunas|klaip|šiauli|siauli|panevė|panev|\bLT-\d/i,
  FI: /finland|suomi|helsinki|espoo|vantaa|tampere|turku|oulu/i,
  LV: /latvia|latvij|riga\b|rīga/i,
  EE: /estonia|eesti|tallinn/i,
  PL: /poland|polska|warsaw|warszawa|kraków|krakow|gdańsk|gdansk/i,
  UA: /ukrain|україн|kyiv|kiev|lviv|odesa|kharkiv|dnipro/i,
  GB: /united kingdom|\bUK\b|england|scotland|wales|london/i,
  IE: /ireland|dublin/i,
  NO: /norway|norge|oslo/i,
  SE: /sweden|sverige|stockholm/i,
  DE: /germany|deutschland|berlin/i,
  AT: /austria|österreich|osterreich|wien\b|vienna|graz|linz|salzburg/i,
  DK: /denmark|danmark|copenhagen|københavn|kobenhavn|aarhus/i,
  NL: /netherlands|nederland|holland|amsterdam|rotterdam|eindhoven/i,
  BE: /belgium|belgi[eë]|belgique|brussels|bruxelles|antwerp/i,
  FR: /france|paris\b|lyon|marseille/i,
  IT: /italy|italia|milan|milano|roma\b|rome\b|torino|turin/i,
  ES: /spain|españa|espana|madrid|barcelona/i,
  CZ: /czech|česk|cesk|prague|praha|brno/i,
  CH: /switzerland|schweiz|suisse|zürich|zurich|geneva|genève/i,
  UZ: /uzbek|tashkent/i,
  IN: /india\b|delhi|mumbai/i,
  PH: /philippines|manila/i
};
const resGuess = w => {
  const a = String((w && w.homeAddress) || '');
  if (!a) return '';
  for (const k in CTRYW) if (CTRYW[k].test(a)) return k;
  return '';
};
const resOf = w => (w && w.resCountry) || resGuess(w);
let CTRYI = null; // the browser's own list of country names, for the ones not listed above
const ctryName = k => {
  const h = CTRY.find(x => x[0] === k);
  if (h || !/^[A-Z]{2}$/.test(k || '')) return h ? h[1] : k || 'not known';
  try {
    CTRYI = CTRYI || new Intl.DisplayNames(['en'], { type: 'region' });
    return CTRYI.of(k) || k;
  } catch (x) {
    return k;
  }
};
// how a self-employed person or subcontractor is registered
const SREG = {
  iv: 'Lithuanian individual activity certificate (pažyma)',
  vl: 'Lithuanian business licence (verslo liudijimas)',
  abroad: 'Business registered in another country',
  co: 'A company (UAB, MB or a foreign company)',
  mbn: 'Member (narys) of our own MB, paid under a service contract',
  none: 'Private person: no certificate, licence or company anywhere'
};
// paid under a service contract: they get a payment statement, not an invoice, and there is no VAT
const svcReg = r => r === 'none' || r === 'mbn';
// GPM313 / GPM312 treatment for a subcontractor payment. Codes from the VMI list "A ir B klasės išmokų kodai":
//   93 individual activity (B), 92 business licence (B),
//   77 service contract that is not individual activity: A, but B when an MB pays its own member who lives in Lithuania.
// The order matters: what the registration settles alone comes first, then where the person lives. An unknown home
// country is never taken as Lithuania. For people living abroad only the income listed in GPM law art. 5(4) is taxed
// here; services are not on that list unless they run through a fixed base registered in Lithuania.
function subTax(w, pr) {
  const r = (w && w.selfReg) || '',
    res = resOf(w),
    wc = (pr && pr.country) || '';
  const no = (txt, x) => ({ code: '', cls: '', wh: 0, txt, ...x });
  // Paid by our company in another country: Lithuanian withholding and codes don't apply.
  if (w && !coIsLT(coOf(w))) return no('Paid by ' + coName(coOf(w)) + ': no tax withheld here, check the local rules');
  if (!r) return no('Choose how the person is registered: this decides the tax codes');
  if (r === 'co') return no('Company invoice: not personal income, no income tax from GTG');
  if (res && res !== 'LT' && wc !== 'LT' && r !== 'mbn')
    return no(
      `Lives in ${ctryName(res)}${wc ? ', work done in ' + (wc === 'FI' ? 'Finland' : 'another country') : ''}: not Lithuanian income, nothing for GTG to withhold or declare`,
      { nr: 1 }
    );
  if (r === 'iv')
    return {
      code: '93',
      cls: 'B',
      wh: 0,
      txt: 'Pays their own income tax and Sodra. GTG lists the payments in the yearly GPM312 (code 93)'
    };
  if (r === 'vl')
    return {
      code: '92',
      cls: 'B',
      wh: 0,
      txt: 'Covered by their business licence. GTG lists the payments in the yearly GPM312 (code 92)'
    };
  if (!res) return no('Choose the country of tax residence first: the code depends on where the person lives', { chk: 1 });
  if (r === 'mbn')
    return res === 'LT'
      ? {
          code: '77',
          cls: 'B',
          wh: 0,
          txt: 'Member of our MB: pays their own income tax. GTG lists the payments in the yearly GPM312 (code 77)'
        }
      : {
          code: '77',
          cls: 'A',
          wh: 0.15,
          nr: 1,
          chk: 1,
          txt: 'Member of our MB living abroad: GTG withholds 15% income tax (check the tax treaty)'
        };
  if (res !== 'LT')
    return no(
      'Lives abroad, works in Lithuania: services are taxed here only through a fixed base registered with VMI. If they work here regularly they must register one (then choose the certificate, code 93)',
      { nr: 1, chk: 1 }
    );
  if (r === 'abroad')
    return {
      code: '93',
      cls: 'B',
      wh: 0,
      chk: 1,
      txt: 'Lives in Lithuania with a business registered abroad: individual activity, pays their own income tax (code 93). They should also register the activity with VMI'
    };
  return {
    code: '77',
    cls: 'A',
    wh: 0.15,
    txt: 'Service contract without a business: GTG withholds 15% income tax and declares it every month (code 77)'
  };
}
// Lithuanian personal code (asmens kodas): check digit and date of birth
function ltPcOk(c) {
  c = String(c || '').trim();
  if (!/^[1-6]\d{10}$/.test(c)) return false;
  const d = [...c].map(Number);
  const f = ws => ws.reduce((a, x, i) => a + x * d[i], 0) % 11;
  let k = f([1, 2, 3, 4, 5, 6, 7, 8, 9, 1]);
  if (k === 10) {
    k = f([3, 4, 5, 6, 7, 8, 9, 1, 2, 3]);
    if (k === 10) k = 0;
  }
  return k === d[10];
}
const ltPcDob = c => {
  c = String(c || '');
  const cen = { 1: 18, 2: 18, 3: 19, 4: 19, 5: 20, 6: 20 }[c[0]];
  return cen ? cen + c.slice(1, 3) + '-' + c.slice(3, 5) + '-' + c.slice(5, 7) : '';
};
// everything a worker's tax and Sodra paperwork needs, as a list of things to fix
function taxChecks(w) {
  if (!w) return [];
  const pr = profOf(w),
    I = [];
  const pc = String(w.personalCode || '').trim();
  const res = resOf(w);
  if (/^\d{11}$/.test(pc)) {
    if (!ltPcOk(pc)) I.push('the Lithuanian personal code fails the check digit test: check for a typing mistake');
    else if (w.dob && ltPcDob(pc) !== w.dob) I.push('the personal code and the date of birth do not match');
  }
  if (!res) I.push('add the home address or choose the country of tax residence');
  if (pr === 'a1' || pr === 'lt') {
    if (!pc && !w.sodraNo) I.push('add the personal code or Sodra number');
    if (!w.dob) I.push('add the date of birth');
    if (!w.contractType) I.push('choose the contract type');
    if (!/^\d{4}$/.test(String(w.profCode || '').trim())) I.push('add the 4-digit occupation code for the 1-SD');
    if (pr === 'lt' && !(+w.salary > 0)) I.push('add the monthly gross salary');
    if (pr === 'a1' && !w.a1No) I.push('add the A1 certificate number');
    if (res && res !== 'LT')
      I.push(`lives in ${ctryName(res)}: the accountant should check whether Lithuanian income tax applies (tax treaty)`);
  }
  if (pr === 'sub') {
    const r = w.selfReg;
    if (!r) I.push('choose how the person is registered (this decides the tax codes)');
    else {
      if ((r === 'iv' || r === 'vl') && !w.ivNo) I.push('add the certificate or licence number');
      if (res === 'LT' && r !== 'co' && !pc) I.push('add the Lithuanian personal code');
      if (r === 'abroad' && !w.vatNo && !w.foreignTaxNo) I.push('add the foreign tax or VAT number of the business');
      if (r === 'none' && w.ivNo)
        I.push(
          'a certificate or licence number is filled in, but the registration says private person: choose the certificate or licence'
        );
      if (subTax(w, by('projects', w.projectId)).chk && res) I.push('unusual case: the accountant should confirm the tax code');
      if (svcReg(r) && w.vatMode) I.push('not registered as a business, so their invoice cannot have VAT');
      if (res && res !== 'LT' && !w.foreignTaxNo && !w.vatNo) I.push(`add the tax number from ${ctryName(res)}`);
      const pj = by('projects', w.projectId);
      if (res && res !== 'LT' && pj && !pj.country) I.push('set the project country: it decides whether Lithuanian tax applies');
    }
  }
  return I;
}
const rh = x => Math.round(+(x * 100).toFixed(6)) / 100;
const mmaFor = per => (String(per || thisMonth) >= '2027-01' ? 1245 : 1153);
const txp = k => (Object.prototype.hasOwnProperty.call(TAXP, k || '') ? TAXP[k] : TAXP.a1);
const profOf = w => {
  const t = w && w.taxProfile;
  return t && Object.prototype.hasOwnProperty.call(TAXP, t) ? t : isSub(w) ? 'sub' : 'a1';
};
const pc = x => (Math.round(x * 10000) / 100).toLocaleString('en-GB') + '%';
const workHrs = per => {
  const [y, m] = String(per || thisMonth)
    .split('-')
    .map(Number);
  const n = new Date(y, m, 0).getDate();
  let d = 0;
  for (let i = 1; i <= n; i++) {
    const k = new Date(y, m - 1, i).getDay();
    if (k && k < 6) d++;
  }
  return d * 8;
};
const a1Min = per => Math.ceil(1.65 * mmaFor(per) * 100) / 100;
const a1Base = (w, per) => Math.max(+(w && w.a1Gross) || +COMP(coOf(w)).a1Gross || 1930, a1Min(per));
const sdEmp = w =>
  w && w.contractType === 'Fixed-term contract'
    ? (+COMP(coOf(w)).sodraEmpFixed || 2.49) / 100
    : (+COMP(coOf(w)).sodraEmp || TAX.emp * 100) / 100;
function ltTax(t, per) {
  const mma = mmaFor(per);
  const npd = t <= mma ? TAX.npd : Math.max(0, TAX.npd - TAX.coef * (t - mma));
  const gpm = Math.max(0, t - npd) * TAX.gpm,
    vsd = t * TAX.vsd,
    psd = t * TAX.psd;
  return { mma, npd, gpm, vsd, psd, tax: gpm + vsd + psd, net: t - gpm - vsd - psd };
}
// A1: the agreed pay is take-home. Salary taxed in LT is the full-month gross (about €1,930) × the share of the month worked; the tax-free allowance tops it up to the agreed amount.
const dnRateOf = w => +(w && w.dnRate) || +COMP(coOf(w)).dnRate || 69;
// days on posting in a month: calendar days between start and last day, minus approved time off
function postDays(w, per) {
  if (!w) return 0;
  const a = per + '-01',
    b = mEnd(per);
  const s0 = w.start && w.start > a ? w.start : a,
    e0 = w.end && w.end < b ? w.end : b;
  if (e0 < s0) return 0;
  let n = days(s0, e0) + 1;
  D.leave
    .filter(l => l.workerId === w.id && l.status === 'approved')
    .forEach(l => {
      const x = l.from > s0 ? l.from : s0,
        y = l.to < e0 ? l.to : e0;
      if (y >= x) n -= days(x, y) + 1;
    });
  return Math.max(0, n);
}
// A1: base salary taxed in Lithuania (pro-rated by hours worked) + overtime + additions, plus a tax-free secondment allowance per day abroad
// No overtime (Alan, 14 Dec): hours are hours. Older records may still carry ot and otPay; they are folded in here.
const pHrs = p => (+p.hours || 0) + (+p.ot || 0),
  pBase = p => (p.regPay != null ? (+p.regPay || 0) + (+p.otPay || 0) : pHrs(p) * (+p.wage || 0));
function a1Calc({ per, share, ot = 0, adds = 0, w, base, dnDays = 0, dnRate, sick = 0, fShare }) {
  const b = base ?? a1Base(w, per);
  const sh = Math.max(0, Math.min(1, share));
  const sal = r2(b * sh);
  const taxable = r2(sal + (+ot || 0) + (+adds || 0) + (+sick || 0));
  const sb = r2(taxable - (+sick || 0));
  const mma = mmaFor(per);
  const npd = w && w.npd ? (taxable <= mma ? TAX.npd : Math.max(0, TAX.npd - TAX.coef * (taxable - mma))) : 0;
  const p3 = w && w.pension3 ? 0.03 : 0;
  const gpm = rh(Math.max(0, taxable - npd) * TAX.gpm),
    psd = rh(sb * TAX.psd),
    vsd = r2(rh(sb * (TAX.vsd + p3 + TAX.psd)) - psd);
  const rate = dnRate ?? dnRateOf(w);
  const allow = r2((+dnDays || 0) * rate);
  const er = sdEmp(w);
  const floor = r2(mma * Math.max(0, Math.min(1, fShare ?? sh)));
  const extra = sb < floor ? r2((floor - sb) * (TAX.vsd + TAX.psd)) : 0;
  const eb = Math.max(sb, floor);
  const emp = r2(rh(eb * (er - 0.0016)) + rh(eb * 0.0016) + extra);
  return {
    p3,
    sick: +sick || 0,
    sb,
    base: b,
    share: sh,
    sal,
    ot: +ot || 0,
    taxable,
    allow,
    dd: +dnDays || 0,
    rate,
    mma,
    npd,
    gpm,
    vsd,
    psd,
    tax: r2(gpm + vsd + psd),
    er,
    floor,
    extra,
    emp,
    net: r2(taxable + allow - gpm - vsd - psd),
    cost: r2(taxable + allow + emp)
  };
}
const a1OtRate = (w, per, b) => r2((b ?? a1Base(w, per)) / workHrs(per));
// A posted worker (A1) in an average month of this year. Pay is salary + daily allowance whatever the month, but working hours
// are not (160 to 184), so one month's figure would move the margin every month with no rate changed.
function a1Avg(w) {
  const y = thisMonth.slice(0, 4);
  let gross = 0,
    cost = 0,
    hrs = 0;
  for (let i = 1; i <= 12; i++) {
    const per = y + '-' + String(i).padStart(2, '0'),
      c = a1Calc({ per, share: 1, w, dnDays: dim(per) });
    gross += c.taxable + c.allow;
    cost += c.cost;
    hrs += workHrs(per);
  }
  return { gross: gross / 12, cost: cost / 12, hr: cost / hrs };
}
// What one hour of this worker costs us: pay plus what the employer pays on top.
const costHr = (w, pay) => {
  const pr = profOf(w);
  if (pr === 'sub') return pay;
  if (pr === 'a1') return a1Avg(w).hr;
  return pay * (1 + empRate(w));
};
// Our margin on an hour of a worker on a project, the same on the Rates page and the worker profile.
// why: what is missing, so that no margin is shown from a zero.
function marginOf(wid, pid) {
  const w = by('workers', wid),
    rt = rateOf(wid, pid),
    pr = profOf(w);
  const noCost =
    pr === 'std' && !cpSet(cpRule(w && w.workC)) ? 'Country payroll not set' : pr !== 'a1' && !(rt.pay > 0) ? 'Pay not set' : '';
  const cost = noCost ? null : costHr(w, rt.pay);
  const why = noCost || (rt.bill > 0 ? '' : 'Client rate not set');
  const mg = why ? null : rt.bill - cost;
  return { rt, cost, noCost, why, mg, pct: why ? null : (mg / rt.bill) * 100 };
}
const payTL = w => (profOf(w) === 'sub' ? 'Worker gets €/h, full amount (invoices us)' : 'Worker gets €/h gross');
const empRate = w => {
  const p = profOf(w);
  if (p === 'sub') return 0;
  if (p === 'fin') {
    const R = TAXP.fin;
    return R.eTyel + R.eUnemp + R.eHealth + R.eIns;
  }
  if (p === 'std') return cpErRate(w.workC);
  return sdEmp(w);
};
function pay(p) {
  const w = by('workers', p.workerId);
  const prof = p.profile || profOf(w);
  const gross =
    (p.regPay != null ? (+p.regPay || 0) + (+p.otPay || 0) : p.hours * p.wage + p.ot * p.wage) + sum(p.adds || [], a => a.amount);
  const ded = (+p.deduction || 0) + sum(p.deds || [], a => a.amount);
  if (prof === 'std') return cpPay(p, w, gross, ded);
  if (prof === 'sub') {
    const st = subTax(w, by('projects', p.projectId || (w && w.projectId)));
    const wh = p.whRate != null && p.whRate !== '' ? +p.whRate : st.wh;
    const svc = svcReg(p.selfReg ?? (w && w.selfReg));
    const vm = svc ? '' : (p.vatMode ?? (w && w.vatMode) ?? '');
    const vr = vm === 'lt' ? (+COMP().vatRate || 21) / 100 : 0;
    const vat = r2(gross * vr);
    const gpm = r2(gross * wh);
    return {
      prof,
      gross,
      ded,
      tax: gpm,
      gpm,
      wh,
      svc,
      st,
      code: p.gCode ?? st.code,
      lines: gpm ? [[`Income tax ${Math.round(wh * 100)}% withheld (code ${p.gCode ?? st.code})`, gpm]] : [],
      empLines: [],
      emp: 0,
      net: r2(gross + vat - gpm - ded),
      allow: 0,
      taxable: 0,
      vm,
      vr,
      vat,
      total: r2(gross + vat)
    };
  }
  if (prof === 'lt') {
    const wd = +p.wdTotal || wdOf(p.period);
    const hd = p.hDays != null && p.hDays !== '' ? +p.hDays : lvWd(w, p.period, 'holiday'),
      sd = p.sDays != null && p.sDays !== '' ? +p.sDays : sickWd(w, p.period);
    const dd = p.wDays != null && p.wDays !== '' ? +p.wDays : Math.max(0, ltDays(w, p.period) - hd - lvWd(w, p.period, 'sick'));
    const b = p.ltSalary != null && p.ltSalary !== '' ? +p.ltSalary : +(w && w.salary) || 0;
    const vdu = hd || sd ? (p.vdu != null && p.vdu !== '' ? +p.vdu : vduDay(w, p.period, b)) : 0;
    const holPay = rh(vdu * hd),
      sickPay = rh(vdu * SICKR * sd);
    const adds = sum(p.adds || [], a => a.amount);
    const x = a1Calc({
      per: p.period,
      share: wd ? dd / wd : 0,
      ot: +p.otPay || 0,
      adds: adds + holPay,
      sick: sickPay,
      fShare: wd ? (dd + hd) / wd : 0,
      w: p.npd != null ? { ...w, npd: p.npd } : w,
      base: b,
      dnDays: 0
    });
    const L = [
      [`Income tax 20%`, x.gpm],
      [
        x.p3
          ? 'Sodra 22.5% (social 12.52% + pension accumulation 3% + health 6.98%)'
          : 'Sodra 19.5% (social 12.52% + health 6.98%)',
        r2(x.vsd + x.psd)
      ]
    ];
    const EL = [
      [`Sodra employer ${pc(x.er)} (incl. Guarantee Fund 0.16%)`, r2(x.emp - x.extra)],
      ...(x.extra ? [[`Sodra on the minimum wage floor`, x.extra]] : [])
    ];
    return {
      prof,
      gross: x.taxable,
      ded,
      tax: x.tax,
      lines: L,
      empLines: EL,
      emp: x.emp,
      net: r2(x.net - ded),
      allow: 0,
      taxable: x.taxable,
      a1: x,
      share: x.share,
      mma: x.mma,
      gpm: x.gpm,
      vsd: x.vsd,
      psd: x.psd,
      npd: x.npd,
      floor: x.floor,
      lt: { days: dd, wd, base: b, netDay: dd ? r2(x.net / dd) : 0, netHr: dd ? r2(x.net / (dd * DAYH)) : 0 },
      lv: { hd, sd, vdu, holPay, sickPay }
    };
  }
  if (prof === 'fin') {
    const R = TAXP.fin;
    const wr = w && +w.finTaxRate > 0 ? w.finTaxRate / 100 : R.wht;
    const L = [
      [`Withholding tax ${pc(wr)} (from the tax card)`, gross * wr],
      [`Pension TyEL ${pc(R.tyel)}`, gross * R.tyel],
      [`Unemployment insurance ${pc(R.unemp)}`, gross * R.unemp],
      [`Health insurance ${pc(R.health)}`, gross * R.health]
    ];
    const EL = [
      [`TyEL ${pc(R.eTyel)}`, gross * R.eTyel],
      [`Unemployment ${pc(R.eUnemp)}`, gross * R.eUnemp],
      [`Health insurance ${pc(R.eHealth)}`, gross * R.eHealth],
      [`Accident and group life about ${pc(R.eIns)}`, gross * R.eIns]
    ];
    const tax = sum(L, x => x[1]);
    return {
      prof,
      gross,
      ded,
      tax,
      lines: L,
      empLines: EL,
      emp: sum(EL, x => x[1]),
      net: gross - tax - ded,
      allow: 0,
      taxable: gross
    };
  }
  const share =
    p.payType === 'monthly'
      ? p.share != null && p.share !== '' && isFinite(+p.share)
        ? +p.share
        : 1
      : Math.min(1, (+p.hours || 0) / workHrs(p.period));
  const b = p.a1Base != null && p.a1Base !== '' ? +p.a1Base : a1Base(w, p.period);
  const otPay = p.otPay != null ? +p.otPay || 0 : (+p.ot || 0) * a1OtRate(w, p.period, b);
  const adds = sum(p.adds || [], a => a.amount);
  const hd = +p.hDays || 0,
    sd = +p.sDays || 0;
  const vdu = hd || sd ? (p.vdu != null && p.vdu !== '' ? +p.vdu : vduDay(w, p.period, b)) : 0;
  const holPay = rh(vdu * hd),
    sickPay = rh(vdu * SICKR * sd);
  const x = a1Calc({
    per: p.period,
    share,
    ot: otPay,
    adds: adds + holPay,
    sick: sickPay,
    fShare: Math.min(1, share + hd / (wdOf(p.period) || 21)),
    w,
    base: b,
    dnDays: p.dnDays != null && p.dnDays !== '' ? +p.dnDays : postDays(w, p.period),
    dnRate: p.dnRate != null && p.dnRate !== '' ? +p.dnRate : undefined
  });
  const L = [
    [`Income tax 20%`, x.gpm],
    [
      x.p3
        ? 'Sodra 22.5% (social 12.52% + pension accumulation 3% + health 6.98%)'
        : 'Sodra 19.5% (social 12.52% + health 6.98%)',
      r2(x.vsd + x.psd)
    ]
  ];
  const EL = [
    [`Sodra employer ${pc(x.er)} (incl. Guarantee Fund 0.16%)`, r2(x.emp - x.extra)],
    ...(x.extra ? [[`Sodra on the minimum wage floor`, x.extra]] : [])
  ];
  return {
    prof,
    gross: r2(x.taxable + x.allow),
    ded,
    tax: x.tax,
    lines: L,
    empLines: EL,
    emp: x.emp,
    net: r2(x.net - ded),
    allow: x.allow,
    taxable: x.taxable,
    a1: x,
    share: x.share,
    mma: x.mma,
    gpm: x.gpm,
    vsd: x.vsd,
    psd: x.psd,
    npd: x.npd,
    floor: x.floor,
    lv: { hd, sd, vdu, holPay, sickPay }
  };
}
