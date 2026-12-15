/*
 * site/clock.js
 * Clock in and out, and who is on site now.
 */
// ---------- clock in / out ----------
const feat = k => !!(by('settings', 'features') || {})[k];
const openClock = wid => D.clocks.find(c => c.workerId === wid && !c.out);
const hm = t => (t ? t.slice(11, 16) : '');
const getPos = () =>
  new Promise(res => {
    if (!navigator.geolocation) return res(null);
    let done = false;
    const fin = v => {
      if (!done) {
        done = true;
        res(v);
      }
    };
    setTimeout(() => fin(null), 6000);
    try {
      navigator.geolocation.getCurrentPosition(
        p => fin({ lat: +p.coords.latitude.toFixed(5), lng: +p.coords.longitude.toFixed(5), acc: Math.round(p.coords.accuracy) }),
        () => fin(null),
        { timeout: 5500, maximumAge: 60000 }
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
function clockCard(w) {
  if (!feat('clock')) return '';
  const c = openClock(w.id);
  const last = D.clocks.filter(x => x.workerId === w.id && x.out).sort((a, b) => (a.in < b.in ? 1 : -1))[0];
  return `<div class="card clockc ${c ? 'on' : ''}"><div><h2>${c ? 'You are clocked in' : 'Clock in when you arrive on site'}</h2><p class="note" style="margin:4px 0 0">${c ? `Since ${hm(c.in)} at ${e(pname(c.projectId))}${c.inLoc ? ' · location saved' : ''}` : last ? `Last shift ${fd(last.in.slice(0, 10))}, ${hm(last.in)}–${hm(last.out)}` : 'Your timesheet fills in by itself when you clock out.'}</p></div><button class="pri big" data-a="${c ? 'clockOut' : 'clockIn'}">${ic('clock')}${c ? 'Clock out' : 'Clock in'}</button></div>`;
}
function onSiteCard() {
  if (!feat('clock')) return '';
  const L = D.clocks.filter(c => !c.out && c.in.slice(0, 10) === today);
  const done = D.clocks.filter(c => c.out && c.in.slice(0, 10) === today);
  return `<div class="card sec"><div class="ch"><h2>On site now</h2><span class="pill g">${L.length} clocked in</span></div><div class="list">${L.map(c => `<div><div class="li">${av(by('workers', c.workerId) || { id: c.workerId, first: '?', last: '' })}<div><div class="t">${e(wname(c.workerId))}</div><small>${e(pname(c.projectId))} · since ${hm(c.in)}${c.inLoc ? ` · <a href="https://www.openstreetmap.org/?mlat=${+c.inLoc.lat || 0}&mlon=${+c.inLoc.lng || 0}#map=17/${+c.inLoc.lat || 0}/${+c.inLoc.lng || 0}" target="_blank" rel="noopener">map</a>` : ' · no location'}</small></div></div></div>`).join('') || '<div class="note">Nobody clocked in yet today.</div>'}${done.length ? `<div class="note">${done.length} shift${done.length > 1 ? 's' : ''} finished today.</div>` : ''}</div></div>`;
}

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
    toast('Clocking in…');
    const loc = await getPos();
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
  clockOut: async () => {
    const c = openClock(S.id);
    if (!c) return;
    const loc = await getPos();
    const out = nowIso();
    await put('clocks', { ...c, out, outLoc: loc });
    const w = by('workers', c.workerId);
    const day = c.in.slice(0, 10);
    const mins = Math.max(0, (new Date(out) - new Date(c.in)) / 60000);
    const brk = mins > 360 ? 30 : 0;
    const hrs = Math.round(((mins - brk) / 60) * 4) / 4;
    const ex = D.hours.find(h => h.workerId === w.id && h.date === day);
    if (ex && ex.status === 'approved') {
      toast('Clocked out. That day is already approved.');
      return;
    }
    const rec = isSub(w)
      ? { start: hm(c.in), end: hm(out), dayFrac: 0, hours: hrs, ot: 0 }
      : (() => {
          const fr = Math.min(1, Math.max(0.25, Math.round((hrs / DAYH) * 4) / 4));
          return { start: '', end: '', dayFrac: fr, hours: fr * DAYH, ot: 0 };
        })();
    await put('hours', {
      ...(ex || {}),
      id: ex ? ex.id : 'h-' + day.replace(/-/g, '') + '-' + w.id,
      workerId: w.id,
      projectId: c.projectId,
      date: day,
      ...rec,
      status: 'pending',
      note: 'From clock in/out'
    });
    toast(`Clocked out. ${isSub(w) ? num(hrs) + ' h' : frl(rec.dayFrac)} added to your timesheet.`);
  }
});
