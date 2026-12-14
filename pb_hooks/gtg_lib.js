// GTG Workforce: who may read and write which documents.
// Every document lives in the "docs" collection as {col, key, data}.
const STAFF = ["superadmin", "admin", "manager", "accountant"];
const BUDGET = ["contractValue", "targetMargin", "bWages", "bCars", "bHousing", "bFlights", "bOther", "sections", "retDue1", "retDue2", "retPaid"];
const COLS = ["settings","clients","projects","workers","hours","cars","houses","stays","flights","docs","invoices","costs","payslips","rates","templates","requests","cusers","tools","diary","clocks","tasks","pdocs","leave","variations","pos","terms","sdn","bank","audit","dsr","pack","journal","assets","quotes","snags","issues","jobs"];

function parse(rec) { try { return JSON.parse(rec.getString("data") || "{}") } catch (_) { return {} } }
function getDoc(col, key) {
  try { const r = $app.findFirstRecordByFilter("docs", "col = {:c} && key = {:k}", { c: col, k: key }); return { rec: r, data: parse(r) } } catch (_) { return null }
}
function listCol(col) { return $app.findRecordsByFilter("docs", "col = {:c}", "", 0, 0, { c: col }).map(r => Object.assign(parse(r), { id: r.getString("key") })) }
function omit(o, keys) { const x = Object.assign({}, o); keys.forEach(k => delete x[k]); return x }
function canon(v) { if (Array.isArray(v)) return "[" + v.map(canon).join(",") + "]"; if (v && typeof v === "object") return "{" + Object.keys(v).sort().map(k => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}"; return JSON.stringify(v) }
function pick(o, keys) { const x = {}; keys.forEach(k => { if (o[k] !== undefined) x[k] = o[k] }); return x }

// Who is asking: role plus the worker / client-user links on the login.
function me(auth) {
  if (auth.getBool && auth.getBool("disabled")) throw new UnauthorizedError("This login is switched off.");
  const u = { id: auth.id, role: auth.getString("role"), name: auth.getString("name"), workerId: auth.getString("workerId"), cuserId: auth.getString("cuserId") };
  if (u.role === "worker") {
    const w = getDoc("workers", u.workerId); u.pid = w ? w.data.projectId : "";
    u.houses = listCol("stays").filter(s => s.workerId === u.workerId).map(s => s.houseId);
    // Projects the worker may see: the current one and any they logged hours on; and only those clients.
    const pj = {}; if (u.pid) pj[u.pid] = 1; listCol("hours").forEach(h => { if (h.workerId === u.workerId && h.projectId) pj[h.projectId] = 1 });
    u.PJ = Object.keys(pj); u.CL = listCol("projects").filter(p => pj[p.id]).map(p => p.clientId);
    // Crew tasks: point id -> the stages this worker may tick on it.
    u.T = {}; listCol("jobs").forEach(j => { if (j.projectId !== u.pid || (j.crew || []).indexOf(u.workerId) < 0) return; (j.taskIds || []).forEach(t => { (u.T[t] = u.T[t] || []).push(j.stage) }) });
  }
  if (u.role === "client") {
    const c = getDoc("cusers", u.cuserId); u.cu = c ? Object.assign(c.data, { id: u.cuserId }) : null;
    const cid = u.cu ? u.cu.clientId : "__none__", ids = (u.cu && u.cu.projectIds) || [];
    u.clientId = cid;
    u.P = listCol("projects").filter(p => p.clientId === cid && (!ids.length || ids.indexOf(p.id) >= 0)).map(p => p.id);
    u.site = !u.cu || u.cu.role === "site";
    // Subcontracting projects (by type, client type, or progress lines/tasks): the client never approves hours there.
    const cl = getDoc("clients", cid), ct = cl ? cl.data.type : "", has = {};
    listCol("tasks").concat(listCol("jobs")).forEach(t => { has[t.projectId] = 1 });
    u.SUB = listCol("projects").filter(p => inP(u, p.id) && ((p.type || ct) === "subcontracting" || has[p.id])).map(p => p.id);
  }
  return u;
}
const inP = (u, pid) => u.P.indexOf(pid) >= 0;

// What this person can see of one document (null = nothing).
function view(u, col, d) {
  if (COLS.indexOf(col) < 0) return null; // _sys and anything unknown: server only, for every role
  if (STAFF.indexOf(u.role) >= 0) {
    if (col === "audit") return u.role === "superadmin" || u.role === "admin" ? d : null;
    return u.role === "manager" && (col === "bank" || col === "journal" || col === "assets" || (col === "settings" && /^(bank|ye-)/.test(d.id || ""))) ? null : d;
  }
  if (u.role === "worker") {
    const own = d.workerId === u.workerId;
    switch (col) {
      case "settings": return /^(close-|bank|ye-)/.test(d.id) ? null : d;
      case "projects": return u.PJ.indexOf(d.id) >= 0 ? omit(d, BUDGET.concat(["rate", "otRate", "mainContractor"])) : null;
      case "clients": return u.CL.indexOf(d.id) >= 0 ? pick(d, ["id", "name", "type"]) : null;
      case "workers": return d.id === u.workerId ? d : null;
      case "hours": case "flights": case "docs": case "payslips": case "requests": case "clocks": case "stays": case "cars": case "tools": case "leave": case "terms": case "dsr": case "pack": return own ? d : null;
      case "houses": return u.houses.indexOf(d.id) >= 0 ? omit(d, ["rent", "landlord"]) : null;
      case "rates": return own ? omit(d, ["bill", "billOt"]) : null;
      case "templates": return d;
      case "tasks": return d.projectId === u.pid && u.T[d.id] ? d : null;
      case "snags": return d.projectId === u.pid && d.assignee === u.workerId ? d : null;
      case "issues": return own ? d : null;
      case "jobs": return d.projectId === u.pid && (d.crew || []).indexOf(u.workerId) >= 0 ? d : null;
      default: return null;
    }
  }
  if (u.role === "client") {
    switch (col) {
      case "settings": return /^(close-|bank|ye-)/.test(d.id) ? null : d;
      case "clients": return d.id === u.clientId ? d : null;
      case "projects": return inP(u, d.id) ? omit(d, u.site ? BUDGET.concat(["rate", "otRate"]) : BUDGET) : null;
      case "workers": return inP(u, d.projectId) ? pick(d, ["id", "first", "last", "position", "nat", "projectId", "status", "start", "kind"]) : null;
      case "hours": return inP(u, d.projectId) && u.SUB.indexOf(d.projectId) < 0 ? d : null;
      case "diary": case "tasks": case "snags": return inP(u, d.projectId) ? d : null;
      case "pdocs": return inP(u, d.projectId) && d.share ? d : null;
      case "rates": return !u.site && inP(u, d.projectId) ? omit(d, ["pay", "payOt"]) : null;
      case "invoices": return !u.site && d.clientId === u.clientId && d.status !== "draft" ? omit(d, ["history"]) : null;
      case "variations": return !u.site && inP(u, d.projectId) && d.sentOn ? omit(d, ["cost", "note", "sentBy"]) : null;
      case "cusers": return d.id === u.cuserId ? d : null;
      default: return null;
    }
  }
  return null;
}

// May this person write (or delete, when nw is null) this document?
function canWrite(u, col, old, nw) {
  if (col === "audit") return false; // the access log is written by the server only
  if (STAFF.indexOf(u.role) >= 0) {
    if (col === "settings" && (old || nw || {}).id === "permissions") return u.role === "superadmin";
    if (col === "bank" || (col === "settings" && /^(bank|ye-)/.test((old || nw || {}).id || ""))) return u.role !== "manager";
    if (col === "assets") return u.role !== "manager";
    if (col === "journal") { if (u.role === "manager") return false; const m = String((nw || old || {}).date || "").slice(0, 7); const c = getDoc("settings", "close-" + m); const om = old ? String(old.date || "").slice(0, 7) : m; const c2 = getDoc("settings", "close-" + om); return !(c && c.data.closedAt) && !(c2 && c2.data.closedAt) }
    return true;
  }
  const both = [old, nw].filter(Boolean);
  if (u.role === "worker") {
    const own = both.every(d => d.workerId === u.workerId);
    if (col === "hours") return own && (!old || old.status !== "approved") && (!nw || (nw.status === "pending" && (nw.projectId === u.pid || (!!old && old.projectId === nw.projectId))));
    if (col === "docs") {
      if (own && !old && nw && nw.type === "Signed agreement" && nw.requestId) { const q = getDoc("requests", nw.requestId); return !!q && q.data.workerId === u.workerId && q.data.status === "signed" }
      return own && (!old || old.status !== "approved") && (!nw || ["pending", undefined].indexOf(nw.status) >= 0);
    }
    if (col === "clocks") return own;
    if (col === "pack") return own && !old && !!nw;
    if (col === "dsr") return own && (!old || old.status === "open") && (!nw || ["open", "cancelled"].indexOf(nw.status) >= 0);
    if (col === "leave") return own && (!old || old.status === "requested") && (!nw || ["requested", "cancelled"].indexOf(nw.status) >= 0);
    if (col === "terms") return own && (!old || (old.status === "requested" && old.by === "worker")) && (!nw || (nw.by === "worker" && ["requested", "cancelled"].indexOf(nw.status) >= 0));
    if (col === "requests") return own && !!old && !!nw && ["submitted", "signed"].indexOf(nw.status) >= 0 && old.status !== "approved";
    if (col === "snags") { const FX = ["status", "fixNote", "fixPhotos", "fixedBy", "fixedOn"]; return !!old && !!nw && old.projectId === u.pid && nw.projectId === u.pid && old.assignee === u.workerId && old.status === "open" && nw.status === "fixed" && canon(omit(old, FX)) === canon(omit(nw, FX)) }
    if (col === "issues") return !old && !!nw && nw.workerId === u.workerId && nw.projectId === u.pid && nw.status === "open" && !nw.reply && !nw.doneBy && !nw.doneOn && (!nw.taskId || !!u.T[nw.taskId]);
    if (col === "tasks") {
      // Crew only: add ticks for their task's stage (earlier stages may be filled in with it). No changes to ticks already there.
      const ok = old && nw && u.T[old.id];
      if (!ok || old.projectId !== u.pid || nw.projectId !== u.pid || canon(omit(old, ["done", "log"])) !== canon(omit(nw, ["done", "log"]))) return false;
      const od = old.done || {}, nd = nw.done || {};
      if (Object.keys(od).some(k => !nd[k] || canon(od[k]) !== canon(nd[k]))) return false;
      const add = Object.keys(nd).filter(k => !od[k]);
      if (!add.every(k => u.T[old.id].indexOf(k) >= 0 || (nd[k] && u.T[old.id].indexOf(nd[k].auto) >= 0 && add.indexOf(nd[k].auto) >= 0))) return false;
      const ol = (old.log || []).map(canon), nl = nw.log || [];
      return nl.length <= 40 && nl.every(l => ol.indexOf(canon(l)) >= 0 || (l && add.indexOf(l.s) >= 0 && !l.undo));
    }
    return false;
  }
  if (u.role === "client") {
    if (col === "hours") return !!old && !!nw && both.every(d => inP(u, d.projectId) && u.SUB.indexOf(d.projectId) < 0) && old.workerId === nw.workerId && canon(omit(old, ["status", "approvedBy", "approvedAt", "note", "reason"])) === canon(omit(nw, ["status", "approvedBy", "approvedAt", "note", "reason"]));
    if (col === "diary") return both.every(d => inP(u, d.projectId));
    if (col === "snags") {
      if (!old) return !!nw && inP(u, nw.projectId) && nw.status === "open" && nw.raisedRole === "client" && !nw.fixedOn && !nw.closedOn && !(nw.fixPhotos || []).length;
      const CL = ["status", "closedBy", "closedOn", "closedRole", "reopenNote", "reopened"];
      return !!nw && inP(u, old.projectId) && nw.projectId === old.projectId && old.status === "fixed" && ["closed", "open"].indexOf(nw.status) >= 0 && canon(omit(old, CL)) === canon(omit(nw, CL));
    }
    return false;
  }
  return false;
}

// Field checks for every write, whoever sends it: dates must be dates, numbers must be numbers in range,
// no HTML or script in text, and no oversized fields.
const DATES = {"jobs":["end","created"],"issues":["raisedOn"],"quotes":["date","validUntil","start","end","wonOn","sentOn","lostOn"],"snags":["raisedOn","due","fixedOn","closedOn"],"assets":["inUse"],"terms":["lastDay","created"],"variations":["date","approvedOn","sentOn"],"pos":["date","due"],"leave":["from","to","created","decidedAt"],"tasks":["start","end"],"pdocs":["date"],"tools":["serviceDue","issuedOn"],"diary":["date"],"requests":["due","created","submitted","expires","signedAt","cStart","cEnd"],"rates":["updated"],"clients":["contractStart","contractEnd"],"projects":["start","end","retDue1","retDue2"],"workers":["start","a1Expiry","dob","passportExpiry","valttiExpiry","permitExpiry","sodra1At"],"cars":["insurance","inspection"],"stays":["checkIn","checkOut"],"flights":["date","ticketAt"],"docs":["expires","uploaded"],"hours":["date"],"invoices":["issued","due","certOn"],"payslips":["paidOn","issued"],"costs":["date","due"]};
const MONTHS = {"invoices":["period"],"payslips":["period"]};
const NUMS = {"hours":{"hours":[0,24],"ot":[0,24],"dayFrac":[0,1]},"leave":{"days":[0,400]}};
const HTML_OK = ["templates", "settings"]; // these hold formatted text written by staff
const RD = /^\d{4}-\d{2}-\d{2}(T[0-9:.]+(Z|[+-]\d{2}:?\d{2})?)?$/, RM = /^\d{4}-\d{2}$/, TAG = /<\s*[a-z!\/?]|javascript:|\bon[a-z]+\s*=/i;
function validate(u, col, d) {
  const raw = JSON.stringify(d);
  if (raw.length > 3000000) return "This record is too large.";
  for (const k of (DATES[col] || [])) { const v = d[k]; if (v !== undefined && v !== null && v !== "" && !(typeof v === "string" && RD.test(v))) return "“" + k + "” must be a date." }
  for (const k of (MONTHS[col] || [])) { const v = d[k]; if (v !== undefined && v !== null && v !== "" && !(typeof v === "string" && RM.test(v))) return "“" + k + "” must be a month." }
  const N = NUMS[col] || {};
  for (const k in N) { const v = d[k]; if (v === undefined || v === null || v === "") continue; const n = Number(v); if (!isFinite(n) || n < N[k][0] || n > N[k][1]) return "“" + k + "” must be a number from " + N[k][0] + " to " + N[k][1] + "." }
  const staff = STAFF.indexOf(u.role) >= 0, maxStr = staff ? 200000 : 20000;
  let bad = "";
  const walk = (v, path) => {
    if (bad) return;
    if (typeof v === "string") {
      const big = /^data:image\/(png|jpe?g|webp);base64,/.test(v); // drawn signatures and small photos
      if (!big && v.length > maxStr) bad = "“" + path + "” is too long.";
      else if (!big && HTML_OK.indexOf(col) < 0 && TAG.test(v)) bad = "“" + path + "” can't contain HTML or script.";
      return;
    }
    if (Array.isArray(v)) { v.forEach((x, i) => walk(x, path)); return }
    if (v && typeof v === "object") Object.keys(v).forEach(k => walk(v[k], k));
  };
  walk(d, "text");
  return bad;
}

// Personal data fields on a worker: changes to these are written to the access log (field names only, never the values).
const PERSONAL = ["first", "last", "dob", "nat", "personalCode", "phone", "email", "passportNo", "passportExpiry", "permitType", "permitNo", "permitExpiry", "fiTaxNo", "fiHetu", "atSv", "valttiNo", "valttiExpiry", "sodraNo", "a1No", "a1Expiry", "homeAddress", "ltAddress", "emergencyName", "emergencyPhone", "iban", "bank", "bic", "ivNo", "vatNo", "foreignTaxNo", "resCountry", "npd", "licence", "sizes", "notes", "photoUrl"];
const AUDIT_ACTS = ["view", "edit", "export", "download", "ack", "request", "erase", "change", "add", "delete", "mydata"];
function audit(u, act, workerId, what) {
  if (AUDIT_ACTS.indexOf(act) < 0) return;
  const rec = new Record($app.findCollectionByNameOrId("docs"));
  const key = "au-" + Date.now().toString(36) + "-" + $security.randomString(6);
  rec.set("col", "audit"); rec.set("key", key);
  rec.set("data", { at: new Date().toISOString(), by: u.id, byName: u.name || "", role: u.role, act: act, workerId: String(workerId || "").slice(0, 60), what: String(what || "").slice(0, 300) });
  $app.save(rec);
  broadcast("audit", key, false);
}
function changedPersonal(old, nw) { return PERSONAL.filter(k => canon((old || {})[k] === undefined ? "" : old[k]) !== canon((nw || {})[k] === undefined ? "" : nw[k])) }

// Site rules (projects.reqs): what a worker needs before being assigned (a1, valtti, fiTax, doc:<title>) or before the first shift (zko3, induction).
const REQ_LBL = { a1: "A1 certificate", valtti: "Valtti card", fiTax: "Finnish tax number", zko3: "ZKO3 notification", induction: "Site induction" };
function ltToday() { return new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10) }
function reqMiss(w, p, when) {
  const rq = (p && p.reqs) || []; if (!w || !rq.length) return [];
  const t = ltToday(), cl = ((w.clear || {})[p.id]) || {}; let docs = null; const out = [];
  rq.forEach((k) => {
    k = String(k); let ok = true, at = "assign";
    if (k === "a1") ok = !!w.a1No && !!w.a1Expiry && String(w.a1Expiry) >= t;
    else if (k === "valtti") ok = !!w.valttiNo && !!w.valttiExpiry && String(w.valttiExpiry) >= t;
    else if (k === "fiTax") ok = /^\d{12}$/.test(String(w.fiTaxNo || "").replace(/\s/g, ""));
    else if (k === "zko3") { at = "start"; ok = !!cl.zko3 }
    else if (k === "induction") { at = "start"; ok = !!cl.ind }
    else if (k.indexOf("doc:") === 0) {
      const ti = k.slice(4).trim().toLowerCase(); if (!docs) docs = listCol("docs").filter(d => d.workerId === w.id);
      ok = docs.some(d => [d.title, d.type].some(x => String(x || "").trim().toLowerCase() === ti) && d.status === "approved" && (!d.expires || String(d.expires) >= t));
    } else return;
    if (!ok && at === when) out.push(REQ_LBL[k] || k.slice(4).trim());
  });
  return out;
}
// Labels of the rules a staff change would break by moving the worker onto a new project.
function assignMiss(old, nw) {
  if (!nw.projectId || nw.status === "inactive" || (old && old.projectId === nw.projectId)) return [];
  const p = getDoc("projects", nw.projectId); if (!p) return [];
  return reqMiss(nw, Object.assign(p.data, { id: nw.projectId }), "assign");
}

// Tell signed-in pages about a change, but only those whose role may see the record (deletes go to everyone: only the key is sent).
function broadcast(col, key, del) {
  const msg = new SubscriptionMessage({ name: "gtg", data: JSON.stringify({ col: col, key: key, del: !!del }) });
  const clients = $app.subscriptionsBroker().clients();
  let d = null; if (!del) { const r = getDoc(col, key); d = r ? Object.assign(r.data, { id: key }) : null }
  const U = {};
  for (let id in clients) {
    const c = clients[id]; if (!c.hasSubscription("gtg")) continue;
    let ok = true;
    if (!del && col !== "jobs") { // job changes go to everyone, so a worker taken off a crew reloads too
      try { const a = c.get("auth"); if (!a) ok = false; else { const k = a.id; if (!(k in U)) U[k] = me(a); ok = !!d && !!view(U[k], col, Object.assign({}, d)) } } catch (_) { ok = false }
    }
    if (ok) c.send(msg);
  }
}

module.exports = { validate, STAFF, COLS, PERSONAL, parse, getDoc, listCol, me, view, canWrite, broadcast, omit, audit, changedPersonal, reqMiss, assignMiss };
