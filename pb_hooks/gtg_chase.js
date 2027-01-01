/// <reference path="../pb_data/types.d.ts" />
// Automatic payment reminders: a client whose invoice is not paid gets an email 3, 10 and 20 days after the due date, with
// the invoice as a PDF. Weekday mornings at 08:00 Vilnius (cronTick in gtg_mail.js). Off until someone turns it on.
//   _sys/chase   { on, lastRun, log }   the switch and the last runs
//   _paper/<id>  { html, sig }          the printed invoice, made by the page (only the page can draw it) and kept here
//                                       until the invoice is paid. sig tells whether the invoice changed since.
// Several unpaid invoices of one client go in one email. A reminder counts on the invoice (reminders), sent by hand or not.
const L = require(`${__hooks}/gtg_lib.js`);
const M = require(`${__hooks}/gtg_mail.js`);
const STEPS = [3, 10, 20]; // the same as REM in accounting/month-end-page.js
const GAP = 5; // days between two reminders, so an old invoice doesn't get all three in one week
const PER = 8; // invoices in one email
const ROLES = ["superadmin", "admin", "accountant"];
const MAIL = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;
const esc = (x) => String(x == null ? "" : x).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const r2 = (n) => Math.round((+n || 0) * 100 + 1e-7) / 100;
const ymd = (d) => d.toISOString().slice(0, 10);
const day = (d) => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(d || ""); return m ? +m[3] + " " + ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+m[2] - 1] + " " + m[1] : "" };
const between = (a, b) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5);
const money = (n, cur) => (cur && cur !== "EUR" ? cur + " " : "€") + r2(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

// What is still to pay, in the invoice's own currency. The same sums as invCalcN in money/invoices-calculation-and-document.js.
function open(i) {
  const l = i.lines || []; let net;
  if (i.kind === "claim") { const sub = r2(l.reduce((s, x) => s + r2((+x.value || 0) * (+x.pct || 0) / 100), 0) - (+i.prev || 0)); net = r2(sub - r2(sub * (+i.retention || 0) / 100)) }
  else net = r2(l.reduce((s, x) => s + r2((+x.qty || 0) * (+x.price || 0)), 0));
  const fx = i.cur && i.cur !== "EUR" && +i.rate > 0 ? +i.rate : 1; // payments are booked in euros
  return r2(net + r2(net * (+i.vatRate || 0) / 100) - (+i.paidAmt || 0) * fx);
}
function sysGet() { return L.getDoc("_sys", "chase") || { rec: null, data: { on: false, log: [] } } }
function put(col, key, data) {
  const cur = L.getDoc(col, key), r = cur ? cur.rec : new Record($app.findCollectionByNameOrId("docs"));
  r.set("col", col); r.set("key", key); r.set("data", data); $app.save(r);
}
// Everything that is printed on the invoice. Payment, reminders and history are left out: they don't change the paper.
function sig(i, client, co) {
  const own = L.omit(i, ["id", "status", "history", "reminders", "paidAmt", "paidOn", "mailFiles", "emailedAt", "check"]);
  return $security.sha256(L.canon([own, L.pick(client || {}, ["name", "code", "vat", "address"]), co || {}]));
}
const coDet = (id) => { const d = L.getDoc("settings", id === "main" ? "company" : "co-" + id); return d ? d.data : {} };
// The unpaid invoices with what happens to them next. today: YYYY-MM-DD in Vilnius.
function plan(today) {
  const all = L.listCol("invoices"), C = {}, credited = {}, CO = {};
  L.listCol("clients").forEach((c) => { C[c.id] = c });
  all.forEach((i) => { if (i.creditOf && i.status !== "draft") credited[i.creditOf] = 1 });
  const coD = (id) => CO[id] || (CO[id] = coDet(id)); // the company that sent the invoice
  return all.filter((i) => i.status === "sent" && !i.creditOf && i.number && /^\d{4}-\d\d-\d\d$/.test(i.due || "")).map((i) => {
    const c = C[i.clientId] || {}, sent = i.reminders || [], late = between(i.due, today), to = String(c.billingEmail || c.email || "").trim(), left = open(i);
    const x = { id: i.id, number: i.number, clientId: i.clientId, client: c.name || "", contact: c.contact || "", to, due: i.due, late, n: sent.length + 1, amount: money(left, i.cur), cur: i.cur || "EUR", left, co: L.coOf(i), sig: sig(i, c, coD(L.coOf(i))) };
    x.why = c.noChase === "1" ? "off" : credited[i.id] ? "credit" : left <= 0.01 ? "zero" : sent.length >= STEPS.length ? "done" : !MAIL.test(to) ? "email" : "";
    if (!x.why) {
      const at = [new Date(Date.parse(i.due + "T00:00:00Z") + STEPS[sent.length] * 864e5)];
      if (sent.length) at.push(new Date(Date.parse(String(sent[sent.length - 1]).slice(0, 10) + "T00:00:00Z") + GAP * 864e5));
      const d = at.sort((a, b) => b - a)[0]; x.ready = ymd(d) <= today;
      while (d.getUTCDay() % 6 === 0) d.setUTCDate(d.getUTCDate() + 1); // nothing goes out at the weekend
      x.on = ymd(d);
    }
    return x;
  }).sort((a, b) => a.due < b.due ? -1 : a.due > b.due ? 1 : 0);
}
const local = () => M.vilnius(new Date());
function papers() { const o = {}; $app.findRecordsByFilter("docs", "col = '_paper'", "", 0, 0).forEach((r) => { o[r.getString("key")] = { rec: r, sig: L.parse(r).sig } }); return o }
// What the page shows, and the invoices it still has to draw for us.
function state() {
  const P = plan(ymd(local())), s = sysGet().data, pp = s.on ? papers() : {};
  return { on: !!s.on, mail: $app.settings().smtp.enabled && !M.isTest(), test: M.isTest(), steps: STEPS, list: P.map((x) => L.omit(x, ["sig", "contact", "left", "cur"])), log: (s.log || []).slice(0, 10),
    need: s.on ? P.filter((x) => !x.why && (!pp[x.id] || pp[x.id].sig !== x.sig)).map((x) => x.id) : [] };
}
function turn(on, by) {
  const s = sysGet(); put("_sys", "chase", Object.assign({}, s.data, { on: !!on, by, at: new Date().toISOString() }));
  if (!on) { const pp = papers(); Object.keys(pp).forEach((k) => $app.delete(pp[k].rec)) }
}
function paper(id, html) {
  const x = plan(ymd(local())).find((q) => q.id === id); if (!x || !sysGet().data.on) return;
  html = String(html || ""); if (html.length > 3000000 || M.activeHtml(html)) throw new BadRequestError("This invoice can't be prepared.");
  put("_paper", id, { html: M.sealDoc(html), sig: x.sig });
}
// The email. It gets a little firmer each time, never rude: the money may already be on its way. With several invoices
// the one reminded the fewest times sets the tone, so nobody reads "third reminder" about an invoice they hear of first.
function letter(items, co) {
  const n = Math.min.apply(null, items.map((x) => x.n)), one = items.length === 1, nums = items.map((x) => x.number).join(", ");
  const name = co.name || "GTGlobal Engineering", first = String(items[0].contact || "").trim().split(/\s+/)[0];
  const rows = items.map((x) => "<b>" + esc(x.number) + "</b> · " + esc(x.amount) + " · due " + day(x.due) + " (" + x.late + " days ago)").join("<br>");
  const ask = n === 1 ? "Could you please check when " + (one ? "it" : "they") + " will be paid?" : n === 2 ? "We have written about this before. Could you please pay " + (one ? "it" : "them") + " this week, or tell us the payment date?"
    : "This is our third reminder. Please pay " + (one ? "it" : "them") + " now, or contact us today if something is wrong with the invoice" + (one ? "" : "s") + ".";
  const P = ["Hello" + (first ? " " + esc(first) : "") + ",", (one ? "This invoice is not paid yet:" : "These invoices are not paid yet:"), rows, ask];
  if (co.iban) P.push("Payment to " + esc(name) + ", IBAN " + esc(co.iban) + (co.bic ? ", BIC " + esc(co.bic) : "") + ", reference " + esc(nums) + ".");
  P.push("If you have already paid, thank you, and please ignore this message.", "The invoice" + (one ? " is" : "s are") + " attached as PDF.", "Kind regards,<br>" + esc(name) + (co.email ? "<br>" + esc(co.email) : "") + (co.phone ? "<br>" + esc(co.phone) : ""));
  return { subject: ((n >= 3 ? "Third payment reminder" : n === 2 ? "Second payment reminder" : "Payment reminder") + ": invoice" + (one ? " " : "s ") + nums).slice(0, 200), html: M.shell(n >= 3 ? "Third payment reminder" : "Payment reminder", P) };
}
// Makes the PDFs one inside the other (each lives only until its callback returns), then sends one email with all of them.
function mail(items, co, pp) {
  const F = require(`${__hooks}/gtg_pdf.js`), T = letter(items, co), files = [];
  const next = (k) => {
    if (k === items.length) return M.sendFiles(items[0].to, T.subject, T.html, files);
    F.make(L.parse(pp[items[k].id].rec).html, (path) => { files.push({ name: "Invoice_" + String(items[k].number).replace(/[^\w.\-]+/g, "_") + ".pdf", path }); next(k + 1) }, k > 0);
  };
  next(0);
}
function run(trigger) {
  const today = ymd(local()), s0 = sysGet(), pp = papers(), P = plan(today);
  const out = { at: new Date().toISOString(), date: today, trigger, sent: [], failed: [], wait: [] };
  // The day is marked first: a restart in the middle can't send the same emails twice.
  put("_sys", "chase", Object.assign({}, s0.data, { lastRun: today }));
  const G = {};
  P.filter((x) => x.ready).forEach((x) => {
    if (!pp[x.id] || pp[x.id].sig !== x.sig) { out.wait.push(x.number); return }
    const k = x.clientId + "|" + x.co; (G[k] = G[k] || []).push(x);
  });
  Object.keys(G).forEach((k) => {
    const items = G[k].slice(0, PER), who = items[0].client + " (" + items.map((x) => x.number).join(", ") + ")";
    try { mail(items, coDet(items[0].co), pp) } catch (e) { out.failed.push(who + ": " + String(e && e.message || e).slice(0, 160)); return }
    out.sent.push(who);
    items.forEach((x) => {
      const d = L.getDoc("invoices", x.id); if (!d) return; const i = d.data;
      d.rec.set("data", Object.assign({}, i, { reminders: (i.reminders || []).concat([today]), history: (i.history || []).concat([{ at: new Date().toISOString(), by: "GTG", what: "Payment reminder " + x.n + " emailed to " + x.to }]) }));
      $app.save(d.rec); L.broadcast("invoices", x.id, false);
    });
  });
  // Paid invoices don't need their paper any more.
  const live = {}; P.forEach((x) => { if (!x.why) live[x.id] = 1 });
  Object.keys(pp).forEach((k) => { if (!live[k]) try { $app.delete(pp[k].rec) } catch (_) { } });
  const s = sysGet(); if (out.sent.length || out.failed.length || out.wait.length || trigger === "manual") put("_sys", "chase", Object.assign({}, s.data, { log: [out].concat(s.data.log || []).slice(0, 30) }));
  return out;
}
function tick(now) {
  const s = sysGet().data, d = now.getUTCDay(); if (!s.on || d === 0 || d === 6 || s.lastRun === ymd(now)) return;
  run("schedule");
}
// The people who may see and use this: those who handle invoices.
function guard(auth) { const u = L.me(auth); if (!u || ROLES.indexOf(u.role) < 0 || !L.canDo(u, "invoices.manage") || u.COS) throw new ForbiddenError("Only people who handle invoices can do that."); return u }
module.exports = { state, turn, paper, run, tick, guard };
