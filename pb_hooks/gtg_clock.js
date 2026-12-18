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
// Address search for the site pin. OpenStreetMap does not know every house number, so when the full address finds
// nothing it tries again without the postcode, without the house number, and then only the town; the answer says
// when it is only near the place (approx), so the office clicks the exact building on the map.
function nomi(q) {
  const res = $http.send({ url: "https://nominatim.openstreetmap.org/search?format=json&addressdetails=0&limit=5&q=" + encodeURIComponent(q), method: "GET", timeout: 15, headers: { "User-Agent": "GTG-workforce/1.0", "Accept-Language": "en,lt,fi" } });
  if (res.statusCode !== 200) throw new BadRequestError("The address search is busy. Try again in a minute, or click the map.");
  let j = []; try { j = JSON.parse(toString(res.body)) } catch (_) { j = [] }
  return (Array.isArray(j) ? j : []).map(r => ({ lat: +(+r.lat).toFixed(6), lng: +(+r.lon).toFixed(6), name: String(r.display_name || "").slice(0, 200) })).filter(r => isFinite(r.lat) && isFinite(r.lng));
}
function geoTries(q) {
  const parts = q.split(",").map(x => x.trim()).filter(Boolean);
  const noPost = parts.map(x => x.replace(/\b(LT-?)?\d{4,6}\b/gi, "").replace(/\s+/g, " ").trim()).filter(Boolean);
  const noNum = noPost.map((x, i) => (i === 0 ? x.replace(/\s*\d+[a-zA-Z]?(\s*[-\/]\s*\d+)?\s*$/, "").replace(/^\d+[a-zA-Z]?\s+/, "").trim() : x)).filter(Boolean);
  const town = noPost.length > 1 ? noPost.slice(1) : [];
  const post = parts.map(x => (/\b\d{4,6}\b/.exec(x) || [""])[0]).filter(Boolean)[0];
  const T = [[q, 0], [noPost.join(", "), 0], [noNum.join(", "), 1], [post && town.length ? post + ", " + town.join(", ") : "", 1], [town.join(", "), 1]];
  const seen = {}; return T.filter(t => t[0] && !seen[t[0].toLowerCase()] && (seen[t[0].toLowerCase()] = 1));
}
function geocode(q) {
  q = String(q || "").trim().slice(0, 200);
  if (!q) return null;
  const T = geoTries(q);
  for (let i = 0; i < T.length; i++) {
    if (i) sleep(1100); // OpenStreetMap asks for at most one search a second
    const L2 = nomi(T[i][0]);
    if (L2.length) return { lat: L2[0].lat, lng: L2[0].lng, name: L2[0].name, approx: !!T[i][1], used: T[i][0], list: L2 };
  }
  return null;
}
module.exports = { clockInRefusal, distM, weekDays, sendWeeks, tick, geocode, geoTries };
