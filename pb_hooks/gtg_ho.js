// GTG Workforce: handover acceptance and the end of the defects period.
// The client's commercial login signs; signing sets the retention release dates on the project.
const L = require(`${__hooks}/gtg_lib.js`);

function putDoc(col, key, data) {
  const ex = L.getDoc(col, key); const r = ex ? ex.rec : new Record($app.findCollectionByNameOrId("docs"));
  r.set("col", col); r.set("key", key); r.set("data", L.omit(data, ["id"])); $app.save(r); L.broadcast(col, key, false);
}
const today = () => new Date().toISOString().slice(0, 10);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function addMonths(d, m) { const x = new Date(d + "T00:00:00Z"); x.setUTCMonth(x.getUTCMonth() + (+m || 0)); return x.toISOString().slice(0, 10) }
function load(pid) { const d = L.getDoc("projects", pid); if (!d) throw new NotFoundError("Project not found."); return Object.assign({}, d.data, { id: pid }) }
function notClosed(pid) { return L.listCol("snags").filter(s => s.projectId === pid && s.status !== "closed").length }
function stageOf(b) { const s = String(b.stage || ""); if (s !== "handover" && s !== "final") throw new BadRequestError("Unknown stage."); return s }

// Record a signature and set the retention dates.
function apply(p, stage, sig) {
  const t = String(sig.at).slice(0, 10);
  if (stage === "handover") {
    if (p.handover) throw new BadRequestError("The handover is already accepted.");
    p.handover = Object.assign(sig, { openSnags: notClosed(p.id) });
    p.retDue1 = t; p.retDue2 = addMonths(t, +p.defectsMonths || 12);
  } else {
    if (!p.handover) throw new BadRequestError("Accept the handover first.");
    if (p.finalSign) throw new BadRequestError("The defects period is already signed off.");
    if (notClosed(p.id)) throw new BadRequestError("Close every snag before the final sign-off.");
    p.finalSign = sig; p.retDue2 = t;
  }
  putDoc("projects", p.id, p);
}

// Staff: ask the client to sign, and email the client's commercial logins.
function request(u, pid, b) {
  const stage = stageOf(b), p = load(pid);
  if (stage === "handover" && p.handover) throw new BadRequestError("The handover is already accepted.");
  if (stage === "final" && (!p.handover || p.finalSign)) throw new BadRequestError("There is nothing to sign off.");
  if (stage === "final" && notClosed(pid)) throw new BadRequestError("Close every snag before asking for the final sign-off.");
  if (stage === "handover") p.hoSentOn = today(); else p.finSentOn = today();
  putDoc("projects", pid, p);
  const signers = L.listCol("cusers").filter(c => c.clientId === p.clientId && c.role !== "site" && /@/.test(c.email || ""));
  const M = require(`${__hooks}/gtg_mail.js`); const mailed = []; let note = "";
  for (let i = 0; i < signers.length; i++) {
    const c = signers[i];
    try {
      M.send(c.email, (stage === "handover" ? "Please accept the handover: " : "Defects period sign-off: ") + String(p.name || "").slice(0, 120), M.shell(stage === "handover" ? "Handover for your acceptance" : "Defects period sign-off", [
        "Hello " + esc(String(c.name || "").split(" ")[0] || "there") + ",",
        stage === "handover" ? "The work on <b>" + esc(p.name) + "</b> is ready to hand over. The handover pack lists the documents, approved variations and the snag register."
          : "The defects period on <b>" + esc(p.name) + "</b> is complete and every snag is closed.",
        "Please open it and sign in the portal."], "Open the handover", M.appUrl() + "/#progress"));
      mailed.push(c.email);
    } catch (err) { note = String(err && err.message || err); break }
  }
  return { ok: true, signers: signers.length, mailed: mailed, note: note };
}

// Client (commercial login): sign with a drawn signature.
function sign(u, pid, b, ip) {
  if (u.role !== "client" || u.site) throw new ForbiddenError("Only the client's commercial login can sign the handover.");
  if (u.P.indexOf(pid) < 0) throw new ForbiddenError("You can't sign for this project.");
  const stage = stageOf(b), p = load(pid);
  if (stage === "handover" && !p.hoSentOn) throw new BadRequestError("The handover hasn't been sent to you yet.");
  if (stage === "final" && !p.finSentOn) throw new BadRequestError("The final sign-off hasn't been sent to you yet.");
  const name = String(b.name || "").trim().slice(0, 120), sig = String(b.sig || "");
  if (name.length < 3) throw new BadRequestError("Type your full name.");
  if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(sig) || sig.length > 300000) throw new BadRequestError("Please draw your signature.");
  apply(p, stage, { name: name, at: new Date().toISOString(), sig: sig, cuserId: u.cuserId, login: u.name || "", ip: String(ip || "").slice(0, 60) });
  try {
    const k = L.coOf(p), co = L.getDoc("settings", k === "main" ? "company" : "co-" + k); const to = co && co.data.email;
    if (to && /@/.test(to)) { const M = require(`${__hooks}/gtg_mail.js`); M.send(to, (stage === "handover" ? "Handover accepted: " : "Defects period signed off: ") + p.name, M.shell(stage === "handover" ? "Handover accepted" : "Defects period signed off", [esc(name) + " signed for <b>" + esc(p.name) + "</b>. The retention release dates on the project have been updated."], "Open the project", M.appUrl() + "/#progress")) }
  } catch (_) { }
  return { ok: true };
}

// Staff: the client signed a paper copy.
function paper(u, pid, b) {
  const stage = stageOf(b), p = load(pid);
  const name = String(b.name || "").trim().slice(0, 120), date = String(b.date || "");
  if (name.length < 3) throw new BadRequestError("Who signed for the client?");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today()) throw new BadRequestError("Choose the date it was signed.");
  apply(p, stage, { name: name, at: date + "T12:00:00.000Z", paper: true, by: u.name || "" });
  return { ok: true };
}

module.exports = { request, sign, paper, addMonths };
