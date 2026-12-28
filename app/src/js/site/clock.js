/*
 * site/clock.js
 * Clock in and out: the worker's clock card, the site pin on the map (clock in only on site), the Clock in / out
 * page (who is on site now, live, and the weekly report), and turning a week of clocked shifts into one timesheet.
 * Clocked days are not sent one by one: the week goes to the office as one timesheet (Alan, 18 Dec). The worker can
 * send it, the office can make it, and the server sends any week still unsent on Monday morning (gtg_clock.js).
 */
// ---------- clock in / out ----------
const feat = k => !!(by('settings', 'features') || {})[k];
const openClock = wid => D.clocks.find(c => c.workerId === wid && !c.out);
// An open shift is "forgot to clock out" once it began on an earlier day and over 18 hours ago. Clock-in times are the
// phone's own local time, so an office in another time zone (Alan in Bangkok, crews in Finland) must not call a shift
// that is still running yesterday's just because the office's date has already turned.
// Clock times are read as Lithuanian/Finnish time, as the server does (gtg_clock.js), not as the office's own zone.
const clkMs = t => {
  try {
    const n = new Date(),
      v = n.toLocaleString('sv-SE', { timeZone: 'Europe/Vilnius' }).replace(' ', 'T').slice(0, 16);
    return Date.parse(String(t).slice(0, 16) + ':00Z') - (Date.parse(v + ':00Z') - Math.floor(n.getTime() / 6e4) * 6e4);
  } catch {
    return new Date(t).getTime();
  }
};
const clkStale = c => !c.out && (c.in || '').slice(0, 10) < today && Date.now() - clkMs(c.in) > 18 * 36e5;
const hm = t => (t ? t.slice(11, 16) : '');
const getPos = (age = 30000) =>
  new Promise(res => {
    if (!navigator.geolocation) return res(null);
    let done = false;
    const fin = v => {
      if (!done) {
        done = true;
        res(v);
      }
    };
    setTimeout(() => fin(null), 9000);
    try {
      navigator.geolocation.getCurrentPosition(
        p => fin({ lat: +p.coords.latitude.toFixed(5), lng: +p.coords.longitude.toFixed(5), acc: Math.round(p.coords.accuracy) }),
        () => fin(null),
        { timeout: 8500, maximumAge: age, enableHighAccuracy: true }
      );
    } catch {
      fin(null);
    }
  });
const nowIso = () => {
  const d = new Date();
  const z = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`;
};

// ---------- the site pin: where a project's workers must be to clock in ----------
const pinOf = p =>
  p && p.lat !== undefined && p.lat !== '' && p.lng !== undefined && p.lng !== '' ? { lat: +p.lat, lng: +p.lng } : null;
const radOf = p => +(p && p.radius) || 300;
// Metres between two points.
const distM = (a, b) => {
  const R = 6371000,
    r = x => (x * Math.PI) / 180;
  const dl = r(b.lat - a.lat),
    dg = r(b.lng - a.lng);
  const h = Math.sin(dl / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dg / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
};
// Where a clock-in or clock-out was against the site: 'on', 'off', 'none' (no location) or '' (no pin set).
const whereAt = (loc, pid) => {
  const p = by('projects', pid),
    pin = pinOf(p);
  if (!pin) return { st: '', m: 0 };
  if (!loc || loc.lat === undefined) return { st: 'none', m: 0 };
  const m = distM(pin, loc);
  return { st: m <= radOf(p) + Math.min(+loc.acc || 0, 150) ? 'on' : 'off', m };
};
const wherePill = x =>
  x.st === 'on'
    ? '<span class="pill g">On site</span>'
    : x.st === 'off'
      ? `<span class="pill r">${x.m >= 1000 ? num(Math.round(x.m / 100) / 10) + ' km' : x.m + ' m'} from site</span>`
      : x.st === 'none'
        ? '<span class="pill a">No location</span>'
        : '';

// Location checks during the shift (Alan, 19 Dec): where the worker is now, from the last check the phone sent.
// Returns { st: 'away' | 'on' | 'quiet' | '', m, t, from }: away = outside the site area since t; quiet = no check for an
// hour (the app is closed or location is off, so we can't say they are still on site).
const nowAt = c => {
  const p = by('projects', c.projectId);
  if (c.out || !pinOf(p)) return { st: '' };
  const A = c.aways || [],
    cur = A.length && !A[A.length - 1].to ? A[A.length - 1] : null;
  if (cur) return { st: 'away', m: Math.max(+cur.m || 0, (c.seen && c.seen.st === 'off' && +c.seen.m) || 0), t: cur.t || '' };
  const s = c.seen,
    last = s && s.at ? Date.parse(s.at) : null;
  const inAge = (Date.now() - clkMs(c.in)) / 6e4;
  if ((last && Date.now() - last > 36e5) || (!last && inAge > 60)) return { st: 'quiet', t: s && s.t ? s.t : c.in };
  return s && s.st === 'on' ? { st: 'on', t: s.t || '' } : { st: '' };
};
const kmTxt = m => (m >= 1000 ? num(Math.round(m / 100) / 10) + ' km' : m + ' m');
const nowPill = y =>
  y.st === 'away'
    ? `<span class="pill r">Left site at ${hm(y.t) || '?'} · ${kmTxt(y.m)} away</span>`
    : y.st === 'quiet'
      ? `<span class="pill a">Not checked since ${hm(y.t)}</span>`
      : y.st === 'on'
        ? `<span class="pill g">On site · checked ${hm(y.t)}</span>`
        : '';
// The worker's phone sends where it is every few minutes while the app is open and a shift is open, and each time the
// app is opened again. Phones stop this when the app is closed; the server then asks the worker to open it (gtg_push.js).
let clkPingAt = 0;
async function clkPing(force) {
  if (!window.GTG_SERVER || typeof S === 'undefined' || !S || S.role !== 'worker' || document.visibilityState === 'hidden')
    return;
  if (!D || !D.clocks || !feat('clock')) return;
  const c = openClock(S.id);
  if (!c || !pinOf(by('projects', c.projectId))) return;
  if (!force && Date.now() - clkPingAt < 4 * 6e4) return;
  clkPingAt = Date.now();
  const loc = await getPos(0);
  try {
    await GTG_SERVER.api('/api/gtg/clock/ping', { method: 'POST', json: { ...(loc || {}), t: nowIso() } });
  } catch {}
}
setInterval(() => clkPing(), 5 * 6e4);
setTimeout(() => clkPing(1), 8000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') clkPing(1);
});

// A small street map drawn from OpenStreetMap tiles, with the site area and pins on it.
const MPX = 256;
const mX = (lng, z) => ((lng + 180) / 360) * MPX * 2 ** z;
const mY = (lat, z) => {
  const s = Math.sin((lat * Math.PI) / 180);
  return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * MPX * 2 ** z;
};
const mLng = (x, z) => (x / (MPX * 2 ** z)) * 360 - 180;
const mLat = (y, z) => {
  const n = Math.PI - (2 * Math.PI * y) / (MPX * 2 ** z);
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
};
function siteMap(c, z, o = {}) {
  const W = o.w || 560,
    H = o.h || 260;
  const L = mX(c.lng, z) - W / 2,
    T = mY(c.lat, z) - H / 2;
  const n = 2 ** z,
    tiles = [];
  for (let tx = Math.floor(L / MPX); tx <= Math.floor((L + W) / MPX); tx++)
    for (let ty = Math.floor(T / MPX); ty <= Math.floor((T + H) / MPX); ty++)
      if (ty >= 0 && ty < n)
        tiles.push(
          `<img alt="" draggable="false" src="https://tile.openstreetmap.org/${z}/${((tx % n) + n) % n}/${ty}.png" style="left:${Math.round(tx * MPX - L)}px;top:${Math.round(ty * MPX - T)}px">`
        );
  const at = p => [Math.round(mX(p.lng, z) - L), Math.round(mY(p.lat, z) - T)];
  let area = '';
  if (o.site) {
    const [x, y] = at(o.site);
    const rp = Math.max(6, o.r / ((156543.03 * Math.cos((o.site.lat * Math.PI) / 180)) / n));
    area = `<span class="marea" style="left:${x - rp}px;top:${y - rp}px;width:${rp * 2}px;height:${rp * 2}px"></span><span class="mpin" style="left:${x}px;top:${y}px" title="Site"></span>`;
  }
  const dots = (o.dots || [])
    .map(d => {
      const [x, y] = at(d);
      return x < -10 || y < -10 || x > W + 10 || y > H + 10
        ? ''
        : `<span class="mdot ${e(d.cls || '')}" style="left:${x}px;top:${y}px" title="${e(d.t || '')}"><b>${e(d.l || '')}</b></span>`;
    })
    .join('');
  return `<div class="smap${o.pick ? ' pick' : ''}" style="height:${H}px;max-width:${W}px"${o.pick ? ` data-a="mapPick" data-z="${z}" data-cx="${c.lng}" data-cy="${c.lat}" data-w="${W}" data-h="${H}"` : ''}>${tiles.join('')}${area}${dots}<span class="mattr">© OpenStreetMap</span></div>`;
}
// The zoom that shows the site area about px pixels wide in radius.
const zFor = (lat, r, px = 70) =>
  Math.max(12, Math.min(18, Math.round(Math.log2((156543.03 * Math.cos((lat * Math.PI) / 180) * px) / Math.max(30, r)))));
// Office: set a project's site pin (find the address, click the map to move it, pick the allowed area).
let MP = null;
function siteMapForm() {
  const p = by('projects', MP.pid);
  const c = MP.lat !== '' ? { lat: MP.lat, lng: MP.lng } : { lat: 54.6872, lng: 25.2797 };
  modal(
    `<h2>Site on the map · ${e(p.name)}</h2><p class="note" style="margin:4px 0 12px">Workers on this project can clock in only inside the circle. Find the address, then click the map to put the pin exactly on the site entrance.</p>
<div class="bar" style="margin-bottom:10px"><input id="mp-q" value="${e(MP.q)}" placeholder="Site address, coordinates or a Google Maps link" style="flex:1;min-width:200px"><button data-a="mapFind">${ic('search')}Find</button></div>${MP.msg ? `<div class="banner" style="margin:0 0 10px">${MP.msg}</div>` : ''}${(MP.hits || []).length > 1 ? `<div class="acts" style="margin:0 0 10px;flex-wrap:wrap">${MP.hits.map((h, i) => `<button class="sm${h.lat === MP.lat && h.lng === MP.lng ? ' ok' : ''}" data-a="mapHit" data-i="${i}" title="${e(h.name)}">${e(h.name.split(',').slice(0, 3).join(','))}</button>`).join('')}</div>` : ''}
${siteMap(c, MP.z, { pick: 1, site: MP.lat !== '' ? c : null, r: MP.r, w: 620, h: 320 })}
<div class="bar" style="margin-top:10px;align-items:center"><button class="sm" data-a="mapZoom" data-d="-1" aria-label="Zoom out">−</button><button class="sm" data-a="mapZoom" data-d="1" aria-label="Zoom in">+</button><label class="note" style="margin-left:8px">Allowed area <select id="mp-r">${opt(
      [100, 200, 300, 500, 1000, 2000].map(x => [String(x), x < 1000 ? x + ' m' : x / 1000 + ' km']),
      String(MP.r)
    )}</select></label><span class="note" style="margin-left:auto">${MP.lat !== '' ? `Pin ${MP.lat.toFixed(5)}, ${MP.lng.toFixed(5)}` : 'No pin yet'}</span></div>
<div class="foot" style="display:flex;justify-content:flex-end;gap:8px;margin-top:16px">${pinOf(p) ? '<button class="no" data-a="mapClear" style="margin-right:auto">Remove pin</button>' : ''}<button data-a="close">Cancel</button><button class="pri" data-a="mapSave"${MP.lat === '' ? ' disabled' : ''}>Save site</button></div>`,
    1
  );
}

// ---------- shifts per day and the timesheet they make ----------
const shiftMins = c => Math.max(0, (new Date(c.out) - new Date(c.in)) / 60000);
// The clocked days of one worker in the week that starts on Monday s.
function clkDays(wid, s) {
  return DOW.map((_, i) => {
    const day = addDays(s, i);
    const C = D.clocks
      .filter(c => c.workerId === wid && (c.in || '').slice(0, 10) === day)
      .sort((a, b) => (a.in < b.in ? -1 : 1));
    const done = C.filter(c => c.out);
    const mins = sum(done, shiftMins);
    const brk = mins > 360 ? 30 : 0;
    return {
      day,
      C,
      open: C.some(c => !c.out),
      hrs: done.length ? Math.round(((mins - brk) / 60) * 4) / 4 : 0,
      start: C.length ? hm(C[0].in) : '',
      end: done.length
        ? hm(
            done
              .map(c => c.out)
              .sort()
              .pop()
          )
        : '',
      pid: (C[0] || {}).projectId || '',
      off: C.some(c => ['off', 'none'].includes(whereAt(c.inLoc, c.projectId).st)),
      left: C.some(c => (c.aways || []).length)
    };
  }).filter(x => x.C.length);
}
// The timesheet day a clocked day makes (subcontractors in hours with times, employees in parts of a day).
const clkRec = (w, x) =>
  isSub(w)
    ? { start: x.start, end: x.end, dayFrac: 0, hours: x.hrs, ot: 0 }
    : (() => {
        const fr = Math.min(1, Math.max(0.25, Math.round((x.hrs / DAYH) * 4) / 4));
        return { start: '', end: '', dayFrac: fr, hours: fr * DAYH, ot: 0 };
      })();
// Days of the week that are clocked, finished and not on a timesheet yet.
const clkUnsent = (wid, s) =>
  clkDays(wid, s).filter(x => !x.open && x.hrs > 0 && !D.hours.some(h => h.workerId === wid && h.date === x.day));
const clkWeekState = (wid, s) => {
  const X = clkDays(wid, s);
  const H = D.hours.filter(h => h.workerId === wid && X.some(x => x.day === h.date));
  const un = clkUnsent(wid, s).length;
  if (!H.length) return un ? 'unsent' : 'open';
  if (un) return 'part';
  return wkStatus(H);
};
const CWS = {
  unsent: ['a', 'Not sent yet'],
  part: ['a', 'Partly sent'],
  open: ['', 'Still clocked in'],
  pending: ['b', 'Waiting for approval'],
  approved: ['g', 'Approved'],
  rejected: ['r', 'Sent back']
};
async function sendClockWeek(wid, s, quiet) {
  const w = by('workers', wid);
  if (!w) return 0;
  const X = clkUnsent(wid, s);
  const wk =
    S.role === 'worker'
      ? (D.hours.find(h => h.workerId === wid && h.wnote && h.date >= s && h.date <= addDays(s, 6)) || {}).wnote
      : '';
  let n = 0;
  for (const x of X) {
    const ok = await put('hours', {
      id: 'h-' + x.day.replace(/-/g, '') + '-' + w.id,
      workerId: w.id,
      projectId: x.pid || w.projectId,
      date: x.day,
      ...clkRec(w, x),
      status: 'pending',
      note: 'From clock in/out',
      ...(wk ? { wnote: wk } : {})
    });
    if (ok) n++;
  }
  if (!quiet) toast(n ? `Timesheet sent: ${pl(n, 'day', 'days')} for ${wkLabel(s)}` : 'Nothing new to send for that week');
  return n;
}

// ---------- the worker's clock card ----------
function clockCard(w) {
  if (!feat('clock')) return '';
  const c = openClock(w.id);
  const last = D.clocks.filter(x => x.workerId === w.id && x.out).sort((a, b) => (a.in < b.in ? 1 : -1))[0];
  const p = by('projects', w.projectId);
  const mon = wkStart(today),
    lmon = addDays(mon, -7);
  const X = clkDays(w.id, mon);
  const DOn = dayOnly(w);
  const unL = clkUnsent(w.id, lmon),
    unT = clkUnsent(w.id, mon);
  const wk = X.length
    ? `<div class="clkwk">${DOW.map((d, i) => {
        const x = X.find(y => y.day === addDays(mon, i));
        return `<span class="${x ? 'on' : ''}"><i data-noi18n>${LANG === 'en' ? d[0] : i18nT(d)}</i>${x ? (x.open ? '…' : DOn ? { 0.25: '¼', 0.5: '½', 0.75: '¾' }[clkRec(w, x).dayFrac] || '✓' : num(x.hrs)) : '·'}</span>`;
      }).join('')}<b>${
        DOn
          ? dtxt(
              +sum(
                X.filter(x => x.hrs),
                x => clkRec(w, x).dayFrac
              ).toFixed(2)
            )
          : num(sum(X, x => x.hrs)) + ' h'
      } this week</b></div>`
    : '';
  const send = perm('hours.log')
    ? [unL.length ? [lmon, 'Send last week'] : null, unT.length ? [mon, "Send this week's timesheet"] : null]
        .filter(Boolean)
        .map(
          ([s, l]) =>
            `<button class="sm${s === lmon ? ' ok' : ''}" data-a="clkSend" data-w="${e(w.id)}" data-s="${s}">${ic('check')}${l}</button>`
        )
        .join('')
    : '';
  return `<div class="card clockc ${c ? 'on' : ''}"><div style="flex:1;min-width:0"><h2>${c ? 'You are clocked in' : 'Clock in when you arrive on site'}</h2><p class="note" style="margin:4px 0 0">${c ? `Since ${hm(c.in)} at ${e(pname(c.projectId))}${c.inLoc ? ' · location saved' : ''}${pinOf(by('projects', c.projectId)) ? '</p><p class="note" style="margin:4px 0 0;font-size:12px">Keep this app open on site: it checks you are on site every few minutes. Clock out on site before you leave.' : ''}` : last ? `Last shift ${fd(last.in.slice(0, 10))}, ${hm(last.in)}–${hm(last.out)}` : pinOf(p) ? 'Clock in on site: your phone checks you are at ' + e(p.name) + '.' : 'Your clocked days go to the office as one weekly timesheet.'}</p>${wk}${send ? `<div class="acts" style="margin-top:8px">${send}</div><p class="note" style="margin:6px 0 0;font-size:12px">A week you don't send is sent for you on Monday morning.</p>` : ''}</div><button class="pri big" data-a="${c ? 'clockOut' : 'clockIn'}">${ic('clock')}${c ? 'Clock out' : 'Clock in'}</button></div>`;
}
// Dashboard card: who is on site now (links to the Clock in / out page).
function onSiteCard() {
  if (!feat('clock')) return '';
  const L = D.clocks.filter(c => !c.out && c.in && !clkStale(c));
  const done = D.clocks.filter(c => c.out && c.in.slice(0, 10) === today);
  return `<div class="card sec"><div class="ch"><h2>On site now</h2><span class="pill g">${L.length} clocked in</span>${navFor0().some(x => x[0] === 'clock') ? '<button class="sm" data-a="go" data-p="clock">Open</button>' : ''}</div><div class="list">${L.map(c => `<div><div class="li">${av(by('workers', c.workerId) || { id: c.workerId, first: '?', last: '' })}<div><div class="t">${e(wname(c.workerId))}</div><small>${e(pname(c.projectId))} · since ${hm(c.in)}</small></div></div>${nowPill(nowAt(c)) || wherePill(whereAt(c.inLoc, c.projectId))}</div>`).join('') || '<div class="note">Nobody clocked in yet today.</div>'}${done.length ? `<div class="note">${done.length} shift${done.length > 1 ? 's' : ''} finished today.</div>` : ''}</div></div>`;
}

// ---------- the Clock in / out page (office) ----------
const clkPids = () => D.projects.filter(p => okP(p.id)).map(p => p.id);
P.clock = () => {
  const tab = F.ctab === 'week' ? 'week' : 'now';
  const pids = clkPids();
  const inP = pid => (!F.project || pid === F.project) && pids.includes(pid);
  const tabs = `<div class="tabs" role="tablist">${[
    ['now', 'On site now', 'users'],
    ['week', 'Weekly report', 'clock']
  ]
    .map(
      ([k, l, i]) =>
        `<button role="tab" aria-selected="${tab === k}" class="${tab === k ? 'on' : ''}" data-a="clkTab" data-t="${k}">${ic(i)}${l}</button>`
    )
    .join('')}</div>`;
  const projSel = `<select data-f="project" id="f-proj">${opt(
    D.projects.filter(p => pids.includes(p.id)).map(p => [p.id, p.name]),
    F.project,
    'All projects'
  )}</select>`;
  if (tab === 'now') {
    const open = D.clocks.filter(c => !c.out && inP(c.projectId));
    const now = open.filter(c => !clkStale(c));
    const stale = open.filter(clkStale);
    const fin = D.clocks.filter(c => c.out && c.in.slice(0, 10) === today && inP(c.projectId));
    const W = now.map(c => ({ c, x: whereAt(c.inLoc, c.projectId), n: nowAt(c) }));
    const off = W.filter(y => y.x.st === 'off' || y.x.st === 'none' || y.n.st === 'away' || y.n.st === 'quiet').length;
    const gone = W.filter(y => y.n.st === 'away' || y.n.st === 'quiet');
    const P2 = D.projects.filter(p => inP(p.id) && (p.status !== 'finished' || now.some(c => c.projectId === p.id)));
    const cards = P2.filter(p => pinOf(p) || now.some(c => c.projectId === p.id))
      .map(p => {
        const here = W.filter(y => y.c.projectId === p.id);
        const pin = pinOf(p);
        const map = pin
          ? siteMap(pin, zFor(pin.lat, radOf(p)), {
              site: pin,
              r: radOf(p),
              h: 220,
              dots: here
                .map(y => ({ y, l: y.c.seen && y.c.seen.lat !== undefined ? y.c.seen : y.c.inLoc }))
                .filter(o => o.l && o.l.lat !== undefined)
                .map(({ y, l }) => ({
                  lat: +l.lat,
                  lng: +l.lng,
                  l: ini(by('workers', y.c.workerId)),
                  t: wname(y.c.workerId) + ' · ' + hm(y.c.in),
                  cls: y.n.st === 'away' ? 'off' : y.x.st
                }))
            })
          : `<div class="banner" style="margin:10px 0">No site pin yet, so clock-ins here are not checked against the site.${perm('projects.edit') ? ` <button class="sm" data-a="siteMap" data-id="${e(p.id)}">Set site on the map</button>` : ''}</div>`;
        return `<div class="card"><div class="ch"><div><h2>${e(p.name)}</h2><p class="note" style="margin:4px 0 0">${e(p.site || cname(p.clientId))}${pin ? ' · allowed area ' + radOf(p) + ' m' : ''}</p></div><span class="pill ${here.length ? 'g' : ''}">${here.length} on site</span></div>${map}<div class="list" style="margin-top:8px">${here.map(y => `<div><div class="li">${av(by('workers', y.c.workerId) || { id: y.c.workerId, first: '?', last: '' })}<div><div class="t">${e(wname(y.c.workerId))}</div><small>In at ${hm(y.c.in)}${y.c.forced ? ' · clocked in by the office' : ''}</small></div></div><div class="acts">${nowPill(y.n) || wherePill(y.x)}${perm('hours.edit') ? `<button class="sm" data-a="clkFix" data-id="${e(y.c.id)}">Clock out</button>` : ''}</div></div>`).join('') || '<div class="note">Nobody clocked in here right now.</div>'}</div>${pin && perm('projects.edit') ? `<div class="acts" style="margin-top:8px"><button class="sm" data-a="siteMap" data-id="${e(p.id)}">Move site pin</button></div>` : ''}</div>`;
      })
      .join('');
    return (
      head(
        'Clock in / out',
        `Live from workers' phones · ${pl(now.length, 'person', 'people')} on site now · ${fin.length} shift${fin.length === 1 ? '' : 's'} finished today`
      ) +
      tabs +
      `<div class="bar" style="margin:12px 0">${projSel}</div>` +
      `<div class="grid k4 sec">${kpi('Clocked in now', now.length, 'today', 0, 'clock')}${kpi('Inside the site area', W.filter(y => y.n.st === 'on' || (!y.n.st && y.x.st === 'on')).length, 'checked against the site pin', 0, 'check')}${kpi('Away from site or no location', off, 'now or at clock-in', off, 'users')}${kpi('Forgot to clock out', stale.length, 'shifts from earlier days', stale.length, 'clock')}</div>` +
      (gone.length
        ? `<div class="card sec"><div class="ch"><h2>Left site or not checked</h2><span class="pill r">${gone.length}</span></div><p class="note" style="margin:0 0 8px">The phone checks where they are only while the app is open. Not checked means the app has been closed or location is off for over an hour, so we can't tell if they are still on site. Clocking out works only on site.</p><div class="list">${gone.map(y => `<div><div class="li">${av(by('workers', y.c.workerId) || { id: y.c.workerId, first: '?', last: '' })}<div><div class="t">${e(wname(y.c.workerId))}</div><small>${e(pname(y.c.projectId))} · in at ${hm(y.c.in)}${y.n.st === 'quiet' ? ' · app closed or location off' : ''}</small></div></div><div class="acts">${nowPill(y.n)}${perm('hours.edit') ? `<button class="sm" data-a="clkFix" data-id="${e(y.c.id)}">${y.n.st === 'away' ? 'End shift when they left' : 'Clock out'}</button>` : ''}</div></div>`).join('')}</div></div>`
        : '') +
      (stale.length
        ? `<div class="card sec"><div class="ch"><h2>Forgot to clock out</h2><span class="pill r">${stale.length}</span></div><p class="note" style="margin:0 0 8px">These shifts were never closed. Set the time they left so the week can go on the timesheet.</p><div class="list">${stale.map(c => `<div><div class="li">${av(by('workers', c.workerId) || { id: c.workerId, first: '?', last: '' })}<div><div class="t">${e(wname(c.workerId))}</div><small>${e(pname(c.projectId))} · in ${fd(c.in.slice(0, 10))} at ${hm(c.in)}</small></div></div>${perm('hours.edit') ? `<button class="sm" data-a="clkFix" data-id="${e(c.id)}">Set clock-out time</button>` : ''}</div>`).join('')}</div></div>`
        : '') +
      (cards
        ? `<div class="grid c2 sec">${cards}</div>`
        : `<div class="card sec"><p class="note">No active projects for this filter.</p></div>`)
    );
  }
  // Weekly report
  const s = F.cwk && /^\d{4}-\d{2}-\d{2}$/.test(F.cwk) ? wkStart(F.cwk) : wkStart(today);
  const ws = [...new Set(D.clocks.filter(c => (c.in || '') >= s && c.in.slice(0, 10) <= addDays(s, 6)).map(c => c.workerId))];
  let R = ws
    .map(wid => ({ w: by('workers', wid) || { id: wid, first: '?', last: '' }, X: clkDays(wid, s) }))
    .filter(r => r.X.some(x => inP(x.pid)));
  if (F.q) R = R.filter(r => wn(r.w).toLowerCase().includes(F.q.toLowerCase()));
  R.sort((a, b) => wn(a.w).localeCompare(wn(b.w)));
  const ed = perm('hours.edit');
  const unsent = R.filter(r => clkUnsent(r.w.id, s).length);
  const cell = (x, w, dOnly = dayOnly(w)) =>
    x
      ? `<span class="clkd${x.open ? ' open' : ''}${x.off ? ' off' : ''}" title="${x.C.map(c => hm(c.in) + '–' + (hm(c.out) || '…')).join(', ')}"><b>${x.open && !x.hrs ? '…' : dOnly ? frl(clkRec(w, x).dayFrac) : num(x.hrs) + ' h'}</b><small data-noi18n>${x.start}–${x.end || '…'}</small>${x.C.length > 1 ? `<small>${x.C.length} shifts</small>` : ''}</span>`
      : '<span class="note">·</span>';
  const rows = R.map(r => {
    const st = clkWeekState(r.w.id, s);
    const un = clkUnsent(r.w.id, s).length;
    return `<tr><td>${wlink(r.w.id)}<small>${e([...new Set(r.X.map(x => pname(x.pid)))].join(', '))}</small></td>${DOW.map(
      (d, i) =>
        `<td>${cell(
          r.X.find(x => x.day === addDays(s, i)),
          r.w
        )}</td>`
    ).join('')}<td class="num"><b>${
      dayOnly(r.w)
        ? dtxt(
            +sum(
              r.X.filter(x => x.hrs),
              x => clkRec(r.w, x).dayFrac
            ).toFixed(2)
          )
        : num(sum(r.X, x => x.hrs)) + ' h'
    }</b><small>${pl(r.X.length, 'day', 'days')} on site</small></td><td><span class="pill ${CWS[st][0]}">${CWS[st][1]}</span>${r.X.some(x => x.off) ? '<small>Clocked in away from site</small>' : ''}${r.X.some(x => x.left) ? '<small>Left site during a shift</small>' : ''}</td><td><div class="acts">${ed && un ? `<button class="sm ok" data-a="clkSend" data-w="${e(r.w.id)}" data-s="${s}">Make timesheet</button>` : ''}<button class="sm" data-a="clkShifts" data-w="${e(r.w.id)}" data-s="${s}">Shifts</button></div></td></tr>`;
  });
  if (R.length)
    rows.push(
      `<tr class="tot"><td><b>Total</b><small>${pl(R.length, 'person', 'people')}</small></td>${DOW.map((d, i) => `<td class="num"><b>${R.filter(r => r.X.some(x => x.day === addDays(s, i))).length}</b><small>on site</small></td>`).join('')}<td class="num"><b>${[
        R.some(r => dayOnly(r.w))
          ? dtxt(
              +sum(
                R.filter(r => dayOnly(r.w)),
                r =>
                  sum(
                    r.X.filter(x => x.hrs),
                    x => clkRec(r.w, x).dayFrac
                  )
              ).toFixed(2)
            )
          : '',
        R.some(r => !dayOnly(r.w))
          ? num(
              sum(
                R.filter(r => !dayOnly(r.w)),
                r => sum(r.X, x => x.hrs)
              )
            ) + ' h'
          : ''
      ]
        .filter(Boolean)
        .join(' · ')}</b></td><td></td><td></td></tr>`
    );
  return (
    head(
      'Clock in / out',
      `Weekly report from clock in and out · ${wkLabel(s)}`,
      `<button data-a="clkCsv" data-s="${s}">${ic('file')}CSV</button><button data-a="clkPrint">${ic('file')}Print</button>${ed && unsent.length ? `<button class="ok" data-a="clkSendAll" data-s="${s}">${ic('check')}Make all timesheets (${unsent.length})</button>` : ''}`
    ) +
    tabs +
    `<div class="bar" style="margin:12px 0"><button class="sm" data-a="clkWk" data-d="-7" aria-label="Previous week">‹</button><b style="min-width:150px;text-align:center">${wkLabel(s)}</b><button class="sm" data-a="clkWk" data-d="7" aria-label="Next week"${addDays(s, 7) > today ? ' disabled' : ''}>›</button>${projSel}<input type="search" placeholder="Search worker" data-f="q" id="f-q" value="${e(F.q)}"></div>` +
    `<p class="note" style="margin:0 0 10px">Hours are the clocked time with a 30 minute break taken off days over 6 hours, rounded to a quarter hour. Each person's week becomes one timesheet: they send it from their phone, you make it here, or it is sent for them on Monday morning.</p>` +
    tbl(['Worker', ...DOW, '#Total', 'Timesheet', ''], rows, 'stack clkt', 'Nobody clocked in that week')
  );
};

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  clockIn: async () => {
    const w = by('workers', S.id);
    if (!w || openClock(w.id)) return;
    const sb = startBlock(w);
    if (sb.length) {
      modal(
        `<h2>You can't clock in on this site yet</h2><p class="note">${e(rL(sb))}: ${sb.length > 1 ? 'these need' : 'this needs'} to be recorded first. Ask your manager.</p><div class="foot" style="display:flex;justify-content:flex-end;margin-top:14px"><button class="pri" data-a="close">OK</button></div>`
      );
      return;
    }
    const p = by('projects', w.projectId);
    toast(pinOf(p) ? 'Checking you are on site…' : 'Clocking in…');
    const loc = await getPos();
    const x = whereAt(loc, w.projectId);
    if (x.st === 'none' || x.st === 'off') {
      modal(
        `<h2>${x.st === 'none' ? 'Turn on location to clock in' : "You're not on site yet"}</h2><p class="note">${x.st === 'none' ? `${e(p.name)} checks that you are on site when you clock in. Allow location for this app in your phone settings, then try again.` : `You are about ${x.m >= 1000 ? num(Math.round(x.m / 100) / 10) + ' km' : x.m + ' m'} from ${e(p.name)}. Clock in when you arrive on site.`}</p><div class="foot" style="display:flex;justify-content:flex-end;margin-top:14px"><button class="pri" data-a="close">OK</button></div>`
      );
      return;
    }
    await put('clocks', {
      id: uid('ck'),
      workerId: w.id,
      projectId: w.projectId,
      in: nowIso(),
      inLoc: loc,
      out: '',
      outLoc: null
    });
    toast(loc ? 'Clocked in' : 'Clocked in (location not available)');
  },
  // Clocking out closes the shift only. The day goes to the office with the rest of the week as one timesheet.
  clockOut: async () => {
    const c = openClock(S.id);
    if (!c) return;
    const p = by('projects', c.projectId);
    if (pinOf(p)) toast('Checking you are on site…');
    const loc = await getPos(0);
    const wx = whereAt(loc, c.projectId);
    if (wx.st === 'none' || wx.st === 'off') {
      // Clock out only on site (Alan, 19 Dec). The office is told; it can close the shift.
      if (window.GTG_SERVER)
        GTG_SERVER.api('/api/gtg/clock/ping', { method: 'POST', json: { ...(loc || {}), t: nowIso(), out: 1 } }).catch(() => {});
      modal(
        `<h2>${wx.st === 'none' ? 'Turn on location to clock out' : 'Clock out on site'}</h2><p class="note">${wx.st === 'none' ? `${e(p.name)} checks that you are on site when you clock out. Allow location for this app in your phone settings, then try again.` : `You are about ${kmTxt(wx.m)} from ${e(p.name)}. Clock out on site. If you have already left, ask the office to close your shift.`}</p><div class="foot" style="display:flex;justify-content:flex-end;margin-top:14px"><button class="pri" data-a="close">OK</button></div>`
      );
      return;
    }
    const out = nowIso();
    const ok = await put('clocks', { ...c, out, outLoc: loc });
    if (!ok) return;
    const x = clkDays(c.workerId, wkStart(c.in.slice(0, 10))).find(y => y.day === c.in.slice(0, 10));
    toast(
      `Clocked out. ${x && x.hrs ? (dayOnly(by('workers', c.workerId)) ? frl(clkRec(by('workers', c.workerId), x).dayFrac) : num(x.hrs) + ' h') + ' today. ' : ''}It goes on this week's timesheet.`
    );
  },
  clkTab: d => {
    F.ctab = d.t;
    render();
  },
  clkWk: d => {
    const s = F.cwk && /^\d{4}-\d{2}-\d{2}$/.test(F.cwk) ? wkStart(F.cwk) : wkStart(today);
    F.cwk = addDays(s, +d.d);
    render();
  },
  clkSend: async d => {
    await sendClockWeek(d.w, d.s);
  },
  clkSendAll: async d => {
    const ws = [
      ...new Set(D.clocks.filter(c => (c.in || '') >= d.s && c.in.slice(0, 10) <= addDays(d.s, 6)).map(c => c.workerId))
    ].filter(
      w => clkUnsent(w, d.s).length && clkDays(w, d.s).some(x => (!F.project || x.pid === F.project) && clkPids().includes(x.pid))
    );
    let n = 0;
    for (const w of ws) n += await sendClockWeek(w, d.s, 1);
    toast(`${pl(ws.length, 'timesheet', 'timesheets')} made (${pl(n, 'day', 'days')}). They wait for approval on Timesheets.`);
  },
  clkShifts: d => {
    const X = clkDays(d.w, d.s);
    const ed = perm('hours.edit');
    modal(
      `<h2>${e(wname(d.w))} · ${wkLabel(d.s)}</h2><div class="tbl" style="margin-top:12px"><table><thead><tr><th>Day</th><th>Project</th><th>In</th><th>Out</th><th class="num">Time</th><th></th></tr></thead><tbody>${X.flatMap(
        x =>
          x.C.map(c => {
            const a = whereAt(c.inLoc, c.projectId),
              b = c.out ? whereAt(c.outLoc, c.projectId) : { st: '' };
            return `<tr><td><b>${fd(x.day)}</b></td><td>${e(pname(c.projectId))}</td><td>${hm(c.in)}${wherePill(a)}</td><td>${c.out ? hm(c.out) + (c.out.slice(0, 10) !== x.day ? ' (' + fd(c.out.slice(0, 10)) + ')' : '') : '<span class="pill a">Still in</span>'}${wherePill(b)}${c.fixedBy ? `<small>Set by ${e(c.fixedBy)}</small>` : ''}${(c.aways || []).map(a => `<small style="color:var(--r)">Away ${hm(a.t) || '?'}–${a.to ? hm(a.tt) || '?' : '…'} · ${kmTxt(+a.m || 0)}</small>`).join('')}</td><td class="num">${c.out ? num(Math.round((shiftMins(c) / 60) * 4) / 4) + ' h' : ''}</td><td>${ed ? `<button class="sm" data-a="clkFix" data-id="${e(c.id)}">Edit</button>` : ''}</td></tr>`;
          })
      ).join(
        ''
      )}</tbody></table></div><div class="foot" style="display:flex;justify-content:flex-end;margin-top:14px"><button data-a="close">Close</button></div>`,
      1
    );
  },
  clkFix: d => {
    const c = by('clocks', d.id);
    if (!c) return;
    const day = c.in.slice(0, 10);
    form(
      'Shift · ' + wname(c.workerId) + ' · ' + fd(day),
      [
        { k: 'tin', l: 'Clock in (hh:mm)', req: 1 },
        { k: 'tout', l: 'Clock out (hh:mm)', req: 1 },
        {
          k: 'next',
          t: 'select',
          l: 'Clock out day',
          o: [
            ['', fd(day)],
            ['1', fd(addDays(day, 1)) + ' (night shift)']
          ]
        }
      ],
      (() => {
        const A = c.aways || [],
          cur = !c.out && A.length && !A[A.length - 1].to ? A[A.length - 1] : null;
        const lt = cur && cur.t ? cur.t : '';
        return {
          tin: hm(c.in),
          tout: hm(c.out) || hm(lt),
          next: (c.out && c.out.slice(0, 10) !== day) || (lt && lt.slice(0, 10) !== day) ? '1' : ''
        };
      })(),
      async o => {
        const ok = t => /^([01]?\d|2[0-3]):[0-5]\d$/.test(t);
        if (!ok(o.tin) || !ok(o.tout)) return toast('Times must be like 07:30', 'bad');
        const z = t => t.padStart(5, '0');
        const out = (o.next ? addDays(day, 1) : day) + 'T' + z(o.tout);
        const inn = day + 'T' + z(o.tin);
        if (out <= inn) return toast('Clock out must be after clock in', 'bad');
        await put('clocks', { ...c, in: inn, out, fixedBy: (window.GTG_ME && GTG_ME.name) || ROLE[S.role] });
        toast('Shift saved');
      }
    );
  },
  clkCsv: d => {
    const s = d.s;
    const ws = [...new Set(D.clocks.filter(c => (c.in || '') >= s && c.in.slice(0, 10) <= addDays(s, 6)).map(c => c.workerId))];
    const rows = [
      ['Worker', 'Project', 'Date', 'Day', 'Clock in', 'Clock out', 'Hours (after break)', 'Clock-in place', 'Timesheet']
    ];
    ws.sort((a, b) => wname(a).localeCompare(wname(b))).forEach(wid =>
      clkDays(wid, s)
        .filter(x => (!F.project || x.pid === F.project) && clkPids().includes(x.pid))
        .forEach(x => {
          const h = D.hours.find(y => y.workerId === wid && y.date === x.day);
          const wa = whereAt((x.C[0] || {}).inLoc, x.pid);
          rows.push([
            wname(wid),
            pname(x.pid),
            x.day,
            DOW[(new Date(dnum(x.day) * 864e5).getUTCDay() + 6) % 7],
            x.start,
            x.end,
            n2(x.hrs),
            { on: 'On site', off: wa.m + ' m from site', none: 'No location', '': '' }[wa.st],
            h ? { pending: 'Waiting', approved: 'Approved', rejected: 'Sent back' }[h.status] || h.status : 'Not sent'
          ]);
        })
    );
    saveText('Clock_week_' + s + '.csv', csv(rows));
  },
  clkPrint: () => window.print(),
  // Site pin on the map
  siteMap: d => {
    const p = by('projects', d.id);
    if (!p) return;
    const pin = pinOf(p);
    MP = {
      pid: p.id,
      lat: pin ? pin.lat : '',
      lng: pin ? pin.lng : '',
      r: radOf(p),
      z: pin ? zFor(pin.lat, radOf(p), 90) : 7,
      q: p.site || ''
    };
    siteMapForm();
  },
  mapPick: (d, el, ev) => {
    if (!MP) return;
    const b = el.getBoundingClientRect();
    const z = +d.z;
    const x = mX(+d.cx, z) - +d.w / 2 + (ev.clientX - b.left),
      y = mY(+d.cy, z) - +d.h / 2 + (ev.clientY - b.top);
    keepMap();
    MP.lat = +mLat(y, z).toFixed(6);
    MP.lng = +mLng(x, z).toFixed(6);
    MP.msg = '';
    if (MP.z < 14) MP.z = zFor(MP.lat, MP.r, 90);
    siteMapForm();
  },
  mapZoom: d => {
    if (!MP) return;
    keepMap();
    MP.z = Math.max(3, Math.min(19, MP.z + +d.d));
    siteMapForm();
  },
  mapHit: d => {
    const h = MP && (MP.hits || [])[+d.i];
    if (!h) return;
    keepMap();
    MP.lat = h.lat;
    MP.lng = h.lng;
    siteMapForm();
  },
  mapFind: async () => {
    if (!MP) return;
    keepMap();
    if (!MP.q.trim()) return toast('Type the site address first', 'bad');
    // Coordinates or a Google Maps link put the pin straight there.
    const ll = coordsIn(MP.q);
    if (ll) {
      Object.assign(MP, ll, { z: zFor(ll.lat, MP.r, 90), hits: [], msg: '' });
      return siteMapForm();
    }
    if (MP.busy) return;
    if (!window.GTG_SERVER) return toast('Finding an address works on the server version. Click the map instead.', 'bad');
    MP.busy = 1;
    toast('Searching the map…');
    try {
      const r = await GTG_SERVER.api('/api/gtg/geocode?q=' + encodeURIComponent(MP.q.trim()));
      if (!r || r.lat === undefined) {
        MP.msg =
          'That address is not on the map. Type the town only and click the building, or paste the coordinates or a Google Maps link.';
        return siteMapForm();
      }
      MP.lat = +r.lat;
      MP.lng = +r.lng;
      MP.hits = r.list || [];
      MP.msg = r.approx
        ? `The exact address is not on the map, so it shows ${e(r.used)}. Click the site building to put the pin on it, or paste the coordinates or a Google Maps link.`
        : MP.hits.length > 1
          ? 'Several places match. Pick the right one below, then click the map to put the pin exactly on the site.'
          : '';
      MP.z = r.approx ? 15 : zFor(MP.lat, MP.r, 90);
      siteMapForm();
    } catch (x) {
      MP.msg = 'The map search did not answer. Click the site on the map, or paste the coordinates or a Google Maps link.';
      siteMapForm();
    } finally {
      if (MP) MP.busy = 0;
    }
  },
  mapClear: async () => {
    const p = by('projects', MP.pid);
    close();
    const o = { ...p };
    delete o.lat;
    delete o.lng;
    delete o.radius;
    await put('projects', o);
    toast('Site pin removed. Clock-ins on this project are no longer checked.');
  },
  mapSave: async () => {
    if (!MP || MP.lat === '') return;
    keepMap();
    const p = by('projects', MP.pid);
    close();
    const ok = await put('projects', { ...p, lat: MP.lat, lng: MP.lng, radius: MP.r, site: MP.q.trim() || p.site || '' });
    if (ok) toast('Site saved. Workers on ' + p.name + ' can clock in only inside the area.');
  }
});
// Coordinates typed or pasted ("54.68, 25.27") or taken from a Google Maps link (@lat,lng, !3dlat!4dlng, q=lat,lng).
function coordsIn(t) {
  const m =
    /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/.exec(t) ||
    /@(-?\d+\.\d+),(-?\d+\.\d+)/.exec(t) ||
    /[?&](?:q|ll|query)=(-?\d+\.\d+)(?:,|%2C)\s*(-?\d+\.\d+)/i.exec(t) ||
    /^\s*(-?\d{1,2}\.\d+)\s*[,;\s]\s*(-?\d{1,3}\.\d+)\s*$/.exec(t);
  if (!m) return null;
  const lat = +m[1],
    lng = +m[2];
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat: +lat.toFixed(6), lng: +lng.toFixed(6) } : null;
}
document.addEventListener('keydown', ev => {
  if (ev.key === 'Enter' && ev.target && ev.target.id === 'mp-q') {
    ev.preventDefault();
    A.mapFind();
  }
});
// Keep what was typed in the site map dialog when it is drawn again.
function keepMap() {
  const q = document.getElementById('mp-q'),
    r = document.getElementById('mp-r');
  if (q) MP.q = q.value;
  if (r) MP.r = +r.value || 300;
}
