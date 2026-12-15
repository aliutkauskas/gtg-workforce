/*
 * people/leave.js
 * Rotations and holidays: requests, approval, the timeline and the flights that go with them.
 */
// ---------- rotations and holidays ----------
const LVT = {
  rotation: 'Rotation trip',
  holiday: 'Holiday',
  sick: 'Sick leave',
  unpaid: 'Unpaid leave',
  other: 'Other time off'
};
const TRV = { both: 'Flights there and back', out: 'Flight out only', back: 'Flight back only', none: 'No flights needed' };
const LVS = {
  requested: ['Waiting for approval', 'a'],
  rejected: ['Declined', 'r'],
  cancelled: ['Cancelled', 'n'],
  tobook: ['Approved, tickets to book', 'b'],
  ready: ['Tickets booked', 'g'],
  away: ['Away now', 'b'],
  back: ['Back on site', 'n']
};
const lvFl = l => D.flights.filter(f => f.leaveId === l.id).sort((a, b) => (a.date < b.date ? -1 : 1));
const lvNeed = l => ({ both: 2, out: 1, back: 1, none: 0 })[l.travel || 'both'] ?? 2;
function lvSt(l) {
  if (l.status !== 'approved') return l.status;
  if (today > l.to) return 'back';
  if (today >= l.from) return 'away';
  return lvFl(l).length < lvNeed(l) ? 'tobook' : 'ready';
}
const lvPill = l => {
  const [t, c] = LVS[lvSt(l)] || [l.status, 'n'];
  return `<span class="pill ${c}">${e(t)}</span>`;
};
const lvDays = l => (l.from && l.to ? days(l.from, l.to) + 1 : 0);
const lvTodo = () => D.leave.filter(l => l.status === 'requested' || lvSt(l) === 'tobook');
const lvWhen = l => `${fd(l.from)} → ${fd(l.to)}<small>${lvDays(l)} days</small>`;
const lvRoute = l =>
  (l.travel || 'both') === 'none'
    ? '<span class="note">No flights</span>'
    : `${e(l.fromCity || '')}${l.toCity ? ' ↔ ' + e(l.toCity) : ''}<small>${e(TRV[l.travel || 'both'])}</small>`;
function lvFlights(l, big) {
  const fl = lvFl(l);
  return fl
    .map(
      f =>
        `<div class="lvf"><span>${ic('plane')}${fd(f.date)} · ${e(f.from)} → ${e(f.to)}${f.ref ? ` · <b>${e(f.ref)}</b>` : ''}</span>${tkt(f, big) || (S.role === 'worker' ? '<small class="note">e-ticket coming</small>' : perm('flights.edit') ? `<button class="sm" data-a="ticketUp" data-id="${e(f.id)}">${ic('up')}Upload e-ticket</button>` : '')}</div>`
    )
    .join('');
}
function lvTimeline() {
  const st = wkStart(today),
    n = 56,
    end = addDays(st, n - 1);
  const L = D.leave
    .filter(l => ['approved', 'requested'].includes(l.status) && l.to >= st && l.from <= end)
    .sort((a, b) => (a.from < b.from ? -1 : 1));
  if (!L.length) return '<p class="note">Nobody is away in the next eight weeks.</p>';
  const pos = d => (Math.max(0, Math.min(n, days(st, d))) / n) * 100;
  const tdp = pos(today) + 100 / n / 2;
  return `<div class="tl"><div class="tlh"><span></span><div>${Array.from({ length: 8 }, (_, i) => `<span>${fd(addDays(st, i * 7)).slice(0, 6)}</span>`).join('')}</div></div>${L.map(
    l => {
      const a = pos(l.from),
        b = pos(addDays(l.to, 1));
      return `<div class="tlr"><span class="tln">${e(wname(l.workerId))}</span><div class="tlt"><i class="tlnow" style="left:${tdp}%"></i><button class="tlb ${l.status === 'requested' ? 'req' : l.type === 'rotation' ? 'rot' : 'hol'}" style="left:${a}%;width:${Math.max(b - a, 1.5)}%" data-a="lvView" data-id="${e(l.id)}" title="${e(LVT[l.type] || '')} ${fd(l.from)} – ${fd(l.to)}">${e(LVT[l.type] || '')}</button></div></div>`;
    }
  ).join(
    ''
  )}<div class="tlk"><span><i class="tlb rot"></i>Rotation</span><span><i class="tlb hol"></i>Holiday or other</span><span><i class="tlb req"></i>Waiting for approval</span></div></div>`;
}
P.leave = () => {
  if (S.role === 'worker') {
    const L = D.leave.filter(l => l.workerId === S.id).sort((a, b) => (a.from < b.from ? 1 : -1));
    const can = perm('leave.request');
    return (
      head(
        'My rotations and holidays',
        'Ask for time off here. When it is approved, the office books your flights and your e-tickets appear here.',
        can ? `<button class="pri" data-a="lvNew">${ic('plus')}Request time off</button>` : ''
      ) +
      (L.length
        ? `<div class="grid c2">${L.map(l => lvCard(l)).join('')}</div>`
        : `<div class="card empty-c"><span class="ib">${ic('cal')}</span><h3>No trips or holidays yet</h3><p class="note">Request your next rotation or holiday and you'll see its status and tickets here.</p>${can ? `<button class="pri" data-a="lvNew">${ic('plus')}Request time off</button>` : ''}</div>`)
    );
  }
  const m = perm('leave.manage');
  const tab = F.ltab || 'todo';
  const all = [...D.leave].sort((a, b) => (a.from < b.from ? -1 : 1));
  const T = { todo: lvTodo(), next: all.filter(l => l.status === 'approved' && l.to >= today), all: [...all].reverse() };
  const L = T[tab] || T.todo;
  const away = D.leave.filter(l => lvSt(l) === 'away').length;
  const rows = L.map(l => {
    const s = lvSt(l);
    const fl = lvFl(l);
    return `<tr><td>${wlink(l.workerId)}<small>${e(pname(by('workers', l.workerId)?.projectId))}</small></td><td><b>${e(LVT[l.type] || l.type)}</b><small>${fd(l.from)} → ${fd(l.to)} · ${lvDays(l)} days</small></td><td>${lvRoute(l)}${fl.length ? `<small>${fl.length} flight${fl.length > 1 ? 's' : ''} booked</small>` : ''}</td><td>${lvPill(l)}${l.note ? `<small>“${e(l.note)}”</small>` : ''}</td><td><div class="acts">${m && s === 'requested' ? `<button class="sm ok" data-a="lvOk" data-id="${e(l.id)}">Approve</button><button class="sm" data-a="lvNo" data-id="${e(l.id)}">Decline</button>` : ''}${m && s === 'tobook' ? `<button class="sm pri" data-a="lvBook" data-id="${e(l.id)}">${ic('plane')}Book flight</button>` : ''}<button class="sm" data-a="lvView" data-id="${e(l.id)}">Open</button></div></td></tr>`;
  });
  return (
    head(
      'Rotations & holidays',
      `${D.leave.filter(l => l.status === 'requested').length} waiting for approval · ${D.leave.filter(l => lvSt(l) === 'tobook').length} to book · ${away} away now`,
      m ? `<button class="pri" data-a="lvNew">${ic('plus')}Add time off</button>` : ''
    ) +
    `<div class="card sec"><div class="ch"><h2>Who is away, next eight weeks</h2></div>${lvTimeline()}</div>` +
    `<div class="tabs" role="tablist">${[
      ['todo', 'To do'],
      ['next', 'Coming up'],
      ['all', 'All']
    ]
      .map(
        ([k, l]) =>
          `<button role="tab" aria-selected="${tab === k}" class="${tab === k ? 'on' : ''}" data-a="lvTab" data-t="${k}">${l} <span class="cnt">${T[k].length || ''}</span></button>`
      )
      .join('')}</div>` +
    tbl(
      ['Worker', 'Time off', 'Travel', 'Status', ''],
      rows,
      'stack',
      tab === 'todo' ? 'Nothing to do. New requests from workers appear here.' : 'Nothing here yet'
    )
  );
};
function lvCard(l) {
  const s = lvSt(l);
  const steps = ['requested', 'approved', 'booked', 'away', 'back'];
  const at = { requested: 0, tobook: 1, ready: 2, away: 3, back: 4 }[s] ?? -1;
  const need = lvNeed(l);
  return `<div class="card lvc"><div class="ch"><div><h3>${e(LVT[l.type] || l.type)}</h3><small class="note">${fd(l.from)} → ${fd(l.to)} · ${lvDays(l)} days</small></div>${lvPill(l)}</div>
 ${at >= 0 ? `<ol class="lvs">${['Requested', 'Approved', need ? 'Tickets booked' : 'Ready', 'Away', 'Back'].map((t, i) => `<li class="${i <= at ? 'on' : ''}">${t}</li>`).join('')}</ol>` : ''}
 ${l.reason && s === 'rejected' ? `<p class="note">Reason: ${e(l.reason)}</p>` : ''}
 <dl class="dl" style="margin:10px 0 0"><dt>Travel</dt><dd>${(l.travel || 'both') === 'none' ? 'No flights' : e((l.fromCity || '') + (l.toCity ? ' ↔ ' + l.toCity : ''))}</dd>${l.note ? `<dt>Your note</dt><dd>${e(l.note)}</dd>` : ''}</dl>
 ${lvFl(l).length ? `<div class="lvfs">${lvFlights(l, 1)}</div>` : s === 'tobook' ? '<p class="note" style="margin-top:10px">Approved. The office is booking your flights.</p>' : ''}
 ${s === 'requested' && S.role === 'worker' ? `<div class="acts" style="justify-content:flex-start;margin-top:12px"><button class="sm" data-a="lvEdit" data-id="${e(l.id)}">Change</button><button class="sm" data-a="lvCancel" data-id="${e(l.id)}">Cancel request</button></div>` : ''}</div>`;
}
function lvForm(cur) {
  const staff = S.role !== 'worker';
  const w = staff ? null : by('workers', S.id);
  const f = [
    ...(staff ? [{ k: 'workerId', t: 'select', l: 'Worker', o: wOpts(), req: 1, full: 1 }] : []),
    { k: 'type', t: 'select', l: 'What is it', o: Object.entries(LVT), req: 1 },
    { k: 'travel', t: 'select', l: 'Flights', o: Object.entries(TRV), req: 1 },
    { k: 'from', t: 'date', l: 'Leave site on', req: 1 },
    { k: 'to', t: 'date', l: 'Back on site on', req: 1 },
    { k: 'fromCity', l: 'Fly from', d: 'Vilnius' },
    { k: 'toCity', l: 'Fly to (home airport or city)' },
    { k: 'note', t: 'textarea', l: staff ? 'Note' : 'Anything we should know (preferred times, airport, family event)', full: 1 },
    ...(staff && cur
      ? [
          {
            k: 'status',
            t: 'select',
            l: 'Status',
            o: [
              ['requested', 'Waiting for approval'],
              ['approved', 'Approved'],
              ['rejected', 'Declined'],
              ['cancelled', 'Cancelled']
            ]
          }
        ]
      : [])
  ];
  form(
    cur ? 'Change time off' : staff ? 'Add time off for a worker' : 'Request time off',
    f,
    cur || { type: 'rotation', travel: 'both', fromCity: 'Vilnius' },
    o => {
      if (o.to < o.from) {
        toast('The return date is before the leaving date', 'bad');
        return false;
      }
      const wid = o.workerId || cur?.workerId || S.id;
      const ww = by('workers', wid);
      const rec = { ...(cur || {}), ...o, workerId: wid, projectId: ww?.projectId || '', id: cur ? cur.id : uid('lv') };
      if (!cur) {
        rec.created = today;
        if (staff) {
          rec.status = 'approved';
          rec.decidedBy = whoName();
          rec.decidedAt = today;
        } else rec.status = 'requested';
      }
      put('leave', rec);
      toast(cur ? 'Saved' : staff ? 'Added. Book the flights next.' : 'Request sent. You will see here when it is approved.');
    },
    cur && (staff || cur.status === 'requested') ? delBtn('leave', cur.id) : ''
  );
}
function lvView(l) {
  if (!l) return;
  const m = perm('leave.manage');
  const s = lvSt(l);
  const fl = lvFl(l);
  modal(`<div class="ie-top"><div><h2>${e(LVT[l.type] || l.type)} · ${e(wname(l.workerId))}</h2><p class="note">${fd(l.from)} → ${fd(l.to)} · ${lvDays(l)} days</p></div>${lvPill(l)}</div>
 <dl class="dl" style="margin:16px 0"><dt>Project</dt><dd>${e(pname(l.projectId || by('workers', l.workerId)?.projectId))}</dd><dt>Travel</dt><dd>${lvRoute(l)}</dd>${l.note ? `<dt>Worker's note</dt><dd>${e(l.note)}</dd>` : ''}<dt>Requested</dt><dd>${fd(l.created)}</dd>${l.decidedBy ? `<dt>${l.status === 'rejected' ? 'Declined' : 'Approved'} by</dt><dd>${e(l.decidedBy)} · ${fd(l.decidedAt)}${l.reason ? ` · ${e(l.reason)}` : ''}</dd>` : ''}</dl>
 ${fl.length ? `<h3 style="margin:0 0 8px">Flights</h3><div class="lvfs">${lvFlights(l)}</div>` : ''}
 <div class="foot" style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-top:18px">${m ? `<button data-a="lvEdit" data-id="${e(l.id)}">${ic('edit')}Edit</button>` : ''}${m && s === 'requested' ? `<button data-a="lvNo" data-id="${e(l.id)}">Decline</button><button class="ok" data-a="lvOk" data-id="${e(l.id)}">Approve</button>` : ''}${m && perm('flights.edit') && (l.travel || 'both') !== 'none' && l.status === 'approved' ? `<button class="${s === 'tobook' ? 'pri' : ''}" data-a="lvBook" data-id="${e(l.id)}">${ic('plane')}Book flight</button>` : ''}<button data-a="close">Close</button></div>`);
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  lvNew: () => lvForm(null),
  lvEdit: d => lvForm(by('leave', d.id)),
  lvView: d => lvView(by('leave', d.id)),
  lvTab: d => {
    F.ltab = d.t;
    render();
  },
  lvOk: d => {
    const l = by('leave', d.id);
    close();
    put('leave', { ...l, status: 'approved', decidedBy: whoName(), decidedAt: today, reason: '' });
    toast('Approved' + (lvNeed(l) ? '. Book the flights next.' : ''));
  },
  lvNo: d => {
    const l = by('leave', d.id);
    form(
      'Decline ' + (LVT[l.type] || 'time off').toLowerCase() + ' for ' + wname(l.workerId),
      [{ k: 'reason', l: 'Reason (the worker sees it)', full: 1, req: 1 }],
      {},
      o => {
        put('leave', { ...l, status: 'rejected', reason: o.reason, decidedBy: whoName(), decidedAt: today });
        toast('Declined');
      }
    );
  },
  lvCancel: d => {
    const l = by('leave', d.id);
    put('leave', { ...l, status: 'cancelled' });
    toast('Request cancelled');
  },
  lvBook: d => {
    const l = by('leave', d.id);
    const fl = lvFl(l);
    const t = l.travel || 'both';
    const outDone = fl.some(f => f.date <= addDays(l.from, 2));
    const out = t === 'out' || (t === 'both' && !outDone);
    const v = out
      ? { date: l.from, from: l.fromCity || '', to: l.toCity || '' }
      : { date: l.to, from: l.toCity || '', to: l.fromCity || '' };
    form(
      'Book flight ' + (out ? 'out' : 'back') + ' · ' + wname(l.workerId),
      FORMS.flight(),
      { workerId: l.workerId, billTo: 'company', ...v },
      o => saveFlight(null, { ...o, leaveId: l.id })
    );
  }
});
