/*
 * budgets/project-costs.js
 * What a project earns and costs per month (projMonth), where a person's cost lands (wShare), plans and cost
 * bars.
 */
// ---------- project budgets ----------
const nextM = m => {
  let [y, mo] = m.split('-').map(Number);
  mo++;
  if (mo > 12) {
    mo = 1;
    y++;
  }
  return y + '-' + String(mo).padStart(2, '0');
};
const dim = m => {
  const [y, mo] = m.split('-').map(Number);
  return new Date(Date.UTC(y, mo, 0)).getUTCDate();
};
const mEnd = m => m + '-' + String(dim(m)).padStart(2, '0');
const mList = (a, b) => {
  const r = [];
  for (let m = a; m <= b && r.length < 72; m = nextM(m)) r.push(m);
  return r;
};
const ovl = (a1, b1, a2, b2) => {
  const a = a1 > a2 ? a1 : a2,
    b = b1 < b2 ? b1 : b2;
  return a > b ? 0 : days(a, b) + 1;
};
const BK = [
  ['wages', 'Wages', '#257de0'],
  ['cars', 'Cars', '#f47230'],
  ['housing', 'Housing', '#00b894'],
  ['flights', 'Flights', '#f2a600'],
  ['other', 'Materials & other', '#ee7fac']
];
const BUD = { wages: 'bWages', cars: 'bCars', housing: 'bHousing', flights: 'bFlights', other: 'bOther' };
// Where a person's month belongs: the hours booked per project (approved ones; if none are approved yet, the ones
// waiting). The person's pay, car and housing for that month follow these shares, so a payslip lands on the project
// the person worked on, not on the one they are assigned to today (Alan, 15 Dec). Nothing booked: the assigned project.
let WSH = null;
function wShare(wid, m, pid) {
  if (!WSH) WSH = {};
  let M = WSH[m];
  if (!M) {
    M = WSH[m] = { A: {}, B: {} };
    D.hours.forEach(h => {
      if (h.status === 'rejected' || !String(h.date).startsWith(m)) return;
      const t = h.status === 'approved' ? M.A : M.B;
      const o = t[h.workerId] || (t[h.workerId] = {});
      o[h.projectId] = (o[h.projectId] || 0) + (+h.hours || 0);
    });
  }
  const tot = o => (o ? sum(Object.values(o), v => v) : 0);
  const o = tot(M.A[wid]) > 0 ? M.A[wid] : M.B[wid];
  const t = tot(o);
  if (t > 0) return (o[pid] || 0) / t;
  const w = by('workers', wid);
  return w && w.projectId === pid ? 1 : 0;
}
function projMonth(p, m) {
  const r = {
    m,
    rev: 0,
    inv: 0,
    earned: 0,
    rebill: 0,
    wages: 0,
    cars: 0,
    housing: 0,
    hrec: 0,
    flights: 0,
    other: 0,
    hrs: 0,
    src: ''
  };
  if (m > thisMonth) return fin_(r);
  const a = m + '-01',
    b = m === thisMonth ? today : mEnd(m),
    dm = dim(m);
  const tag = ' · ' + p.name + ' · ';
  const invM = D.invoices.filter(i => i.clientId === p.clientId && i.period === m);
  const whole = invM.filter(i => invKind(i) !== 'hours' && i.projectId === p.id);
  const invL = invM
    .filter(i => invKind(i) === 'hours')
    .flatMap(i => invCalc(i).rows.filter(l => l.projectId === p.id || String(l.desc || '').includes(tag)));
  const hs = D.hours.filter(h => h.projectId === p.id && h.date.startsWith(m) && h.status !== 'rejected');
  hs.forEach(h => {
    const x = rateOf(h.workerId, p.id);
    const ot = +h.ot || 0,
      reg = (+h.hours || 0) - ot;
    r.earned += reg * x.bill + ot * x.billOt;
  });
  if (invL.length || whole.length) {
    r.inv = sum(invL, l => (+l.qty || 0) * (+l.price || 0)) + sum(whole, i => invCalc(i).rev);
    r.rev = r.inv;
    r.hrs = whole.length ? sum(hs, h => +h.hours || 0) : sum(invL, l => +l.qty || 0);
    r.src = 'invoiced';
  } else {
    r.rev = r.earned;
    r.hrs = sum(hs, h => +h.hours || 0);
    r.src = hs.length ? 'hours' : '';
  }
  const ids = new Set([...D.workers.filter(w => w.projectId === p.id).map(w => w.id), ...hs.map(h => h.workerId)]);
  ids.forEach(wid => {
    const w = by('workers', wid);
    if (!w) return;
    const x = rateOf(wid, p.id),
      k = 1 + empRate(w);
    const ps = D.payslips.find(s => s.period === m && s.workerId === wid);
    if (ps) {
      const sh = wShare(wid, m, p.id);
      if (sh) {
        const q = pay(ps);
        r.wages += (q.gross + q.emp) * sh;
      }
      return;
    }
    const wh = hs.filter(h => h.workerId === wid);
    if (wh.length) {
      if (profOf(w) === 'a1') {
        let rh = 0,
          oh = 0;
        wh.forEach(h => {
          const ot = +h.ot || 0;
          rh += (+h.hours || 0) - ot;
          oh += ot;
        });
        const b = a1Base(w, m);
        const sh = payT(w) === 'monthly' ? 1 : Math.min(1, rh / workHrs(m));
        r.wages += a1Calc({
          per: m,
          share: sh,
          ot: oh * a1OtRate(w, m, b),
          w,
          base: b,
          dnDays: Math.round(postDays(w, m) * (payT(w) === 'monthly' ? 1 : sh))
        }).cost;
        return;
      }
      wh.forEach(h => {
        const ot = +h.ot || 0,
          reg = (+h.hours || 0) - ot;
        r.wages += (reg * x.pay + ot * x.payOt) * k;
      });
      return;
    }
    invL
      .filter(l => String(l.desc || '').startsWith(wn(w) + ' · '))
      .forEach(l => {
        r.wages += (+l.qty || 0) * (/overtime/i.test(l.desc) ? x.payOt : x.pay) * k;
      });
  });
  D.cars.forEach(c => {
    const w = c.workerId && by('workers', c.workerId);
    const sh = w ? wShare(w.id, m, p.id) : 0;
    if (!sh) return;
    r.cars += (((+c.monthly || 0) * ovl(a, b, w.start || a, '9999-12-31')) / dm) * sh;
  });
  D.houses.forEach(h => {
    const ss = D.stays
      .filter(s => s.houseId === h.id)
      .map(s => ({ s, n: ovl(a, b, s.checkIn, s.checkOut || '9999-12-31') }))
      .filter(x => x.n > 0);
    const tot = sum(ss, x => x.n);
    if (!tot) return;
    const rent = ((+h.rent || 0) * (days(a, b) + 1)) / dm;
    ss.forEach(({ s, n }) => {
      const w = by('workers', s.workerId);
      const sh = w ? wShare(w.id, m, p.id) : 0;
      if (!sh) return;
      r.housing += ((rent * n) / tot) * sh;
      r.hrec += (((+s.deduction || 0) * n) / dm) * sh;
    });
  });
  D.flights.forEach(f => {
    if (!f.cost || !String(f.date).startsWith(m) || f.billTo === 'worker') return;
    const pid = f.projectId || by('workers', f.workerId)?.projectId;
    if (pid !== p.id) return;
    r.flights += +f.cost;
    if (f.billTo === 'client') r.rebill += +f.cost;
  });
  D.costs.forEach(c => {
    if (c.category === 'Subcontractor' || c.projectId !== p.id || !String(c.date || '').startsWith(m)) return;
    const k = { Housing: 'housing', Cars: 'cars', Flights: 'flights' }[c.category] || 'other';
    r[k] += +c.amount || 0;
  });
  r.rev += r.rebill;
  return fin_(r);
}
function fin_(r) {
  r.hnet = r.housing - r.hrec;
  r.cost = r.wages + r.cars + r.hnet + r.flights + r.other;
  r.profit = r.rev - r.cost;
  r.margin = r.rev ? (r.profit / r.rev) * 100 : 0;
  return r;
}
// The months a project's money is shown for: its start to its end (or this month), widened to every month that has
// hours, an invoice or a bill for it, so nothing drops out when the dates are missing, wrong or already passed.
const pMonths = p => {
  let a = (p.start || '').slice(0, 7),
    z = (p.end || '9999-12').slice(0, 7);
  if (z > thisMonth) z = thisMonth;
  const see = m => {
    if (!m || m > thisMonth) return;
    if (!a || m < a) a = m;
    if (m > z) z = m;
  };
  D.invoices.forEach(i => {
    if (i.projectId === p.id || (i.lines || []).some(l => l.projectId === p.id))
      see(String(i.period || i.issued || '').slice(0, 7));
  });
  D.costs.forEach(c => c.projectId === p.id && see(String(c.date || '').slice(0, 7)));
  D.hours.forEach(h => h.projectId === p.id && see(String(h.date || '').slice(0, 7)));
  if (!a) a = thisMonth;
  return z < a ? [] : mList(a, z);
};
function projFin(p, months) {
  const ms = months.map(m => projMonth(p, m));
  const t = { rev: 0, inv: 0, earned: 0, rebill: 0, wages: 0, cars: 0, housing: 0, hrec: 0, flights: 0, other: 0, hrs: 0 };
  ms.forEach(x => Object.keys(t).forEach(k => (t[k] += x[k])));
  return { ...fin_(t), ms };
}
function projPlan(p) {
  const td = projFin(p, pMonths(p));
  const full = td.ms.filter(x => x.m < thisMonth && x.rev > 0).slice(-2);
  const run = {};
  ['rev', 'wages', 'cars', 'hnet', 'flights'].forEach(k => (run[k] = full.length ? sum(full, x => x[k]) / full.length : 0));
  run.other = 0;
  run.cost = run.wages + run.cars + run.hnet + run.flights;
  const left = p.end && p.end > today ? Math.max(0, days(today, p.end) / 30.44) : 0;
  const fc = {};
  Object.keys(run).forEach(
    k => (fc[k] = (k === 'hnet' ? td.hnet : k === 'rev' ? td.rev : k === 'cost' ? td.cost : td[k]) + run[k] * left)
  );
  fc.housing = fc.hnet;
  const al = [];
  const cv = +p.contractValue || 0;
  if (cv) {
    const u = td.rev / cv;
    if (u >= 1) al.push(['r', `Contract value used up: ${eur(td.rev)} of ${eur(cv)}`]);
    else if (u >= 0.8) al.push(['a', `${Math.round(u * 100)}% of contract value used`]);
    else if (fc.rev > cv && run.rev > 0) {
      const mo = Math.min(600, Math.ceil((cv - td.rev) / run.rev) || 0);
      let mm = thisMonth;
      for (let i = 0; i < mo; i++) mm = nextM(mm);
      al.push(['a', `At this pace the contract value runs out in ${fm(mm)}, before the project ends`]);
    }
  }
  BK.forEach(([k, l]) => {
    const bud = +p[BUD[k]] || 0;
    if (!bud) return;
    const act = k === 'housing' ? td.hnet : td[k];
    if (act > bud) al.push(['r', `${l} over budget by ${eur(act - bud)}`]);
    else if (fc[k] > bud * 1.001) al.push(['a', `${l} heading ${eur(fc[k] - bud)} over budget by the end`]);
    else if (act >= bud * 0.8) al.push(['a', `${l}: ${Math.round((act / bud) * 100)}% of budget spent`]);
  });
  const sf = secFin(p);
  if (sf)
    sf.rows.forEach(r => {
      if (r.bud && r.spent > r.bud) al.push(['r', `${r.s.name}: over its budget by ${eur(r.spent - r.bud)}`]);
      else if (r.warn) al.push([r.st === 'r' ? 'r' : 'a', `${r.s.name}: ${r.warn}`]);
      else if (r.st === 'a')
        al.push([
          'a',
          r.bud
            ? `${r.s.name}: ${Math.round((r.spent / r.bud) * 100)}% of budget spent, ${Math.round(r.done)}% of the work done`
            : `${r.s.name}: costs ${eur(r.spent)} are above the value of work done`
        ]);
    });
  if (ptype(p) === 'subcontracting') {
    const cx = claimPay(p);
    cx.rows.filter(x => x.od).forEach(x => al.push(['r', `Claim ${x.i.claimNo}: ${eur(x.out)} overdue since ${fd(x.i.due)}`]));
    cx.rels.filter(x => x.od).forEach(x => al.push(['a', `Retention ${x.l}: ${eur(x.amt)} was due back ${fd(x.d)}`]));
  }
  const tm = +p.targetMargin || 0;
  if (td.rev > 0 && td.profit < 0) al.push(['r', 'Losing money so far: ' + eur(td.profit)]);
  else if (tm && td.rev > 0 && td.margin < tm)
    al.push(['a', `Margin ${num(Math.round(td.margin * 10) / 10)}% is under the ${num(tm)}% target`]);
  al.sort((x, y) => (x[0] === y[0] ? 0 : x[0] === 'r' ? -1 : 1));
  return { td, run, fc, left, al };
}
const pct = v => {
  const r = Math.round((+v || 0) * 10) / 10;
  return (r < 0 ? '−' : '') + Math.abs(r).toFixed(1) + '%';
};
function costBar(t) {
  const sc = Math.max(t.rev, t.cost) || 1;
  const seg = BK.map(([k, l, c]) => {
    const v = k === 'housing' ? t.hnet : t[k];
    return v > 0 ? `<i style="width:${(v / sc) * 100}%;background:${c}" title="${l}: ${eur(v)}"></i>` : '';
  }).join('');
  return `<div class="cbar" role="img" aria-label="Costs ${eur(t.cost)} against revenue ${eur(t.rev)}"><div class="segs">${seg}</div>${t.rev ? `<b class="revm" style="left:${(t.rev / sc) * 100}%" title="Revenue ${eur(t.rev)}"></b>` : ''}</div>`;
}
const bLegend = () =>
  `<div class="blg">${BK.map(([, l, c]) => `<span><i style="background:${c}"></i>${l}</span>`).join('')}<span><b class="revk"></b>Revenue</span></div>`;
const alertList = al =>
  al.length
    ? `<div class="alist">${al.map(([s, t]) => `<div class="al ${s}">${ic('alert')}<span>${e(t)}</span></div>`).join('')}</div>`
    : `<div class="al g">${ic('check')}<span>On track</span></div>`;
function perSel(p) {
  const ms = p
    ? pMonths(p)
    : mList(
        D.projects.reduce((a, x) => ((x.start || thisMonth).slice(0, 7) < a ? (x.start || thisMonth).slice(0, 7) : a), thisMonth),
        thisMonth
      );
  return `<select data-f="bper" id="f-bper" aria-label="Period">${opt(
    [
      ['todate', p ? 'Project to date' : 'All time'],
      ...ms
        .slice()
        .reverse()
        .map(m => [m, fm(m)])
    ],
    F.bper
  )}</select>`;
}
const tyOk = p => !F.ety || ptype(p) === F.ety;
const perMonths = p => (F.bper === 'todate' ? pMonths(p) : pMonths(p).includes(F.bper) ? [F.bper] : []);
