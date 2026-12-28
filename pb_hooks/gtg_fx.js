// Exchange rates for invoices and bills in another currency: the European Central Bank's daily reference rate (units of
// the currency for 1 euro), for a given day. There is no rate at weekends and on bank holidays, so the last one published
// on or before the day is used. Only a currency code and a date leave the server, never anything about the invoice.
// Frankfurter (a free service that republishes the same ECB rates) is asked when the ECB does not answer.
const CURS = ["USD", "GBP", "NOK", "SEK", "DKK", "PLN", "CHF", "CZK", "HUF", "RON", "ISK", "TRY", "AUD", "BRL", "CAD", "CNY", "HKD", "IDR", "ILS", "INR", "JPY", "KRW", "MXN", "MYR", "NZD", "PHP", "SGD", "THB", "ZAR"];
const ecb = () => String($os.getenv("GTG_FX_ECB") || "https://data-api.ecb.europa.eu").replace(/\/+$/, "");
const frank = () => String($os.getenv("GTG_FX_ALT") || "https://api.frankfurter.dev").replace(/\/+$/, "");
const okDay = s => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(String(s || "")); if (!m || +m[1] < 2000) return false; const d = new Date(m[0] + "T00:00:00Z"); return !isNaN(d) && d.toISOString().slice(0, 10) === m[0] };
const back = (d, n) => new Date(Date.parse(d + "T00:00:00Z") - n * 864e5).toISOString().slice(0, 10);
function get(url) {
  try { const r = $http.send({ url: url, method: "GET", timeout: 12, headers: { "User-Agent": "workforce-app/1.0" } }); return r.statusCode === 200 ? toString(r.body) : "" } catch (_) { return "" }
}
// CSV answer of the ECB data service: the newest line with a value, found by the column names.
function fromCsv(t, day) {
  const L = String(t || "").trim().split(/\r?\n/).map(l => l.split(",")); if (L.length < 2) return null;
  const c = L[0].map(x => x.replace(/^\uFEFF/, "").replace(/"/g, "")), a = c.indexOf("TIME_PERIOD"), b = c.indexOf("OBS_VALUE"); if (a < 0 || b < 0) return null;
  let best = null;
  L.slice(1).forEach(l => { const d = String(l[a] || "").replace(/"/g, ""), v = Number(String(l[b] || "").replace(/"/g, "")); if (okDay(d) && d <= day && isFinite(v) && v > 0 && (!best || d > best.date)) best = { rate: v, date: d } });
  return best;
}
function fromAlt(t, cur, day) {
  try { const j = JSON.parse(t), v = Number((j.rates || {})[cur]); return okDay(j.date) && j.date <= day && isFinite(v) && v > 0 ? { rate: v, date: j.date } : null } catch (_) { return null }
}
// { cur, day, rate, date } or {} when there is no rate. Answers are remembered: for good once the day is well past,
// for half an hour while the rate of the day may still be published.
function rate(cur, day) {
  cur = String(cur || "").toUpperCase(); const now = new Date().toISOString().slice(0, 10);
  if (CURS.indexOf(cur) < 0 || !okDay(day)) return {};
  if (day > now) day = now;
  const k = "fx:" + cur + ":" + day; let m = null; try { m = JSON.parse($app.store().get(k) || "null") } catch (_) { }
  if (m && (day < back(now, 3) || Date.now() - m.at < 18e5)) return m.v;
  const from = back(day, 10);
  const v = fromCsv(get(ecb() + "/service/data/EXR/D." + cur + ".EUR.SP00.A?startPeriod=" + from + "&endPeriod=" + day + "&detail=dataonly&format=csvdata"), day)
    || fromAlt(get(frank() + "/v1/" + day + "?base=EUR&symbols=" + cur), cur, day);
  if (!v || v.date < from) return {};
  const out = { cur: cur, day: day, rate: v.rate, date: v.date };
  $app.store().set(k, JSON.stringify({ at: Date.now(), v: out }));
  return out;
}
module.exports = { rate, CURS, fromCsv, fromAlt };
