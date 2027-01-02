// GTG Workforce: client sign-off on variations (extra work outside the contract).
// Staff send a quoted variation to the client; a commercial client login approves it with a drawn signature, or says no.
const L = require(`${__hooks}/gtg_lib.js`);

function putDoc(col, key, data) {
  const ex = L.getDoc(col, key); const r = ex ? ex.rec : new Record($app.findCollectionByNameOrId("docs"));
  r.set("col", col); r.set("key", key); r.set("data", L.omit(data, ["id"])); $app.save(r); L.broadcast(col, key, false);
}
const today = () => new Date().toISOString().slice(0, 10);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = n => "€" + (Math.round((+n || 0) * 100) / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const value = v => v.billing === "hourly" ? (+v.hours || 0) * (+v.rate || 0) : (+v.value || 0);

function load(id) {
  const d = L.getDoc("variations", id); if (!d) throw new NotFoundError("Variation not found.");
  const v = Object.assign({}, d.data, { id: id });
  const p = L.getDoc("projects", v.projectId); if (!p) throw new BadRequestError("The project of this variation was not found.");
  return { v: v, p: Object.assign({}, p.data, { id: v.projectId }) };
}

// Staff: mark the variation as sent for sign-off and email the client's commercial logins.
function send(u, id) {
  const x = load(id), v = x.v, p = x.p;
  if (v.status !== "quoted") throw new BadRequestError("Only a quoted variation can be sent for sign-off.");
  const signers = L.listCol("cusers").filter(c => c.clientId === p.clientId && c.role !== "site" && /@/.test(c.email || ""));
  v.sentOn = today(); v.sentBy = u.name || ""; putDoc("variations", id, v);
  const M = require(`${__hooks}/gtg_mail.js`); const mailed = []; let note = "";
  for (let i = 0; i < signers.length; i++) {
    const c = signers[i];
    try {
      M.send(c.email, "Please review variation V" + v.no + ": " + String(v.title || "").slice(0, 120), M.shell("Variation V" + esc(v.no) + " for your approval", [
        "Hello " + esc(String(c.name || "").split(" ")[0] || "there") + ",",
        "We have priced extra work on <b>" + esc(p.name) + "</b>: " + esc(v.title) + ".",
        "Value: <b>" + money(value(v)) + "</b> excl. VAT.",
        "Please open it, then approve and sign it, or tell us no, before we start the work."], "Review the variation", M.appUrl() + "/#cvar"));
      mailed.push(c.email);
    } catch (err) { note = String(err && err.message || err); break }
  }
  return { ok: true, signers: signers.length, mailed: mailed, note: note };
}

// Client (commercial login on that project): approve with a signature, or say no.
function sign(u, id, b, ip) {
  if (u.role !== "client" || u.site) throw new ForbiddenError("Only the client's commercial login can sign variations.");
  const x = load(id), v = x.v;
  if (u.P.indexOf(v.projectId) < 0 || !v.sentOn) throw new ForbiddenError("You can't sign this variation.");
  if (v.status !== "quoted") throw new BadRequestError("This variation has already been answered.");
  const ok = b.ok === true, name = String(b.name || "").trim().slice(0, 120), note = String(b.note || "").trim().slice(0, 1000);
  const sig = String(b.sig || "");
  if (name.length < 3) throw new BadRequestError("Type your full name.");
  if (ok && (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(sig) || sig.length > 300000)) throw new BadRequestError("Please draw your signature.");
  if (!ok && !note) throw new BadRequestError("Tell us why, so we can change the price or the scope.");
  v.status = ok ? "approved" : "rejected"; v.approvedOn = ok ? today() : "";
  v.clientSign = { ok: ok, name: name, cuserId: u.cuserId, login: u.name || "", at: new Date().toISOString(), ip: String(ip || "").slice(0, 60), sig: ok ? sig : "", value: value(v) };
  v.clientNote = note;
  putDoc("variations", id, v);
  // Let the company know; a failed email never undoes the answer.
  try {
    const k = L.coOfDoc("projects", v.projectId), co = L.getDoc("settings", k === "main" ? "company" : "co-" + k); const to = co && co.data.email;
    if (to && /@/.test(to)) {
      const M = require(`${__hooks}/gtg_mail.js`);
      M.send(to, "V" + v.no + " " + (ok ? "approved" : "declined") + " by " + name, M.shell("Variation V" + esc(v.no) + (ok ? " approved" : " declined"), [
        esc(name) + (ok ? " approved and signed " : " said no to ") + "<b>V" + esc(v.no) + ": " + esc(v.title) + "</b> (" + money(value(v)) + ").",
        note ? "Comment: “" + esc(note) + "”" : ""].filter(Boolean), "Open the project budget", M.appUrl() + "/#budget"));
    }
  } catch (_) { }
  return { ok: true, status: v.status };
}

module.exports = { send, sign, value };
