/*
 * ui/phone-navigation.js
 * Phone layout: top bar, bottom tabs and the More sheet.
 */
// ---------- phone navigation: top bar, bottom tabs, More sheet ----------
const SHORT = {
  sodra: 'Sodra',
  leave: 'Time off',
  plan: 'Planner',
  dash: 'Home',
  cdash: 'Home',
  wdash: 'Home',
  fin: 'Finance',
  hours: 'Timesheets',
  workers: 'Workers',
  projects: 'Projects',
  rates: 'Rates',
  ops: 'Logistics',
  progress: 'Progress',
  mywork: 'My work',
  diary: 'Diary',
  docs: 'Docs',
  money: 'Money',
  invoices: 'Invoices',
  payslips: 'Pay',
  payset: 'Payroll',
  advances: 'Advances',
  flights: 'Flights',
  tools: 'Tools',
  workwear: 'Workwear',
  days183: '183 days',
  logins: 'Logins',
  email: 'Email',
  perms: 'Permissions',
  cars: 'Cars',
  housing: 'Housing',
  budget: 'Budgets',
  costs: 'Bills',
  close: 'Month-end',
  companies: 'Companies'
};
const TABPRI = {
  worker: ['wdash', 'mywork', 'hours', 'docs', 'flights', 'payslips'],
  client: ['cdash', 'hours', 'progress', 'workers', 'invoices', 'diary']
};
function mTabs(nav, pg, cnt) {
  const pri = TABPRI[S.role] || ['dash', 'hours', 'workers', 'progress', 'money', 'projects'];
  const keys = nav.map(x => x[0]);
  const tabs = [...pri.filter(k => keys.includes(k)), ...keys.filter(k => !pri.includes(k))].slice(0, 4);
  const more = keys.filter(k => !tabs.includes(k));
  const moreOn = more.includes(pg);
  const mc = more.reduce((a, k) => a + (cnt[k] || 0), 0);
  const t = (k, on) =>
    `<button data-a="go" data-p="${k}" class="${on ? 'on' : ''}"${on ? ' aria-current="page"' : ''}>${ic(PIC[k])}<span>${e(k === 'hours' && dayOnly(by('workers', S.id)) ? 'Timesheets' : SHORT[k] || nav.find(x => x[0] === k)[1])}</span>${cnt[k] ? `<i class="mb">${cnt[k]}</i>` : ''}</button>`;
  return `<nav class="mtab" aria-label="Main">${tabs.map(k => t(k, k === pg)).join('')}<button data-a="mMore" class="${moreOn ? 'on' : ''}" aria-haspopup="dialog"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.8" fill="currentColor"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/><circle cx="19" cy="12" r="1.8" fill="currentColor"/></svg><span>More</span>${mc ? `<i class="mb">${mc}</i>` : ''}</button></nav>`;
}
function mMore() {
  const nav = navFor();
  const pg = page();
  const pri = TABPRI[S.role] || ['dash', 'hours', 'workers', 'progress', 'money', 'projects'];
  const keys = nav.map(x => x[0]);
  const tabs = [...pri.filter(k => keys.includes(k)), ...keys.filter(k => !pri.includes(k))].slice(0, 4);
  const more = nav.filter(x => !tabs.includes(x[0]));
  const who = whoName();
  layer.innerHTML = `<div class="ov sheetov" data-a="ovClose"><div class="modal sheet" role="dialog" aria-modal="true" aria-label="More pages"><span class="grab" aria-hidden="true"></span>
 ${more.length ? `<div class="mgrid">${more.map(([k, l]) => `<button data-a="go" data-p="${k}" class="${k === pg ? 'on' : ''}">${ic(PIC[k])}<span>${e(l)}</span></button>`).join('')}</div>` : ''}
 <div class="macct"><span class="av" style="background:${S.role === 'superadmin' ? 'linear-gradient(135deg,#22d3ee,#1d4ed8)' : hue(S.role + S.id)}">${e(
   String(who)
     .split(' ')
     .map(x => x[0])
     .join('')
     .slice(0, 2)
 )}</span><div><b>${e(who)}</b><small>${e(CU() ? (CU().role === 'site' ? 'Site manager' : 'Commercial') + ' at ' + cname(S.id) : myRole())}</small></div></div>
 <div class="mact">${langSel('sheet')}<button data-a="appOpen">${ic('phone')}Phone app & reminders</button>${window.GTG_AUTH ? `<button data-a="secMenu">${ic('key')}Password and two-step sign-in</button>` : ''}<button data-a="logout">${ic('out')}Sign out</button></div></div></div>`;
  const f = layer.querySelector('.sheet button');
  f && f.focus();
}
