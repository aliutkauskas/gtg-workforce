/// <reference path="../pb_data/types.d.ts" />
// Money advances: the messages. Called after an advance is saved; never blocks the save.
// Phone reminder to the people who approve when a worker asks, to the people who pay when it is approved, and to the
// worker at every answer. Once it is paid the worker also gets an email with the details.
const L = require(`${__hooks}/gtg_lib.js`);
const eur = (n) => "€" + (Math.round((+n || 0) * 100) / 100).toFixed(2);
const day = (d) => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(d || ""); return m ? +m[3] + " " + ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+m[2] - 1] + " " + m[1] : "" };

function emailPaid(key, nw) {
  const M = require(`${__hooks}/gtg_mail.js`);
  const wd = L.getDoc("workers", nw.workerId), w = wd ? wd.data : {}, to = String(w.email || "").trim();
  if (!/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(to)) return;
  const esc = (x) => String(x == null ? "" : x).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let lt = false;
  try {
    const us = $app.findRecordsByFilter("users", "role = 'worker' && workerId = {:w}", "", 1, 0, { w: nw.workerId }), lg = L.getDoc("_sys", "langs");
    lt = !!(us.length && lg && lg.data[us[0].id] === "lt");
  } catch (_) { }
  const cash = nw.how === "cash", amt = eur(nw.amount), first = esc(w.first || "");
  const P = lt
    ? ["Labas, " + first + ",", "Jums išmokėtas avansas: <b>" + amt + "</b>, " + esc(String(nw.paidOn || "")) + ", " + (cash ? "grynaisiais" : "banko pavedimu") + ".", "Numeris: " + esc(nw.no) + ".", "Ši suma bus išskaityta iš kito atlyginimo."]
    : ["Hello " + first + ",", "Your advance has been paid: <b>" + amt + "</b> on " + day(nw.paidOn) + ", " + (cash ? "in cash" : "by bank transfer") + ".", "Reference: " + esc(nw.no) + ".", "It is part of your pay, paid early, so it comes off your next payslip."];
  M.send(to, lt ? "Avansas išmokėtas: " + amt : "Advance paid: " + amt, M.shell(lt ? "Avansas išmokėtas" : "Advance paid", P, lt ? "Atidaryti kvitą" : "Open the receipt", M.appUrl() + "/#advances"));
  const d = L.getDoc("advances", key); if (!d) return;
  d.rec.set("data", Object.assign({}, d.data, { mailed: new Date().toISOString().slice(0, 10) })); $app.save(d.rec); L.broadcast("advances", key, false);
}

function afterSave(u, key, old, nw) {
  if (!nw) return;
  const was = old ? old.status : "", is = nw.status; if (was === is) return;
  try {
    const X = require(`${__hooks}/gtg_push.js`), amt = eur(nw.amount), tag = "adv-" + key;
    const note = nw.answer ? " " + String(nw.answer).slice(0, 120) : "";
    const wd = L.getDoc("workers", nw.workerId), name = wd ? [wd.data.first, wd.data.last].filter(Boolean).join(" ") : "";
    const office = (act) => $app.findAllRecords("users").filter((r) => r.id !== u.id && !r.getBool("disabled") && !r.getBool("readOnly") && L.canDo({ role: r.getString("role") }, act) && L.coHears(r.id, "", nw.workerId)).map((r) => r.id);
    const worker = (m) => X.toUsers(X.workerUsers(nw.workerId), Object.assign({ url: "#advances", tag }, m));
    if (is === "requested") X.toUsers(office("advances.approve"), { title: "Advance to approve", body: name + " asks for " + amt, url: "#advances", tag, lt: { title: "Patvirtinkite avansą", body: name + " prašo " + amt } });
    if (is === "approved" && was !== "paid") {
      worker({ title: "Advance approved", body: amt + " is approved. We will tell you when it is paid." + note, lt: { title: "Avansas patvirtintas", body: amt + " patvirtinta. Pranešime, kai bus išmokėta." + note } });
      X.toUsers(office("advances.pay"), { title: "Advance to pay", body: name + ": " + amt, url: "#advances", tag, lt: { title: "Išmokėkite avansą", body: name + ": " + amt } });
    }
    if (is === "declined") worker({ title: "Advance declined", body: "Your advance of " + amt + " was not approved." + note, lt: { title: "Avansas nepatvirtintas", body: "Jūsų " + amt + " avansas nepatvirtintas." + note } });
    if (is === "paid") worker({ title: "Advance paid", body: amt + (nw.how === "cash" ? " paid in cash." : " is on its way to your bank account.") + " It comes off your next pay.", lt: { title: "Avansas išmokėtas", body: amt + (nw.how === "cash" ? " išmokėta grynaisiais." : " pervesta į jūsų banko sąskaitą.") + " Suma bus išskaityta iš kito atlyginimo." } });
  } catch (e) { console.log("advance message failed", e) }
  if (is === "paid") try { emailPaid(key, nw) } catch (e) { console.log("advance email not sent:", e && e.message || e) }
}
module.exports = { afterSave };
