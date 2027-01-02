/*
 * core/session-pages-permissions.js
 * Who is signed in (S), the filters of the open page (F), the list of pages with who may open them, the
 * permission list and the menu.
 */
// ---------- session ----------
let S = null;
try {
  S = JSON.parse(localStorage.getItem('gtg-session') || 'null');
} catch {}
const F = {
  lr: '',
  d183c: '',
  cq: '',
  cph: '',
  cwho: '',
  pp: '',
  ptab: 'prog',
  cm: '',
  ety: '',
  bper: 'todate',
  bp: '',
  dtab: '',
  month: thisMonth,
  project: '',
  status: '',
  q: '',
  period: prevMonth
};
const ROLE = {
  superadmin: 'Super admin',
  admin: 'Admin',
  manager: 'HR / Recruitment manager',
  accountant: 'Accountant',
  client: 'Client',
  worker: 'Worker'
};
const myRole = () => (S.role === 'worker' ? (by('workers', S.id) || {}).position || ROLE.worker : ROLE[S.role]);
const CO = ['admin', 'manager', 'accountant'],
  ALLR = ['admin', 'manager', 'accountant', 'client', 'worker'];
// [key, label, roles it can apply to, default roles]
const PAGES = [
  ['dash', 'Dashboard', CO, ['admin', 'manager']],
  ['fin', 'Finance overview', CO, ['admin', 'accountant']],
  ['cdash', 'Client overview', ['client'], ['client']],
  ['wdash', 'My overview', ['worker'], ['worker']],
  ['mywork', 'My work', ['worker'], ['worker']],
  ['hours', 'Timesheets', ALLR, ALLR],
  ['clock', 'Clock in / out', CO, ['admin', 'manager']],
  ['workers', 'Workers', [...CO, 'client'], [...CO, 'client']],
  ['recruit', 'Recruitment', CO, ['admin', 'manager']],
  ['projects', 'Projects & clients', CO, ['admin', 'manager']],
  ['days183', '183-day clock', CO, CO],
  ['rates', 'Rates', CO, CO],
  ['cars', 'Cars', CO, CO],
  ['housing', 'Housing', CO, CO],
  ['flights', 'Flights', [...CO, 'worker'], [...CO, 'worker']],
  ['plan', 'Crew planner', CO, ['admin', 'manager']],
  ['leave', 'Rotations & holidays', [...CO, 'worker'], [...CO, 'worker']],
  ['progress', 'Project progress', [...CO, 'client'], [...CO, 'client']],
  ['tools', 'Tools', CO, ['admin', 'manager']],
  ['workwear', 'Workwear', [...CO, 'worker'], ['admin', 'manager', 'worker']],
  ['diary', 'Site diary', [...CO, 'client'], [...CO, 'client']],
  ['docs', 'Documents', [...CO, 'worker'], ['admin', 'manager', 'worker']],
  ['quotes', 'Quotes', CO, ['admin', 'manager']],
  ['budget', 'Project budgets', CO, ['admin', 'accountant']],
  ['invoices', 'Client invoices', [...CO, 'client'], [...CO, 'client']],
  ['cvar', 'Variations', ['client'], ['client']],
  ['payslips', 'Payslips', [...CO, 'worker'], [...CO, 'worker']],
  ['payset', 'Country payroll', CO, ['admin', 'accountant']],
  ['advances', 'Advances', [...CO, 'worker'], [...CO, 'worker']],
  ['costs', 'Supplier bills', CO, CO],
  ['bank', 'Bank', CO, ['admin', 'accountant']],
  ['ledger', 'Accounts', CO, ['admin', 'accountant']],
  ['privacy', 'Personal data', ['admin'], ['admin']],
  ['mydata', 'My data', ['worker'], ['worker']],
  ['close', 'Month-end', CO, ['admin', 'accountant']],
  ['sodra', 'Contracts & Sodra', CO, ['admin', 'manager', 'accountant']],
  ['companies', 'Companies', ['admin'], ['admin']],
  ['logins', 'Logins', ['admin'], ['admin']],
  ['email', 'Email', ['admin'], []],
  ['perms', 'Permissions', ['admin'], []]
];
const ACTS = [
  ['hours.approve', 'Approve or reject weekly timesheets', [...CO, 'client'], ['admin', 'manager', 'client']],
  ['hours.edit', "Add and edit anyone's timesheets", CO, ['admin', 'manager']],
  ['hours.log', 'Submit own weekly timesheets', ['worker'], ['worker']],
  ['workers.edit', 'Add and edit workers', CO, ['admin', 'manager']],
  ['recruit.manage', 'See and answer job applications', CO, ['admin', 'manager']],
  ['see.wages', 'See wages and pay', CO, CO],
  ['see.billrates', 'See client rates (what we charge)', [...CO, 'client'], [...CO, 'client']],
  ['rates.edit', 'Set client and worker rates', CO, ['admin', 'manager', 'accountant']],
  ['projects.edit', 'Edit projects and clients', CO, ['admin', 'manager']],
  ['cars.edit', 'Manage cars', CO, ['admin', 'manager']],
  ['housing.edit', 'Manage housing, check-in and check-out', CO, ['admin', 'manager']],
  ['flights.edit', 'Book and edit flights', CO, CO],
  ['flights.buy', 'Buy flight tickets inside the platform', CO, ['admin']],
  ['leave.request', 'Request own rotations and holidays', ['worker'], ['worker']],
  ['leave.manage', 'Approve rotations and holidays', CO, ['admin', 'manager']],
  ['plan.edit', 'Plan crews in the crew planner', CO, ['admin', 'manager']],
  ['docs.review', 'Approve and edit documents', CO, ['admin', 'manager']],
  ['docs.upload', 'Add own documents', ['worker'], ['worker']],
  ['docs.request', 'Request documents and manage templates', CO, ['admin', 'manager']],
  ['invoices.manage', 'Create invoices and mark them paid', CO, CO],
  ['payslips.manage', 'Generate, delete and mark payslips paid', CO, ['admin', 'accountant']],
  ['advances.approve', 'Approve money advances', CO, ['admin']],
  ['advances.pay', 'Pay money advances', CO, ['admin', 'accountant']],
  ['costs.manage', 'Add supplier invoices and mark them paid', CO, ['admin', 'accountant']],
  ['budget.edit', 'Set project budgets and contract values', CO, ['admin', 'accountant']],
  ['quotes.edit', 'Write quotes and mark them won or lost', CO, ['admin', 'manager']],
  ['progress.edit', 'Set up circuits and project documents', CO, ['admin', 'manager']],
  [
    'progress.tick',
    'Tick off circuit stages (Containment, Cabling…) on any circuit. Workers tick only the tasks they are crew on.',
    CO,
    ['admin', 'manager']
  ],
  ['tools.edit', 'Add, issue and return tools', CO, ['admin', 'manager']],
  ['workwear.edit', 'Hand out workwear and edit sizes', CO, ['admin', 'manager']],
  ['days183.edit', 'Add days abroad and set the 183-day rules per country', CO, CO],
  ['diary.edit', 'Write the daily site diary', [...CO, 'client'], ['admin', 'manager']]
];
const DEFP = Object.fromEntries([...PAGES, ...ACTS].map(x => [x[0], x[3]]));
const matrix = () => {
  const m = by('settings', 'permissions')?.matrix;
  if (!m || typeof m !== 'object') return DEFP;
  const x = { ...m };
  if (!m._v2) {
    x.budget = x.budget || DEFP.budget;
    x['budget.edit'] = x['budget.edit'] || DEFP['budget.edit'];
    if (Array.isArray(x.flights) && !x.flights.includes('worker')) x.flights = [...x.flights, 'worker'];
  }
  return x;
};
// HR (manager) sees clients, projects and people but no client finances (Alan, 14 Dec), whatever the Permissions page says.
const HRNO = [
  'invoices',
  'invoices.manage',
  'see.billrates',
  'budget',
  'budget.edit',
  'fin',
  'quotes',
  'quotes.edit',
  'bank',
  'ledger',
  'close',
  'cvar'
];
const isHR = () => S && S.role === 'manager';
// A read-only login (outside accountant) sees its pages but none of the buttons that change something.
const perm = k =>
  !(S.ro && k.includes('.')) &&
  (S.role === 'superadmin' ||
    (!(isSite() && FINK.includes(k)) &&
      !(S.role === 'manager' && HRNO.includes(k)) &&
      Array.isArray(matrix()[k] ?? DEFP[k]) &&
      (matrix()[k] ?? DEFP[k]).includes(S.role)));
const LBLR = {
  hours: { client: 'Approve timesheets', worker: 'My timesheets' },
  workers: { client: 'Workers on site' },
  payslips: { worker: 'My payslips' },
  docs: { worker: 'My documents' },
  invoices: { client: 'Invoices' },
  flights: { worker: 'My flights' },
  leave: { worker: 'My time off' },
  workwear: { worker: 'My workwear' },
  advances: { worker: 'My advances' }
};
const navFor0 = () =>
  PAGES.filter(([k, , ap]) =>
    S.role === 'superadmin'
      ? (ap.some(r => CO.includes(r)) || k === 'perms') && (k !== 'clock' || feat('clock'))
      : ap.includes(S.role) &&
        perm(k) &&
        (k !== 'mywork' || myProj()) &&
        (k !== 'hours' || S.role !== 'client' || cliHrs()) &&
        (k !== 'clock' || feat('clock'))
  )
    .filter(([k]) => (k !== 'logins' && k !== 'email') || (!!window.GTG_SERVER && (k !== 'email' || S.role === 'superadmin')))
    .filter(([k]) => k !== 'sodra' || (coCur() ? [coCur()] : coAll().map(c => c.id)).some(coIsLT)) // Lithuanian notices only
    .filter(([k]) => k !== 'recruit' || !S.cos) // applicants belong to no company yet
    .map(([k, l]) => [k, LBLR[k]?.[S.role] || l]);
const NGRP = {
  ops: ['Logistics', ['plan', 'cars', 'housing', 'flights', 'leave', 'tools', 'workwear']],
  money: ['Money', ['quotes', 'budget', 'invoices', 'payslips', 'payset', 'advances', 'costs', 'bank', 'ledger', 'close']]
};
const gOf = k => Object.keys(NGRP).find(g => NGRP[g][1].includes(k));
const navFor = () => {
  const L = navFor0();
  const out = [],
    done = {};
  L.forEach(([k, l]) => {
    const g = S.role === 'worker' ? null : gOf(k);
    if (g && L.filter(x => NGRP[g][1].includes(x[0])).length > 1) {
      if (!done[g]) {
        done[g] = 1;
        out.push([g, NGRP[g][0]]);
      }
    } else out.push([k, l]);
  });
  return out;
};
const page = () => {
  const h = location.hash.slice(1);
  const n = navFor().map(x => x[0]);
  if (n.includes(h)) return h;
  const g = gOf(h);
  return g && n.includes(g) ? g : n[0] || 'none';
};
// the tab shown inside a group page, so its head can show the tab's own icon
let PGI = '';
function grpPage(g) {
  const L = navFor0();
  const ms = NGRP[g][1].filter(k => L.some(x => x[0] === k));
  const h = location.hash.slice(1);
  const sub = ms.includes(h) ? h : ms[0];
  PGI = sub;
  let body;
  try {
    body = coNeed(sub) ? coAsk(L.find(x => x[0] === sub)[1]) : coNote(sub) + P[sub]();
  } finally {
    PGI = '';
  }
  return (
    `<div class="tabs gtabs" role="tablist">${ms.map(k => `<button role="tab" aria-selected="${k === sub}" class="${k === sub ? 'on' : ''}" data-a="go" data-p="${k}">${ic(PIC[k])}${e(L.find(x => x[0] === k)[1])}${k === 'costs' && billsOn() && billsOpen().length ? `<span class="cnt">${billsOpen().length}</span>` : ''}</button>`).join('')}</div>` +
    body
  );
}
