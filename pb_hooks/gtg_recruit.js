/// <reference path="../pb_data/types.d.ts" />
// Recruitment: the public "apply for work" form (web/apply.html) and tidying up afterwards.
//   settings/apply { on }   the office turns the form on or off; off means nothing is accepted
//   cands/<id>              one person: details, files (their CV first), status new | talk | hired | rejected
// Anyone on the internet can send this form, so everything is checked here: which files, how big, how many, how often.
const L = require(`${__hooks}/gtg_lib.js`);
const MAIL = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;
const ONE = 10 * 1024 * 1024, CERTS = 4;
const HOUR = 10, DAY = 200; // tries: per address an hour (a crew may share one Wi-Fi), and in all a day
const KEEP = 365; // days; the form says "up to 12 months"
const clean = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u0009\u000b-\u001f\u007f<>]/g, " ").replace(/=/g, "-").replace(/javascript:/gi, "javascript ").trim().slice(0, n);
const ymd = (d) => d.toISOString().slice(0, 10);

function isOn() { const s = L.getDoc("settings", "apply"); return !!(s && s.data.on === "1") }
function info() { const c = L.getDoc("settings", "company"), d = c ? c.data : {}; return { on: isOn(), name: d.name || "GTGlobal Engineering", email: d.email || "" } }
function quota(ip) {
  const s = $app.store(), now = Date.now(), day = new Date().toISOString().slice(0, 10); let m = {};
  try { m = JSON.parse(s.get("gtg-apply") || "{}") || {} } catch (_) { }
  if (m.day !== day) m = { day, n: 0, ip: {} };
  const L1 = (m.ip[ip] || []).filter((t) => now - t < 3600000);
  if (L1.length >= HOUR || m.n >= DAY) throw new TooManyRequestsError("Too many applications from here. Please try again later.");
  L1.push(now); m.ip[ip] = L1; m.n++; s.set("gtg-apply", JSON.stringify(m));
}
// What the file is, not what it is called. The same rule as files on an invoice email (gtg_mail.js extraFiles).
function store(file, fs, col) {
  const name = clean(file.originalName || "file", 120).replace(/[\/\\]/g, "_"), ext = (/\.([a-z0-9]+)$/i.exec(name) || ["", ""])[1].toLowerCase();
  const bad = () => new BadRequestError("Please use a PDF, a Word file (.docx) or a photo.");
  if (!/^(pdf|docx|jpe?g|png|webp|gif|heic|heif)$/.test(ext)) throw bad();
  if (file.size > ONE) throw new BadRequestError("A file is too big. Use files under 10 MB.");
  const r = new Record(col); r.set("file", file); r.set("owner", "");
  try { $app.save(r) } catch (_) { throw bad() }
  const type = String(fs.attributes(r.baseFilesPath() + "/" + r.getString("file")).contentType || "").toLowerCase();
  const ok = ext === "pdf" ? type.indexOf("application/pdf") === 0 : ext === "docx" ? type.indexOf("application/zip") === 0 || type.indexOf("application/vnd.openxmlformats-officedocument.wordprocessingml") === 0 : type.indexOf("image/") === 0 && type.indexOf("svg") < 0;
  if (!ok) { try { $app.delete(r) } catch (_) { } throw bad() }
  return { rec: r, f: { fileUrl: "/_blob/" + r.id, fileName: name, fileType: ext === "docx" ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : type.split(";")[0] } };
}
function apply(e) {
  if (!isOn()) throw new BadRequestError("We are not taking applications right now.");
  const b = e.requestInfo().body || {};
  if (String(b.website || "").trim()) return { ok: true }; // a field people don't see: only a robot fills it in
  const d = { first: clean(b.first, 60), last: clean(b.last, 60), phone: clean(b.phone, 30), email: clean(b.email, 120), trade: clean(b.trade, 60), nat: clean(b.nat, 60), note: clean(b.note, 1500) };
  if (!d.first || !d.last || !d.phone || !d.trade) throw new BadRequestError("Please fill in your name, phone and what work you do.");
  if (!MAIL.test(d.email)) throw new BadRequestError("Check your email address.");
  if (String(b.agree) !== "1") throw new BadRequestError("Please tick the box to agree.");
  const y = parseInt(b.years, 10); if (y >= 0 && y <= 60) d.years = y;
  if (/^20\d\d-\d\d-\d\d$/.test(String(b.canStart || ""))) d.canStart = String(b.canStart);
  const get = (k) => { try { return e.findUploadedFiles(k) || [] } catch (_) { return [] } };
  const cv = get("cv"), ce = get("certs");
  if (!cv.length) throw new BadRequestError("Please add your CV.");
  if (cv.length > 1 || ce.length > CERTS) throw new BadRequestError("Add one CV and up to " + CERTS + " certificates.");
  let ip = ""; try { ip = String(e.realIP() || "") } catch (_) { }
  quota(ip);
  const col = $app.findCollectionByNameOrId("files"), fs = $app.newFilesystem(), done = [];
  const id = "ap" + $security.randomStringWithAlphabet(14, "abcdefghijklmnopqrstuvwxyz0123456789");
  Object.assign(d, { status: "new", at: new Date().toISOString(), via: "link", lang: b.lang === "lt" ? "lt" : "en", agreedOn: ymd(new Date()) });
  try {
    done.push(store(cv[0], fs, col)); done[0].f.kind = "CV";
    ce.forEach((x) => { const s = store(x, fs, col); s.f.kind = "Certificate"; done.push(s) });
    d.files = done.map((x) => x.f);
    const why = L.validate({ role: "public" }, "cands", Object.assign({ id }, d)); if (why) throw new BadRequestError("Please check your answers. " + why);
    const r = new Record($app.findCollectionByNameOrId("docs")); r.set("col", "cands"); r.set("key", id); r.set("data", d); $app.save(r);
  } catch (x) { done.forEach((s) => { try { $app.delete(s.rec) } catch (_) { } }); throw x } finally { fs.close() }
  L.broadcast("cands", id, false);
  try {
    const X = require(`${__hooks}/gtg_push.js`), who = d.first + " " + d.last;
    X.toUsers($app.findAllRecords("users").filter((r) => !r.getBool("disabled") && L.canDo({ role: r.getString("role") }, "recruit.manage")).map((r) => r.id),
      { title: "New application", body: who + ", " + d.trade, url: "#recruit", tag: "cand-" + id, lt: { title: "Nauja paraiška", body: who + ", " + d.trade } });
  } catch (x) { console.log("application message failed", x) }
  return { ok: true };
}
// Files of a deleted application go too, except those that are now a worker's documents.
function dropFiles(d, key) {
  (d.files || []).forEach((f) => {
    const m = String((f && f.fileUrl) || "").match(/^\/_blob\/([a-z0-9]{15})$/); if (!m) return;
    if ($app.findRecordsByFilter("docs", "data ~ {:x} && key != {:k}", "", 1, 0, { x: "/_blob/" + m[1], k: key }).length) return;
    try { $app.delete($app.findRecordById("files", m[1])) } catch (_) { }
  });
}
// Every night: applications older than 12 months are deleted, as the form promises.
function tidy() {
  const old = ymd(new Date(Date.now() - KEEP * 864e5)); let n = 0;
  L.listCol("cands").filter((c) => String(c.at || "9999").slice(0, 10) < old).forEach((c) => {
    const x = L.getDoc("cands", c.id); if (!x) return; dropFiles(c, c.id); $app.delete(x.rec); L.broadcast("cands", c.id, true); n++;
  });
  return n;
}
module.exports = { info, apply, dropFiles, tidy };
