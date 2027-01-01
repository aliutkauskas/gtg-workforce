// GTG Workforce emails: welcome links, test email and daily timesheet reminders.
const L = require(`${__hooks}/gtg_lib.js`);
const appUrl = () => String($app.settings().meta.appURL || "").replace(/\/+$/, "");
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function shell(title, paras, btn, url) {
  return '<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#11131a"><div style="background:#0b1d33;color:#fff;padding:18px 22px;border-radius:12px 12px 0 0;font-weight:700">GTGlobal Engineering · Workforce</div><div style="border:1px solid #e5e7eb;border-top:0;border-radius:0 0 12px 12px;padding:22px"><h2 style="margin:0 0 12px;font-size:20px">' + esc(title) + '</h2>' +
    paras.map(p => '<p style="line-height:1.5">' + p + '</p>').join("") + (btn ? '<p><a href="' + esc(url) + '" style="display:inline-block;background:#2563eb;color:#fff;text-decoration:none;padding:12px 18px;border-radius:10px;font-weight:700">' + esc(btn) + '</a></p>' : "") +
    '<p style="color:#6b7280;font-size:12px;margin-top:22px">This email was sent by the GTG Workforce platform.</p></div></div>';
}
const isTest = () => String($os.getenv("GTG_ENV") || "").toLowerCase() === "test";
function send(to, subject, html) {
  if (isTest()) throw new Error("This is the test copy, so email is switched off.");
  const s = $app.settings();
  if (!s.smtp.enabled) throw new Error("Email is not set up yet. Open the Email page and save the mail settings.");
  const msg = new MailerMessage({ from: { address: s.meta.senderAddress, name: s.meta.senderName }, to: [{ address: to }], subject: subject, html: html });
  $app.newMailClient().send(msg);
}
// True when a page to be attached is anything other than a plain document made by the app.
// A strict reader, not a pattern search: every "<" must open a tag from a fixed list, written the plain way, with
// attributes from a fixed list. Pictures must be embedded in the file, links are https, mailto or in-page, the only
// outside stylesheet is the app's own font, styles load nothing. What the reader cannot fully parse is refused.
// One pass with indexOf jumps, so a huge crafted page costs linear time. Self-contained (the tests lift it out).
function activeHtml(x) {
  x = String(x || ""); const n = x.length;
  const TAGS = " html head meta title link style body article header footer section main div span p br hr b strong i em u small sub sup h1 h2 h3 h4 h5 h6 dl dt dd ul ol li table thead tbody tfoot tr th td caption colgroup col img a ";
  const GLOBAL = " class id lang dir title style ";
  const CELL = " colspan rowspan align valign width height scope ";
  const OWN = { td: CELL, th: CELL, table: " width align ", col: " span width ", colgroup: " span ", img: " src alt width height ", a: " href ", meta: " charset name content ", link: " rel href ", ol: " start " };
  const ws = c => c === 32 || c === 9 || c === 10 || c === 13;
  const nameCh = c => (c >= 97 && c <= 122) || (c >= 65 && c <= 90) || (c >= 48 && c <= 57) || c === 45;
  const plainCh = c => nameCh(c) || c === 37 || c === 46 || c === 95;
  // Styles may not load anything or hide text from this reader: no url(), @import, image functions, escapes or markup.
  const cssBad = s => /url\s*\(|@import|@font-face|@namespace|image-set|image\s*\(|cross-fade|element\s*\(|expression\s*\(|behaviou?r\s*:|-moz-binding|[\\<]/i.test(s);
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u2028\u2029]/.test(x)) return true;
  let pos = 0, seen = 0;
  while (pos < n && (ws(x.charCodeAt(pos)) || x.charCodeAt(pos) === 0xFEFF)) pos++;
  if (x.substr(pos, 15).toLowerCase() !== "<!doctype html>") return true;
  pos += 15;
  for (;;) {
    const i = x.indexOf("<", pos);
    if (seen < 2) { // only white space before <html> and <head>, so the safety line the server adds lands in the head
      const upto = i < 0 ? n : i; for (let k = pos; k < upto; k++) if (!ws(x.charCodeAt(k))) return true;
    }
    if (i < 0) return seen < 2;
    let j = i + 1, close = false;
    if (x.charCodeAt(j) === 47) { close = true; j++ }
    const s = j; while (j < n && j - s < 12 && nameCh(x.charCodeAt(j))) j++;
    const tag = x.slice(s, j).toLowerCase();
    if (!tag || TAGS.indexOf(" " + tag + " ") < 0) return true;
    if (seen < 2 && (close || tag !== (seen ? "head" : "html"))) return true;
    if (seen < 2) seen++;
    if (close) { while (j < n && ws(x.charCodeAt(j))) j++; if (x.charCodeAt(j) !== 62) return true; pos = j + 1; continue }
    const own = OWN[tag] || "", A = {}; let count = 0;
    for (;;) {
      const c0 = j; while (j < n && ws(x.charCodeAt(j))) j++;
      const c = x.charCodeAt(j);
      if (c === 62) { j++; break }
      if (c === 47) { if (x.charCodeAt(j + 1) !== 62) return true; j += 2; break }
      if (j === c0 || ++count > 12) return true; // attributes are separated by white space
      const a0 = j; while (j < n && j - a0 < 12 && nameCh(x.charCodeAt(j))) j++;
      const an = x.slice(a0, j).toLowerCase();
      if (!an || (GLOBAL.indexOf(" " + an + " ") < 0 && own.indexOf(" " + an + " ") < 0) || A.hasOwnProperty(an)) return true;
      let v = "";
      if (x.charCodeAt(j) === 61) {
        j++; const q = x.charCodeAt(j);
        if (q === 34 || q === 39) { const e = x.indexOf(q === 34 ? '"' : "'", j + 1); if (e < 0) return true; v = x.slice(j + 1, e); j = e + 1 }
        else { const v0 = j; while (j < n && j - v0 < 200 && plainCh(x.charCodeAt(j))) j++; v = x.slice(v0, j); if (!v) return true }
      }
      if (v.length > (tag === "img" && an === "src" ? 2500000 : 4000)) return true;
      if (an === "src") { if (!/^data:image\/(png|jpeg|jpg|gif|webp|bmp|avif|svg\+xml);base64,[A-Za-z0-9+\/]+=*$/.test(v)) return true }
      else if (an === "href") {
        if (tag === "link") { if (!/^https:\/\/fonts\.googleapis\.com\/css2\?[A-Za-z0-9:;@,&=+_.%-]+$/.test(v)) return true }
        else if (!/^(https:\/\/[A-Za-z0-9.-]+(\/[^\s"'<>\\`]*)?|mailto:[^\s"'<>\\`?&]+|#[A-Za-z0-9_-]*)$/.test(v)) return true;
      }
      else if (/[<>`]/.test(v) || (an === "style" && (cssBad(v) || v.indexOf("&") >= 0))) return true;
      A[an] = v;
    }
    if (tag === "meta") { // the character set and the phone viewport, nothing else
      const cs = A.hasOwnProperty("charset") && count === 1 && /^utf-?8$/i.test(A.charset);
      const vp = count === 2 && String(A.name).toLowerCase() === "viewport" && /^[A-Za-z0-9=,.\- ]*$/.test(String(A.content == null ? "<" : A.content));
      if (!cs && !vp) return true;
    }
    if (tag === "link" && !(count === 2 && String(A.rel).toLowerCase() === "stylesheet" && A.hasOwnProperty("href"))) return true;
    if (tag === "style" || tag === "title") { // read to the closing tag as plain text, as a browser does
      const end = "</" + tag + ">", e = x.indexOf(end, j); if (e < 0) return true;
      const body = x.slice(j, e); if (tag === "style" ? cssBad(body) : body.indexOf("<") >= 0) return true;
      j = e + end.length;
    }
    pos = j;
  }
}
// The attached file gets a line that tells the reader's browser to run nothing and load nothing but the app's font,
// so even a page that slipped past the reader above could do no harm. Call only after activeHtml() said no.
function sealDoc(x) {
  x = String(x || ""); const m = /^[\s\uFEFF]*<!doctype html>\s*<html[^>]*>\s*<head[^>]*>/i.exec(x.slice(0, 20000));
  if (!m) throw new BadRequestError("This document can't be emailed.");
  const csp = "default-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src data:; base-uri 'none'; form-action 'none'";
  return m[0] + '<meta http-equiv="Content-Security-Policy" content="' + csp + '">' + x.slice(m[0].length);
}
// At most 300 addresses a day per login for emailed documents (a payroll run is a few dozen).
function mailQuota(uid, n) {
  const day = new Date().toISOString().slice(0, 10); let m = {};
  try { m = JSON.parse($app.store().get("gtg-mail-quota") || "{}") || {} } catch (_) { }
  if (m.day !== day) m = { day: day, n: {} };
  const used = +m.n[uid] || 0;
  if (used + n > 300) throw new BadRequestError("This login has emailed a lot of documents today. Try again tomorrow, or ask the super admin.");
  m.n[uid] = used + n; $app.store().set("gtg-mail-quota", JSON.stringify(m));
}
// Files added to an invoice email: already uploaded to the app, only by people who handle invoices. Only PDFs, photos and
// plain Word and Excel files, judged by what the file is and not just its name, so our mailbox can't pass on a program.
const XMAX = 8, XBYTES = 15 * 1024 * 1024;
function extraFiles(auth, list) {
  if (!Array.isArray(list) || !list.length) return [];
  if (["superadmin", "admin", "accountant"].indexOf(auth.getString("role")) < 0) throw new ForbiddenError("Only people who handle invoices can attach files.");
  if (list.length > XMAX) throw new BadRequestError("At most " + XMAX + " extra files on one email.");
  const out = [], names = {}; let sum = 0; const fs = $app.newFilesystem();
  try {
    list.forEach(q => {
      const m = String((q && q.url) || "").match(/^\/_blob\/([a-z0-9]{15})$/); let rec = null;
      try { rec = m ? $app.findRecordById("files", m[1]) : null } catch (_) { }
      if (!rec) throw new BadRequestError("An attached file was not found. Remove it and add it again.");
      const stored = rec.getString("file"), key = rec.baseFilesPath() + "/" + stored, at = fs.attributes(key);
      const ext = (/\.([a-z0-9]+)$/i.exec(stored) || ["", ""])[1].toLowerCase(), type = String(at.contentType || "").toLowerCase();
      const ok = ext === "pdf" ? type.indexOf("application/pdf") === 0 : /^(jpe?g|png|webp|gif|heic|heif)$/.test(ext) ? type.indexOf("image/") === 0 && type.indexOf("svg") < 0
        : /^(docx|xlsx)$/.test(ext) && (type.indexOf("application/zip") === 0 || type.indexOf("application/vnd.openxmlformats-officedocument.") === 0);
      if (!ok) throw new BadRequestError("Only PDFs, photos, and Word or Excel files (.docx, .xlsx) can be attached.");
      sum += +at.size || 0; if (sum > XBYTES) throw new BadRequestError("The attached files are too large together (15 MB at most).");
      const base = String((q && q.name) || "file").replace(/\.[A-Za-z0-9]{1,5}$/, "").replace(/[\u0000-\u001f\u007f"\\/:*?<>|;\r\n]+/g, "_").trim().slice(0, 80) || "file";
      let name = base + "." + ext, n = 2; while (names[name.toLowerCase()]) name = base + " (" + (n++) + ")." + ext;
      names[name.toLowerCase()] = 1; out.push({ key: key, name: name });
    });
  } finally { fs.close() }
  return out;
}
// Send with one attached file (filePath: the PDF of an invoice or payslip), and any files from extraFiles().
function sendWith(to, cc, subject, html, fileName, filePath, extra) {
  if (isTest()) throw new Error("This is the test copy, so email is switched off.");
  const s = $app.settings();
  if (!s.smtp.enabled) throw new Error("Email is not set up yet. Open the Email page and save the mail settings.");
  const msg = new MailerMessage({ from: { address: s.meta.senderAddress, name: s.meta.senderName }, to: to.map(a => ({ address: a })), cc: cc.map(a => ({ address: a })), subject: subject, html: html });
  if (filePath) { const f = $filesystem.fileFromPath(filePath); msg.attachments = {}; msg.attachments[fileName] = f.reader.open(); }
  if (!extra || !extra.length) { $app.newMailClient().send(msg); return }
  const fs = $app.newFilesystem(), open = [];
  try { extra.forEach(x => { const rd = fs.getReader(x.key); open.push(rd); msg.attachments[x.name] = rd }); $app.newMailClient().send(msg) }
  finally { open.forEach(r => { try { r.close() } catch (_) { } }); fs.close() }
}
// Send with several PDFs made by the app ([{ name, path }]): the payment reminders.
function sendFiles(to, subject, html, files) {
  if (isTest()) throw new Error("This is the test copy, so email is switched off.");
  const s = $app.settings(), open = [];
  if (!s.smtp.enabled) throw new Error("Email is not set up yet. Open the Email page and save the mail settings.");
  const msg = new MailerMessage({ from: { address: s.meta.senderAddress, name: s.meta.senderName }, to: [{ address: to }], subject: subject, html: html });
  msg.attachments = {};
  try { files.forEach(f => { const rd = $filesystem.fileFromPath(f.path).reader.open(); open.push(rd); msg.attachments[f.name] = rd }); $app.newMailClient().send(msg) }
  finally { open.forEach(r => { try { r.close() } catch (_) { } }) }
}
function welcome(rec) {
  const name = rec.getString("name") || "there", url = appUrl();
  // Welcome links last 3 days; forgotten-password links (PocketBase's own) last 1 hour. Either stops working once used.
  const col = rec.collection();
  const tok = $security.createJWT({ id: rec.id, type: "passwordReset", collectionId: col.id, email: rec.email() }, rec.tokenKey() + col.passwordResetToken.secret, 259200);
  const link = url + "/#reset=" + tok;
  send(rec.email(), "Your GTG Workforce login", shell("Welcome to GTG Workforce",
    ["Hello " + esc(name) + ",", "A login has been created for you. Your username is <b>" + esc(rec.email()) + "</b>.", "Choose your password with the button below. The link works for 3 days. After that, use “Forgot password?” on the sign-in page.", "Sign in any time at <a href=\"" + esc(url) + "\">" + esc(url.replace(/^https?:\/\//, "")) + "</a>. On a phone, add it to your home screen."],
    "Choose my password", link));
}
// ----- timesheet reminders -----
function vilnius(now) { // Europe/Vilnius: UTC+2, UTC+3 from the last Sunday of March to the last Sunday of October (01:00 UTC)
  const y = now.getUTCFullYear();
  const lastSun = m => { const d = new Date(Date.UTC(y, m + 1, 0, 1)); d.setUTCDate(d.getUTCDate() - d.getUTCDay()); return d };
  const off = now >= lastSun(2) && now < lastSun(9) ? 3 : 2;
  return new Date(now.getTime() + off * 3600e3); // read with getUTC*
}
const ymd = d => d.toISOString().slice(0, 10);
const addD = (d, n) => new Date(d.getTime() + n * 864e5);
function sysGet() { const d = L.getDoc("_sys", "reminders"); return d ? d : { rec: null, data: { enabled: true, lastRun: "", log: [] } } }
function sysSave(cur, data) { const r = cur.rec || new Record($app.findCollectionByNameOrId("docs")); r.set("col", "_sys"); r.set("key", "reminders"); r.set("data", data); $app.save(r) }
function lastWeek(local) {
  const day = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()));
  const mon = addD(day, -((day.getUTCDay() + 6) % 7));
  return { from: ymd(addD(mon, -7)), to: ymd(addD(mon, -1)) };
}
function lastMonth(local) {
  const y = local.getUTCFullYear(), m = local.getUTCMonth(); // m is this month, 0-based
  const from = new Date(Date.UTC(y, m - 1, 1)), to = new Date(Date.UTC(y, m, 0));
  return { from: ymd(from), to: ymd(to), label: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][from.getUTCMonth()] + " " + from.getUTCFullYear() };
}
function runReminders(trigger) {
  const local = vilnius(new Date()), wk = lastWeek(local), today = ymd(local);
  // People on an employment contract hand in one timesheet a month: they are reminded about last month,
  // on the first 10 days of the new one. Subcontractors keep the weekly reminder.
  const mo = lastMonth(local), moOpen = local.getUTCDate() <= 10, doneM = {};
  L.listCol("hours").forEach(h => { if (h.date >= mo.from && h.date <= mo.to && (h.status === "pending" || h.status === "approved")) doneM[h.workerId] = 1 });
  L.listCol("leave").filter(l => l.status === "approved" && l.from <= mo.from && l.to >= mo.to).forEach(l => doneM[l.workerId] = 1);
  const hours = L.listCol("hours").filter(h => h.date >= wk.from && h.date <= wk.to && (h.status === "pending" || h.status === "approved"));
  const done = {}; hours.forEach(h => done[h.workerId] = 1);
  // Nobody is reminded for a week they were on approved leave (Mon–Fri covered).
  const fri = new Date(Date.parse(wk.from + "T00:00:00Z") + 4 * 864e5).toISOString().slice(0, 10);
  L.listCol("leave").filter(l => l.status === "approved" && l.from <= wk.from && l.to >= fri).forEach(l => done[l.workerId] = 1);
  const out = { at: new Date().toISOString(), date: today, week: wk.from + " – " + wk.to, trigger: trigger, sent: [], failed: [] };
  const url = appUrl();
  $app.findAllRecords("users").forEach(u => {
    if (u.getString("role") !== "worker" || u.getBool("disabled")) return;
    const wid = u.getString("workerId"); if (!wid) return;
    const w = L.getDoc("workers", wid); if (!w || w.data.status === "left") return;
    const nm = ((w.data.first || "") + " " + (w.data.last || "")).trim() || u.getString("name");
    if (w.data.kind !== "subcontractor") {
      if (!moOpen || doneM[wid] || (w.data.start && w.data.start > mo.to)) return;
      try {
        send(u.email(), "Reminder: submit your timesheet for " + mo.label, shell("Your timesheet is missing",
          ["Hello " + esc(w.data.first || nm) + ",", "We haven't received your timesheet for <b>" + esc(mo.label) + "</b>. Please submit it today so your pay is on time.", "You'll get this reminder every morning until the 10th or until the month is submitted."],
          "Submit my timesheet", url + "/#hours"));
        out.sent.push(nm);
      } catch (e) { out.failed.push(nm + ": " + (e && e.message || e)) }
      return;
    }
    if (done[wid] || (w.data.start && w.data.start > wk.to)) return;
    try {
      send(u.email(), "Reminder: submit your timesheet for " + wk.from + " – " + wk.to, shell("Your timesheet is missing",
        ["Hello " + esc(w.data.first || nm) + ",", "We haven't received your hours for the week <b>" + esc(wk.from) + " – " + esc(wk.to) + "</b>. Please submit them today so your pay and the client invoice are on time.", "You'll get this reminder every morning until the week is submitted."],
        "Submit my timesheet", url + "/#hours"));
      out.sent.push(nm);
    } catch (e) { out.failed.push(nm + ": " + (e && e.message || e)) }
  });
  const cur = sysGet(), data = Object.assign({}, cur.data);
  if (trigger === "schedule") data.lastRun = today;
  data.log = [out].concat(data.log || []).slice(0, 30);
  sysSave(cur, data);
  return out;
}

// ----- expiry reminders: passports, permits/visas, Valtti, A1, worker documents, car insurance and inspection -----
const STAFF = ["superadmin", "admin", "manager"];
const STEPS = [30, 14, 7, 1, 0];
function dLeft(today, d) { return Math.round((Date.parse(d + "T00:00:00Z") - Date.parse(today + "T00:00:00Z")) / 864e5) }
function expiryItems(today, all) {
  const out = [], add = (date, what, who, workerId, co) => { if (!date || !/^\d{4}-\d\d-\d\d/.test(date)) return; const d = dLeft(today, date.slice(0, 10)); if (d > 30 || (!all && STEPS.indexOf(d) < 0 && d >= 0) || (!all && d < 0)) return; out.push({ date: date.slice(0, 10), d: d, what: what, who: who, workerId: workerId || "", co: co || "main" }) };
  const W = {}; L.listCol("workers").forEach(w => { W[w.id] = w; if (w.status === "inactive" || w.status === "left") return; const nm = ((w.first || "") + " " + (w.last || "")).trim();
    [["passportExpiry", "Passport"], ["permitExpiry", "Residence permit / visa"], ["valttiExpiry", "Valtti card"], ["a1Expiry", "A1 certificate"]].forEach(x => add(w[x[0]], x[1], nm, w.id, w.co)) });
  L.listCol("docs").forEach(x => { if (!x.expires || x.status === "rejected") return; const w = W[x.workerId]; if (w && (w.status === "inactive" || w.status === "left")) return; add(x.expires, x.title || x.type || "Document", w ? ((w.first || "") + " " + (w.last || "")).trim() : "", x.workerId, w && w.co) });
  L.listCol("cars").forEach(c => { [["insurance", "Car insurance"], ["inspection", "Technical inspection"]].forEach(x => add(c[x[0]], x[1], (c.plate || "") + (c.model ? " · " + c.model : ""), "", c.co)) });
  return out.sort((a, b) => a.d - b.d);
}
const when = i => i.d < 0 ? "expired " + (-i.d) + " day" + (i.d === -1 ? "" : "s") + " ago" : i.d === 0 ? "expires today" : "expires in " + i.d + " day" + (i.d === 1 ? "" : "s") + " (" + i.date + ")";
function runExpiry(trigger) {
  const local = vilnius(new Date()), today = ymd(local), items = expiryItems(today, trigger === "manual");
  const out = { at: new Date().toISOString(), date: today, trigger: trigger, items: items.length, sent: [], failed: [] };
  if (items.length) {
    const list = L2 => L2.map(i => "<b>" + esc(i.what) + "</b> · " + esc(i.who) + " — " + esc(when(i))).join("<br>");
    $app.findAllRecords("users").forEach(u => {
      if (STAFF.indexOf(u.getString("role")) < 0 || u.getBool("disabled")) return;
      const lim = L.coLimit(u.id), mine = lim.length ? items.filter(i => lim.indexOf(i.co) >= 0) : items; // only their companies
      if (!mine.length) return;
      try { send(u.email(), mine.length + " document" + (mine.length > 1 ? "s" : "") + " expiring soon", shell("Expiring in the next 30 days", ["These need renewing:", list(mine)], "Open GTG Workforce", appUrl() + "/#dash")); out.sent.push(u.getString("name") || u.email()) }
      catch (e) { out.failed.push((u.getString("name") || u.email()) + ": " + (e && e.message || e)) }
    });
    // Workers hear about their own passport, permit, Valtti, A1 and documents 30 and 7 days ahead.
    $app.findAllRecords("users").forEach(u => {
      if (u.getString("role") !== "worker" || u.getBool("disabled")) return;
      const mine = items.filter(i => i.workerId && i.workerId === u.getString("workerId") && (i.d === 30 || i.d === 7));
      if (!mine.length) return;
      try { send(u.email(), "Your " + mine[0].what.toLowerCase() + " expires soon", shell("Please renew in time", ["Hello " + esc(u.getString("name") || "") + ",", mine.map(i => "<b>" + esc(i.what) + "</b> " + esc(when(i))).join("<br>"), "Please start the renewal now and upload the new document in the app, or tell the office."], "Open GTG Workforce", appUrl())); out.sent.push(u.getString("name") + " (own)") }
      catch (e) { out.failed.push(u.getString("name") + ": " + (e && e.message || e)) }
    });
  }
  const cur = sysGet(), data = Object.assign({}, cur.data);
  if (trigger === "schedule") data.lastExp = today;
  data.expLog = [out].concat(data.expLog || []).slice(0, 30);
  sysSave(cur, data);
  return out;
}
// ----- monthly Lithuanian payroll taxes (GPM and Sodra): reminders on the 10th and 14th -----
function prevM(ym, n) { const y = +ym.slice(0, 4), m = +ym.slice(5, 7) - 1 - n; const d = new Date(Date.UTC(y, m, 1)); return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0") }
const MN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const mName = ym => MN[+ym.slice(5, 7) - 1] + " " + ym.slice(0, 4);
function taxOpen(today) {
  const cm = today.slice(0, 7), m1 = prevM(cm, 1), m2 = prevM(cm, 2), due = cm + "-15";
  const done = m => { const d = L.getDoc("settings", "close-" + m); return (d && d.data && d.data.done) || {} };
  const d1 = done(m1), d2 = done(m2), out = [];
  if (!d1.sodraSam) out.push("Sodra monthly report (SAM) for " + mName(m1) + " in EDAS, by " + due);
  if (!d1.sodraPay) out.push("Pay Sodra contributions for " + mName(m1) + ", by " + due);
  if (!d1.gpmPay) out.push("Pay income tax (GPM) withheld from " + mName(m1) + " wages (by the 15th if paid by the 15th, otherwise by the end of the month)");
  if (!d2.gpm313) out.push("GPM313 return in VMI EDS for wages paid in " + mName(prevM(cm, 1)) + " (payroll of " + mName(m2) + "), by " + due);
  return out;
}
function runTax(trigger) {
  const local = vilnius(new Date()), today = ymd(local), items = taxOpen(today);
  const out = { at: new Date().toISOString(), date: today, trigger: trigger, items: items.length, sent: [], failed: [] };
  if (items.length) {
    $app.findAllRecords("users").forEach(u => {
      if (["superadmin", "accountant"].indexOf(u.getString("role")) < 0 || u.getBool("disabled")) return;
      const lim = L.coLimit(u.id); if (lim.length && lim.indexOf("main") < 0) return; // the main company's taxes
      try { send(u.email(), "Payroll taxes due on the 15th: " + items.length + " step" + (items.length > 1 ? "s" : "") + " open", shell("GPM and Sodra this month", ["These are not marked done on the Month-end page yet:", items.map(i => "• " + esc(i)).join("<br>"), "The Month-end page has the amounts and the files to upload. Filing itself needs your own VMI and Sodra login."], "Open Month-end", appUrl() + "/#close")); out.sent.push(u.getString("name") || u.email()) }
      catch (e) { out.failed.push((u.getString("name") || u.email()) + ": " + (e && e.message || e)) }
    });
  }
  const cur = sysGet(), data = Object.assign({}, cur.data);
  if (trigger === "schedule") data.lastTax = today;
  data.taxLog = [out].concat(data.taxLog || []).slice(0, 30);
  sysSave(cur, data);
  return out;
}
function cronTick() {
  if (isTest()) return;
  const cur = sysGet(); if (!$app.settings().smtp.enabled) return;
  const local = vilnius(new Date()); if (local.getUTCHours() !== 8) return;
  if (cur.data.expiry !== false && cur.data.lastExp !== ymd(local)) { try { runExpiry("schedule") } catch (e) { console.log("expiry reminders failed", e) } }
  const dd = ymd(local).slice(8, 10);
  if ((dd === "10" || dd === "14") && sysGet().data.tax !== false && sysGet().data.lastTax !== ymd(local)) { try { runTax("schedule") } catch (e) { console.log("tax reminders failed", e) } }
  try { require(`${__hooks}/gtg_chase.js`).tick(local) } catch (e) { console.log("payment reminders failed", e) }
  const c2 = sysGet(); if (c2.data.enabled === false || c2.data.lastRun === ymd(local)) return;
  runReminders("schedule");
}
module.exports = { vilnius, runTax, taxOpen, sendWith, sendFiles, extraFiles, isTest, runExpiry, expiryItems, send, shell, welcome, runReminders, cronTick, sysGet, sysSave, appUrl, activeHtml, sealDoc, mailQuota };
