/*
 * core/data-and-helpers.js
 * The collections the app keeps, the in-memory copy of the data (D), and small helpers used everywhere: dates,
 * numbers, money, names.
 */
const COLS = [
  'settings',
  'clients',
  'projects',
  'workers',
  'hours',
  'cars',
  'houses',
  'stays',
  'flights',
  'docs',
  'invoices',
  'costs',
  'payslips',
  'rates',
  'templates',
  'requests',
  'cusers',
  'tools',
  'diary',
  'clocks',
  'tasks',
  'pdocs',
  'leave',
  'variations',
  'pos',
  'terms',
  'sdn',
  'bank',
  'audit',
  'dsr',
  'pack',
  'journal',
  'assets',
  'quotes',
  'snags',
  'issues',
  'jobs',
  'bills',
  'wsizes',
  'workwear',
  'plans',
  'advances',
  'cands',
  'regs'
];
// RAW holds every record; D is what the picked company sees of it (core/companies.js). Add and remove records in RAW.
const RAW = {};
const D = {};
COLS.forEach(c => {
  RAW[c] = [];
  Object.defineProperty(D, c, {
    enumerable: true,
    get: () => scoped(c),
    set: v => {
      RAW[c] = v;
      SCV = {};
    }
  });
});
let db = null,
  mode = 'loading';
// Simplified Lithuanian payroll estimate (beta): check rates with the accountant
const TAX = { mma: 1153, npd: 747, coef: 0.49, gpm: 0.2, vsd: 0.1252, psd: 0.0698, emp: 0.0177 };
const $ = s => document.querySelector(s);
const e = v =>
  String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const unE = v =>
  String(v ?? '').replace(
    /&(amp|lt|gt|quot|#39);/g,
    m => ({ '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" })[m]
  );
const pad = n => String(n).padStart(2, '0');
const today = (() => {
  const d = new Date();
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
})();
const thisMonth = today.slice(0, 7);
const prevMonth = (m => {
  let [y, mo] = m.split('-').map(Number);
  mo--;
  if (!mo) {
    mo = 12;
    y--;
  }
  return y + '-' + pad(mo);
})(thisMonth);
const dnum = s => {
  const [y, m, d] = String(s == null ? '' : s)
    .split('-')
    .map(Number);
  return Date.UTC(y, m - 1, d) / 864e5;
};
const days = (a, b) => dnum(b) - dnum(a);
const addDays = (s, n) => {
  const t = new Date((dnum(s) + n) * 864e5);
  return t.getUTCFullYear() + '-' + pad(t.getUTCMonth() + 1) + '-' + pad(t.getUTCDate());
};
const EURF = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' });
const pl = (n, one, many) => e(n) + ' ' + (n === 1 ? one : many);
const eur = n => {
  const v = Math.round((+n || 0) * 100) / 100;
  return EURF.format(v === 0 ? 0 : v).replace(/^-/, '−');
};
const num = n => new Intl.NumberFormat('en-IE', { maximumFractionDigits: 2 }).format(n || 0);
const fd = s => {
  if (!s) return '—';
  const x = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!x) return e(String(s).slice(0, 40));
  return (
    x[3] + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+x[2] - 1] + ' ' + x[1]
  );
};
const fm = s => {
  if (!s) return '';
  const x = String(s).match(/^(\d{4})-(\d{2})/);
  if (!x) return e(String(s).slice(0, 40));
  return (
    ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][
      +x[2] - 1
    ] +
    ' ' +
    x[1]
  );
};
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const by = (col, id) => RAW[col].find(x => x.id === id);
// Work done once per drawing of the page: cleared whenever the page is drawn again (render.js), so a value is never
// older than the data on screen. Used for sums the dashboard and the bell both need.
let RM = {};
const rmemo = (k, f) => (k in RM ? RM[k] : (RM[k] = f()));
const wn = w => (w ? w.first + ' ' + w.last : '—');
const wname = id => wn(by('workers', id));
const ini = w => (w ? (w.first[0] + (w.last[0] || '')).toUpperCase() : '?');
const pname = id => by('projects', id)?.name || '—';
const cOfP = id => by('projects', id)?.clientId;
const cname = id => by('clients', id)?.name || '—';
const sum = (a, f) => a.reduce((s, x) => s + (+f(x) || 0), 0);
