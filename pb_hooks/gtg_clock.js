// GTG: clock in and out on the server.
// 1. Clock in only on site: a project with a site pin (projects.lat, lng, radius) refuses a worker's clock-in from
//    elsewhere or without a location (the page checks the same; this is the check that counts).
// 2. Weekly timesheets: clocking out no longer sends a day. A week of clocked days goes as one timesheet; a week the
//    worker did not send is sent for them on Monday morning (Vilnius), as pending timesheet days.
// 3. Finding a site address on the map (OpenStreetMap Nominatim), for the office only.
// 4. Catching a worker who leaves while clocked in (Alan, 19 Dec): while the app is open the phone sends its position
//    every few minutes (POST /api/gtg/clock/ping); the server keeps the last check (clocks.seen) and every time the
//    worker was outside the site area (clocks.aways) and tells the office by phone the moment someone leaves. A phone
//    that has not checked in for a while is asked to (gtg_push.js). Clocking out is allowed only on site; a worker who
//    has left must come back, or the office closes the shift.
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

// Why a worker's clock-out is refused (only on site, Alan 19 Dec), or "" when it is fine.
function clockOutRefusal(project, loc) {
  const w = clockInRefusal(project, loc);
  if (!w) return "";
  return /^Turn on/.test(w) ? "Turn on location to clock out: this site checks that you are there." : w.replace("Clock in when you arrive on site.", "Clock out on site. If you have left, ask the office to close your shift.");
}
// Where a reading is against the project's site: st 'on', 'off', 'none' (no location) or '' (no pin), m metres.
function whereOf(project, loc) {
  if (!project || project.lat === undefined || project.lat === "" || !isFinite(+project.lat) || !isFinite(+project.lng)) return { st: "", m: 0 };
  if (!loc || !isFinite(+loc.lat) || !isFinite(+loc.lng)) return { st: "none", m: 0 };
  const m = distM({ lat: +project.lat, lng: +project.lng }, { lat: +loc.lat, lng: +loc.lng });
  return { st: m <= (+project.radius || 300) + Math.min(+loc.acc || 0, 150) ? "on" : "off", m };
}
const SRV = ["seen", "aways"]; // clock fields only the server writes
const CLK_T = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const near = t => CLK_T.test(String(t || "")) && Math.abs(Date.parse(t + ":00Z") - Date.now()) <= (14 * 60 + 15) * 60000;
function cleanLoc(b) {
  if (!b || b.lat === undefined || b.lat === null || b.lat === "") return null;
  const lat = +b.lat, lng = +b.lng, acc = Math.max(0, Math.min(100000, Math.round(+b.acc || 0)));
  if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat: +lat.toFixed(5), lng: +lng.toFixed(5), acc };
}
// Save one location reading on a worker's open shift. why: '' (check during the shift) or 'out' (a refused clock-out).
function note(key, loc, t, why) {
  const ex = L.getDoc("clocks", key); if (!ex || ex.data.out) return null;
  const c = ex.data, p = L.getDoc("projects", c.projectId), x = whereOf(p && p.data, loc);
  const at = new Date().toISOString(), tt = near(t) ? t : "";
  const A = Array.isArray(c.aways) ? c.aways.slice(-30) : [];
  const cur = A.length && !A[A.length - 1].to ? A[A.length - 1] : null;
  let left = false;
  if (x.st === "off") {
    if (cur) cur.m = Math.max(+cur.m || 0, x.m);
    else { A.push({ from: at, t: tt, m: x.m }); left = true }
  } else if (x.st === "on" && cur) { cur.to = at; cur.tt = tt }
  c.seen = Object.assign({ at, t: tt, st: x.st, m: x.m }, loc || {}, why ? { why } : {});
  c.aways = A;
  ex.rec.set("data", c); $app.save(ex.rec);
  L.broadcast("clocks", key, false);
  if (left) {
    try {
      const P = require(`${__hooks}/gtg_push.js`), w = L.getDoc("workers", c.workerId), nm = w ? ((w.data.first || "") + " " + (w.data.last || "")).trim() : "A worker", pn = p ? p.data.name || "" : "";
      const d = x.m >= 1000 ? (Math.round(x.m / 100) / 10) + " km" : x.m + " m";
      if (A.length === 1) mailOffice(c.projectId, "Left site while clocked in: " + nm + (pn ? " · " + pn : ""), "Left site while clocked in", [esc(nm) + " is " + d + " from " + esc(pn) + (why === "out" ? " and tried to clock out there" : "") + ". Still clocked in since " + esc(String(c.in || "").slice(11, 16)) + ".", "Close the shift on Clock in / out if they have gone home."]);
      P.toUsers(P.staffUsers(c.projectId), { title: "Left site while clocked in", body: nm + " is " + d + " from " + pn + (why === "out" ? " and tried to clock out there." : ".") + " Still clocked in since " + String(c.in || "").slice(11, 16) + ".", url: "#clock", tag: "away-" + key, lt: { title: "Išėjo iš objekto nepažymėjęs išvykimo", body: nm + ": " + d + " nuo objekto " + pn + ". Atvykimas pažymėtas " + String(c.in || "").slice(11, 16) + "." } });
    } catch (e) { console.log("away alert failed", e) }
  }
  return { st: x.st, m: x.m, left };
}
const esc = x => String(x == null ? "" : x).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
// Email the office (owner, admins, HR). Never throws; email is off on the test copy.
function mailOffice(pid, subject, title, paras) {
  try {
    const M = require(`${__hooks}/gtg_mail.js`);
    if (M.isTest()) return 0;
    const url = String($app.settings().meta.appURL || "").replace(/\/+$/, "") + "/#clock";
    const to = $app.findRecordsByFilter("users", "(role = 'superadmin' || role = 'admin' || role = 'manager') && disabled = false", "", 30, 0).filter(r => L.coHears(r.id, pid)).map(r => r.email()).filter(x => /@/.test(x));
    let n = 0;
    to.forEach(a => { try { M.send(a, subject, M.shell(title, paras, "Open Clock in / out", url)); n++ } catch (_) { } });
    return n;
  } catch (e) { console.log("clock email failed", e); return 0 }
}
// Every 15 minutes: open shifts on a pinned site. A phone only reports where it is while the app is open, so a worker
// whose phone has not checked in for 90 minutes is asked to open the app (phone reminder, when they turned reminders on).
// After 3 hours without a check the office is told by phone and email, once per 3 hours. Runs whether or not anyone
// turned phone reminders on (the office email does not need it).
function checks(now) {
  const P = require(`${__hooks}/gtg_push.js`), M = require(`${__hooks}/gtg_mail.js`);
  const nowMs = (now || new Date()).getTime(), local = M.vilnius(now || new Date());
  const sOff = Date.parse(local.toISOString().slice(0, 16) + ":00Z") - nowMs; // phone local time (about Vilnius) minus UTC
  const PJ = {}; L.listCol("projects").forEach(p => { PJ[p.id] = p });
  const W = {}; L.listCol("workers").forEach(w => { W[w.id] = w });
  const sd = L.getDoc("_sys", "clockchk"), sent = Object.assign({}, (sd && sd.data.s) || {}), out = { asked: 0, office: 0 };
  const once = (k, f) => { if (sent[k]) return; sent[k] = new Date(nowMs).toISOString().slice(0, 10); f() };
  L.listCol("clocks").forEach(c => {
    if (c.out || !c.in || !CLK_T.test(String(c.in).slice(0, 16))) return;
    const p = PJ[c.projectId]; if (!p || p.lat === undefined || p.lat === "") return;
    const inMs = Date.parse(c.in.slice(0, 16) + ":00Z") - sOff, age = (nowMs - inMs) / 6e4;
    if (age < 60 || age > 14 * 60) return;
    const last = c.seen && c.seen.at ? Date.parse(c.seen.at) : inMs, quiet = (nowMs - last) / 6e4;
    const w = W[c.workerId], nm = w ? ((w.first || "") + " " + (w.last || "")).trim() : "A worker", pn = p.name || "";
    if (quiet >= 90) once("cc:" + c.id + ":" + Math.floor(age / 90), () => { out.asked += P.toUsers(P.workerUsers(c.workerId), { title: "Still on site?", body: "Open the app so it can check you are at " + (pn || "the site") + ". Clock out on site when you leave.", url: "#wdash", tag: "clkchk", lt: { title: "Vis dar objekte?", body: "Atidarykite programėlę, kad ji patikrintų, ar esate objekte " + pn + ". Išvykdami pažymėkite išvykimą objekte." } }) });
    if (quiet >= 180) once("cn:" + c.id + ":" + Math.floor(quiet / 180), () => {
      const since = c.seen && c.seen.t ? c.seen.t.slice(11, 16) : c.in.slice(11, 16), ever = !!(c.seen && c.seen.at);
      const body = nm + " (" + pn + ") has not been checked on site since " + since + (ever ? "" : " (no check since clocking in)") + ". The app on their phone is closed or location is off, so we can't tell if they are still there.";
      P.toUsers(P.staffUsers(c.projectId), { title: "No location check", body, url: "#clock", tag: "nochk-" + c.id, lt: { title: "Nėra vietos patikros", body: nm + " (" + pn + ") nepatikrintas objekte nuo " + since + "." } });
      out.office += mailOffice(c.projectId, "No location check: " + nm + (pn ? " · " + pn : ""), "No location check", [esc(body), "Call them, or close the shift on Clock in / out if they have left."]);
    });
  });
  const keep = {}; const cut = new Date(nowMs - 20 * 864e5).toISOString().slice(0, 10);
  Object.keys(sent).forEach(k => { if (sent[k] >= cut) keep[k] = sent[k] });
  const r = sd ? sd.rec : new Record($app.findCollectionByNameOrId("docs")); r.set("col", "_sys"); r.set("key", "clockchk"); r.set("data", { s: keep, last: new Date(nowMs).toISOString() }); $app.save(r);
  return out;
}

// A worker's phone reports where it is while the shift is open.
function ping(u, b) {
  if (!u || u.role !== "worker" || u.ro || !u.workerId) throw new ForbiddenError("Only a worker's phone sends this.");
  const open = L.listCol("clocks").filter(c => c.workerId === u.workerId && !c.out).sort((a, b2) => (a.in < b2.in ? 1 : -1))[0];
  if (!open) return { open: false };
  const r = note(open.id, cleanLoc(b), String((b && b.t) || ""), b && b.out ? "out" : "");
  return Object.assign({ open: true }, r || {});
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
const norm = q => String(q || "").replace(/[\u2013\u2014]/g, "-").replace(/([a-zà-žA-ZÀ-Ž]{3,})(\d+[a-zA-Z]?)\b/g, "$1 $2").replace(/(\d+[a-zA-Z]?)\s*-\s*\d+[a-zA-Z]?/g, "$1").replace(/\bpr\.\s*/gi, "prospektas ").replace(/\b([A-ZĄČĘĖĮŠŲŪŽ][\wąčęėįšųūž]+) g\.\s*/g, "$1 gatvė ").replace(/\s+/g, " ").trim();
const low = x => { let t = String(x || "").toLowerCase(); try { t = t.normalize("NFD").replace(/[\u0300-\u036f]/g, "") } catch (_) { } return t };
const sget = k => { try { return JSON.parse($app.store().get(k) || "null") } catch (_) { return null } };
const sset = (k, v) => $app.store().set(k, JSON.stringify(v));
function getJson(url) {
  let res; try { res = $http.send({ url: url, method: "GET", timeout: 12, headers: { "User-Agent": GEO_UA, "Accept-Language": "en,lt,fi" } }) } catch (_) { return { status: 0, j: null } }
  let j = null; try { j = JSON.parse(toString(res.body)) } catch (_) { }
  return { status: res.statusCode, j: j };
}
// Photon search; bb = [west, south, east, north] keeps answers inside the typed town or postcode area.
function photon(q, bb) {
  const now = Date.now();
  if ((sget("geoPhotBlock") || 0) > now) return [];
  const wait = (sget("geoPhotAt") || 0) + 600 - now; if (wait > 0) sleep(Math.min(wait, 700));
  sset("geoPhotAt", Date.now());
  const r = getJson("https://photon.komoot.io/api/?limit=8&q=" + encodeURIComponent(q) + (bb ? "&bbox=" + bb.map(x => x.toFixed(4)).join(",") : ""));
  if (r.status !== 200) { sset("geoPhotBlock", Date.now() + 120000); return [] }
  const F = r.j && Array.isArray(r.j.features) ? r.j.features : [];
  return F.map(f => {
    const p = f.properties || {}, c = (f.geometry || {}).coordinates || [];
    const street = p.street || (p.type === "street" ? p.name : "");
    const town = p.city || p.town || p.village || p.locality || p.district || "";
    const name = [p.name && p.name !== street ? p.name : "", [street, p.housenumber].filter(Boolean).join(" "), [p.postcode, town].filter(Boolean).join(" "), p.country].filter(Boolean).join(", ");
    return { lat: +(+c[1]).toFixed(6), lng: +(+c[0]).toFixed(6), name: name.slice(0, 200), street: street, num: p.housenumber || "", city: town, county: p.county || "", post: p.postcode || "", type: p.type || "", pname: p.name || "", ext: p.extent || null };
  }).filter(x => isFinite(x.lat) && isFinite(x.lng));
}
function nominatim(q) {
  const now = Date.now();
  if ((sget("geoNomiBlock") || 0) > now) return [];
  const wait = (sget("geoNomiAt") || 0) + 1100 - now; if (wait > 0) sleep(Math.min(wait, 1500));
  sset("geoNomiAt", Date.now());
  const r = getJson("https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=5&q=" + encodeURIComponent(q));
  if (r.status !== 200) { sset("geoNomiBlock", Date.now() + 15 * 60000); return [] }
  return (Array.isArray(r.j) ? r.j : []).map(x => { const a = x.address || {}; return { lat: +(+x.lat).toFixed(6), lng: +(+x.lon).toFixed(6), name: String(x.display_name || "").slice(0, 200), street: a.road || "", num: a.house_number || "", city: a.city || a.town || a.village || a.municipality || "", county: a.county || "", post: a.postcode || "", type: x.addresstype || x.type || "", pname: x.name || "", nomi: 1, ext: Array.isArray(x.boundingbox) && x.boundingbox.length === 4 ? [+x.boundingbox[2], +x.boundingbox[1], +x.boundingbox[3], +x.boundingbox[0]] : null } }).filter(x => isFinite(x.lat) && isFinite(x.lng));
}
const COUNTRY = /^(finland|suomi|lithuania|lietuva|italy|italia|sweden|sverige|norway|norge|estonia|eesti|latvia|latvija|poland|polska|germany|deutschland|austria|österreich|denmark|danmark|netherlands|nederland|belgium|france|spain|españa)$/i;
// What was typed: the street line, the house number, the postcode, the town words and the country.
function parseAddr(q) {
  q = norm(q);
  const parts = q.split(",").map(x => x.trim()).filter(Boolean);
  let country = "";
  for (let i = parts.length - 1; i > 0; i--) if (COUNTRY.test(parts[i])) { country = country || parts[i]; parts.splice(i, 1) }
  const post = (/\b(?:LT-?)?(\d{4,6})\b/i.exec(parts.slice(1).join(" ") || "") || /\b(?:LT-?)?(\d{5})\b/i.exec(q) || [])[1] || "";
  const clean = x => x.replace(/\b(?:LT-?)?\d{4,6}\b/gi, "").replace(/\s+/g, " ").trim();
  let street = parts.length > 1 ? clean(parts[0]) : "", town = parts.length > 1 ? parts.slice(1).map(clean).filter(Boolean).join(", ") : clean(parts[0] || "");
  if (!street && parts.length === 1 && /\d/.test(parts[0]) && !post) { street = parts[0]; town = "" }
  const num = (/(\d+[a-zA-Z]?)\s*$/.exec(street) || /^(\d+[a-zA-Z]?)\s/.exec(street) || [])[1] || "";
  const sname = street.replace(/\s*\d+[a-zA-Z]?\s*$/, "").replace(/^\d+[a-zA-Z]?\s+/, "").trim();
  return { q, street, sname, num, post, town, country };
}
const has = (hay, needle) => !!needle && low(hay).indexOf(low(needle)) >= 0;
// The town or postcode area as a point and a box around it, so a street of the same name elsewhere is never taken.
function findArea(A) {
  const key = "geoA:" + low([A.post, A.town, A.country].join("|")), c = sget(key);
  if (c && c.at > Date.now() - 7 * 864e5) return c.a;
  const a = findArea0(A);
  if (a) sset(key, { at: Date.now(), a: a });
  return a;
}
function findArea0(A) {
  const tries = [];
  if (A.post) tries.push([A.post, A.town, A.country].filter(Boolean).join(", "));
  if (A.post) tries.push([A.post, A.country].filter(Boolean).join(", "));
  if (A.town) tries.push([A.town, A.country].filter(Boolean).join(", "));
  const t1 = A.town.split(",")[0].split(" ").slice(0, 2).join(" ");
  if (t1 && t1 !== A.town) tries.push([t1, A.country].filter(Boolean).join(", "));
  // Photon first; Nominatim when Photon gives nothing (busy or blocked)
  const look = t => { const L = photon(t); return L.length ? L : nominatim(t) };
  let fallback = null;
  for (const t of tries) {
    const L = look(t).filter(r => /^(city|town|village|locality|district|postcode|county|state|other)$/.test(r.type) || (!r.street && !r.num));
    const byPost = A.post && L.find(r => r.post === A.post || (r.pname === A.post));
    const byTown = A.town && L.find(r => has(A.town, r.pname) || has(A.town, r.city) || has(r.pname, A.town.split(",")[0]));
    if (!byPost && byTown && !fallback) fallback = { ok: byTown, t: t };
    const ok = byPost || (!A.post && byTown) || null;
    if (ok) return box(ok, t);
  }
  return fallback ? box(fallback.ok, fallback.t) : null;
}
function box(ok, t) {
  const e = ok.ext; // [west, north, east, south] when the place has an outline
  const pad = 0.08;
  const bb = e && e.length === 4 ? [Math.min(e[0], e[2]) - pad, Math.min(e[1], e[3]) - pad, Math.max(e[0], e[2]) + pad, Math.max(e[1], e[3]) + pad] : [ok.lng - 0.35, ok.lat - 0.2, ok.lng + 0.35, ok.lat + 0.2];
  return { lat: ok.lat, lng: ok.lng, name: ok.name, bb: bb, by: t };
}
function fit(r, A) {
  const stOk = !!r.street && !!A.sname && (low(r.street) === low(A.sname) || has(A.sname, r.street) || has(r.street, A.sname));
  const numOk = stOk && !!r.num && !!A.num && low(String(r.num).replace(/\s/g, "")) === low(A.num);
  const townOk = (A.post && r.post === A.post) || (A.town && (has(A.town, r.city) || has(A.town, r.county)));
  return numOk ? 3 : stOk ? 2 : townOk ? 1 : 0;
}
const inBox = (r, bb) => !bb || (r.lng >= bb[0] && r.lng <= bb[2] && r.lat >= bb[1] && r.lat <= bb[3]);
function geocode(q) {
  q = String(q || "").trim().slice(0, 200);
  if (!q) return null;
  const ck = "geo2:" + low(norm(q)), hit = sget(ck);
  if (hit && hit.at > Date.now() - 864e5) return hit.r;
  const A = parseAddr(q);
  const area = A.town || A.post ? findArea(A) : null;
  const bb = area ? area.bb : null;
  let list = [];
  const take = L => L.forEach(r => {
    if (!inBox(r, bb)) return; // another town: never
    if (!bb && (A.town || A.post) && !((A.post && r.post === A.post) || has(r.name, A.town.split(",")[0].split(" ")[0]))) return; // no area found: the answer must name the town
    const f = fit(r, A);
    if (f >= 2 && !list.some(x => x.lat === r.lat && x.lng === r.lng)) list.push(Object.assign({ f: f }, r));
  });
  if (A.sname) {
    take(photon([A.street, A.town, A.country].filter(Boolean).join(", "), bb));
    if (!list.some(x => x.f === 3)) take(nominatim([A.street, A.post, A.town, A.country].filter(Boolean).join(", ")));
    if (!list.length) take(photon([A.sname, A.town].filter(Boolean).join(", "), bb));
  }
  list.sort((a, b) => b.f - a.f);
  const best = list[0];
  let r = null;
  if (best) r = { lat: best.lat, lng: best.lng, name: best.name, approx: best.f < 3, used: best.f === 3 ? best.name : [best.street, best.city].filter(Boolean).join(", ") + " (the street; house " + (A.num || "?") + " is not on the map)", list: list.slice(0, 5).map(x => ({ lat: x.lat, lng: x.lng, name: x.name })) };
  else if (area) r = { lat: area.lat, lng: area.lng, name: area.name, approx: true, used: area.by, list: [] };
  if (r) sset(ck, { at: Date.now(), r: r }); // a miss is not kept: the services may only have been busy
  return r;
}
module.exports = { clockInRefusal, clockOutRefusal, whereOf, note, ping, cleanLoc, SRV, checks, mailOffice, distM, weekDays, sendWeeks, tick, geocode, parseAddr, findArea, fit, norm, photon };
