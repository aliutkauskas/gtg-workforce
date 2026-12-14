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
// True when a page to be attached holds anything that could run or load a program in the reader's browser.
// Walked tag by tag with indexOf, so a huge crafted page costs linear time.
function activeHtml(x) {
  x = String(x || ""); let pos = 0;
  for (;;) {
    const i = x.indexOf("<", pos); if (i < 0) return false;
    const g = x.indexOf(">", i + 1); const tag = x.slice(i, g < 0 ? i + 4000 : Math.min(g + 1, i + 200000)).toLowerCase();
    if (/^<\/?\s*(script|iframe|frame|object|embed|applet|form|base|meta\s[^>]*http-equiv|link(?![^>]*rel=["']?stylesheet))/.test(tag)) return true;
    if (/[\s"'\/]on[a-z]{3,}\s*=/.test(tag) || /(javascript|vbscript)\s*:/.test(tag.replace(/[\u0000-\u0020]+/g, "")) || /srcdoc\s*=/.test(tag)) return true;
    if (g < 0) return false; pos = g + 1;
  }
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
// Send with one attached file (an invoice or payslip as a standalone HTML page).
function sendWith(to, cc, subject, html, fileName, fileHtml) {
  if (isTest()) throw new Error("This is the test copy, so email is switched off.");
  const s = $app.settings();
  if (!s.smtp.enabled) throw new Error("Email is not set up yet. Open the Email page and save the mail settings.");
  const msg = new MailerMessage({ from: { address: s.meta.senderAddress, name: s.meta.senderName }, to: to.map(a => ({ address: a })), cc: cc.map(a => ({ address: a })), subject: subject, html: html });
  if (fileHtml) { const f = $filesystem.fileFromBytes(toBytes(fileHtml), fileName); msg.attachments = {}; msg.attachments[fileName] = f.reader.open(); }
  $app.newMailClient().send(msg);
}
function toBytes(str) { const b = []; const u = unescape(encodeURIComponent(str)); for (let i = 0; i < u.length; i++) b.push(u.charCodeAt(i)); return b }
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
  const out = [], add = (date, what, who, workerId) => { if (!date || !/^\d{4}-\d\d-\d\d/.test(date)) return; const d = dLeft(today, date.slice(0, 10)); if (d > 30 || (!all && STEPS.indexOf(d) < 0 && d >= 0) || (!all && d < 0)) return; out.push({ date: date.slice(0, 10), d: d, what: what, who: who, workerId: workerId || "" }) };
  const W = {}; L.listCol("workers").forEach(w => { W[w.id] = w; if (w.status === "inactive" || w.status === "left") return; const nm = ((w.first || "") + " " + (w.last || "")).trim();
    [["passportExpiry", "Passport"], ["permitExpiry", "Residence permit / visa"], ["valttiExpiry", "Valtti card"], ["a1Expiry", "A1 certificate"]].forEach(x => add(w[x[0]], x[1], nm, w.id)) });
  L.listCol("docs").forEach(x => { if (!x.expires || x.status === "rejected") return; const w = W[x.workerId]; if (w && (w.status === "inactive" || w.status === "left")) return; add(x.expires, x.title || x.type || "Document", w ? ((w.first || "") + " " + (w.last || "")).trim() : "", x.workerId) });
  L.listCol("cars").forEach(c => { [["insurance", "Car insurance"], ["inspection", "Technical inspection"]].forEach(x => add(c[x[0]], x[1], (c.plate || "") + (c.model ? " · " + c.model : ""))) });
  return out.sort((a, b) => a.d - b.d);
}
const when = i => i.d < 0 ? "expired " + (-i.d) + " day" + (i.d === -1 ? "" : "s") + " ago" : i.d === 0 ? "expires today" : "expires in " + i.d + " day" + (i.d === 1 ? "" : "s") + " (" + i.date + ")";
function runExpiry(trigger) {
  const local = vilnius(new Date()), today = ymd(local), items = expiryItems(today, trigger === "manual");
  const out = { at: new Date().toISOString(), date: today, trigger: trigger, items: items.length, sent: [], failed: [] };
  if (items.length) {
    const rows = items.map(i => "<b>" + esc(i.what) + "</b> · " + esc(i.who) + " — " + esc(when(i))).join("<br>");
    $app.findAllRecords("users").forEach(u => {
      if (STAFF.indexOf(u.getString("role")) < 0 || u.getBool("disabled")) return;
      try { send(u.email(), items.length + " document" + (items.length > 1 ? "s" : "") + " expiring soon", shell("Expiring in the next 30 days", ["These need renewing:", rows], "Open GTG Workforce", appUrl() + "/#dash")); out.sent.push(u.getString("name") || u.email()) }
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
  const c2 = sysGet(); if (c2.data.enabled === false || c2.data.lastRun === ymd(local)) return;
  runReminders("schedule");
}
module.exports = { runTax, taxOpen, sendWith, isTest, runExpiry, expiryItems, send, shell, welcome, runReminders, cronTick, sysGet, sysSave, appUrl, activeHtml, mailQuota };
