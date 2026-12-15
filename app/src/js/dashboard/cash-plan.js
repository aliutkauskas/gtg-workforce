/*
 * dashboard/cash-plan.js
 * Cash in and out over the next 30 days.
 */
// ---------- cash, next 30 days ----------
function cashPlan() {
  const end = addDays(today, 30);
  const IN = [],
    OUT = [];
  const pd = Math.min(28, Math.max(1, +COMP().payDay || 10));
  D.invoices
    .filter(i => ['sent', 'overdue'].includes(invSt(i)))
    .forEach(i => {
      if ((i.due || today) > end) return;
      IN.push({
        d: i.due || today,
        t: `${i.number} · ${cname(i.clientId)}`,
        s: invSt(i) === 'overdue' ? 'Overdue since ' + fd(i.due) : 'Due ' + fd(i.due),
        amt: invNet(i) * (1 + (+i.vatRate || 0) / 100),
        od: invSt(i) === 'overdue',
        k: 'receipt'
      });
    });
  const pp = {};
  D.payslips
    .filter(p => p.status !== 'paid')
    .forEach(p => {
      (pp[p.period] = pp[p.period] || []).push(p);
    });
  Object.entries(pp).forEach(([m, L]) => {
    const d = nextM(m) + '-' + String(pd).padStart(2, '0');
    if (d > end) return;
    const c = L.map(pay);
    OUT.push({
      d,
      t: 'Payroll ' + fm(m),
      s: `${pl(L.length, 'payslip', 'payslips')} · net ${eur(sum(c, x => x.net))} + taxes ${eur(sum(c, x => x.tax + x.emp))}`,
      amt: sum(c, x => x.net + x.tax + x.emp),
      od: d < today,
      k: 'wallet'
    });
  });
  if (!pp[thisMonth] && !D.payslips.some(p => p.period === thisMonth)) {
    const d = nextM(thisMonth) + '-' + String(pd).padStart(2, '0');
    if (d <= end) {
      const w = sum(D.projects, p => projMonth(p, thisMonth).wages);
      if (w)
        OUT.push({
          d,
          t: 'Payroll ' + fm(thisMonth),
          s: 'Estimate from hours logged so far, payslips not made yet',
          amt: w,
          est: 1,
          k: 'wallet'
        });
    }
  }
  D.costs
    .filter(c => c.status === 'unpaid' && (c.due || c.date) <= end)
    .forEach(c => {
      const v = cVat(c);
      const d = c.due || c.date;
      OUT.push({
        d,
        t: c.supplier,
        s: `${c.category}${c.ref ? ' · ' + c.ref : ''}`,
        amt: v.net + v.vat,
        od: d < today,
        k: 'coins'
      });
    });
  D.flights
    .filter(f => !f.paid && f.cost && f.billTo !== 'worker' && f.date <= end)
    .forEach(f =>
      OUT.push({
        d: f.date < today ? today : f.date,
        t: 'Flight · ' + wname(f.workerId),
        s: `${f.from} → ${f.to}${f.billTo === 'client' ? ' · rebilled to client' : ''}`,
        amt: +f.cost,
        od: false,
        k: 'plane'
      })
    );
  const nm = nextM(thisMonth),
    d1 = nm + '-01';
  if (d1 <= end) {
    if (!D.costs.some(c => c.category === 'Housing' && (c.date || '').startsWith(nm))) {
      const r = sum(D.houses, h => +h.rent || 0);
      if (r)
        OUT.push({
          d: d1,
          t: 'Rent, ' + fm(nm),
          s: `${pl(D.houses.length, 'property', 'properties')} · expected, no bills yet`,
          amt: r,
          est: 1,
          k: 'bed'
        });
    }
    if (!D.costs.some(c => c.category === 'Cars' && (c.date || '').startsWith(nm))) {
      const r = sum(D.cars, c => +c.monthly || 0);
      if (r)
        OUT.push({
          d: d1,
          t: 'Car leases, ' + fm(nm),
          s: `${pl(D.cars.length, 'car', 'cars')} · expected, no bills yet`,
          amt: r,
          est: 1,
          k: 'car'
        });
    }
  }
  const o = (a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
  IN.sort(o);
  OUT.sort(o);
  return { IN, OUT, tin: sum(IN, x => x.amt), tout: sum(OUT, x => x.amt), end };
}
function cashCard() {
  if (!perm('fin')) return '';
  const c = cashPlan();
  const net = c.tin - c.tout,
    mx = Math.max(c.tin, c.tout, 1);
  const li = (x, sg) =>
    `<div><div class="li"><span class="ib ${x.od ? 'r' : sg === '+' ? 'g' : 'b'}">${ic(x.k)}</span><div><div class="t">${e(x.t)}</div><small>${x.od ? '<b class="neg">Overdue</b> · ' : ''}${e(x.s)}</small></div></div><div class="cam"><b class="num">${sg} ${eur(x.amt)}</b><small>${x.est ? 'estimate' : fd(x.d).slice(0, 6)}</small></div></div>`;
  const col = (l, L, t, sg, go) =>
    `<div class="cashc"><div class="ch"><h3>${l}</h3><b class="num">${eur(t)}</b></div><div class="list">${
      L.slice(0, F.cashAll ? 99 : 5)
        .map(x => li(x, sg))
        .join('') || '<div class="note">Nothing due.</div>'
    }</div>${L.length > 5 && !F.cashAll ? `<button class="link sm2" data-a="cashAll">Show all ${L.length}</button>` : ''}</div>`;
  return `<div class="card sec cash"><div class="ch"><div><h2>Cash, next 30 days</h2><p class="note" style="margin:4px 0 0">Unpaid client invoices against payroll, supplier bills, flights, rent and leases due by ${fd(c.end)}. Amounts include VAT.</p></div><div class="cnet ${net < 0 ? 'neg' : ''}"><small>Difference</small><b>${net < 0 ? '−' : '+'} ${eur(Math.abs(net))}</b></div></div>
 <div class="cbars" role="img" aria-label="Coming in ${eur(c.tin)}, going out ${eur(c.tout)}"><div><span>Coming in</span><div class="cb"><i class="in" style="width:${(c.tin / mx) * 100}%"></i></div><b class="num">${eur(c.tin)}</b></div><div><span>Going out</span><div class="cb"><i class="out" style="width:${(c.tout / mx) * 100}%"></i></div><b class="num">${eur(c.tout)}</b></div></div>
 <div class="grid c2">${col('Coming in', c.IN, c.tin, '+')}${col('Going out', c.OUT, c.tout, '−')}</div></div>`;
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  cashAll: () => {
    F.cashAll = 1;
    render();
  }
});
