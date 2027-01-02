/// <reference path="../pb_data/types.d.ts" />
// The two public forms: "apply for work" (web/apply.html) and worker registration (web/register.html, further down).
//   settings/apply { on }   the office turns the form on or off; off means nothing is accepted
//   cands/<id>              one person: details, files (their CV first), status new | talk | hired | rejected
// Anyone on the internet can send this form, so everything is checked here: which files, how big, how many, how often.
const L = require(`${__hooks}/gtg_lib.js`);
const MAIL = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;
const ONE = 10 * 1024 * 1024, CERTS = 4;
const HOUR = 10, DAY = 200; // tries: per address an hour (a crew may share one Wi-Fi), and in all a day
const KEEP = 365; // days; the form says "up to 12 months"
const KEEPREG = 90; // days a registration nobody approved is kept (passport and bank details)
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
const newId = (p) => p + $security.randomStringWithAlphabet(14, "abcdefghijklmnopqrstuvwxyz0123456789");
// The files of the form as [{ kind, file }]. spec: field name -> [what it is, how many at most].
function take(e, spec) {
  const out = [];
  Object.keys(spec).forEach((k) => {
    let L1 = []; try { L1 = e.findUploadedFiles(k) || [] } catch (_) { }
    if (L1.length > spec[k][1]) throw new BadRequestError("Too many files: at most " + spec[k][1] + " for " + spec[k][0] + ".");
    L1.forEach((file) => out.push({ kind: spec[k][0], file }));
  });
  return out;
}
// Stores the files and then the record; when anything is refused, nothing stays behind.
function keep(e, colName, id, d, files) {
  let ip = ""; try { ip = String(e.realIP() || "") } catch (_) { }
  quota(ip);
  const col = $app.findCollectionByNameOrId("files"), fs = $app.newFilesystem(), done = [];
  try {
    files.forEach((x) => { const s = store(x.file, fs, col); s.f.kind = x.kind; done.push(s) });
    d.files = done.map((x) => x.f);
    const why = L.validate({ role: "public" }, colName, Object.assign({ id }, d)); if (why) throw new BadRequestError("Please check your answers. " + why);
    const r = new Record($app.findCollectionByNameOrId("docs")); r.set("col", colName); r.set("key", id); r.set("data", d); $app.save(r);
  } catch (x) { done.forEach((s) => { try { $app.delete(s.rec) } catch (_) { } }); throw x } finally { fs.close() }
  L.broadcast(colName, id, false);
}
// A phone reminder to the people in the office who answer these.
function tell(act, id, body, title, lt) {
  try {
    require(`${__hooks}/gtg_push.js`).toUsers($app.findAllRecords("users").filter((r) => !r.getBool("disabled") && L.canDo({ role: r.getString("role") }, act) && !L.coLimit(r.id).length).map((r) => r.id),
      { title, body, url: "#recruit", tag: "cand-" + id, lt: { title: lt, body } });
  } catch (x) { console.log("application message failed", x) }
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
  const files = take(e, { cv: ["CV", 1], certs: ["Certificate", CERTS] });
  if (!files.some((x) => x.kind === "CV")) throw new BadRequestError("Please add your CV.");
  const id = newId("ap");
  Object.assign(d, { status: "new", at: new Date().toISOString(), via: "link", lang: b.lang === "lt" ? "lt" : "en", agreedOn: ymd(new Date()) });
  keep(e, "cands", id, d, files);
  tell("recruit.manage", id, d.first + " " + d.last + ", " + d.trade, "New application", "Nauja paraiška");
  return { ok: true };
}
// ----- worker registration (web/register.html): the details and documents we need before somebody starts -----
//   settings/register { on, code }   the link is /register/#code; a new code makes old links stop working
//   regs/<id>                        waits for the office, which checks it, picks the worker type and approves it. Then it
//                                    is a worker with documents, and the registration itself is deleted.
function regOn(code) { const s = L.getDoc("settings", "register"); return !!(s && s.data.on === "1" && String(s.data.code || "").length >= 12 && $security.equal(String(code || ""), String(s.data.code))) }
function regInfo(code) { return regOn(code) ? Object.assign(info(), { on: true }) : { on: false } }
const PERMITS = ["EU / EEA citizen", "Temporary residence permit (TRP)", "National D visa", "Work permit", "Other"];
function register(e) {
  const b = e.requestInfo().body || {};
  if (!regOn(b.code)) throw new BadRequestError("This link does not work any more. Ask the company for a new one.");
  if (String(b.website || "").trim()) return { ok: true };
  const d = {}, F = { first: 60, last: 60, nat: 60, personalCode: 40, phone: 30, email: 120, homeAddress: 200, emergencyName: 80, emergencyPhone: 30, position: 60, licence: 40, sizes: 60, ivNo: 60, vatNo: 30, iban: 50, bank: 80, bic: 11, passportNo: 40, permitNo: 40, notes: 1500 };
  Object.keys(F).forEach((k) => { const v = clean(b[k], F[k]); if (v) d[k] = v });
  ["dob", "start", "passportExpiry", "permitExpiry"].forEach((k) => { const v = String(b[k] || ""); if (/^\d{4}-\d\d-\d\d$/.test(v)) d[k] = v });
  if (PERMITS.indexOf(String(b.permitType)) >= 0) d.permitType = String(b.permitType);
  d.own = String(b.own) === "1" ? "1" : ""; if (!d.own) { delete d.ivNo; delete d.vatNo }
  if (d.permitType === PERMITS[0]) { delete d.permitNo; delete d.permitExpiry }
  if (["first", "last", "dob", "nat", "phone", "homeAddress", "position", "iban", "passportNo"].some((k) => !d[k])) throw new BadRequestError("Please fill in the marked fields.");
  if (!MAIL.test(d.email || "")) throw new BadRequestError("Check your email address.");
  if (String(b.agree) !== "1") throw new BadRequestError("Please tick the box to agree.");
  d.iban = d.iban.replace(/[\s-]/g, "").toUpperCase();
  const spec = { id: ["Passport or ID card", 2], permit: ["Residence permit or visa", 2], certs: ["Certificate", 6], drive: ["Driving licence", 2], a1: ["A1 certificate", 1], biz: ["Business certificate", 1] };
  if (!d.own) delete spec.biz; if (d.permitType === PERMITS[0]) delete spec.permit;
  const files = take(e, spec);
  if (!files.some((x) => x.kind === spec.id[0])) throw new BadRequestError("Please add a photo of your passport or ID card.");
  const id = newId("rg");
  Object.assign(d, { at: new Date().toISOString(), lang: b.lang === "lt" ? "lt" : "en", agreedOn: ymd(new Date()) });
  keep(e, "regs", id, d, files);
  tell("workers.edit", id, d.first + " " + d.last + ", " + d.position, "New worker registration", "Nauja darbuotojo registracija");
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
  const old2 = ymd(new Date(Date.now() - KEEPREG * 864e5));
  L.listCol("regs").filter((c) => String(c.at || "9999").slice(0, 10) < old2).forEach((c) => {
    const x = L.getDoc("regs", c.id); if (!x) return; dropFiles(c, c.id); $app.delete(x.rec); L.broadcast("regs", c.id, true); n++;
  });
  return n;
}
module.exports = { info, apply, regInfo, register, dropFiles, tidy };
