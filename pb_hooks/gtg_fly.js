// Buying flights: search and booking through Duffel (duffel.com), a service that sells the tickets of many airlines and
// lets a company buy without a travel agency licence. The key stays on the server and tickets are paid from the money the
// company keeps in its Duffel account.
//   A search sends only airports and dates. The worker's name, birth date, contacts and passport go out only when somebody
//   who may buy presses Buy.
//   Test copy: only a Duffel test key is accepted, so no real ticket can be bought there. Without any key the test copy
//   shows made-up flights, to try the screens. The live copy refuses a test key.
const L = require(`${__hooks}/gtg_lib.js`);
const VERSION = "v2", MAX = 500; // default limit per ticket, EUR
const api = () => String($os.getenv("GTG_DUFFEL_API") || "https://api.duffel.com").replace(/\/+$/, "");
const isTest = () => String($os.getenv("GTG_ENV") || "").toLowerCase() === "test";
const clean = (v, n) => String(v === undefined || v === null ? "" : v).replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, n || 120);
const okDay = (s) => { const m = /^\d{4}-\d\d-\d\d$/.test(String(s || "")); if (!m) return false; const d = new Date(s + "T00:00:00Z"); return !isNaN(d) && d.toISOString().slice(0, 10) === s };
const today = () => new Date().toISOString().slice(0, 10);
const r2 = (n) => Math.round(n * 100) / 100;
function cfgGet() { const d = L.getDoc("_sys", "fly"); return d ? d : { rec: null, data: {} } }
function cfgSave(cur, data) {
  const r = cur.rec || new Record($app.findCollectionByNameOrId("docs"));
  r.set("col", "_sys"); r.set("key", "fly"); r.set("data", data); $app.save(r);
}
const mode = (c) => (c.key ? "on" : isTest() ? "sample" : "off");
function user(auth, act) {
  const u = L.me(auth);
  if (!L.canDo(u, act)) throw new ForbiddenError("You can't do this.");
  return u;
}
function status(auth) {
  const u = user(auth, "flights.edit"), c = cfgGet().data;
  const out = { mode: mode(c), max: +c.max || MAX, buy: !u.ro && L.canDo(u, "flights.buy") };
  if (u.role === "superadmin") { out.hint = c.key ? "…" + String(c.key).slice(-4) : ""; out.setup = true }
  return out;
}
// One call to Duffel. Answers { s: status (0 = no answer), j: the answer }.
function call(key, method, path, body, timeout) {
  let r;
  try {
    r = $http.send({ url: api() + path, method, timeout: timeout || 40, body: body ? JSON.stringify({ data: body }) : "",
      headers: { "Accept": "application/json", "Content-Type": "application/json", "Duffel-Version": VERSION, "Authorization": "Bearer " + key } });
  } catch (_) { return { s: 0, j: {} } }
  let j = {}; try { j = JSON.parse(toString(r.body)) } catch (_) { }
  return { s: r.statusCode, j: j || {} };
}
// What went wrong, in words the office can act on.
function why(a) {
  const x = (a.j.errors || [])[0] || {}, c = String(x.code || "");
  if (a.s === 0) return "The booking service did not answer. Try again in a minute.";
  if (a.s === 401 || a.s === 403) return "Duffel refused the key. Ask the owner to check the flight set-up.";
  if (a.s === 429) return "Too many searches at once. Try again in a minute.";
  if (c === "insufficient_balance") return "There is not enough money in the Duffel account. Top it up, then buy again.";
  if (c === "offer_no_longer_available" || c === "offer_expired" || a.s === 404) return "This flight is no longer available. Search again.";
  return clean(x.message || x.title || "The booking service had a problem. Try again in a minute.", 240);
}
// The owner's set-up: the key (tried once before it is kept) and the most a ticket may cost.
function config(auth, b) {
  const u = L.me(auth); if (u.role !== "superadmin") throw new ForbiddenError("Super admin only");
  const cur = cfgGet(), d = Object.assign({}, cur.data);
  if (b.clear) delete d.key;
  else {
    const m = Number(b.max); if (b.max !== undefined && b.max !== "") { if (!(m >= 20 && m <= 10000)) throw new BadRequestError("The limit must be between 20 and 10,000 euros."); d.max = Math.round(m) }
    const k = String(b.key || "").trim();
    if (k) {
      if (!/^duffel_[a-z]+_[A-Za-z0-9_-]{20,200}$/.test(k)) throw new BadRequestError("This does not look like a Duffel access token. It starts with duffel_ and is created in your Duffel account under Access tokens.");
      const t = k.indexOf("duffel_test_") === 0;
      if (isTest() && !t) throw new BadRequestError("This is the test copy: use a Duffel test token here (it starts with duffel_test_), so nothing real is bought.");
      if (!isTest() && t) throw new BadRequestError("This is a test token. Real tickets need a live token from your Duffel account.");
      const a = call(k, "GET", "/air/airlines?limit=1", null, 30);
      if (a.s === 401 || a.s === 403) throw new BadRequestError("Duffel refused this token. Copy it again from your Duffel account.");
      if (a.s !== 200) throw new BadRequestError("Duffel could not be reached to check the token. Try again in a minute.");
      d.key = k;
    }
  }
  d.updated = new Date().toISOString(); cfgSave(cur, d);
  return status(auth);
}
function toEur(amount, cur) {
  const n = Number(amount); if (!isFinite(n)) return null; if (cur === "EUR") return r2(n);
  const f = require(`${__hooks}/gtg_fx.js`).rate(cur, today()); return f.rate ? r2(n / f.rate) : null;
}
// A flight offer as the page needs it.
function tidy(o) {
  const own = o.owner || {}, C = o.conditions || {};
  const rule = (c) => (c ? { ok: !!c.allowed, fee: c.allowed && c.penalty_amount !== null && c.penalty_amount !== undefined ? toEur(c.penalty_amount, c.penalty_currency) : null } : null);
  let bag = 9, hand = 9;
  const slices = (o.slices || []).map((s) => {
    const G = s.segments || [], a = G[0] || {}, z = G[G.length - 1] || {};
    G.forEach((g) => {
      const B = ((g.passengers || [])[0] || {}).baggages || [], n = (t) => B.filter((x) => x.type === t).reduce((q, x) => q + (+x.quantity || 0), 0);
      bag = Math.min(bag, n("checked")); hand = Math.min(hand, n("carry_on"));
    });
    const ap = (x) => ({ code: clean((x || {}).iata_code, 4), name: clean((x || {}).city_name || (x || {}).name, 60) });
    return { from: ap(a.origin), to: ap(z.destination), dep: clean(a.departing_at, 19), arr: clean(z.arriving_at, 19), via: G.slice(1).map((g) => clean((g.origin || {}).iata_code, 4)),
      nos: G.map((g) => clean((g.marketing_carrier || {}).iata_code, 3) + clean(g.marketing_carrier_flight_number, 6)), op: clean(((a.operating_carrier || {}).name !== own.name && (a.operating_carrier || {}).name) || "", 60) };
  });
  return { id: clean(o.id, 80), air: clean(own.name, 60), amount: clean(o.total_amount, 14), cur: clean(o.total_currency, 3), eur: toEur(o.total_amount, o.total_currency), exp: clean(o.expires_at, 30),
    slices, bag: bag === 9 ? 0 : bag, hand: hand === 9 ? 0 : hand, pass: !!o.passenger_identity_documents_required, refund: rule(C.refund_before_departure), change: rule(C.change_before_departure) };
}
function busy(auth, what, n) { // an hourly limit per login, so a stuck page can't run up search costs
  const k = "fly:" + what + ":" + auth.id + ":" + Math.floor(Date.now() / 36e5), c = +($app.store().get(k) || 0);
  if (c >= n) throw new TooManyRequestsError("Too many searches this hour. Try again later.");
  $app.store().set(k, c + 1);
}
function search(auth, b) {
  user(auth, "flights.edit");
  const from = String(b.from || "").toUpperCase(), to = String(b.to || "").toUpperCase(), date = String(b.date || ""), back = String(b.back || "");
  if (!/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)) throw new BadRequestError("Choose both airports from the list, or type their 3-letter codes.");
  if (from === to) throw new BadRequestError("Choose two different airports.");
  if (!okDay(date) || date < today()) throw new BadRequestError("Choose a date from today on.");
  if (back && (!okDay(back) || back < date)) throw new BadRequestError("The return date is before the flight out.");
  busy(auth, "s", 90);
  const c = cfgGet().data, m = mode(c), direct = !!b.direct;
  if (m === "off") throw new BadRequestError("Buying flights is not set up yet.");
  const slices = [{ origin: from, destination: to, departure_date: date }]; if (back) slices.push({ origin: to, destination: from, departure_date: back });
  let raw;
  if (m === "sample") raw = sample(slices, direct);
  else {
    const a = call(c.key, "POST", "/air/offer_requests?return_offers=true&supplier_timeout=20000", { slices, passengers: [{ type: "adult" }], cabin_class: "economy", max_connections: direct ? 0 : 2 }, 60);
    if (a.s !== 200 && a.s !== 201) throw new BadRequestError(why(a));
    raw = (a.j.data || {}).offers || [];
  }
  // The same flights are often sold several times: keep the cheapest, once without and once with a checked bag.
  const best = {};
  raw.map(tidy).filter((o) => o.eur !== null && o.slices.length === slices.length).forEach((o) => {
    const k = o.slices.map((s) => s.nos.join("+") + s.dep).join("|") + (o.bag ? "b" : ""); if (!best[k] || o.eur < best[k].eur) best[k] = o;
  });
  const L1 = Object.keys(best).map((k) => best[k]).filter((o) => { const w = best[o.slices.map((s) => s.nos.join("+") + s.dep).join("|") + "b"]; return o.bag || !w || w.eur > o.eur });
  return { mode: m, offers: L1.sort((x, y) => x.eur - y.eur).slice(0, 50), n: L1.length };
}
function fetchOffer(c, id) {
  if (!/^off_[A-Za-z0-9_-]{3,100}$/.test(String(id || ""))) throw new BadRequestError("Search again.");
  if (mode(c) === "sample") { const o = sampleOffer(id); if (!o) throw new BadRequestError("This flight is no longer available. Search again."); return o }
  if (!c.key) throw new BadRequestError("Buying flights is not set up yet.");
  const a = call(c.key, "GET", "/air/offers/" + id + "?return_available_services=true", null, 60);
  if (a.s !== 200 || !a.j.data) throw new BadRequestError(why(a));
  return a.j.data;
}
// Checked bags that can be added: [{ id, eur, kg, route }].
function bagsOf(o) {
  const G = {}; (o.slices || []).forEach((s) => (s.segments || []).forEach((g) => { G[g.id] = [(g.origin || {}).iata_code, (g.destination || {}).iata_code] }));
  return (o.available_services || []).filter((s) => s.type === "baggage" && (s.metadata || {}).type === "checked").map((s) => {
    const R = (s.segment_ids || []).map((i) => G[i]).filter(Boolean);
    return { id: clean(s.id, 80), amount: s.total_amount, cur: s.total_currency, eur: toEur(s.total_amount, s.total_currency), kg: +(s.metadata || {}).maximum_weight_kg || 0, route: R.length ? clean(R[0][0], 4) + " → " + clean(R[R.length - 1][1], 4) : "" };
  }).filter((s) => s.eur !== null).sort((a, b) => a.eur - b.eur).slice(0, 12);
}
function offer(auth, id) {
  user(auth, "flights.edit"); const c = cfgGet().data, o = fetchOffer(c, id);
  return { mode: mode(c), o: tidy(o), bags: bagsOf(o) };
}
// Airlines want plain Latin letters, as at the bottom of the passport.
const LET = { "ł": "l", "Ł": "L", "ø": "o", "Ø": "O", "đ": "d", "Đ": "D", "ß": "ss", "æ": "ae", "Æ": "AE", "œ": "oe", "Œ": "OE", "ı": "i", "þ": "th", "Þ": "TH", "’": "'", "`": "'" };
const latin = (s) => String(s || "").replace(/./g, (c) => LET[c] || c).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
const nameOk = (s) => /^[A-Za-z][A-Za-z' .-]{0,39}$/.test(s);
const phone = (s) => { const p = String(s || "").replace(/[^\d+]/g, "").replace(/^00/, "+"); return /^\+\d{8,15}$/.test(p) ? p : "" };
function buy(auth, b) {
  const u = user(auth, "flights.buy"); if (u.ro) throw new ForbiddenError("This login can only look.");
  const c = cfgGet().data, m = mode(c), w = L.getDoc("workers", String(b.workerId || ""));
  if (!w) throw new BadRequestError("Choose the worker.");
  const W = w.data, first = latin(W.first), last = latin(W.last), miss = [];
  if (!nameOk(first) || !nameOk(last)) throw new BadRequestError("The worker's name must be in Latin letters, exactly as in the passport.");
  if (!okDay(W.dob)) miss.push("date of birth"); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(W.email || ""))) miss.push("email"); if (!phone(W.phone)) miss.push("phone with country code");
  const sex = b.sex === "m" || b.sex === "f" ? b.sex : ""; if (!sex) throw new BadRequestError("Choose what the passport says: male or female.");
  const lock = "fly:buy:" + clean(b.offer, 100), T = +($app.store().get(lock) || 0);
  if (Date.now() - T < 18e5) throw new BadRequestError("This flight is already being bought. Look in the list of flights before you try again.");
  const o = fetchOffer(c, b.offer), t = tidy(o), pax = (o.passengers || [])[0];
  if (!pax || (o.passengers || []).length !== 1 || !t.slices.length || t.eur === null) throw new BadRequestError("This flight is no longer available. Search again.");
  if (m === "on" && !isTest() && o.live_mode !== true) throw new BadRequestError("Real tickets need a live token from your Duffel account.");
  const passenger = { id: pax.id, given_name: first, family_name: last, born_on: W.dob, gender: sex, title: sex === "m" ? "mr" : "ms", email: String(W.email || ""), phone_number: phone(W.phone) };
  if (t.pass) {
    const cc = String(b.passC || "").toUpperCase(), no = String(W.passportNo || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
    if (!no) miss.push("passport number"); if (!okDay(W.passportExpiry) || W.passportExpiry < t.slices[t.slices.length - 1].arr.slice(0, 10)) miss.push("passport that is valid on the day");
    if (!/^[A-Z]{2}$/.test(cc) || cc === "XX") throw new BadRequestError("Choose the country that gave the passport.");
    passenger.identity_documents = [{ type: "passport", unique_identifier: no, issuing_country_code: cc, expires_on: W.passportExpiry }];
  }
  if (miss.length) throw new BadRequestError("The worker's profile is missing: " + miss.join(", ") + ".");
  const want = Array.isArray(b.bags) ? b.bags.map(String) : [], bags = bagsOf(o).filter((s) => want.indexOf(s.id) >= 0);
  if (bags.length !== want.length || bags.some((s) => s.cur !== o.total_currency)) throw new BadRequestError("This bag is no longer offered. Search again.");
  const total = r2(bags.reduce((n, s) => n + Number(s.amount), Number(o.total_amount))), eur = r2(bags.reduce((n, s) => n + s.eur, t.eur));
  const seen = Number(b.seen); if (!(seen > 0) || eur > seen + 0.05) return { changed: true, o: t, bags: bagsOf(o), eur };
  const max = +c.max || MAX; if (eur > max) throw new BadRequestError("This ticket costs more than the limit of " + max + " € per ticket. The owner can change the limit in the flight set-up.");

  $app.store().set(lock, Date.now());
  let ord = null;
  if (m === "sample") ord = { id: "ord_sample", booking_reference: "TEST" + $security.randomStringWithAlphabet(2, "ABCDEFGHJKLMNPQRSTUVWXYZ"), live_mode: false, documents: [] };
  else {
    const body = { type: "instant", selected_offers: [o.id], passengers: [passenger], payments: [{ type: "balance", currency: o.total_currency, amount: total.toFixed(2) }] };
    if (bags.length) body.services = bags.map((s) => ({ id: s.id, quantity: 1 }));
    const a = call(c.key, "POST", "/air/orders", body, 120);
    if ((a.s === 200 || a.s === 201) && a.j.data && a.j.data.id) ord = a.j.data;
    else if (a.s === 0 || a.s === 202 || a.s >= 500) {
      // No clear answer: the ticket may have been bought all the same. Look it up before anybody tries again.
      const q = call(c.key, "GET", "/air/orders?limit=50", null, 40); ord = ((q.j && q.j.data) || []).filter((x) => x.offer_id === o.id && !x.cancelled_at)[0] || null;
      if (!ord) throw new BadRequestError("The airline has not confirmed yet, so we don't know if the ticket was bought. Check your orders in Duffel before you try again.");
    } else { $app.store().remove(lock); throw new BadRequestError(why(a)) }
  }
  // Bought. From here on nothing may fail quietly: each direction becomes a flight of the worker.
  const no = (ord.documents || []).filter((x) => x.type === "electronic_ticket").map((x) => clean(x.unique_identifier, 40)).join(", "), ids = [], X = require(`${__hooks}/gtg_push.js`);
  const bag = t.bag + bags.length, saved = [];
  t.slices.forEach((s, i) => {
    const id = "f" + $security.randomStringWithAlphabet(14, "abcdefghijklmnopqrstuvwxyz0123456789");
    const d = { workerId: String(b.workerId), date: s.dep.slice(0, 10), time: s.dep.slice(11, 16), arr: s.arr.slice(0, 16), from: s.from.name + " (" + s.from.code + ")", to: s.to.name + " (" + s.to.code + ")", airline: t.air + " " + s.nos.join(", "), ref: clean(ord.booking_reference, 20), cost: i ? 0 : eur,
      billTo: ["company", "client", "worker"].indexOf(b.billTo) >= 0 ? b.billTo : "company", projectId: L.getDoc("projects", String(b.projectId || "")) ? String(b.projectId) : "", note: "", paid: true, ticketNo: no, order: clean(ord.id, 80), bags: bag ? (bag > 1 ? bag + " checked bags" : "1 checked bag") : "Hand luggage only", via: s.via.join(", "), boughtBy: clean(u.name || auth.email(), 80), boughtAt: new Date().toISOString() };
    if (ord.live_mode !== true) d.demo = "1";
    try {
      const r = new Record($app.findCollectionByNameOrId("docs")); r.set("col", "flights"); r.set("key", id); r.set("data", d); $app.save(r);
      ids.push(id); saved.push(d); L.broadcast("flights", id, false); X.afterSave(u, "flights", null, Object.assign({ id }, d));
    } catch (x) { console.log("bought flight not saved", ord.id, x) }
  });
  return { ok: true, ids, ref: clean(ord.booking_reference, 20), demo: ord.live_mode !== true, part: ids.length !== t.slices.length };
}

// ---------- made-up flights for the test copy without a key ----------
const AIR = [["BT", "airBaltic", "RIX"], ["AY", "Finnair", "HEL"], ["LO", "LOT Polish Airlines", "WAW"], ["D8", "Norwegian", "ARN"], ["LH", "Lufthansa", "FRA"], ["U2", "easyJet", ""]];
function sampleOffer(id) {
  const m = /^off_s_([A-Z]{3})_([A-Z]{3})_(\d{8})_(\d{8}|0)_(\d)_(\d)$/.exec(String(id || "")); if (!m) return null;
  const day = (s) => s.slice(0, 4) + "-" + s.slice(4, 6) + "-" + s.slice(6), i = +m[5], bag = +m[6], A = AIR[i]; if (!A) return null;
  const h = (s) => s.split("").reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7), P = "pas_1", hub = A[2] && A[2] !== m[1] && A[2] !== m[2] && i % 2 === 0 ? A[2] : "";
  const leg = (f, t, d, k) => {
    const at = 6 + ((h(f + t + d) + i * 3) % 13), T = (x) => day(d) + "T" + ("0" + Math.min(23, Math.floor(x))).slice(-2) + ":" + (i % 2 ? "35" : "10") + ":00", al = { iata_code: A[0], name: A[1] };
    const seg = (a, z, x, y, n) => ({ id: "seg_" + k + n, origin: { iata_code: a, city_name: a }, destination: { iata_code: z, city_name: z }, departing_at: T(x), arriving_at: T(y), marketing_carrier: al, operating_carrier: al, marketing_carrier_flight_number: String(300 + (h(a + z) + i * 17) % 600), passengers: [{ passenger_id: P, baggages: [{ type: "carry_on", quantity: 1 }].concat(bag ? [{ type: "checked", quantity: 1 }] : []) }] });
    return { segments: hub ? [seg(f, hub, at, at + 1, 1), seg(hub, t, at + 2, at + 4, 2)] : [seg(f, t, at, at + 2, 1)] };
  };
  const two = m[4] !== "0", slices = [leg(m[1], m[2], m[3], "a")]; if (two) slices.push(leg(m[2], m[1], m[4], "b"));
  const base = (48 + (h(m[1] + m[2] + m[3]) % 90) + i * 14) * (two ? 1.8 : 1) + (bag ? 32 : 0);
  return { id, owner: { iata_code: A[0], name: A[1] }, total_amount: base.toFixed(2), total_currency: "EUR", live_mode: false, passengers: [{ id: P }], slices, passenger_identity_documents_required: i === 4,
    conditions: { refund_before_departure: { allowed: i === 1, penalty_amount: i === 1 ? "40.00" : null, penalty_currency: "EUR" }, change_before_departure: { allowed: i < 3, penalty_amount: i < 3 ? "35.00" : null, penalty_currency: "EUR" } },
    available_services: bag ? [] : slices.map((s, k) => ({ id: "ase_" + k, type: "baggage", total_amount: "29.00", total_currency: "EUR", segment_ids: s.segments.map((g) => g.id), metadata: { type: "checked", maximum_weight_kg: 23 } })) };
}
function sample(sl, direct) {
  const n = (d) => d.replace(/-/g, ""), out = [];
  AIR.forEach((_, i) => [0, 1].forEach((g) => out.push(sampleOffer("off_s_" + sl[0].origin + "_" + sl[0].destination + "_" + n(sl[0].departure_date) + "_" + (sl[1] ? n(sl[1].departure_date) : "0") + "_" + i + "_" + g))));
  return out.filter((o) => !direct || o.slices.every((s) => s.segments.length === 1));
}
module.exports = { status, config, search, offer, buy, latin, phone, tidy };
