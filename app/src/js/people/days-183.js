/*
 * people/days-183.js
 * The 183-day clock: how many days each worker has spent in each country we work in, and how long each site abroad has run.
 * Alan, 19 Dec: "not just Finland, all the countries we will be working, 183 day ruling".
 *
 * A day counts in a country when any of these put the worker there:
 *   - a timesheet day (not rejected) or a clock-in on a project in that country,
 *   - a night in company housing in that country (check-in to check-out),
 *   - the days between a flight into that country and the next flight out of it,
 *   - a period typed in by the office (time before the app, or a trip the app can't see).
 * Approved rotations and holidays take days out of housing and flight spans (the worker went home and kept the bed),
 * never out of worked days or typed periods. The worker's own home country has no clock.
 * Each country has its own rule (any 12 months in a row, or the calendar year), limit (183) and warning (150 days).
 * Sites abroad also get a clock against the country's construction site limit (months), after which the company has a
 * permanent establishment there. The limits are set per country and must be checked against each tax treaty.
 */
// Countries a site, house or typed period can be in.
const SITE_CTRY = [
  'LT',
  'FI',
  'SE',
  'NO',
  'DK',
  'EE',
  'LV',
  'PL',
  'DE',
  'AT',
  'NL',
  'BE',
  'FR',
  'IE',
  'GB',
  'IT',
  'ES',
  'CZ',
  'CH'
];
const HOME_C = 'LT'; // the company's own country: its sites have no clock
const D183 = { basis: 'r12', limit: 183, warn: 150 };
// Construction site months before a site becomes a permanent establishment. Treaty figures still to be checked.
const SITE_M = { FI: 6 };
const d183S = () => by('settings', 'days183') || {};
const d183Rule = c => {
  const r = (d183S().rules || {})[c] || {};
  return {
    basis: r.basis === 'cal' || (!r.basis && c === HOME_C) ? 'cal' : 'r12',
    limit: +r.limit > 0 ? +r.limit : D183.limit,
    warn: +r.warn > 0 ? +r.warn : D183.warn,
    siteM: +r.siteM > 0 ? +r.siteM : SITE_M[c] || 12
  };
};
const pCtry = p => (!p ? '' : !p.country ? HOME_C : p.country === 'other' ? '' : p.country);
const txtCtry = t => {
  t = String(t || '');
  const ap = t.match(/\b([A-Z]{3})\b/);
  if (ap && AIRP[ap[1]]) return AIRP[ap[1]];
  for (const k in CTRYW) if (CTRYW[k].test(t)) return k;
  return '';
};
const AIRP = {
  VNO: 'LT',
  KUN: 'LT',
  PLQ: 'LT',
  HEL: 'FI',
  TMP: 'FI',
  TKU: 'FI',
  OUL: 'FI',
  VAA: 'FI',
  ARN: 'SE',
  GOT: 'SE',
  BMA: 'SE',
  NYO: 'SE',
  MMX: 'SE',
  OSL: 'NO',
  BGO: 'NO',
  TRD: 'NO',
  SVG: 'NO',
  TRF: 'NO',
  CPH: 'DK',
  BLL: 'DK',
  AAR: 'DK',
  TLL: 'EE',
  RIX: 'LV',
  WAW: 'PL',
  WMI: 'PL',
  KRK: 'PL',
  GDN: 'PL',
  KTW: 'PL',
  WRO: 'PL',
  POZ: 'PL',
  FRA: 'DE',
  MUC: 'DE',
  BER: 'DE',
  HAM: 'DE',
  DUS: 'DE',
  CGN: 'DE',
  STR: 'DE',
  VIE: 'AT',
  SZG: 'AT',
  GRZ: 'AT',
  LNZ: 'AT',
  INN: 'AT',
  AMS: 'NL',
  EIN: 'NL',
  RTM: 'NL',
  BRU: 'BE',
  CRL: 'BE',
  CDG: 'FR',
  ORY: 'FR',
  BVA: 'FR',
  LYS: 'FR',
  DUB: 'IE',
  ORK: 'IE',
  SNN: 'IE',
  LHR: 'GB',
  LGW: 'GB',
  STN: 'GB',
  LTN: 'GB',
  MAN: 'GB',
  EDI: 'GB',
  BHX: 'GB',
  MXP: 'IT',
  LIN: 'IT',
  BGY: 'IT',
  FCO: 'IT',
  CIA: 'IT',
  VCE: 'IT',
  TRN: 'IT',
  MAD: 'ES',
  BCN: 'ES',
  PRG: 'CZ',
  ZRH: 'CH',
  GVA: 'CH',
  BSL: 'CH'
};
const houseCtry = h => (h && (h.country || txtCtry(h.address))) || '';
// Every day from a to b (both included), at most about three years back.
function dRange(a, b, set, skip) {
  if (!a) return;
  const lo = addDays(today, -1100);
  let d = a < lo ? lo : a.slice(0, 10);
  const end = (b || today).slice(0, 10);
  for (let i = 0; d <= end && i < 1200; i++, d = addDays(d, 1)) if (!skip || !skip.has(d)) set.add(d);
}
// Records grouped by worker, and each project's country, built once per drawing of the page: the dashboard and the
// bell count every worker's days, and a filter over all hours per worker gets slow with a year of timesheets.
const d183Idx = () =>
  rmemo('d183idx', () => {
    const g = a => {
      const m = {};
      a.forEach(x => (m[x.workerId] = m[x.workerId] || []).push(x));
      return m;
    };
    const P = {};
    D.projects.forEach(p => (P[p.id] = pCtry(p)));
    return { h: g(D.hours), c: g(D.clocks), s: g(D.stays), f: g(D.flights), l: g(D.leave), P };
  });
// The days a worker was away on approved rotation or holiday (travel days themselves still count).
function d183Away(wid) {
  const s = new Set();
  (d183Idx().l[wid] || [])
    .filter(l => l.status === 'approved' && (l.type === 'rotation' || l.type === 'holiday') && l.from && l.to)
    .forEach(l => {
      const a = addDays(l.from.slice(0, 10), 1),
        b = addDays(l.to.slice(0, 10), -1);
      if (a <= b) dRange(a, b, s);
    });
  return s;
}
// {country: Set of days} for one worker, with where each country's days came from.
function d183Days(wid) {
  const by_ = {},
    src = {};
  const add = (c, d, k) => {
    if (!c || !d) return;
    (by_[c] = by_[c] || new Set()).add(d.slice(0, 10));
    (src[c] = src[c] || {})[k] = 1;
  };
  const away = d183Away(wid);
  const X = d183Idx();
  (X.h[wid] || []).filter(h => h.status !== 'rejected' && h.date).forEach(h => add(X.P[h.projectId] || '', h.date, 'work'));
  (X.c[wid] || []).filter(c => c.in).forEach(c => add(X.P[c.projectId] || '', c.in, 'work'));
  const span = (c, a, b, k, skip) => {
    if (!c || !a) return;
    const s = new Set();
    dRange(a, b, s, skip);
    s.forEach(d => add(c, d, k));
  };
  (X.s[wid] || []).forEach(s => span(houseCtry(by('houses', s.houseId)), s.checkIn, s.checkOut || today, 'housing', away));
  ((by('workers', wid) || {}).presence || []).forEach(p => span(p.c, p.start, p.end || today, 'typed'));
  // Flights: from landing in a country to the next flight out of it. Only for countries the worker also worked, lived
  // or was typed in, so a stopover or a flight home doesn't start a clock. With no flight out yet, up to the last other day there.
  const fl = (X.f[wid] || []).filter(f => f.date).sort((a, b) => (a.date < b.date ? -1 : 1));
  fl.forEach((f, i) => {
    const c = txtCtry(f.to);
    if (!c || f.date > today || !by_[c]) return;
    const out = fl.slice(i + 1).find(g => txtCtry(g.from) === c && g.date >= f.date);
    let end = out ? out.date : '';
    if (!end) {
      const seen = [...(by_[c] || [])].filter(d => d >= f.date).sort();
      end = seen.length ? seen[seen.length - 1] : f.date;
    }
    span(c, f.date, end > today ? today : end, 'flights', away);
  });
  return { by: by_, src };
}
// Days in the window that counts today, the highest count in any window that ended in the last year, and when the limit
// is reached if the worker stays on (from today, every day there).
function d183Count(set, r) {
  const L = [...set].filter(d => d <= today).sort();
  const inWin = (a, b) => L.filter(d => d >= a && d <= b).length;
  let now, peak, peakEnd, from;
  if (r.basis === 'cal') {
    from = today.slice(0, 4) + '-01-01';
    now = inWin(from, today);
    const last = inWin(+today.slice(0, 4) - 1 + '-01-01', +today.slice(0, 4) - 1 + '-12-31');
    peak = Math.max(now, last);
    peakEnd = now >= last ? today : +today.slice(0, 4) - 1 + '-12-31';
  } else {
    from = addDays(today, -364);
    now = inWin(from, today);
    // highest count in any 365 days ending in the last year (two pointers over the sorted days)
    peak = 0;
    peakEnd = today;
    let j = 0;
    const lo = addDays(today, -729);
    for (let i = 0; i < L.length; i++) {
      if (L[i] < from && L[i] < lo) continue;
      while (L[j] < addDays(L[i], -364)) j++;
      const n = i - j + 1;
      if (n > peak && L[i] >= from) {
        peak = n;
        peakEnd = L[i];
      }
    }
    peak = Math.max(peak, now);
  }
  const here = L.length && days(L[L.length - 1], today) <= 7; // still there in the last week
  let reach = '';
  if (here && now < r.limit) {
    if (r.basis === 'cal') {
      const d = addDays(today, r.limit - now);
      reach = d.slice(0, 4) === today.slice(0, 4) ? d : '';
    } else {
      const S0 = new Set(L);
      let n = now;
      for (let k = 1; k <= 366 && !reach; k++) {
        const d = addDays(today, k);
        n += 1 - (S0.has(addDays(d, -365)) ? 1 : 0);
        if (n >= r.limit) reach = d;
      }
    }
  }
  const first = L.length ? L[0] : '';
  return { now, peak, peakEnd, from, here, reach, first, last: L.length ? L[L.length - 1] : '', total: L.length };
}
const d183St = (x, r) => (x.peak >= r.limit ? 'over' : x.now >= r.warn ? 'warn' : 'ok');
// One row per worker and country abroad (their home country left out).
function d183Rows(onlyW) {
  return onlyW ? d183Rows0(onlyW) : rmemo('d183rows', () => d183Rows0());
}
function d183Rows0(onlyW) {
  const out = [];
  D.workers
    .filter(w => (!onlyW || w.id === onlyW) && (onlyW || w.status !== 'inactive' || w.end >= addDays(today, -365)))
    .forEach(w => {
      const home = resOf(w);
      const R = d183Days(w.id);
      Object.keys(R.by).forEach(c => {
        if (c === home) return;
        const r = d183Rule(c);
        const x = d183Count(R.by[c], r);
        if (!x.total || (!onlyW && x.peak === 0)) return;
        out.push({ w, c, r, x, st: d183St(x, r), src: Object.keys(R.src[c] || {}), home });
      });
    });
  const o = { over: 0, warn: 1, ok: 2 };
  return out.sort((a, b) => o[a.st] - o[b.st] || b.x.now - a.x.now);
}
// Sites abroad: months since the first day anyone worked there (or the project start), against the country's limit.
function d183Sites() {
  return rmemo('d183sites', d183Sites0);
}
function d183Sites0() {
  return D.projects
    .filter(p => pCtry(p) && pCtry(p) !== coCtry(coOf(p))) // a company in that country needs no site clock there
    .map(p => {
      const c = pCtry(p),
        r = d183Rule(c);
      const ds = [
        ...D.hours.filter(h => h.projectId === p.id && h.status !== 'rejected').map(h => h.date),
        ...D.clocks.filter(k => k.projectId === p.id && k.in).map(k => k.in.slice(0, 10))
      ]
        .filter(Boolean)
        .sort();
      const start = [p.start, ds[0]].filter(Boolean).sort()[0] || '';
      if (!start || start > today) return null;
      const fin = p.status === 'finished';
      const end = fin ? p.end || ds[ds.length - 1] || today : today;
      const limD = d183AddM(start, r.siteM);
      const used = days(start, end) + 1;
      const st = end >= limD ? 'over' : days(end, limD) <= 60 ? 'warn' : 'ok';
      return {
        p,
        c,
        r,
        start,
        end,
        fin,
        limD,
        used,
        st,
        people: new Set(D.hours.filter(h => h.projectId === p.id).map(h => h.workerId)).size
      };
    })
    .filter(Boolean)
    .sort((a, b) => ({ over: 0, warn: 1, ok: 2 })[a.st] - { over: 0, warn: 1, ok: 2 }[b.st] || (a.limD < b.limD ? -1 : 1));
}
const d183AddM = (s, n) => {
  const [y, m, d] = s.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  return t.getUTCFullYear() + '-' + pad(t.getUTCMonth() + 1) + '-' + pad(Math.min(d, last));
};
const D183P = { over: ['Over the limit', 'r'], warn: ['Near the limit', 'a'], ok: ['Fine', 'g'] };
const d183Pill = s => `<span class="pill ${D183P[s][1]}">${D183P[s][0]}</span>`;
const d183Bar = (n, r) => {
  const pc = Math.min(100, Math.round((n / r.limit) * 100));
  const col = n >= r.limit ? 'var(--r)' : n >= r.warn ? 'var(--a)' : 'var(--g)';
  return `<div class="d183bar" title="${n} of ${r.limit} days"><i style="width:${pc}%;background:${col}"></i><b style="left:${Math.round((r.warn / r.limit) * 100)}%"></b></div>`;
};
const d183Basis = r => (r.basis === 'cal' ? 'this calendar year' : 'the last 12 months');
const SRCL = { work: 'timesheets and clock-ins', housing: 'housing', flights: 'flights', typed: 'typed periods' };
const d183Note = y =>
  y.c === HOME_C && y.st === 'over'
    ? `Over ${y.r.limit} days: Lithuanian tax resident for ${y.x.peakEnd.slice(0, 4)}`
    : y.st === 'over'
      ? `Reached ${y.r.limit} days${y.x.peakEnd < today ? ' (12 months to ' + fd(y.x.peakEnd) + ')' : ''}: pay is taxable in ${e(ctryName(y.c))} from the first day`
      : y.x.reach
        ? `Reaches ${y.r.limit} on ${fd(y.x.reach)} if they stay`
        : y.x.here
          ? 'Stays under the limit'
          : `Last there ${fd(y.x.last)}`;

P.days183 = () => {
  const m = perm('days183.edit');
  const all = d183Rows();
  const cs = [...new Set(all.map(y => y.c))].sort();
  const L = all.filter(y => (!F.d183c || y.c === F.d183c) && (!F.q || wn(y.w).toLowerCase().includes(F.q.toLowerCase())));
  const S2 = d183Sites().filter(s => !F.d183c || s.c === F.d183c);
  const n = k => all.filter(y => y.st === k).length;
  return (
    head(
      '183-day clock',
      'Days each worker has spent in each country abroad, and how long each site abroad has run. Warns before a worker or a site crosses the tax limit.',
      m
        ? `<button data-a="d183Rules">${ic('edit')}Country rules</button><button class="pri" data-a="d183Add">Add days abroad</button>`
        : ''
    ) +
    `<div class="grid k4">${kpi('Over the limit', n('over'), 'worker and country pairs', n('over') > 0, 'alert')}${kpi('Near the limit', n('warn'), 'from the warning level on', n('warn') > 0, 'clock')}${kpi('Tracked abroad', new Set(all.map(y => y.w.id)).size, pl(cs.length, 'country', 'countries'), 0, 'users')}${kpi(
      'Sites abroad',
      S2.length,
      S2.filter(s => s.st !== 'ok').length + ' near or over the site limit',
      S2.some(s => s.st !== 'ok'),
      'pin'
    )}</div>` +
    `<div class="bar" style="margin:12px 0"><input type="search" placeholder="Search worker" data-f="q" id="f-q" value="${e(F.q)}"><select data-f="d183c" id="f-d183c">${opt(
      cs.map(c => [c, ctryName(c)]),
      F.d183c,
      'All countries'
    )}</select></div>` +
    `<div class="card"><h3 style="margin-bottom:8px">Workers</h3>` +
    tbl(
      ['Worker', 'Country', '#Days', 'Of the limit', 'Status', 'What it means'],
      L.map(
        y =>
          `<tr><td>${wlink(y.w.id)}</td><td><b>${e(ctryName(y.c))}</b><small>${e(d183Basis(y.r))} · home ${e(y.home ? ctryName(y.home) : 'not known')}</small></td><td class="num"><b>${y.x.now}</b><small>since ${fd(y.x.from)}</small></td><td>${d183Bar(y.x.now, y.r)}<small>${y.x.now} of ${y.r.limit} · warning at ${y.r.warn}</small></td><td>${d183Pill(y.st)}</td><td>${d183Note(y)}<small>From ${e(y.src.map(k => SRCL[k]).join(', '))}</small></td></tr>`
      ),
      'stack',
      'No days abroad found yet. They come from timesheets and clock-ins on sites abroad, housing, flights and typed periods.'
    ) +
    `</div><div class="card" style="margin-top:12px"><h3 style="margin-bottom:8px">Sites abroad</h3>` +
    tbl(
      ['Site', 'Country', 'Running since', '#Days', 'Site limit', 'Status'],
      S2.map(
        s =>
          `<tr><td><b>${e(s.p.name)}</b><small>${e(cname(s.p.clientId))} · ${pl(s.people, 'person', 'people')}</small></td><td>${e(ctryName(s.c))}</td><td>${fd(s.start)}${s.fin ? `<small>finished ${fd(s.end)}</small>` : ''}</td><td class="num">${s.used}</td><td>${s.r.siteM} months · ${fd(s.limD)}</td><td>${d183Pill(s.st)}<small>${s.st === 'over' ? 'Permanent establishment from the first day: company tax, VAT and payroll there' : s.fin ? 'Finished under the limit' : days(today, s.limD) + ' days left'}</small></td></tr>`
      ),
      'stack',
      'No sites abroad yet. Set the country on the project.'
    ) +
    `</div><p class="note" style="margin-top:12px">Counted: every day with a timesheet or clock-in on a site in that country, nights in housing there, days between a flight in and the next flight out, and periods typed in. Approved rotations and holidays are taken out of housing and flight days. Limits and the 12 months or calendar year rule are set per country under Country rules: check each one against the tax treaty with the accountant. Crossing the limit makes the pay taxable there back to the first day. In Lithuania, foreign workers count towards Lithuanian tax residency (183 days in a calendar year); these rows give no alerts.</p>`
  );
};
// The card on a worker's profile.
function d183Card(w, sec) {
  const R = d183Rows(w.id);
  const typed = (w.presence || []).map((p, i) => [p, i]);
  const m = perm('days183.edit');
  if (!R.length && !typed.length && !m) return '';
  return sec(
    '183-day clock',
    m ? `<button class="sm" data-a="d183Add" data-w="${e(w.id)}" data-back="1">Add days abroad</button>` : '',
    (R.length
      ? R.map(
          y =>
            `<div style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;gap:8px"><b>${e(ctryName(y.c))}</b>${d183Pill(y.st)}</div>${d183Bar(y.x.now, y.r)}<small class="note">${y.x.now} of ${y.r.limit} days in ${e(d183Basis(y.r))} · ${d183Note(y)}</small></div>`
        ).join('')
      : `<p class="note">No days abroad yet${resOf(w) ? ' (home country ' + e(ctryName(resOf(w))) + ')' : ''}.</p>`) +
      (typed.length
        ? `<h4 style="margin:8px 0 4px">Typed periods</h4>` +
          typed
            .map(
              ([p, i]) =>
                `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><span>${e(ctryName(p.c))} · ${fd(p.start)} – ${p.end ? fd(p.end) : 'today'}${p.note ? ` <small class="note">${e(p.note)}</small>` : ''}</span>${m ? `<button class="sm" data-a="d183Del" data-w="${e(w.id)}" data-i="${i}">Remove</button>` : ''}</div>`
            )
            .join('')
        : '')
  );
}
// Alerts for the dashboard list and the bell.
function d183Att(att) {
  if (!perm('days183')) return;
  d183Rows()
    .filter(y => y.c !== HOME_C && y.st !== 'ok' && (y.st === 'warn' || days(y.x.peakEnd, today) <= 31))
    .forEach(y =>
      att.push([
        y.x.reach || today,
        `183 days · ${e(wn(y.w))}`,
        y.st === 'over'
          ? `${y.x.peak} days in ${e(ctryName(y.c))}: over the ${y.r.limit}-day limit`
          : `${y.x.now} days in ${e(ctryName(y.c))}${y.x.reach ? ', reaches ' + y.r.limit + ' on ' + fd(y.x.reach) : ''}`,
        y.st === 'over' ? 'r' : 'a'
      ])
    );
  d183Sites()
    .filter(s => s.st === 'warn' || (s.st === 'over' && !s.fin && days(s.limD, today) <= 31))
    .forEach(s =>
      att.push([
        s.limD,
        `Site abroad · ${e(s.p.name)}`,
        s.st === 'over'
          ? `Over the ${s.r.siteM}-month site limit in ${e(ctryName(s.c))}`
          : `${s.r.siteM}-month site limit in ${e(ctryName(s.c))} on ${fd(s.limD)}`,
        s.st === 'over' ? 'r' : 'a'
      ])
    );
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  d183Add: d => {
    form(
      'Add days abroad',
      [
        { k: 'w', t: 'select', l: 'Worker', o: wOpts(), req: 1 },
        { k: 'c', t: 'select', l: 'Country', o: SITE_CTRY.map(c => [c, ctryName(c)]), req: 1 },
        { k: 'start', t: 'date', l: 'From', req: 1 },
        { k: 'end', t: 'date', l: 'To (empty: still there)' },
        { k: 'note', l: 'Note (for example: before we used the app)', full: 1 }
      ],
      { w: d.w || '' },
      async o => {
        const w = by('workers', o.w);
        if (!w) return false;
        if (o.end && o.end < o.start) {
          toast('The end is before the start', 'bad');
          return false;
        }
        const ok = await put('workers', {
          ...w,
          presence: [...(w.presence || []), { c: o.c, start: o.start, end: o.end || '', note: o.note || '' }]
        });
        if (ok !== false && d.back) profile(w.id);
        return ok;
      }
    );
  },
  d183Del: d => {
    const w = by('workers', d.w);
    if (!w) return;
    confirmBox(
      'Remove this period?',
      async () => {
        const ok = await put('workers', { ...w, presence: (w.presence || []).filter((x, i) => i !== +d.i) });
        if (ok !== false) profile(w.id);
      },
      'Remove'
    );
  },
  d183Rules: () => {
    const cs = SITE_CTRY;
    const used = new Set([...D.projects.map(pCtry), ...d183Rows().map(y => y.c)]);
    const L = cs.filter(c => used.has(c) || (d183S().rules || {})[c]);
    const show = L.length ? L : ['FI'];
    const rows = show
      .map(c => {
        const r = d183Rule(c);
        return `<tr><td><b>${e(ctryName(c))}</b></td><td><select name="b-${c}">${opt(
          [
            ['r12', 'Any 12 months'],
            ['cal', 'Calendar year']
          ],
          r.basis
        )}</select></td><td><input name="l-${c}" type="number" min="1" max="366" value="${r.limit}" style="width:80px"></td><td><input name="w-${c}" type="number" min="1" max="366" value="${r.warn}" style="width:80px"></td><td><input name="s-${c}" type="number" min="1" max="60" value="${r.siteM}" style="width:80px"></td></tr>`;
      })
      .join('');
    modal(
      `<h2>Country rules</h2><p class="note">Countries with a site, housing or days abroad. Add a project in a new country and it shows here. Check each figure against the tax treaty with that country.</p><form id="d183f"><div class="tbl"><table><thead><tr><th>Country</th><th>Counted over</th><th>Day limit</th><th>Warn at</th><th>Site limit (months)</th></tr></thead><tbody>${rows}</tbody></table></div><div class="foot" style="display:flex;justify-content:flex-end;gap:8px;margin-top:18px"><button type="button" data-a="close">Cancel</button><button type="button" class="pri" data-a="d183RulesSave" data-c="${e(show.join(','))}">Save</button></div></form>`,
      'wide'
    );
  },
  d183RulesSave: async d => {
    const f = document.getElementById('d183f');
    if (!f) return;
    const rules = { ...(d183S().rules || {}) };
    for (const c of d.c.split(',')) {
      const v = k => f.elements[k + '-' + c].value;
      const limit = Math.round(+v('l')),
        warn = Math.round(+v('w')),
        siteM = Math.round(+v('s'));
      if (!(limit >= 1 && limit <= 366 && warn >= 1 && warn <= limit && siteM >= 1 && siteM <= 60)) {
        toast(ctryName(c) + ': the warning must be between 1 and the limit, the site limit 1 to 60 months', 'bad');
        return;
      }
      rules[c] = { basis: v('b') === 'cal' ? 'cal' : 'r12', limit, warn, siteM };
    }
    close();
    await put('settings', { ...d183S(), id: 'days183', rules });
  }
});
