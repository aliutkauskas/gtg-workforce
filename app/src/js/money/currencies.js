/*
 * money/currencies.js
 * Invoices and bills in another currency. The books stay in euros: the document keeps its own amounts, its currency and
 * the exchange rate (units for 1 euro), and everything that adds money up uses the euro value.
 */
const CURN = {
  EUR: 'Euro',
  USD: 'US dollar',
  GBP: 'British pound',
  NOK: 'Norwegian krone',
  SEK: 'Swedish krona',
  DKK: 'Danish krone',
  PLN: 'Polish zloty',
  CHF: 'Swiss franc',
  CZK: 'Czech koruna',
  HUF: 'Hungarian forint',
  RON: 'Romanian leu',
  ISK: 'Icelandic krona',
  TRY: 'Turkish lira',
  AUD: 'Australian dollar',
  BRL: 'Brazilian real',
  CAD: 'Canadian dollar',
  CNY: 'Chinese yuan',
  HKD: 'Hong Kong dollar',
  IDR: 'Indonesian rupiah',
  ILS: 'Israeli shekel',
  INR: 'Indian rupee',
  JPY: 'Japanese yen',
  KRW: 'South Korean won',
  MXN: 'Mexican peso',
  MYR: 'Malaysian ringgit',
  NZD: 'New Zealand dollar',
  PHP: 'Philippine peso',
  SGD: 'Singapore dollar',
  THB: 'Thai baht',
  ZAR: 'South African rand'
};
const CURO = Object.entries(CURN).map(([k, n]) => [k, k + ' · ' + n]);
const isFx = c => !!c && c !== 'EUR';
// An amount in its own currency. Other currencies show their code, so no dollar or krone is taken for another.
const cMoney = (v, cur) => {
  if (!isFx(cur) || !/^[A-Z]{3}$/.test(cur)) return eur(v);
  const n = Math.round((+v || 0) * 100) / 100;
  return new Intl.NumberFormat('en-IE', { style: 'currency', currency: cur, currencyDisplay: 'code' })
    .format(n === 0 ? 0 : n)
    .replace(/^-/, '−');
};
const fxTxt = (cur, rate, on) => `1 EUR = ${n4(+rate)} ${cur}${on ? ' (ECB, ' + fd(on) + ')' : ''}`;

// ---------- the official rate of a day ----------
const FXD = {}; // answers kept while the page is open: { rate, date }, or { none } when there was no answer
async function fxGet(cur, day) {
  if (!isFx(cur) || !CURN[cur] || !day || !window.GTG_SERVER) return null;
  const k = cur + day,
    h = FXD[k];
  if (h && h.p) return h.p;
  if (h && (h.rate || Date.now() - h.none < 60000)) return h.rate ? h : null;
  const p = GTG_SERVER.api('/api/gtg/fx?cur=' + cur + '&date=' + day)
    .then(r => (r && +r.rate > 0 ? { rate: +r.rate, date: r.date } : null))
    .catch(() => null)
    .then(r => {
      FXD[k] = r || { none: Date.now() };
      return r;
    });
  FXD[k] = { p };
  return p;
}
// The same for a list on the page: what is known now, and the page is drawn again when the answer comes.
function fxNow(cur, day) {
  const h = FXD[cur + day];
  if (h) return h.rate ? h : null;
  if (window.GTG_SERVER && CURN[cur] && day) fxGet(cur, day).then(() => schedule());
  return null;
}
const fxWait = (cur, day) => !!(FXD[cur + day] || {}).p;

// ---------- supplier bill form: pick the currency, type the amount on the bill, the euros fill in ----------
// What is saved with a bill in another currency; empty values when it is in euros.
function fxCost(o) {
  if (!isFx(o.fxCur) || !+o.fxNet) return { fxCur: '', fxNet: '', fxRate: '', fxAmt: '' };
  const vr = o.vatRate === 'rc' ? 0 : +o.vatRate || 0;
  return { fxCur: o.fxCur, fxNet: r2(o.fxNet), fxRate: +o.fxRate || '', fxAmt: r2(+o.fxNet * (1 + vr / 100)) };
}
// A bill whose currency was noted under Accounts has only the total: work the other fields out from it.
function fxCostVals(c) {
  if (!isFx(c.fxCur) || +c.fxNet || !+c.fxAmt) return c;
  const net = r2(+c.fxAmt / (1 + cVat(c).rate / 100));
  return { ...c, fxNet: net, fxRate: +c.amount ? Math.round((net / c.amount) * 1e6) / 1e6 : '' };
}
function fxFormSync(calc) {
  const c = $('#fld-fxCur'),
    n = $('#fld-fxNet'),
    r = $('#fld-fxRate'),
    a = $('#fld-amount');
  if (!c || !n || !r || !a) return;
  const on = isFx(c.value);
  [n, r].forEach(i => (i.closest('label').hidden = !on));
  if (on && calc && +n.value && +r.value > 0) a.value = r2(+n.value / +r.value);
}
async function fxFormRate() {
  const c = $('#fld-fxCur'),
    r = $('#fld-fxRate'),
    d = $('#fld-date');
  if (!c || !r || !isFx(c.value)) return;
  const cur = c.value,
    x = await fxGet(cur, (d && d.value) || today);
  if (!document.contains(r) || c.value !== cur) return;
  if (x) r.value = x.rate;
  else toast('The exchange rate could not be fetched. Type it in.');
  fxFormSync(1);
}
document.addEventListener('change', ev => {
  const t = ev.target;
  if (!t.closest || !t.closest('#mf') || !$('#fld-fxNet')) return;
  if (t.id === 'fld-fxCur') {
    // The amount typed so far is taken as the amount in the chosen currency.
    const n = $('#fld-fxNet'),
      a = $('#fld-amount');
    if (isFx(t.value) && !+n.value && +a.value) n.value = a.value;
    fxFormSync();
    $('#fld-fxRate').value = '';
    delete $('#fld-fxRate').dataset.touched;
    fxFormRate();
  } else if (t.id === 'fld-date' && !$('#fld-fxRate').dataset.touched) fxFormRate();
});
document.addEventListener('input', ev => {
  if (ev.target.id === 'fld-fxNet' || ev.target.id === 'fld-fxRate') fxFormSync(1);
});
