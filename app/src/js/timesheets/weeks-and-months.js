/*
 * timesheets/weeks-and-months.js
 * How timesheets are grouped: weeks for subcontractors, months for employees, their status and the small
 * calendar strips.
 */
const wkStart = d => {
  const dow = new Date(dnum(d) * 864e5).getUTCDay();
  return addDays(d, -((dow + 6) % 7));
};
const DAYH = 8;
const isSub = w => (w && w.kind) === 'subcontractor';
// Employees are shown in days everywhere, never hours (Alan, 14 Dec). Subcontractors keep hours.
const dayOnly = w => !!w && !isSub(w);
const empH = h => dayOnly(by('workers', h.workerId));
const mixT = es => {
  const E = es.filter(empH),
    U = es.filter(h => !empH(h));
  return [E.length || !U.length ? dtxt(dsum(E)) : '', U.length ? num(sum(U, h => h.hours)) + ' h' : '']
    .filter(Boolean)
    .join(' · ');
};
const kpiT = es => {
  const E = es.filter(empH),
    U = es.filter(h => !empH(h));
  const uh = U.length ? num(sum(U, h => h.hours)) + ' h' : '';
  return E.length || !U.length
    ? [dtxt(dsum(E)), [uh && 'and ' + uh + ' by subcontractors', otT(es)].filter(Boolean).join(' · ')]
    : [uh, otT(es)];
};
const otT = es => '';
const dfr = h => h.dayFrac || (h.hours ? Math.min(1, Math.max(0.25, Math.round((h.hours / DAYH) * 4) / 4)) : 0);
const dsum = es => +sum(es, dfr).toFixed(2);
const dtxt = n => pl(n, 'day', 'days');
const dcell = h => ({ 0.25: '¼', 0.5: '½', 0.75: '¾' })[dfr(h)] || '✓';
const FR = [
  [0.25, '¼ day'],
  [0.5, '½ day'],
  [0.75, '¾ day'],
  [1, '1 day']
];
const frl = f => (FR.find(x => x[0] === +f) || [0, num(f) + ' day'])[1];
const tspan = h => (h.dayFrac ? frl(h.dayFrac) : `${e(h.start)}–${e(h.end)}`);
const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const wkLabel = s => {
  const a = fd(s),
    b = fd(addDays(s, 6));
  return a.slice(0, 6) + ' – ' + b;
};
const wkStatus = es =>
  es.some(h => h.status === 'rejected') ? 'rejected' : es.some(h => h.status === 'pending') ? 'pending' : 'approved';
// People on an employment contract hand in one timesheet a month; subcontractors one a week (Alan, 14 Dec).
// A timesheet key is workerId|period, where the period is 'YYYY-MM' for a month or the Monday's date for a week.
const isMon = s => String(s || '').length === 7;
const perOf = (wid, d) => (dayOnly(by('workers', wid)) ? d.slice(0, 7) : wkStart(d));
const perLabel = s => (isMon(s) ? fm(s) : wkLabel(s));
const perHours = (w, s) => D.hours.filter(h => h.workerId === w && perOf(w, h.date) === s);
const tsDue = w => {
  const has = m => D.hours.some(h => h.workerId === w.id && h.date.startsWith(m));
  return +today.slice(8) <= 15 && !has(prevMonth) && !has(thisMonth) && (!w.start || w.start <= mEnd(prevMonth))
    ? prevMonth
    : thisMonth;
};
const FSYM = { 0.25: '¼', 0.5: '½', 0.75: '¾', 1: '✓' };
function monCal(ms, cell) {
  const n = dim(ms);
  const lead = (new Date(dnum(ms + '-01') * 864e5).getUTCDay() + 6) % 7;
  let h = `<div class="mcal"><div class="mcw">${DOW.map(d => `<i>${d}</i>`).join('')}</div><div class="mcg">${'<span class="mx"></span>'.repeat(lead)}`;
  for (let i = 1; i <= n; i++) {
    const day = ms + '-' + pad(i);
    h += cell(i, day, (lead + i - 1) % 7);
  }
  return h + '</div></div>';
}
const mstrip = g => {
  const n = dim(g.s);
  const lead = (new Date(dnum(g.s + '-01') * 864e5).getUTCDay() + 6) % 7;
  let h = '';
  for (let i = 1; i <= n; i++) {
    const day = g.s + '-' + pad(i);
    const x = g.es.find(y => y.date === day);
    const dow = (lead + i - 1) % 7;
    const f = x ? dfr(x) : 0;
    h += `<i class="${f ? (f < 1 ? 'pt' : 'on') : ''}${x && x.status === 'rejected' ? ' rj' : ''}${dow > 4 ? ' we' : ''}${dow === 0 && i > 1 ? ' mo' : ''}" title="${fd(day)}${f ? ' · ' + (f === 1 ? 'Full day' : frl(f)) : ''}"></i>`;
  }
  return `<span class="mst">${h}</span>`;
};
function weekGroups(src) {
  const g = {};
  // Week or month per worker, looked up once per worker instead of once per day.
  const mon = {};
  src.forEach(h => {
    const wid = h.workerId;
    if (!(wid in mon)) mon[wid] = dayOnly(by('workers', wid));
    const k = wid + '|' + (mon[wid] ? h.date.slice(0, 7) : wkStart(h.date));
    (g[k] = g[k] || []).push(h);
  });
  return Object.entries(g).map(([k, es]) => {
    const [w, s] = k.split('|');
    es.sort((a, b) => (a.date < b.date ? -1 : 1));
    return {
      k,
      w,
      s,
      es,
      st: wkStatus(es),
      hrs: sum(es, h => h.hours),
      ot: sum(es, h => h.ot),
      pids: [...new Set(es.map(h => h.projectId))]
    };
  });
}
const subP = p =>
  !!p && (ptype(p) === 'subcontracting' || D.tasks.some(t => t.projectId === p.id) || D.jobs.some(j => j.projectId === p.id));
const cliHrsP = pid => okP(pid) && !subP(by('projects', pid));
const cliHrs = () => D.projects.some(p => cliHrsP(p.id));
const scopedHours = () =>
  S.role === 'client'
    ? D.hours.filter(h => cliHrsP(h.projectId))
    : S.role === 'worker'
      ? D.hours.filter(h => h.workerId === S.id)
      : D.hours;
// Counted for the menu badge on every drawing of the page, so worked out once per drawing.
const pendWeeks = () => rmemo('pendWeeks', () => weekGroups(scopedHours()).filter(g => g.st === 'pending'));
