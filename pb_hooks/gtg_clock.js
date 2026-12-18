// GTG: clock in and out on the server.
// 1. Clock in only on site: a project with a site pin (projects.lat, lng, radius) refuses a worker's clock-in from
//    elsewhere or without a location (the page checks the same; this is the check that counts).
// 2. Weekly timesheets: clocking out no longer sends a day. A week of clocked days goes as one timesheet; a week the
//    worker did not send is sent for them on Monday morning (Vilnius), as pending timesheet days.
// 3. Finding a site address on the map (OpenStreetMap Nominatim), for the office only.
const L = require(`${__hooks}/gtg_lib.js`);

function distM(a, b) {
  const R = 6371000, r = x => x * Math.PI / 180;
  const dl = r(b.lat - a.lat), dg = r(b.lng - a.lng);
  const h = Math.pow(Math.sin(dl / 2), 2) + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.pow(Math.sin(dg / 2), 2);
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}
// Why a worker's clock-in is refused, or "" when it is fine.
function clockInRefusal(project, loc) {
  if (!project || project.lat === undefined || project.lat === "" || project.lng === undefined || project.lng === "") return "";
  const pin = { lat: +project.lat, lng: +project.lng };
  if (!isFinite(pin.lat) || !isFinite(pin.lng)) return "";
  if (!loc || loc.lat === undefined || !isFinite(+loc.lat) || !isFinite(+loc.lng)) return "Turn on location to clock in: this site checks that you are there.";
  const m = distM(pin, { lat: +loc.lat, lng: +loc.lng }), rad = +project.radius || 300;
  if (m > rad + Math.min(+loc.acc || 0, 150)) return "You are about " + (m >= 1000 ? (Math.round(m / 100) / 10) + " km" : m + " m") + " from the site. Clock in when you arrive on site.";
  return "";
}

const addDays = (s, n) => new Date(Date.parse(s + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const hm = t => (t ? String(t).slice(11, 16) : "");
// The timesheet days a worker's clocked shifts make in the week Monday s .. Sunday (same rules as the page: 30 minute
// break off days over 6 hours, rounded to a quarter hour; employees in parts of a day).
function weekDays(w, clocks, s) {
  const out = [];
  for (let i = 0; i < 7; i++) {
    const day = addDays(s, i);
    const C = clocks.filter(c => String(c.in || "").slice(0, 10) === day).sort((a, b) => (a.in < b.in ? -1 : 1));
    if (!C.length || C.some(c => !c.out)) continue; // a shift still open waits for the office to set its clock-out
    const mins = C.reduce((t, c) => t + Math.max(0, (Date.parse(c.out + ":00Z") - Date.parse(c.in + ":00Z")) / 60000), 0);
    const hrs = Math.round(((mins - (mins > 360 ? 30 : 0)) / 60) * 4) / 4;
    if (!(hrs > 0)) continue;
    const sub = w.kind === "subcontractor";
    const fr = Math.min(1, Math.max(0.25, Math.round((hrs / 8) * 4) / 4));
    out.push(Object.assign({ workerId: w.id, projectId: C[0].projectId || w.projectId, date: day, status: "pending", note: "From clock in/out" },
      sub ? { start: hm(C[0].in), end: hm(C.map(c => c.out).sort().pop()), dayFrac: 0, hours: hrs, ot: 0 } : { start: "", end: "", dayFrac: fr, hours: fr * 8, ot: 0 }));
  }
  return out;
}
// Send every unsent clocked week that ended before Monday `mon` (looks back 3 weeks). Returns the days written.
function sendWeeks(mon) {
  const W = {}; L.listCol("workers").forEach(w => { W[w.id] = w });
  const have = {}; L.listCol("hours").forEach(h => { have[h.workerId + "|" + h.date] = 1 });
  const from = addDays(mon, -21);
  const byW = {};
  L.listCol("clocks").forEach(c => { const d = String(c.in || "").slice(0, 10); if (d >= from && d < mon) (byW[c.workerId] = byW[c.workerId] || []).push(c) });
  const col = $app.findCollectionByNameOrId("docs");
  let n = 0;
  Object.keys(byW).forEach(wid => {
    const w = W[wid]; if (!w) return;
    for (let s = from; s < mon; s = addDays(s, 7)) {
      weekDays(w, byW[wid], s).forEach(h => {
        if (have[wid + "|" + h.date]) return;
        const key = "h-" + h.date.replace(/-/g, "") + "-" + wid;
        if (L.getDoc("hours", key)) return;
        const rec = new Record(col); rec.set("col", "hours"); rec.set("key", key); rec.set("data", h);
        $app.save(rec); L.broadcast("hours", key, false); have[wid + "|" + h.date] = 1; n++;
      });
    }
  });
  return n;
}
// Every hour: on Monday between 06:00 and 06:59 Vilnius time, send last week's (and any older) unsent clocked days.
function tick() {
  const local = require(`${__hooks}/gtg_mail.js`).vilnius(new Date());
  if (local.getUTCDay() !== 1 || local.getUTCHours() !== 6) return;
  const mon = local.toISOString().slice(0, 10);
  const n = sendWeeks(mon);
  if (n) console.log("clock: sent " + n + " clocked days as weekly timesheets");
}
// Address search for the site pin, from two free OpenStreetMap services: Photon (komoot) first, Nominatim second.
// Nominatim allows one search a second from the whole server and blocks it for a while after too many, so its calls
// are spaced and a block is remembered; Photon is tried on its own then. OpenStreetMap does not know every house
// number, so when the full address finds nothing the search tries the street, then postcode and town, then the town,
// and says that the pin is only near the place (approx) so the office clicks the exact building on the map.
const GEO_UA = "GTG-workforce/1.0 (site map)";
const norm = q => String(q || "").replace(/[\u2013\u2014]/g, "-").replace(/(\d+[a-zA-Z]?)\s*-\s*\d+[a-zA-Z]?/g, "$1").replace(/\s+/g, " ").trim();
const low = x => String(x || "").toLowerCase();
const sget = k => { try { return JSON.parse($app.store().get(k) || "null") } catch (_) { return null } };
const sset = (k, v) => $app.store().set(k, JSON.stringify(v));
function getJson(url) {
  let res; try { res = $http.send({ url: url, method: "GET", timeout: 12, headers: { "User-Agent": GEO_UA, "Accept-Language": "en,lt,fi" } }) } catch (_) { return { status: 0, j: null } }
  let j = null; try { j = JSON.parse(toString(res.body)) } catch (_) { }
  return { status: res.statusCode, j: j };
}
function photon(q) {
  const r = getJson("https://photon.komoot.io/api/?limit=6&q=" + encodeURIComponent(q));
  const F = r.j && Array.isArray(r.j.features) ? r.j.features : [];
  return F.map(f => {
    const p = f.properties || {}, c = (f.geometry || {}).coordinates || [];
    const street = p.street || (p.type === "street" ? p.name : "");
    const name = [p.name && p.name !== street ? p.name : "", [street, p.housenumber].filter(Boolean).join(" "), [p.postcode, p.city || p.town || p.village || p.county].filter(Boolean).join(" "), p.country].filter(Boolean).join(", ");
    return { lat: +(+c[1]).toFixed(6), lng: +(+c[0]).toFixed(6), name: name.slice(0, 200), street: street, num: p.housenumber || "", city: p.city || p.town || p.village || p.district || "", post: p.postcode || "" };
  }).filter(x => isFinite(x.lat) && isFinite(x.lng));
}
function nominatim(q) {
  const now = Date.now();
  if ((sget("geoNomiBlock") || 0) > now) return [];
  const wait = (sget("geoNomiAt") || 0) + 1100 - now; if (wait > 0) sleep(Math.min(wait, 1500));
  sset("geoNomiAt", Date.now());
  const r = getJson("https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=5&q=" + encodeURIComponent(q));
  if (r.status !== 200) { sset("geoNomiBlock", Date.now() + 15 * 60000); return [] }
  return (Array.isArray(r.j) ? r.j : []).map(x => { const a = x.address || {}; return { lat: +(+x.lat).toFixed(6), lng: +(+x.lon).toFixed(6), name: String(x.display_name || "").slice(0, 200), street: a.road || "", num: a.house_number || "", city: a.city || a.town || a.village || a.municipality || "", post: a.postcode || "", nomi: 1 } }).filter(x => isFinite(x.lat) && isFinite(x.lng));
}
function geoTries(q) {
  q = norm(q);
  const parts = q.split(",").map(x => x.trim()).filter(Boolean);
  const noPost = parts.map(x => x.replace(/\b(LT-?)?\d{4,6}\b/gi, "").replace(/\s+/g, " ").trim()).filter(Boolean);
  const noNum = noPost.map((x, i) => (i === 0 ? x.replace(/\s*\d+[a-zA-Z]?(\s*[-\/]\s*\d+)?\s*$/, "").replace(/^\d+[a-zA-Z]?\s+/, "").trim() : x)).filter(Boolean);
  const town = noPost.length > 1 ? noPost.slice(1) : [];
  const post = parts.map(x => (/\b\d{4,6}\b/.exec(x) || [""])[0]).filter(Boolean)[0];
  const T = [[q, 0], [noPost.join(", "), 0], [noNum.join(", "), 1], [post && town.length ? post + ", " + town.join(", ") : "", 2], [town.join(", "), 2]];
  const seen = {}; return T.filter(t => t[0] && !seen[low(t[0])] && (seen[low(t[0])] = 1));
}
// How well a found place fits what was typed: 3 = street and number, 2 = street, 1 = town or postcode, 0 = not at all.
function fit(r, q) {
  const qn = low(norm(q)), first = low(norm(q).split(",")[0]);
  const st = low(r.street), stOk = !!st && (qn.indexOf(st) >= 0 || st.split(" ")[0].length > 3 && qn.indexOf(st.split(" ")[0]) >= 0);
  const numOk = !!r.num && new RegExp("(^|\\D)" + String(r.num).toLowerCase().replace(/[^0-9a-z]/g, "") + "($|\\D)").test(first);
  const townOk = (!!r.city && qn.indexOf(low(r.city)) >= 0) || (!!r.post && qn.indexOf(low(r.post)) >= 0);
  return stOk && numOk ? 3 : stOk ? 2 : townOk ? 1 : 0;
}
function geocode(q) {
  q = String(q || "").trim().slice(0, 200);
  if (!q) return null;
  const ck = "geo:" + low(norm(q)), hit = sget(ck);
  if (hit && hit.at > Date.now() - 864e5) return hit.r;
  const T = geoTries(q);
  let best = null, list = [];
  const take = (L, t, minFit) => {
    L.forEach(r => { const f = fit(r, q); if (f >= minFit && !list.some(x => x.lat === r.lat && x.lng === r.lng)) list.push(Object.assign({ f: f, t: t }, r)) });
    list.sort((a, b) => b.f - a.f); best = list[0] || null;
  };
  take(photon(T[0][0]), T[0][0], 2);
  if (!(best && best.f === 3)) take(nominatim(T[0][0]), T[0][0], 1);
  for (let i = 1; i < T.length && !(best && best.f >= 2); i++) take(photon(T[i][0]), T[i][0], T[i][1] === 2 ? 1 : 2);
  if (!best) { const N = nominatim(T[T.length - 1][0]); take(N, T[T.length - 1][0], 0) }
  const r = best ? { lat: best.lat, lng: best.lng, name: best.name, approx: best.f < 3 && !(best.nomi && best.t === T[0][0]), used: best.f >= 2 ? [best.street, best.num].filter(Boolean).join(" ") || best.name : best.t, list: list.slice(0, 5).map(x => ({ lat: x.lat, lng: x.lng, name: x.name })) } : null;
  if (r) sset(ck, { at: Date.now(), r: r }); // a miss is not kept: the services may only have been busy
  return r;
}
module.exports = { clockInRefusal, distM, weekDays, sendWeeks, tick, geocode, geoTries, fit, norm };
