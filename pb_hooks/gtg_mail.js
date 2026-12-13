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
function welcome(rec) {
  const name = rec.getString("name") || "there", url = appUrl();
  const link = url + "/#reset=" + rec.newPasswordResetToken();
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
function runReminders(trigger) {
  const local = vilnius(new Date()), wk = lastWeek(local), today = ymd(local);
  const hours = L.listCol("hours").filter(h => h.date >= wk.from && h.date <= wk.to && (h.status === "pending" || h.status === "approved"));
  const done = {}; hours.forEach(h => done[h.workerId] = 1);
  // Nobody is reminded for a week they were on approved leave (Mon–Fri covered).
  const fri = new Date(Date.parse(wk.from + "T00:00:00Z") + 4 * 864e5).toISOString().slice(0, 10);
  L.listCol("leave").filter(l => l.status === "approved" && l.from <= wk.from && l.to >= fri).forEach(l => done[l.workerId] = 1);
  const out = { at: new Date().toISOString(), date: today, week: wk.from + " – " + wk.to, trigger: trigger, sent: [], failed: [] };
  const url = appUrl();
  $app.findAllRecords("users").forEach(u => {
    if (u.getString("role") !== "worker" || u.getBool("disabled")) return;
    const wid = u.getString("workerId"); if (!wid || done[wid]) return;
    const w = L.getDoc("workers", wid); if (!w || w.data.status === "left" || (w.data.start && w.data.start > wk.to)) return;
    const nm = ((w.data.first || "") + " " + (w.data.last || "")).trim() || u.getString("name");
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
function cronTick() {
  if (isTest()) return;
  const cur = sysGet(); if (cur.data.enabled === false || !$app.settings().smtp.enabled) return;
  const local = vilnius(new Date()); if (local.getUTCHours() !== 8) return;
  if (cur.data.lastRun === ymd(local)) return;
  runReminders("schedule");
}
module.exports = { isTest, send, shell, welcome, runReminders, cronTick, sysGet, sysSave, appUrl };
