/*
 * progress/circuits-and-progress.js
 * Subcontracting progress: circuits, panels, stages, how far a project is, and the pieces the progress views
 * share.
 */
// ---------- subcontracting: project documents + live progress ----------
const DCAT = [
  'Drawings',
  'RAMS / method statements',
  'Quality (ITP, test reports)',
  'Certificates',
  'Contract and variations',
  'Handover',
  'Other'
];
const DST = { draft: ['Draft', 'n'], issued: ['Issued', 'b'], approved: ['Approved', 'g'], superseded: ['Superseded', 'n'] };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const STG = ['Containment', 'Cabling', 'Termination', 'Testing'];
const stgOf = p => (p && Array.isArray(p.stages) && p.stages.length ? p.stages : STG);
const planPct = t => {
  if (!t.start || !t.end) return 0;
  if (today < t.start) return 0;
  if (today >= t.end) return 100;
  return clamp(((days(t.start, today) + 1) / (days(t.start, t.end) + 1)) * 100, 0, 100);
};
const isDone = (t, s) => !!(t.done && t.done[s]);
const stW = p => {
  const S_ = stgOf(p);
  const w = (p && p.stageW) || {};
  const raw = S_.map(s => (+w[s] > 0 ? +w[s] : 0));
  const t = sum(raw, x => x);
  return Object.fromEntries(S_.map((s, i) => [s, t ? (raw[i] / t) * 100 : 100 / S_.length]));
};
const cPct = (t, S_) => {
  if (!(t.done || !t.pct)) return +t.pct || 0;
  const W = stW(by('projects', t.projectId));
  return Math.min(
    100,
    sum(S_, s => (isDone(t, s) ? (W[s] ?? 100 / S_.length) : 0))
  );
};
const cNext = (t, S_) => S_.find(s => !isDone(t, s)) || '';
const cName = t => (t.from ? e(t.from) + (t.to ? ' <span class="to">→</span> ' + e(t.to) : '') : e(t.name || ''));
const cTxt = t => (t.from ? t.from + (t.to ? ' → ' + t.to : '') : t.name || '');
const cKey = x =>
  String(x || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();
const isPanel = t => {
  const v = t.panel;
  if (v === true || v === '1') return true;
  if (v === false || v === '0') return false;
  return /(?:^|-)[A-Z]*DP\d+$/i.test(String(t.from || t.name || '').trim());
};
const myJobs = pid => D.jobs.filter(j => j.projectId === pid && (j.crew || []).includes(S.id));
const jobsOf = pid => D.jobs.filter(j => j.projectId === pid);
const jobPrg = j => {
  const T = (j.taskIds || []).map(id => by('tasks', id)).filter(Boolean);
  return { j, T, d: T.filter(t => isDone(t, j.stage)).length, n: T.length };
};
const cGrp = t => {
  const a = String(t.from || t.name || '')
    .trim()
    .split('-');
  return a.length >= 3 ? a.slice(0, -1).join('-') : '';
};
const cGrpL = (k, ph) => (k.startsWith(ph + '-') ? k.slice(ph.length + 1) : k);
const cWho = t => {
  const nx = cNext(t, stgOf(by('projects', t.projectId)));
  return nx
    ? [
        ...new Set(
          D.jobs
            .filter(j => j.projectId === t.projectId && j.stage === nx && (j.taskIds || []).includes(t.id))
            .flatMap(j => j.crew || [])
        )
      ]
    : [];
};
const pWorkers = pid => D.workers.filter(w => w.projectId === pid && w.status !== 'inactive');
const cTag = t =>
  (isPanel(t) ? '<span class="pnl">Panel</span>' : '') +
  (S.role !== 'client' && cWho(t).length
    ? `<span class="cwho" title="${e(cWho(t).map(wname).join(', '))}">${ic('users')}${cWho(t)
        .map(id => e((by('workers', id) || {}).first || '?'))
        .join(', ')}</span>`
    : '');
const cOrd = (a, b) =>
  (a.start || '') < (b.start || '') ? -1 : (a.start || '') > (b.start || '') ? 1 : (+a.seq || 0) - (+b.seq || 0);
function progOf(pid) {
  const p = by('projects', pid);
  const S_ = stgOf(p);
  const T = D.tasks.filter(t => t.projectId === pid).sort(cOrd);
  const n = T.length || 1;
  const act = sum(T, t => cPct(t, S_)) / n,
    plan = sum(T, t => planPct(t)) / n;
  const st = S_.map(s => [s, T.filter(t => isDone(t, s)).length]);
  const feed = T.flatMap(t => (t.log || []).map(l => ({ ...l, t }))).sort((a, b) =>
    (a.at || a.d || '') < (b.at || b.d || '') ? 1 : -1
  );
  const ph = [];
  T.forEach(t => {
    const k = t.phase || 'General';
    let x = ph.find(y => y[0] === k);
    if (!x) ph.push((x = [k, []]));
    x[1].push(t);
  });
  ph.forEach(x => x[1].sort((a, b) => isPanel(b) - isPanel(a)));
  T.splice(0, T.length, ...ph.flatMap(x => x[1]));
  return {
    p,
    S_,
    T,
    act,
    plan,
    var: act - plan,
    done: T.filter(t => cPct(t, S_) >= 100).length,
    last: feed[0] ? feed[0].d : '',
    st,
    feed,
    ph
  };
}
const varPill = v =>
  v >= 2
    ? '<span class="pill g">Ahead of plan</span>'
    : v > -5
      ? '<span class="pill b">On track</span>'
      : v > -15
        ? '<span class="pill a">Slightly behind</span>'
        : '<span class="pill r">Behind plan</span>';
const progProjects = () => D.projects.filter(p => ptype(p) === 'subcontracting' && (S.role !== 'client' || okP(p.id)));
const myProj = () => {
  const w = by('workers', S.id);
  const p = w && by('projects', w.projectId);
  return p && (ptype(p) === 'subcontracting' || D.tasks.some(t => t.projectId === p.id) || D.jobs.some(j => j.projectId === p.id))
    ? p
    : null;
};
const when = (t, S_) =>
  cPct(t, S_) >= 100
    ? '<span class="pill g">Done</span>'
    : today > t.end
      ? '<span class="pill r">Overdue</span>'
      : today >= t.start
        ? '<span class="pill b">Now</span>'
        : `<span class="pill n">From ${fd(t.start).slice(0, 6)}</span>`;
function chips(t, S_, canTick) {
  const nx = cNext(t, S_);
  return `<div class="chips">${S_.map((s, i) => (isDone(t, s) ? `<button class="chip done" data-a="stgView" data-id="${e(t.id)}" data-s="${e(s)}" title="Done ${fd(t.done[s].d)} by ${e(t.done[s].by || '')}">${ic('check')}${e(s)}</button>` : s === nx && canTick ? `<button class="chip next" data-a="stgTick" data-id="${e(t.id)}" data-s="${e(s)}">${e(s)}</button>` : `<span class="chip${s === nx ? ' nx' : ''}">${e(s)}</span>`)).join('')}</div>`;
}
const stgStrip = g =>
  `<div class="stg">${g.st
    .map(([s, n]) => {
      const pc = g.T.length ? (n / g.T.length) * 100 : 0;
      return `<div class="card"><small class="note">${e(s)} · ${Math.round(100 / g.S_.length)}% of each</small><b>${Math.round(pc)}%</b><div class="wbar"><i style="width:${pc}%"></i></div><small class="note">${n} of ${pl(g.T.length, 'circuit', 'circuits')}</small></div>`;
    })
    .join('')}</div>`;
const feedCard = (g, n = 6) =>
  g.feed.length
    ? `<div class="card"><div class="ch"><h2>Latest updates</h2></div><div class="list feed">${g.feed
        .slice(0, n)
        .map(
          l =>
            `<div><span class="ib ${l.undo ? '' : 'ok'}">${ic(l.undo ? 'x' : 'check')}</span><div><div class="t">${e(l.s || '')} ${l.undo ? 'reopened' : 'done'} · ${cName(l.t)}</div><small>${fd(l.d)} · ${e(l.by || '')}${l.note ? ' · ' + e(l.note) : ''}</small></div></div>`
        )
        .join('')}</div></div>`
    : '';
function progBody(g, m, tick) {
  if (!g.T.length)
    return `<div class="card"><p class="note">No circuits yet.${m ? ' Use Add circuits to paste the names, such as “COLO1-CE1-MSD01”, one per line. Each circuit gets the stages ' + e(g.S_.join(', ')) + '.' : ''}</p></div>`;
  const q = (F.cq || '').toLowerCase(),
    pf = F.cph || '';
  const phs = g.ph.filter(x => !pf || x[0] === pf);
  const bar = `<div class="filters"><input type="search" data-f="cq" id="f-cq" placeholder="Search circuits" value="${e(F.cq || '')}" aria-label="Search circuits">${
    g.ph.length > 1
      ? `<select data-f="cph" id="f-cph" aria-label="Phase"><option value="">All phases</option>${opt(
          g.ph.map(x => [x[0], x[0]]),
          pf
        )}</select>`
      : ''
  }</div>`;
  return (
    stgStrip(g) +
    bar +
    phs
      .map(([ph, L]) => {
        const R = L.filter(t => !q || cTxt(t).toLowerCase().includes(q));
        if (!R.length) return '';
        const pc = sum(L, t => cPct(t, g.S_)) / L.length;
        const big = g.T.length > 60 && !q && phs.length > 1,
          hh = `<h2>${e(ph)}</h2><span class="note">${Math.round(pc)}% · ${pl(L.length, 'circuit', 'circuits')} · ${fd(L[0].start).slice(0, 6)} – ${fd(
            L.map(t => t.end)
              .sort()
              .pop()
          )}</span>`;
        return `${big ? `<details class="sec phd"><summary class="phh">${hh}</summary>` : `<div class="sec"><div class="phh">${hh}</div>`}<div class="card cirs">${R.map(t => `<div class="cir"><div class="cn"><span class="seq">${e(String(t.seq || ''))}</span><div><b>${cName(t)}</b>${cTag(t)}<small class="note">${fd(t.start).slice(0, 6)} – ${fd(t.end).slice(0, 6)}</small></div></div>${chips(t, g.S_, tick)}<div class="acts">${when(t, g.S_)}<b class="num">${Math.round(cPct(t, g.S_))}%</b>${m ? `<button class="sm" data-a="cirEdit" data-id="${e(t.id)}" aria-label="Edit circuit">Edit</button>` : ''}</div></div>`).join('')}</div>${big ? '</details>' : '</div>'}`;
      })
      .join('')
  );
}
