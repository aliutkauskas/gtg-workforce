/*
 * ui/labels-and-icons.js
 * Status pills, icons, avatars and the page header picture.
 */
// ---------- UI bits ----------
const CLS = {
  pending: 'a',
  approved: 'g',
  rejected: 'r',
  paid: 'g',
  sent: 'b',
  draft: 'n',
  overdue: 'r',
  current: 'g',
  upcoming: 'b',
  ended: 'n',
  expired: 'r',
  unpaid: 'a',
  active: 'g',
  planned: 'b',
  finished: 'n',
  inactive: 'n',
  booked: 'b',
  flown: 'n'
};
const LBL = {
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
  paid: 'Paid',
  sent: 'Sent',
  draft: 'Draft',
  overdue: 'Overdue',
  current: 'Living there',
  upcoming: 'Upcoming',
  ended: 'Checked out',
  expired: 'Expired',
  unpaid: 'Unpaid',
  active: 'Active',
  planned: 'Planned',
  finished: 'Finished',
  inactive: 'Inactive',
  booked: 'Booked',
  flown: 'Flown'
};
const pill = s => `<span class="pill ${CLS[s] || 'n'}">${e(LBL[s] || s)}</span>`;
function exp(d) {
  if (!d) return '—';
  const n = days(today, d);
  let w = '';
  if (n < 0) w = `<small class="warn r">Expired ${-n === 1 ? 'yesterday' : -n + ' days ago'}</small>`;
  else if (n <= 30) w = `<small class="warn a">${n} days left</small>`;
  return fd(d) + w;
}
const IC = {
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  msg: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="m9 16 2 2 4-4"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  down: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  print:
    '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 14h12v8H6z"/>',
  tool: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  back: '<path d="M15 18l-6-6 6-6"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/>',
  chart: '<path d="M12 20V10M18 20V4M6 20v-4"/>',
  home: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  users:
    '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  brief: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
  shirt: '<path d="M8 3 3 6l2 5 3-1v11h8V10l3 1 2-5-5-3a4 4 0 0 1-8 0z"/>',
  car: '<path d="M5 17h14M5 17a2 2 0 1 0 4 0M15 17a2 2 0 1 0 4 0M3 17v-5l2-5h11l3 5h2v5"/><path d="M5 12h16"/>',
  bed: '<path d="M2 20V6M2 16h20v4M22 16v-4a3 3 0 0 0-3-3h-9v7"/><circle cx="6.5" cy="11.5" r="2"/>',
  plane:
    '<path d="M17.8 19.2L16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8"/>',
  receipt: '<path d="M4 2v20l3-2 3 2 2-2 2 2 3-2 3 2V2l-3 2-3-2-2 2-2-2-3 2z"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  wallet: '<rect x="2" y="5" width="20" height="15" rx="2.5"/><path d="M16 12.5h2M2 9h20"/>',
  coins: '<circle cx="9" cy="9" r="6"/><path d="M15.4 9.6A6 6 0 1 1 9.6 15.4"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/>',
  building:
    '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4M8 6h.01M16 6h.01M12 6h.01M8 10h.01M16 10h.01M12 10h.01M8 14h.01M16 14h.01M12 14h.01"/>',
  out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  alert: '<path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
  euro: '<path d="M18 6.5A7 7 0 1 0 18 17.5M4 10h10M4 14h10"/>',
  up: '<path d="M7 17L17 7M8 7h9v9"/>',
  pin: '<path d="M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  bell: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  phone: '<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/>',
  cloud: '<path d="M7 18a5 5 0 1 1 .9-9.9A6 6 0 0 1 19 10a4 4 0 0 1-1 8z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  snow: '<path d="M12 2v20M4.9 6.5l14.2 11M4.9 17.5l14.2-11"/><path d="M9.5 3.5 12 6l2.5-2.5M9.5 20.5 12 18l2.5 2.5M3.4 10l3.4.9-.9 3.3M20.6 14l-3.4-.9.9-3.3M3.4 14l3.4-.9-.9-3.3M20.6 10l-3.4.9.9 3.3"/>',
  half: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18" /><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/>'
};
const ic = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${IC[n] || ''}</svg>`;
const PIC = {
  quotes: 'file',
  companies: 'building',
  cvar: 'edit',
  ledger: 'book',
  privacy: 'shield',
  mydata: 'shield',
  bank: 'coins',
  sodra: 'shield',
  leave: 'cal',
  plan: 'cal',
  email: 'info',
  logins: 'users',
  mywork: 'check',
  progress: 'chart',
  close: 'check',
  tools: 'tool',
  workwear: 'shirt',
  diary: 'book',
  ops: 'car',
  money: 'coins',
  rates: 'euro',
  dash: 'grid',
  fin: 'chart',
  cdash: 'building',
  wdash: 'home',
  hours: 'clock',
  clock: 'pin',
  days183: 'cal',
  workers: 'users',
  recruit: 'mail',
  projects: 'brief',
  cars: 'car',
  housing: 'bed',
  flights: 'plane',
  budget: 'chart',
  docs: 'file',
  invoices: 'receipt',
  payslips: 'wallet',
  payset: 'euro',
  advances: 'euro',
  costs: 'coins',
  perms: 'shield'
};
// Headings in the side menu (office roles only): the page key, or the menu group key, that starts each part.
const PGRP = {
  hours: 'Work',
  workers: 'Work',
  recruit: 'Work',
  projects: 'Work',
  rates: 'Work',
  ops: 'Site',
  progress: 'Site',
  tools: 'Site',
  diary: 'Site',
  docs: 'Office',
  money: 'Office',
  privacy: 'Office',
  sodra: 'Office',
  companies: 'Office',
  logins: 'Office',
  email: 'Office',
  perms: 'Office'
};
const HUES = ['#2563eb', '#2457c5', '#0b7a44', '#7a3cc0', '#c2366b', '#0a7c8c', '#a25800', '#3d4a63'];
const hue = t => {
  let h = 0;
  for (const c of String(t)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return HUES[h % HUES.length];
};
const av = w => `<span class="av" style="background:${hue(w ? w.id : 'x')}">${e(ini(w))}</span>`;
const hero = (t, sub, figs, right = '') =>
  `<section class="hero">${xmasBaubles()}<div class="hx"><div><h1>${t}</h1>${sub ? `<p>${sub}</p>` : ''}</div><div class="bar">${right}</div></div><div class="figs">${figs.map(f => `<div><small>${f[0]}</small><b>${f[1]}</b>${f[2] ? `<span>${f[2]}</span>` : ''}</div>`).join('')}</div></section>`;
