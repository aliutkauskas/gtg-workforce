/*
 * core/companies.js
 * Companies in different countries (branches). Each has its own details, invoices, payslips and books. The company picked
 * in the menu (coCur) limits what every page sees: D hands out only its records, by() still finds any record.
 */
// A record without "co" belongs to the main company (settings/company). Other companies are settings/co-<id>.
// The same rules are on the server (coSees in pb_hooks/gtg_lib.js): change both together.
const MAIN_CO = 'main';
const CO_OWN = [
  'projects',
  'workers',
  'cars',
  'houses',
  'invoices',
  'costs',
  'quotes',
  'tools',
  'bank',
  'journal',
  'assets',
  'bills',
  'payslips'
];
let coSel = '';
try {
  coSel = localStorage.getItem('gtg-co') || '';
} catch {}
let SCV = {}; // the picked company's share of each collection, until something changes
const coDoc = id => by('settings', !id || id === MAIN_CO ? 'company' : 'co-' + id) || {};
const coAll = () => [
  ...(!S || !S.cos || S.cos.includes(MAIN_CO) ? [{ ...coDoc(MAIN_CO), id: MAIN_CO }] : []),
  ...RAW.settings
    .filter(x => String(x.id).startsWith('co-'))
    .map(x => ({ ...x, id: x.id.slice(3) }))
    .sort((a, b) => String(a.name).localeCompare(String(b.name)))
];
const isOffice = () => !!S && S.role !== 'client' && S.role !== 'worker';
const coMany = () => isOffice() && rmemo('coMany', () => coAll().length > 1);
// The company being worked in: '' = all of them together.
const coCur = () => (coSel && coMany() && rmemo('coIds', () => coAll().map(x => x.id)).includes(coSel) ? coSel : '');
// Where something new goes when nothing else decides it.
const coDef = () => coCur() || (coAll()[0] || { id: MAIN_CO }).id;
const coOf = d => (d && d.co) || MAIN_CO;
const coOfW = wid => coOf(by('workers', wid));
const coOfP = pid => coOf(by('projects', pid));
const coCtry = id => coDoc(id).country || (!id || id === MAIN_CO ? 'LT' : '');
const coName = id => coDoc(id).name || (!id || id === MAIN_CO ? 'GTGlobal Engineering' : 'Company');
const coIsLT = id => coCtry(id || coDef()) === 'LT';
const coOpts = () => coAll().map(c => [c.id, ctryName(coCtry(c.id)) + ' · ' + coName(c.id)]);
// Shown on lists only while all companies are on screen together.
const coTag = id => (coMany() && !coCur() ? ` <span class="cotag" title="${e(coName(id))}">${e(coCtry(id) || '?')}</span>` : '');
// The company field of a form; no field at all while there is only one company.
const coField = l => (coMany() ? [{ k: 'co', t: 'select', l: l || 'Company', o: coOpts(), d: coDef(), req: 1, full: 1 }] : []);
// Month-end, bank and year-end records are kept per company: the main company keeps the old keys.
const setKey = (k, id) => {
  const c = id || coDef();
  return c === MAIN_CO ? k : k + ':' + c;
};
function coSees(col, d, c) {
  const has = x => (x || MAIN_CO) === c;
  const w = () => by('workers', d.workerId),
    p = id => by('projects', id);
  switch (col) {
    case 'workers':
      return has(d.co) || (!!d.projectId && has((p(d.projectId) || {}).co));
    case 'hours':
    case 'clocks':
    case 'plans':
    case 'rates':
      return has((w() || {}).co) || (!!d.projectId && has((p(d.projectId) || {}).co));
    case 'stays':
    case 'flights':
    case 'leave':
    case 'wsizes':
    case 'workwear':
      return has((w() || {}).co) || (!!(w() || {}).projectId && has((p(w().projectId) || {}).co));
    case 'docs':
    case 'requests':
    case 'advances':
    case 'terms':
    case 'sdn':
    case 'dsr':
    case 'pack':
      return has((w() || {}).co);
    case 'tasks':
    case 'jobs':
    case 'snags':
    case 'issues':
    case 'variations':
    case 'pos':
    case 'diary':
    case 'pdocs':
      return has((p(d.projectId) || {}).co);
  }
  return CO_OWN.includes(col) ? has(d.co) : true; // clients, templates, settings and applicants are shared
}
function scoped(col) {
  const c = col === 'settings' ? '' : coCur();
  if (!c) return RAW[col];
  return SCV[col] || (SCV[col] = RAW[col].filter(d => coSees(col, d, c)));
}
// Stamps the company on a record being saved. New records follow their worker (payslips) or project, then the picked company.
function coStamp(col, o, isNew) {
  if (!CO_OWN.includes(col)) return;
  if (o.co === undefined && isNew)
    o.co =
      col === 'payslips' ? coOfW(o.workerId) : col !== 'workers' && by('projects', o.projectId) ? coOfP(o.projectId) : coDef();
  if (!o.co || o.co === MAIN_CO) delete o.co;
}
// People on this company's payroll (not those lent to its projects by another company).
const ownWs = () => (coCur() ? D.workers.filter(w => coOf(w) === coCur()) : D.workers);

// Standard and reduced VAT by country, checked 1 Jan 2027 (eurofiscalis.com, exno.app; GB, NO and CH are standard rates only).
const VATC = {
  AT: [20, 13, 10],
  BE: [21, 12, 6],
  BG: [20, 9],
  CH: [8.1],
  CY: [19, 9, 5],
  CZ: [21, 12],
  DE: [19, 7],
  DK: [25],
  EE: [24, 13, 9],
  ES: [21, 10],
  FI: [25.5, 13.5, 10],
  FR: [20, 10, 5.5],
  GB: [20],
  GR: [24, 13, 6],
  HR: [25, 13, 5],
  HU: [27, 18, 5],
  IE: [23, 13.5, 9],
  IT: [22, 10, 5],
  LT: [21, 9, 5],
  LU: [17, 14, 8],
  LV: [21, 12, 5],
  MT: [18, 7, 5],
  NL: [21, 9],
  NO: [25],
  PL: [23, 8, 5],
  PT: [23, 13, 6],
  RO: [21, 11],
  SE: [25, 12, 6],
  SI: [22, 9.5, 5],
  SK: [23, 19, 5]
};
const vatStd = id => {
  const c = coDoc(id),
    v = c.vatStd;
  return v !== undefined && v !== '' && v !== null && +v >= 0 && id && id !== MAIN_CO ? +v : (VATC[coCtry(id)] || [0])[0];
};
const vatList = (id, zero, rc) => [
  ...[...new Set([vatStd(id), ...(VATC[coCtry(id)] || []).slice(1)])].filter(Boolean).map(v => [String(v), v + '%']),
  ['0', zero],
  ['rc', rc]
];

// ---------- the switch in the menu ----------
function coSwitch(where) {
  if (!coMany()) return '';
  const L = coAll(),
    cs = [...new Set(L.map(c => coCtry(c.id)))].sort((a, b) => ctryName(a).localeCompare(ctryName(b))),
    cur = coCur();
  return `<label class="cosw ${where}"><span class="cotag">${e(cur ? coCtry(cur) || '?' : 'ALL')}</span><select data-cosw aria-label="Company you are working in"><option value="">All companies</option>${cs
    .map(
      k =>
        `<optgroup label="${e(k ? ctryName(k) : 'No country')}">${L.filter(c => coCtry(c.id) === k)
          .map(c => `<option value="${e(c.id)}"${c.id === cur ? ' selected' : ''}>${e(coName(c.id))}</option>`)
          .join('')}</optgroup>`
    )
    .join('')}</select></label>`;
}
function coPick(id) {
  coSel = id || '';
  try {
    localStorage.setItem('gtg-co', coSel);
  } catch {}
  ['wproj', 'project', 'bp', 'pp'].forEach(k => (F[k] = '')); // filters that point at another company's project
  render();
}
document.addEventListener('change', ev => {
  if (!ev.target.matches || !ev.target.matches('[data-cosw]')) return;
  const sheet = ev.target.closest('.sheet');
  coPick(ev.target.value);
  if (sheet) close();
});
// Books, bank, month-end: one company at a time.
const CO_ONE = ['bank', 'ledger', 'close', 'sodra'];
const coNeed = pg => CO_ONE.includes(pg) && coMany() && !coCur();
const coAsk = t =>
  head(t, 'Every company has its own books') +
  `<div class="card"><h2>Which company?</h2><p class="note" style="margin:6px 0 14px">Pick one, so nothing is booked or filed for the wrong company.</p><div class="cogrid">${coAll()
    .map(
      c =>
        `<button class="copick" data-a="coPick" data-id="${e(c.id)}"><span class="cotag">${e(coCtry(c.id) || '?')}</span><span><b>${e(coName(c.id))}</b><small>${e(ctryName(coCtry(c.id)))}</small></span></button>`
    )
    .join('')}</div></div>`;
const coNote = pg =>
  CO_ONE.includes(pg) && pg !== 'bank' && !coIsLT()
    ? `<p class="warn a">${e(coName(coDef()))} is in ${e(ctryName(coCtry(coDef())))}. The figures are this company's own, but account numbers, tax forms and due dates here follow Lithuanian rules. File with a local accountant.</p>`
    : '';
