/*
 * payroll/country-payroll.js
 * Basic payroll for any country: income tax in bands, contributions of the worker and the company, a payslip. Each
 * country is a setup, not code: the figures start from payroll/country-rates.js, the office checks and confirms them,
 * changes them and adds its own lines (union fee, meal money, pension). Page "Country payroll", settings doc `payroll`.
 *
 * A payslip keeps a copy of the figures it was made with (p.rule), so changing a country later never changes old payslips.
 */
// Every country a worker can be employed in.
const ACTRY =
  'AF AL DZ AD AO AG AR AM AU AT AZ BS BH BD BB BY BE BZ BJ BT BO BA BW BR BN BG BF BI KH CM CA CV CF TD CL CN CO KM CG CD CR CI HR CU CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FJ FI FR GA GM GE DE GH GI GR GL GD GT GN GW GY HT HN HK HU IS IN ID IR IQ IE IL IT JM JP JO KZ KE KW KG LA LV LB LS LR LY LI LT LU MO MG MW MY MV ML MT MR MU MX MD MC MN ME MA MZ MM NA NP NL NZ NI NE NG MK NO OM PK PS PA PG PY PE PH PL PT PR QA RO RU RW SA SN RS SC SL SG SK SI SO ZA KR SS ES LK SD SR SE CH SY TW TJ TZ TH TL TG TT TN TR TM UG UA AE GB US UY UZ VE VN YE ZM ZW'.split(
    ' '
  );
const actryOpts = () => ACTRY.map(c => [c, ctryName(c)]).sort((a, b) => a[1].localeCompare(b[1]));
// These run on their own full payroll, not on the basic one.
const CP_OWN = { [HOME_C]: 'lt', FI: 'fin' };
// What a line does. emp comes off the pay, er is paid on top by the company, add is extra taxed pay, free is untaxed.
const CP_T = {
  emp: 'Worker pays',
  er: 'Company pays',
  add: 'Extra pay',
  free: 'Tax-free pay'
};
const cpDoc = () => by('settings', 'payroll') || {};

// ---------- the figures of a country ----------
function cpStart(c) {
  const R = Object.prototype.hasOwnProperty.call(RATES_BY, c) ? RATES_BY[c] : null;
  if (!R) return null;
  return {
    c,
    cur: R.cur,
    y: R.y,
    free: R.free || 0,
    costP: R.costP || 0,
    costMax: R.costMax || 0,
    cred: R.cred || 0,
    cardNet: R.cardNet || 0,
    bands: R.bands.map(b => [...b]),
    lines: R.lines.map(([t, n, v, cap, pre, from, net]) => ({
      t,
      n,
      by: String(v)[0] === '=' ? 'amt' : 'pct',
      v: +String(v).replace('=', ''),
      cap: cap || 0,
      from: from || 0,
      pre: pre || 0,
      net: net || 0
    }))
  };
}
const cpRule = c => ((cpDoc().rules || {})[c] ? { ...cpDoc().rules[c], c } : cpStart(c));
const cpInfo = c => (Object.prototype.hasOwnProperty.call(RATES_BY, c) ? RATES_BY[c] : {});
const cpSrc = c => cpInfo(c).src || (cpInfo(c).slug ? `https://taxsummaries.pwc.com/${cpInfo(c).slug}` : '');
const cpYear = per => +String(per || thisMonth).slice(0, 4);
// A country can be used once it has a tax or a line. Until the office confirms its figures, everything made with them says so.
const cpSet = R => !!R && ((R.bands || []).length > 0 || (R.lines || []).length > 0);

// ---------- the calculation ----------
// Income tax for a year on a taxable amount. A band is [up to, rate, rate at its end]: with a third figure the rate climbs evenly.
function cpTax(bands, x) {
  let lo = 0,
    t = 0;
  for (const [up, r, r2_] of bands || []) {
    const hi = +up > 0 ? +up : Infinity;
    if (x <= lo) break;
    const n = Math.min(x, hi) - lo;
    const end = r2_ != null && r2_ !== '' && hi < Infinity ? +r + ((+r2_ - +r) * n) / (hi - lo) : +r;
    t += (n * (+r + end)) / 200;
    lo = hi;
  }
  return t;
}
const cpR = x => Math.round((x + 1e-9) * 100) / 100;
// One month: gross pay in the country's currency gives every line, the tax and the net pay in the same currency.
function cpCalc(R, gross, taxPct) {
  const L = R.lines || [];
  const amt = (l, base) =>
    cpR(
      l.by === 'amt'
        ? +l.v || 0
        : (Math.max(0, Math.min(base, +l.cap > 0 ? +l.cap : Infinity) - (+l.from || 0)) * (+l.v || 0)) / 100
    );
  const adds = L.filter(l => l.t === 'add').map(l => [l.n, amt(l, gross)]);
  const free = L.filter(l => l.t === 'free').map(l => [l.n, amt(l, gross)]);
  const G = cpR(gross + sum(adds, x => x[1]));
  // Lines counted on the pay after contributions come last.
  const first = L.filter(l => l.t === 'emp' && !l.net).map(l => [l, amt(l, G)]);
  const pre = cpR(sum(first, x => (x[0].pre ? x[1] : 0)));
  const emp = [...first, ...L.filter(l => l.t === 'emp' && l.net).map(l => [l, amt(l, Math.max(0, G - pre))])];
  const preAll = cpR(sum(emp, x => (x[0].pre ? x[1] : 0)));
  const er = L.filter(l => l.t === 'er').map(l => [l, amt(l, G)]);
  const card = taxPct !== '' && taxPct != null && isFinite(+taxPct);
  let tax;
  if (card) tax = ((R.cardNet ? Math.max(0, G - preAll) : G) * +taxPct) / 100;
  else {
    const cost = Math.min((G * 12 * (+R.costP || 0)) / 100, +R.costMax > 0 ? +R.costMax : Infinity);
    tax = Math.max(0, cpTax(R.bands, Math.max(0, (G - preAll) * 12 - cost - (+R.free || 0))) - (+R.cred || 0)) / 12;
  }
  tax = cpR(Math.min(tax, Math.max(0, G)));
  // Lines with the same name (a contribution with several steps) are one line on the payslip.
  const join = X =>
    X.reduce((o, [l, v]) => {
      const h = o.find(y => y[0] === l.n);
      if (h) {
        h[1] = cpR(h[1] + v);
        h[2] = '';
      } else o.push([l.n, v, l.by === 'pct' ? pc((+l.v || 0) / 100) : '']);
      return o;
    }, []);
  const nm = X => join(X).map(([n, v, p]) => [n + (p ? ' ' + p : ''), v]);
  const allow = cpR(sum(free, x => x[1]));
  const E1 = nm(emp),
    E2 = nm(er);
  return {
    G,
    adds,
    free,
    allow,
    card,
    tax,
    emp: E1,
    er: E2,
    soc: cpR(sum(E1, x => x[1])),
    top: cpR(sum(E2, x => x[1])),
    net: cpR(G + allow - tax - sum(E1, x => x[1]))
  };
}
// The company's part as a share of pay, for cost estimates before a payslip exists.
const cpErRate = c =>
  sum(
    ((cpRule(c) || {}).lines || []).filter(l => l.t === 'er' && l.by === 'pct'),
    l => +l.v || 0
  ) / 100;
// The exchange rate for a payslip: typed on the country, or the official one of that day.
const cpDay = per => [mEnd(per), today].sort()[0];
async function cpFx(R, per) {
  if (!isFx(R.cur)) return { rate: 1, date: '' };
  if (+R.fx > 0) return { rate: +R.fx, date: '' };
  return (await fxGet(R.cur, cpDay(per))) || null;
}
// A payslip on basic country payroll (called by pay()). Pay is kept in euros; the country's figures are in its own currency.
function cpPay(p, w, gross, ded) {
  const R = p.rule || cpRule(p.ctry || (w && w.workC)) || { lines: [], bands: [] };
  const fx = +p.fx > 0 ? +p.fx : 1;
  // The form saves an empty rate on the worker as 0, so there only a rate above 0 counts; on the payslip 0 can be typed.
  const card = p.taxPct ?? (w && +w.taxPct > 0 ? w.taxPct : '');
  const x = cpCalc(R, gross * fx, card);
  const eu = v => r2(v / fx);
  const conv = X => X.map(([n, v]) => [n, eu(v)]);
  const adds = conv(x.adds),
    free = conv(x.free),
    itax = eu(x.tax);
  const lines = [
    ...(itax || R.bands?.length || x.card ? [[x.card ? 'Income tax ' + pc(+card / 100) : 'Income tax', itax]] : []),
    ...conv(x.emp)
  ];
  const empLines = conv(x.er);
  const taxable = r2(gross + sum(adds, y => y[1])),
    allow = r2(sum(free, y => y[1])),
    tax = r2(sum(lines, y => y[1]));
  return {
    prof: 'std',
    ctry: R.c || p.ctry || '',
    gross: r2(taxable + allow),
    ded,
    tax,
    itax,
    lines,
    empLines,
    emp: r2(sum(empLines, y => y[1])),
    net: r2(taxable + allow - tax - ded),
    allow,
    taxable,
    cp: { adds, free, cur: R.cur, fx, y: R.y }
  };
}
const profName = (prof, c) => (prof === 'std' && c ? 'Employee · ' + ctryName(c) : txp(prof).label);
// Rows a country's own lines bring to the earnings of the payslip.
const cpEarn = (c, row) =>
  c.cp
    ? c.cp.adds.map(([n, v]) => row(e(n), eur(v))).join('') + c.cp.free.map(([n, v]) => row(e(n) + ', tax-free', eur(v))).join('')
    : '';
const cpFoot = c =>
  c.cp
    ? `Worked out with the ${e(ctryName(c.ctry))} figures for ${c.cp.y || ''}${isFx(c.cp.cur) ? ', ' + e(fxTxt(c.cp.cur, c.cp.fx)) : ''}.`
    : '';

// ---------- the page ----------
const cpPill = (R, c) =>
  !cpSet(R)
    ? '<span class="pill n">Not set up</span>'
    : !R.ok
      ? '<span class="pill a">Check the figures</span>'
      : R.y < cpYear()
        ? `<span class="pill a">Update for ${cpYear()}</span>`
        : '<span class="pill g">Confirmed</span>';
const cpRates = R => {
  const b = (R.bands || []).map(x => +x[1]);
  const b2 = (R.bands || []).map(x => +(x[2] ?? x[1]));
  return !b.length ? '—' : b.length === 1 ? num(b[0]) + '%' : num(Math.min(...b)) + '% to ' + num(Math.max(...b, ...b2)) + '%';
};
P.payset = () => {
  const m = perm('payslips.manage');
  const wk = {};
  D.workers.forEach(w => {
    if (w.status !== 'inactive' && profOf(w) === 'std' && w.workC) wk[w.workC] = (wk[w.workC] || 0) + 1;
  });
  const saved = Object.keys(cpDoc().rules || {});
  const q = (F.q || '').toLowerCase();
  const cs = [...new Set([...Object.keys(RATES_BY), ...saved, ...Object.keys(wk)])]
    .filter(c => !CP_OWN[c])
    .filter(c => !q || ctryName(c).toLowerCase().includes(q))
    .sort((a, b) => !!wk[b] - !!wk[a] || saved.includes(b) - saved.includes(a) || ctryName(a).localeCompare(ctryName(b)));
  const sm = (R, t) => {
    const n = sum(
      (R.lines || []).filter(l => l.t === t && l.by === 'pct' && !+l.from),
      l => +l.v || 0
    );
    return n ? num(n) + '%' : '—';
  };
  const rows = cs.map(c => {
    const R = cpRule(c) || { lines: [], bands: [] };
    return `<tr><td><b>${e(ctryName(c))}</b><small>${e(R.cur || 'EUR')}${R.y ? ' · ' + R.y : ''}</small></td><td class="num">${cpRates(R)}</td><td class="num">${sm(R, 'emp')}</td><td class="num">${sm(R, 'er')}</td><td class="num">${wk[c] || '—'}</td><td>${cpPill(R, c)}</td><td><div class="acts"><button class="sm" data-a="cpOpen" data-c="${c}">${m ? 'Open' : 'View'}</button></div></td></tr>`;
  });
  return (
    head(
      'Country payroll',
      'Basic payroll for every country: income tax, contributions and a payslip. Check the figures of a country once, then add whatever your company needs.',
      m ? `<button class="pri" data-a="cpAdd">${ic('plus')}Add a country</button>` : ''
    ) +
    `<div class="bar" style="margin-bottom:12px"><input type="search" placeholder="Search country" data-f="q" id="f-q" value="${e(F.q)}"></div>` +
    tbl(
      ['Country', '#Income tax', '#Worker pays', '#Company pays', '#Workers', 'Figures', ''],
      rows,
      'stack',
      'No country found. Use Add a country.'
    ) +
    `<p class="note" style="margin-top:12px">${Object.keys(CP_OWN)
      .map(c => e(ctryName(c)))
      .join(
        ' and '
      )} run on their own payroll, so they are not in this list. The figures are a starting point from published tax guides. Someone who knows the country’s payroll should check them before the first payslip. Changing a country changes new payslips only.</p>`
  );
};

// ---------- the setup of one country ----------
let CPE = null; // the country open in the editor
const cpIn = (n, v, ph = '', lbl = '') =>
  `<input name="${n}" type="number" step="any" min="0" inputmode="decimal" value="${e(v || v === 0 ? v : '')}" placeholder="${e(ph)}" aria-label="${e(lbl)}">`;
function cpExample() {
  const R = CPE.R;
  const x = cpCalc(R, +CPE.ex || 0);
  const M = v => cMoney(v, R.cur);
  return `<span>Income tax <b>− ${M(x.tax)}</b></span><span>Contributions <b>− ${M(x.soc)}</b></span>${x.allow ? `<span>Tax-free <b>${M(x.allow)}</b></span>` : ''}<span>Company pays in all <b>${M(x.G + x.allow + x.top)}</b></span><span class="big">Net pay <b>${M(x.net)}</b></span>`;
}
function cpRender() {
  const { R, c } = CPE,
    ro = !perm('payslips.manage'),
    I = cpInfo(c),
    src = cpSrc(c);
  const bands = R.bands
    .map(
      (b, i) =>
        `<div class="cp-b"><label>Up to, a year${cpIn(`b.${i}.0`, +b[0] || '', 'no limit', 'Up to, a year')}</label><label>Rate %${cpIn(`b.${i}.1`, b[1], '', 'Rate %')}</label>${b[2] != null ? `<label>Climbs to %${cpIn(`b.${i}.2`, b[2], '', 'Climbs to %')}</label>` : '<span></span>'}<button type="button" class="ic" data-a="cpBandDel" data-i="${i}" aria-label="Remove">×</button></div>`
    )
    .join('');
  const lines = R.lines
    .map(
      (l, i) =>
        `<div class="cp-l"><label class="w2">Name<input name="l.${i}.n" value="${e(l.n)}" maxlength="80"></label><label>What it does<select name="l.${i}.t">${opt(Object.entries(CP_T), l.t)}</select></label><label>${l.by === 'amt' ? 'Amount a month' : 'Percent'}<span class="cp-v">${cpIn(`l.${i}.v`, l.v, '', 'Value')}<select name="l.${i}.by" aria-label="Percent or amount">${opt(
          [
            ['pct', '%'],
            ['amt', R.cur || 'EUR']
          ],
          l.by
        )}</select></span></label>${l.by === 'amt' ? '' : `<label>From, a month${cpIn(`l.${i}.from`, +l.from || '', '0', 'From, a month')}</label><label>Ceiling, a month${cpIn(`l.${i}.cap`, +l.cap || '', 'none', 'Ceiling, a month')}</label>`}${l.t === 'emp' ? `<label class="chk"><input type="checkbox" name="l.${i}.pre"${l.pre ? ' checked' : ''}> Taken off before income tax</label><label class="chk"><input type="checkbox" name="l.${i}.net"${l.net ? ' checked' : ''}> Counted on what is left after the other contributions</label>` : ''}<button type="button" class="ic" data-a="cpLineDel" data-i="${i}" aria-label="Remove">×</button></div>`
    )
    .join('');
  modal(
    `<div class="ie-top"><div><h2>${e(ctryName(c))}</h2><p class="note">Amounts are in the currency of the country.${src ? ` Starting figures: <a href="${e(src)}" target="_blank" rel="noopener">published tax guide</a>.` : ''}</p></div>${cpPill(R, c)}</div>
 ${I.note || I.gap ? `<div class="cp-n">${I.note ? `<p>${e(I.note)}</p>` : ''}${I.gap ? `<p><b>Not counted yet:</b> ${e(I.gap)}.</p>` : ''}</div>` : ''}
 <form id="cpf" autocomplete="off"><fieldset${ro ? ' disabled' : ''}><div class="cp-h">
 <label>Currency<select name="cur">${opt(CURO, R.cur || 'EUR')}</select></label><label>Figures for the year<input name="y" type="number" min="2020" max="2100" value="${e(R.y || cpYear())}"></label>${isFx(R.cur) ? `<label>1 EUR in ${e(R.cur)}${cpIn('fx', R.fx || '', 'official rate', 'Exchange rate')}</label>` : ''}</div>
 <h3>Income tax</h3><div class="cp-h"><label>Tax-free amount, a year${cpIn('free', R.free || '', '0', 'Tax-free amount')}</label><label>Taken off the tax, a year${cpIn('cred', R.cred || '', '0', 'Taken off the tax')}</label><label>Standard deduction, % of pay${cpIn('costP', R.costP || '', '0', 'Standard deduction')}</label><label>Standard deduction, most a year${cpIn('costMax', R.costMax || '', 'no limit', 'Most a year')}</label></div>
 ${bands || '<p class="note">No tax rates yet. Add one, or put the rate from the tax card on each worker.</p>'}${ro ? '' : `<button type="button" class="sm" data-a="cpBandAdd">${ic('plus')}Add a tax rate</button>`}
 <h3>Contributions and your own lines</h3>${lines || '<p class="note">No lines yet.</p>'}${ro ? '' : `<button type="button" class="sm" data-a="cpLineAdd">${ic('plus')}Add a line</button>`}
 </fieldset>
 <div class="cp-x"><label>Try it: gross pay a month<input id="cp-ex" type="number" step="any" min="0" value="${e(CPE.ex)}"></label><div class="ie-sum" id="cp-sum">${cpExample()}</div></div>
 <div class="ie-foot">${!ro && cpStart(c) && (cpDoc().rules || {})[c] ? '<button type="button" data-a="cpReset">Back to the starting figures</button>' : ''}<span class="sp"></span><button type="button" data-a="close">${ro ? 'Close' : 'Cancel'}</button>${ro ? '' : '<button class="pri" type="submit">Confirm and save</button>'}</div></form>`,
    'ie'
  );
}
function cpSync() {
  const f = $('#cpf');
  if (!f || !CPE) return;
  const R = CPE.R;
  f.querySelectorAll('[name]').forEach(el => {
    const k = el.name.split('.'),
      v = el.type === 'checkbox' ? (el.checked ? 1 : 0) : el.type === 'number' ? (el.value === '' ? '' : +el.value) : el.value;
    if (k[0] === 'b') R.bands[+k[1]][+k[2]] = v === '' ? 0 : v;
    else if (k[0] === 'l') R.lines[+k[1]][k[2]] = v;
    else R[k[0]] = v;
  });
  CPE.ex = $('#cp-ex').value;
}
function cpOpen(c, R) {
  const r = R || cpRule(c) || { c, cur: 'EUR', y: cpYear(), bands: [], lines: [] };
  CPE = { c, R: JSON.parse(JSON.stringify(r)), ex: 0 };
  // A round monthly pay to try, close to what is usual in that currency.
  CPE.ex = { CZK: 45000, DKK: 40000, HUF: 700000, NOK: 55000, PLN: 9000, RON: 9000, SEK: 40000 }[r.cur] || 3000;
  cpRender();
}
// What stops a country from being saved, in words.
function cpBad(R) {
  let lo = 0;
  for (let i = 0; i < R.bands.length; i++) {
    const [up, r, r2_] = R.bands[i];
    const last = i === R.bands.length - 1;
    if (!(+r >= 0 && +r <= 100) || (r2_ != null && !(+r2_ >= 0 && +r2_ <= 100))) return 'A tax rate must be between 0 and 100%';
    if (!last && !(+up > lo)) return 'Put the tax rates in order, each “Up to” higher than the one before';
    if (last && +up > 0) return 'Leave “Up to” empty on the last tax rate, so higher pay is taxed too';
    lo = +up;
  }
  for (const l of R.lines) {
    if (!String(l.n || '').trim()) return 'Give every line a name';
    if (/[<>]/.test(l.n)) return 'A name can’t contain < or >';
    if (!(+l.v >= 0) || (l.by === 'pct' && +l.v > 100)) return `${l.n}: the percent must be between 0 and 100`;
    if (l.by === 'pct' && +l.cap > 0 && +l.from >= +l.cap) return `${l.n}: the ceiling must be above “From”`;
  }
  if (!cpSet(R)) return 'Add at least one tax rate or line';
  return '';
}
document.addEventListener('input', ev => {
  if (!ev.target.closest('#cpf')) return;
  cpSync();
  const s = $('#cp-sum');
  if (s) s.innerHTML = cpExample();
});
// These choices change which fields a line has.
document.addEventListener('change', ev => {
  if (!ev.target.closest('#cpf') || !/^(cur|l\.\d+\.(t|by))$/.test(ev.target.name || '')) return;
  const n = ev.target.name;
  cpSync();
  cpRender();
  const el = $(`#cpf [name="${n}"]`);
  if (el) el.focus();
});
document.addEventListener('submit', async ev => {
  if (ev.target.id !== 'cpf') return;
  ev.preventDefault();
  cpSync();
  const { c, R } = CPE;
  const bad = cpBad(R);
  if (bad) {
    toast(bad, 'bad');
    return;
  }
  const num0 = v => (+v > 0 ? +v : 0);
  const rule = {
    cur: R.cur || 'EUR',
    y: Math.round(+R.y) || cpYear(),
    free: num0(R.free),
    cred: num0(R.cred),
    costP: num0(R.costP),
    costMax: num0(R.costMax),
    cardNet: R.cardNet ? 1 : 0,
    fx: isFx(R.cur) ? num0(R.fx) : 0,
    bands: R.bands.map(b => [num0(b[0]), num0(b[1]), ...(b[2] != null ? [num0(b[2])] : [])]),
    lines: R.lines.map(l => ({
      t: l.t,
      n: String(l.n).trim(),
      by: l.by,
      v: num0(l.v),
      cap: l.by === 'pct' ? num0(l.cap) : 0,
      from: l.by === 'pct' ? num0(l.from) : 0,
      pre: l.t === 'emp' && l.pre ? 1 : 0,
      net: l.t === 'emp' && l.net ? 1 : 0
    })),
    ok: { at: new Date().toISOString(), by: whoName() }
  };
  CPE = null;
  close();
  const ok = await put('settings', { ...cpDoc(), id: 'payroll', rules: { ...(cpDoc().rules || {}), [c]: rule } });
  if (ok !== false) toast('Saved. New payslips use these figures.');
});

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  cpOpen: d => cpOpen(d.c),
  cpAdd: () =>
    form(
      'Add a country',
      [
        {
          k: 'c',
          t: 'select',
          l: 'Country',
          o: actryOpts().filter(x => !CP_OWN[x[0]]),
          blank: 'Choose the country',
          req: 1,
          full: 1
        }
      ],
      {},
      o => {
        setTimeout(() => cpOpen(o.c), 60);
      },
      '',
      undefined,
      'Next'
    ),
  cpBandAdd: () => {
    cpSync();
    CPE.R.bands.push([0, 0]);
    cpRender();
  },
  cpBandDel: d => {
    cpSync();
    CPE.R.bands.splice(+d.i, 1);
    cpRender();
  },
  cpLineAdd: () => {
    cpSync();
    CPE.R.lines.push({ t: 'emp', n: '', by: 'pct', v: '', cap: 0, from: 0, pre: 0, net: 0 });
    cpRender();
    const L = document.querySelectorAll('#cpf .cp-l input[name$=".n"]');
    if (L.length) L[L.length - 1].focus();
  },
  cpLineDel: d => {
    cpSync();
    CPE.R.lines.splice(+d.i, 1);
    cpRender();
  },
  cpReset: () => {
    const c = CPE.c;
    cpOpen(c, cpStart(c));
    toast('These are the starting figures again. Save to use them.');
  }
});
