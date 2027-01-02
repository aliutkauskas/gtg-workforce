/// <reference path="../pb_data/types.d.ts" />
// Phone reminders (Web Push) for the installed app.
//
// How it works, in short:
// - A phone that turns reminders on sends its push address here (POST /api/gtg/push/subscribe). It is kept in the
//   server-only collection "_push" with a random "pull key". The page hands that key to the service worker.
// - To remind someone, the text goes into the device's inbox here, and the push service (Apple, Google, Mozilla,
//   Microsoft) is asked to wake the phone. The wake-up carries no text at all. The service worker then fetches the
//   text from POST /api/gtg/push/pull with its pull key. So no reminder text ever passes through the push services.
// - The wake-up request is signed with this server's own VAPID key (ECDSA P-256, made here on first use, kept in
//   _sys/push). The signature is done below in plain JavaScript with BigInt, because the hooks have no crypto library
//   for it.
// - Push addresses are only accepted on the known push services (PUSH_HOSTS), so the server never posts to any other
//   address someone could slip in.

const L = require(`${__hooks}/gtg_lib.js`);

// ---------- P-256 (secp256r1) ----------
const P = BigInt("0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff");
const N = BigInt("0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551");
const B = BigInt("0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604b");
const GX = BigInt("0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296");
const GY = BigInt("0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5");
const Z = BigInt(0), ONE = BigInt(1), TWO = BigInt(2), THREE = BigInt(3), FOUR = BigInt(4), EIGHT = BigInt(8);
const md = (a, m) => { const r = a % m; return r < Z ? r + m : r };
function inv(a, m) { // extended Euclid
  let r0 = md(a, m), r1 = m, s0 = ONE, s1 = Z;
  while (r1 !== Z) { const q = r0 / r1; [r0, r1] = [r1, r0 - q * r1]; [s0, s1] = [s1, s0 - q * s1] }
  return md(s0, m);
}
// Jacobian points [X, Y, Z]; Z = 0 is the point at infinity.
function dbl(p) {
  const [x, y, z] = p; if (z === Z || y === Z) return [ONE, ONE, Z];
  const yy = md(y * y, P), s = md(FOUR * x * yy, P), zz = md(z * z, P);
  const m = md(THREE * (x - zz) * (x + zz), P); // a = -3
  const x3 = md(m * m - TWO * s, P), y3 = md(m * (s - x3) - EIGHT * yy * yy, P), z3 = md(TWO * y * z, P);
  return [x3, y3, z3];
}
function add(p, q) {
  if (p[2] === Z) return q; if (q[2] === Z) return p;
  const z1z1 = md(p[2] * p[2], P), z2z2 = md(q[2] * q[2], P);
  const u1 = md(p[0] * z2z2, P), u2 = md(q[0] * z1z1, P);
  const s1 = md(p[1] * q[2] * z2z2, P), s2 = md(q[1] * p[2] * z1z1, P);
  if (u1 === u2) return s1 === s2 ? dbl(p) : [ONE, ONE, Z];
  const h = md(u2 - u1, P), r = md(s2 - s1, P), hh = md(h * h, P), hhh = md(h * hh, P), v = md(u1 * hh, P);
  const x3 = md(r * r - hhh - TWO * v, P), y3 = md(r * (v - x3) - s1 * hhh, P), z3 = md(h * p[2] * q[2], P);
  return [x3, y3, z3];
}
function mul(k, pt) {
  let r = [ONE, ONE, Z], a = [pt[0], pt[1], ONE];
  const bits = k.toString(2);
  for (let i = 0; i < bits.length; i++) { r = dbl(r); if (bits[i] === "1") r = add(r, a) }
  return r;
}
function affine(p) { const zi = inv(p[2], P), zi2 = md(zi * zi, P); return [md(p[0] * zi2, P), md(p[1] * zi2 * zi, P)] }

// ---------- bytes and base64url ----------
const hex64 = n => { let h = n.toString(16); while (h.length < 64) h = "0" + h; return h };
function hexBytes(h) { const b = []; for (let i = 0; i < h.length; i += 2) b.push(parseInt(h.slice(i, i + 2), 16)); return b }
const A64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
function b64url(b) {
  let s = "";
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i] << 16) | ((b[i + 1] || 0) << 8) | (b[i + 2] || 0);
    s += A64[(n >> 18) & 63] + A64[(n >> 12) & 63] + (i + 1 < b.length ? A64[(n >> 6) & 63] : "") + (i + 2 < b.length ? A64[n & 63] : "");
  }
  return s;
}
const strB64 = s => b64url(Array.from(unescape(encodeURIComponent(s))).map(c => c.charCodeAt(0)));
// 256 random bits from the system's secure random source, as a number in [1, N-1].
function rand() {
  const h = $security.randomStringWithAlphabet(64, "0123456789abcdef") + $security.randomStringWithAlphabet(16, "0123456789abcdef");
  return md(BigInt("0x" + h), N - ONE) + ONE;
}

// ---------- the server's VAPID key ----------
function sysDoc(key) { const d = L.getDoc("_sys", key); return d || { rec: null, data: {} } }
function sysPut(cur, key, data) { const r = cur.rec || new Record($app.findCollectionByNameOrId("docs")); r.set("col", "_sys"); r.set("key", key); r.set("data", data); $app.save(r); cur.rec = r; cur.data = data }
function keys() {
  const cur = sysDoc("push");
  if (cur.data.d && cur.data.pub) return { d: BigInt("0x" + cur.data.d), pub: cur.data.pub, cur };
  const d = rand(), q = affine(mul(d, [GX, GY]));
  const pub = b64url([4].concat(hexBytes(hex64(q[0])), hexBytes(hex64(q[1]))));
  sysPut(cur, "push", Object.assign({}, cur.data, { d: hex64(d), pub, made: new Date().toISOString(), jwt: {} }));
  return { d, pub, cur };
}
function sign(input, d) { // ES256: r || s, 64 bytes
  const e = BigInt("0x" + $security.sha256(input)); // the JWT signing input is plain ASCII
  for (;;) {
    const k = rand(), r = md(affine(mul(k, [GX, GY]))[0], N); if (r === Z) continue;
    const s = md(inv(k, N) * (e + r * d), N); if (s === Z) continue;
    return b64url(hexBytes(hex64(r)).concat(hexBytes(hex64(s))));
  }
}
function appUrl() { return String($app.settings().meta.appURL || "").replace(/\/+$/, "") || "https://app.gtglobaleng.com" }
// One signed token per push service, reused for 12 hours (signing takes a moment in plain JavaScript).
function vapid(aud) {
  const k = keys(), now = Math.floor(Date.now() / 1000), c = (k.cur.data.jwt || {})[aud];
  if (c && c.exp - now > 3600) return "vapid t=" + c.t + ", k=" + k.pub;
  const exp = now + 12 * 3600;
  const body = strB64(JSON.stringify({ typ: "JWT", alg: "ES256" })) + "." + strB64(JSON.stringify({ aud, exp, sub: appUrl() }));
  const t = body + "." + sign(body, k.d);
  const jw = Object.assign({}, k.cur.data.jwt || {}); jw[aud] = { t, exp };
  sysPut(k.cur, "push", Object.assign({}, k.cur.data, { jwt: jw }));
  return "vapid t=" + t + ", k=" + k.pub;
}

// ---------- devices ----------
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /^(.+\.)?push\.apple\.com$/, /^updates\.push\.services\.mozilla\.com$/, /^(.+\.)?notify\.windows\.com$/];
function okEndpoint(u) {
  const t = String($os.getenv("GTG_PUSH_TEST") || ""); // local tests only: a stand-in push service, on the test copy
  if (t && String($os.getenv("GTG_ENV") || "").toLowerCase() === "test" && u.indexOf(t + "/") === 0) return true;
  const m = /^https:\/\/([a-z0-9.-]+)(:443)?\/[^\s]*$/i.exec(u); if (!m || u.length > 1000) return false;
  return PUSH_HOSTS.some(r => r.test(m[1].toLowerCase()));
}
const devices = () => $app.findRecordsByFilter("docs", "col = '_push'", "", 0, 0).map(r => ({ rec: r, key: r.getString("key"), data: L.parse(r) }));
function saveDev(rec, data) { rec.set("data", data); $app.save(rec) }

function subscribe(auth, b) {
  const ep = String((b && b.endpoint) || "");
  if (!okEndpoint(ep)) throw new BadRequestError("This browser's push service is not supported.");
  const ua = String((b && b.device) || "").slice(0, 80).replace(/[<>]/g, "");
  let d = devices().find(x => x.data.endpoint === ep);
  if (d && d.data.uid !== auth.id) { $app.delete(d.rec); d = null } // the same phone, now signed in as someone else
  const pull = $security.randomString(40);
  if (d) { saveDev(d.rec, Object.assign({}, d.data, { pull, at: new Date().toISOString(), device: ua, fails: 0 })); return { id: d.key, pull } }
  const mine = devices().filter(x => x.data.uid === auth.id).sort((a, b) => (a.data.at < b.data.at ? -1 : 1));
  while (mine.length >= 6) $app.delete(mine.shift().rec); // six phones or browsers per login is plenty
  const key = "pd" + Date.now().toString(36) + $security.randomString(8).toLowerCase();
  const r = new Record($app.findCollectionByNameOrId("docs")); r.set("col", "_push"); r.set("key", key);
  saveDev(r, { uid: auth.id, endpoint: ep, pull, at: new Date().toISOString(), device: ua, inbox: [], fails: 0 });
  return { id: key, pull };
}
function unsubscribe(auth, b) {
  const ep = String((b && b.endpoint) || ""), id = String((b && b.id) || "");
  devices().forEach(x => { if (x.data.uid === auth.id && ((ep && x.data.endpoint === ep) || (id && x.key === id))) $app.delete(x.rec) });
}
function dropUser(uid) { devices().forEach(x => { if (x.data.uid === uid) $app.delete(x.rec) }) }
function mine(auth) { return devices().filter(x => x.data.uid === auth.id).map(x => ({ id: x.key, device: x.data.device || "", at: x.data.at, last: x.data.last || "" })) }

// The service worker collects the waiting texts with its pull key. When nothing is new (two wake-ups, one pull),
// it gets the last text again so the phone can show it under the same tag instead of a blank notice.
function pull(b) {
  const id = String((b && b.id) || ""), k = String((b && b.k) || "");
  if (!/^pd[a-z0-9]{6,30}$/.test(id) || k.length !== 40) return { items: [] };
  const d = L.getDoc("_push", id); if (!d || d.data.pull !== k) return { items: [] };
  const inbox = d.data.inbox || [], fresh = inbox.filter(x => !x.seen);
  const out = fresh.length ? fresh : inbox.slice(-1).map(x => Object.assign({}, x, { again: true }));
  saveDev(d.rec, Object.assign({}, d.data, { inbox: inbox.map(x => Object.assign({}, x, { seen: true })).slice(-5), last: new Date().toISOString() }));
  return { items: out.map(x => ({ title: x.title, body: x.body, url: x.url, tag: x.tag, again: !!x.again })) };
}

// ---------- sending ----------
function wake(dev) {
  const u = dev.data.endpoint; if (!okEndpoint(u)) return "bad";
  const aud = u.match(/^(https?:\/\/[^/]+)/)[1];
  let res;
  try { res = $http.send({ url: u, method: "POST", timeout: 8, headers: { "TTL": "86400", "Urgency": "normal", "Content-Length": "0", "Authorization": vapid(aud) }, body: "" }) }
  catch (e) { return "error" }
  if (res.statusCode === 404 || res.statusCode === 410) return "gone";
  return res.statusCode >= 200 && res.statusCode < 300 ? "ok" : "error " + res.statusCode;
}
// msg: { title, body, url ("#page"), tag }. Returns how many devices were woken.
function toUsers(uids, msg) {
  if (!uids || !uids.length) return 0;
  const want = {}; uids.forEach(u => want[u] = 1);
  const users = {}; $app.findAllRecords("users").forEach(u => { if (want[u.id] && !u.getBool("disabled")) users[u.id] = 1 });
  const lg = L.getDoc("_sys", "langs"), langs = (lg && lg.data) || {};
  let n = 0;
  devices().forEach(dev => {
    if (!users[dev.data.uid]) return;
    const m = langs[dev.data.uid] === "lt" && msg.lt ? Object.assign({}, msg, msg.lt) : msg; // in the person's own language (Lithuanian or English)
    const item = { title: String(m.title || "GTG").slice(0, 80), body: String(m.body || "").slice(0, 240), url: /^#[a-z]{2,12}$/.test(msg.url || "") ? msg.url : "#", tag: String(msg.tag || "gtg").slice(0, 60), at: new Date().toISOString() };
    const data = Object.assign({}, dev.data, { inbox: (dev.data.inbox || []).filter(x => !(x.tag === item.tag && !x.seen)).concat([item]).slice(-5) });
    saveDev(dev.rec, data);
    const r = wake({ data });
    if (r === "gone" || r === "bad") { $app.delete(dev.rec); return }
    if (r === "ok") { n++; if (data.fails) saveDev(dev.rec, Object.assign({}, data, { fails: 0 })) }
    else { const f = (data.fails || 0) + 1; if (f >= 8) $app.delete(dev.rec); else saveDev(dev.rec, Object.assign({}, data, { fails: f })) }
  });
  return n;
}
function usersWhere(test) { return $app.findAllRecords("users").filter(u => !u.getBool("disabled") && test(u)).map(u => u.id) }
const workerUsers = wid => usersWhere(u => u.getString("role") === "worker" && u.getString("workerId") === wid);
const staffUsers = pid => usersWhere(u => ["superadmin", "admin", "manager"].indexOf(u.getString("role")) >= 0 && L.coHears(u.id, pid));
const anyDevices = () => $app.countRecords("docs", $dbx.hashExp({ col: "_push" })) > 0;

// ---------- reminders when something happens (called after a save; never blocks it) ----------
function afterSave(u, col, old, nw) {
  try {
    if (!anyDevices()) return;
    const fd = d => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(d || ""); return m ? +m[3] + " " + ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+m[2] - 1] : "" };
    const fdl = d => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(d || ""); return m ? m[2] + "-" + m[3] : "" };
    if (col === "jobs" && nw) {
      const was = (old && old.crew) || [], n = (nw.taskIds || []).length;
      (nw.crew || []).filter(w => was.indexOf(w) < 0).forEach(w => toUsers(workerUsers(w), { title: "New task for you", body: (nw.name || nw.stage || "Task") + (nw.stage ? " · " + nw.stage : "") + (n ? " · " + n + " circuit" + (n === 1 ? "" : "s") : ""), url: "#mywork", tag: "job-" + nw.id, lt: { title: "Jums nauja užduotis", body: (nw.name || nw.stage || "Užduotis") + (nw.stage ? " · " + nw.stage : "") + (n ? " · grandinių: " + n : "") } }));
    }
    if (col === "snags" && nw && nw.assignee && (!old || old.assignee !== nw.assignee) && nw.status !== "closed")
      toUsers(workerUsers(nw.assignee), { title: "Snag to fix", body: String(nw.title || "A snag was given to you"), url: "#mywork", tag: "snag-" + nw.id, lt: { title: "Defektas pataisyti", body: String(nw.title || "Jums priskirtas defektas") } });
    if (col === "issues" && nw && !old && u.role === "worker")
      toUsers(staffUsers(nw.projectId), { title: "Problem on site", body: (nw.raisedBy || u.name || "A worker") + ": " + String(nw.title || ""), url: "#progress", tag: "issue-" + nw.id, lt: { title: "Problema objekte" } });
    if (col === "hours" && nw && old && nw.status === "rejected" && old.status !== "rejected" && u.role !== "worker")
      toUsers(workerUsers(nw.workerId), { title: "Hours sent back", body: "Your hours for " + fd(nw.date) + " need a change" + (nw.note ? ": " + String(nw.note).slice(0, 120) : "."), url: "#hours", tag: "hrs-" + nw.date, lt: { title: "Valandos grąžintos", body: fdl(nw.date) + " valandas reikia pataisyti" + (nw.note ? ": " + String(nw.note).slice(0, 120) : ".") } });
    if (col === "flights" && nw && nw.workerId && (!old || old.date !== nw.date || old.to !== nw.to))
      toUsers(workerUsers(nw.workerId), { title: old ? "Flight changed" : "Flight booked for you", body: [nw.from, nw.to].filter(Boolean).join(" → ") + (nw.date ? " · " + fd(nw.date) : "") + (nw.airline ? " · " + nw.airline : ""), url: "#flights", tag: "fl-" + nw.id, lt: { title: old ? "Skrydis pakeistas" : "Jums užsakytas skrydis", body: [nw.from, nw.to].filter(Boolean).join(" → ") + (nw.date ? " · " + fdl(nw.date) : "") + (nw.airline ? " · " + nw.airline : "") } });
    if (col === "payslips" && nw && nw.workerId && nw.status === "paid" && (!old || old.status !== "paid"))
      toUsers(workerUsers(nw.workerId), { title: "Payment sent", body: "Your pay for " + String(nw.period || "") + " is on its way.", url: "#payslips", tag: "pay-" + nw.id, lt: { title: "Atlyginimas išsiųstas", body: "Jūsų atlyginimas už " + String(nw.period || "") + " jau pakeliui." } });
  } catch (e) { console.log("push after save failed", e) }
}

// ---------- scheduled reminders (every 15 minutes) ----------
function sentGet() { const c = sysDoc("pushsent"); return { cur: c, s: Object.assign({}, c.data.s || {}) } }
function sentSave(x, today) {
  const keep = {}; Object.keys(x.s).forEach(k => { if (x.s[k] >= addDays(today, -45)) keep[k] = x.s[k] });
  sysPut(x.cur, "pushsent", { s: keep, lastTick: new Date().toISOString() });
}
const addDays = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const LTM = ["sausio", "vasario", "kovo", "balandžio", "gegužės", "birželio", "liepos", "rugpjūčio", "rugsėjo", "spalio", "lapkričio", "gruodžio"];
const LTD = { "Passport": "Pasas", "Residence permit / visa": "Leidimas gyventi / viza", "Valtti card": "Valtti kortelė", "A1 certificate": "A1 pažyma" };
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
function tick(now) {
  if (!anyDevices()) return { skipped: "no devices" };
  const M = require(`${__hooks}/gtg_mail.js`);
  const local = M.vilnius(now || new Date()), today = local.toISOString().slice(0, 10), hh = local.getUTCHours(), dow = (local.getUTCDay() + 6) % 7; // Mon = 0
  const S = sentGet(), once = (k, f) => { if (S.s[k]) return; S.s[k] = today; f() };
  const out = { at: new Date().toISOString(), today, hh, clock: 0, sheets: 0, docs: 0, staff: 0 };
  const W = {}; L.listCol("workers").forEach(w => W[w.id] = w);
  const users = $app.findAllRecords("users").filter(u => !u.getBool("disabled"));
  const withDev = {}; devices().forEach(d => withDev[d.data.uid] = 1);
  const workersOn = users.filter(u => u.getString("role") === "worker" && withDev[u.id] && W[u.getString("workerId")] && W[u.getString("workerId")].status !== "left");

  // 1. Still clocked in after 11 hours (the clock-in time is the phone's own local time; close enough for Vilnius,
  //    Helsinki and Vienna).
  const nowMin = Date.parse(local.toISOString().slice(0, 16) + ":00Z");
  L.listCol("clocks").forEach(c => {
    if (c.out || !c.in || !/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(c.in)) return;
    const age = (nowMin - Date.parse(c.in.slice(0, 16) + ":00Z")) / 36e5;
    if (age < 11 || age > 48) return;
    once("co:" + c.id, () => { out.clock += toUsers(workerUsers(c.workerId), { title: "Still clocked in?", body: "You clocked in at " + c.in.slice(11, 16) + ". Clock out so your hours are right.", url: "#wdash", tag: "clock", lt: { title: "Vis dar dirbate?", body: "Atvykimą pažymėjote " + c.in.slice(11, 16) + ". Pažymėkite išvykimą, kad valandos būtų teisingos." } }) });
  });

  // 1b. Location checks during the shift (Alan, 19 Dec). A phone only reports where it is while the app is open, so a
  //     worker on a pinned site whose phone has not checked in for 90 minutes is asked to open the app (it checks on
  //     opening). After 3 hours without a check the office is told once.
  const PJ = {}; L.listCol("projects").forEach(p => { PJ[p.id] = p });
  const nowMs = (now || new Date()).getTime(), sOff = nowMin - nowMs; // phone local time (about Vilnius) minus UTC
  L.listCol("clocks").forEach(c => {
    if (c.out || !c.in || !/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(c.in)) return;
    const p = PJ[c.projectId]; if (!p || p.lat === undefined || p.lat === "") return;
    const inMs = Date.parse(c.in.slice(0, 16) + ":00Z") - sOff, age = (nowMs - inMs) / 6e4;
    if (age < 60 || age > 11 * 60) return;
    const last = c.seen && c.seen.at ? Date.parse(c.seen.at) : inMs, quiet = (nowMs - last) / 6e4;
    if (quiet >= 90) once("cc:" + c.id + ":" + Math.floor(age / 90), () => { out.clock += toUsers(workerUsers(c.workerId), { title: "Still on site?", body: "Open the app so it can check you are at " + (p.name || "the site") + ". Clock out on site when you leave.", url: "#wdash", tag: "clkchk", lt: { title: "Vis dar objekte?", body: "Atidarykite programėlę, kad ji patikrintų, ar esate objekte " + (p.name || "") + ". Išvykdami pažymėkite išvykimą objekte." } }) });
    if (quiet >= 180) once("cn:" + c.id + ":" + Math.floor(quiet / 180), () => {
      const w = W[c.workerId], nm = w ? ((w.first || "") + " " + (w.last || "")).trim() : "A worker", since = c.seen && c.seen.t ? c.seen.t.slice(11, 16) : c.in.slice(11, 16);
      out.staff += toUsers(staffUsers(c.projectId), { title: "No location check", body: nm + " (" + (p.name || "") + ") has not been checked on site since " + since + ". The app on their phone is closed or location is off.", url: "#clock", tag: "nochk-" + c.id, lt: { title: "Nėra vietos patikros", body: nm + " (" + (p.name || "") + ") nepatikrintas objekte nuo " + since + "." } });
    });
  });

  // 2. Timesheets. Weekly people (subcontractors): Friday 15:00 for this week, and 09:00 Monday to Wednesday if last
  //    week is still missing. Monthly people (employees): 15:00 on the last working day, and 09:00 on the 1st to the
  //    10th while last month is missing. Approved leave covering the whole period counts as done.
  const H = L.listCol("hours").filter(h => h.status === "pending" || h.status === "approved"), LV = L.listCol("leave").filter(l => l.status === "approved");
  const has = (wid, from, to) => H.some(h => h.workerId === wid && h.date >= from && h.date <= to) || LV.some(l => l.workerId === wid && l.from <= from && l.to >= to);
  const mon = addDays(today, -dow), fri = addDays(mon, 4), lmon = addDays(mon, -7), lfri = addDays(lmon, 4);
  const y = local.getUTCFullYear(), m = local.getUTCMonth();
  const mFrom = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10), mTo = new Date(Date.UTC(y, m + 1, 0)).toISOString().slice(0, 10);
  const pFrom = new Date(Date.UTC(y, m - 1, 1)).toISOString().slice(0, 10), pTo = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  let lastWd = mTo; while (((new Date(lastWd + "T00:00:00Z").getUTCDay() + 6) % 7) > 4) lastWd = addDays(lastWd, -1);
  workersOn.forEach(u => {
    const w = W[u.getString("workerId")], wid = w.id, first = w.first || u.getString("name") || "";
    const send = (k, body, lt) => once(k + ":" + wid, () => { out.sheets += toUsers([u.id], { title: "Timesheet", body, url: "#hours", tag: "sheet", lt: { title: "Žiniaraštis", body: lt } }) });
    if (w.kind === "subcontractor") {
      if (dow === 4 && hh >= 15 && hh < 18 && !(w.start && w.start > fri) && !has(wid, mon, fri)) send("wk:" + mon, "Hi " + first + ", send this week's hours before the weekend.", "Labas, " + first + ", atsiųskite šios savaitės valandas prieš savaitgalį.");
      if (dow <= 2 && hh >= 9 && hh < 12 && !(w.start && w.start > lfri) && !has(wid, lmon, lfri)) send("wkl:" + lmon + ":" + today, "Last week's hours are still missing. Please send them today.", "Trūksta praėjusios savaitės valandų. Atsiųskite jas šiandien.");
    } else {
      if (today === lastWd && hh >= 15 && hh < 18 && !(w.start && w.start > mTo) && !H.some(h => h.workerId === wid && h.date >= mFrom && h.date <= mTo) && !has(wid, mFrom, mTo)) send("mo:" + mFrom, "Hi " + first + ", send your " + MONTHS[m] + " timesheet today.", "Labas, " + first + ", šiandien atsiųskite " + LTM[m] + " žiniaraštį.");
      if (+today.slice(8, 10) <= 10 && hh >= 9 && hh < 12 && !(w.start && w.start > pTo) && !has(wid, pFrom, pTo)) send("mol:" + pFrom + ":" + today, "Your " + MONTHS[(m + 11) % 12] + " timesheet is still missing. Please send it so your pay is on time.", "Trūksta jūsų " + LTM[(m + 11) % 12] + " žiniaraščio. Atsiųskite jį, kad atlyginimas būtų laiku.");
    }
  });

  // 3. Own documents (passport, permit, Valtti, A1, uploaded documents): 30, 7 and 1 days before, and on the day. 09:00.
  if (hh >= 9 && hh < 12) {
    const items = M.expiryItems(today, false);
    workersOn.forEach(u => {
      const wid = u.getString("workerId");
      items.filter(i => i.workerId === wid && [30, 7, 1, 0].indexOf(i.d) >= 0).forEach(i => once("ex:" + wid + ":" + i.what + ":" + i.date + ":" + i.d, () => {
        out.docs += toUsers([u.id], { title: i.what + (i.d === 0 ? " expires today" : " expires in " + i.d + " day" + (i.d === 1 ? "" : "s")), body: "Please start the renewal and upload the new one in the app, or tell the office.", url: "#docs", tag: "ex-" + i.what, lt: { title: (LTD[i.what] || i.what) + (i.d === 0 ? ": galioja paskutinę dieną" : ": baigia galioti po " + i.d + " d."), body: "Pradėkite atnaujinimą ir įkelkite naują dokumentą programėlėje arba praneškite biurui." } });
      }));
    });
    // 4. The office: one short morning note when hours wait for approval or documents expire this week.
    const staff = users.filter(u => ["superadmin", "admin", "manager"].indexOf(u.getString("role")) >= 0 && withDev[u.id]);
    if (staff.length && dow <= 4) {
      const pend = L.listCol("hours").filter(h => h.status === "pending").length, exp = items.filter(i => i.d >= 0 && i.d <= 7).length;
      const parts = []; if (pend) parts.push(pend + " hour entr" + (pend === 1 ? "y waits" : "ies wait") + " for approval"); if (exp) parts.push(exp + (exp === 1 ? " document expires" : " documents expire") + " within a week");
      if (parts.length) staff.forEach(u => once("am:" + u.id + ":" + today, () => { out.staff += toUsers([u.id], { title: "Good morning", body: parts.join(" · "), url: "#dash", tag: "am", lt: { title: "Labas rytas", body: [pend ? "patvirtinimo laukia valandų įrašų: " + pend : "", exp ? "per savaitę baigia galioti dokumentų: " + exp : ""].filter(Boolean).join(" · ") } }) }));
    }
  }
  sentSave(S, today);
  return out;
}

module.exports = { staffUsers, workerUsers, keys, subscribe, unsubscribe, dropUser, mine, pull, toUsers, afterSave, tick, okEndpoint, sign, affine, mul, GX, GY, b64url };
