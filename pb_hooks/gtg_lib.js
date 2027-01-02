// GTG Workforce: who may read and write which documents.
// Every document lives in the "docs" collection as {col, key, data}.
const STAFF = ["superadmin", "admin", "manager", "accountant"];
const BUDGET = ["contractValue", "targetMargin", "bWages", "bCars", "bHousing", "bFlights", "bOther", "sections", "retDue1", "retDue2", "retPaid"];
const COLS = ["settings","clients","projects","workers","hours","cars","houses","stays","flights","docs","invoices","costs","payslips","rates","templates","requests","cusers","tools","diary","clocks","tasks","pdocs","leave","variations","pos","terms","sdn","bank","audit","dsr","pack","journal","assets","quotes","snags","issues","jobs","bills","wsizes","workwear","plans","advances","cands","regs"];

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
  const u = { id: auth.id, role: auth.getString("role"), name: auth.getString("name"), workerId: auth.getString("workerId"), cuserId: auth.getString("cuserId"), ro: !!(auth.getBool && auth.getBool("readOnly")) };
  if (u.role === "manager" || u.role === "accountant") { const c = coLimit(u.id); if (c.length) u.COS = c } // sees only these companies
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

// ---------- companies in different countries ----------
// A record without "co" belongs to the main company (settings/company); the others are settings/co-<id>. An HR manager or
// accountant can be limited to some companies (kept in _sys/companies: { login id: [company ids] }); owner and admins never.
// The page uses the same rules for its company switch (coSees in app/src/js/core/companies.js): change both together.
const CO_OWN = ["projects", "workers", "cars", "houses", "invoices", "costs", "quotes", "tools", "bank", "journal", "assets", "bills", "payslips"];
const CO_WP = ["hours", "clocks", "plans", "rates"], CO_WV = ["stays", "flights", "leave", "wsizes", "workwear"];
const CO_W = ["docs", "requests", "advances", "terms", "sdn", "dsr", "pack"], CO_P = ["tasks", "jobs", "snags", "issues", "variations", "pos", "diary", "pdocs"];
function coLimit(id) { const d = getDoc("_sys", "companies"), v = d && d.data[id]; return Array.isArray(v) ? v : [] }
const coOf = d => (d && d.co) || "main";
const coOfDoc = (col, id) => { const d = id ? getDoc(col, id) : null; return coOf(d && d.data) };
function coExists(id) { return id === "main" || (/^[A-Za-z0-9_-]{1,40}$/.test(String(id)) && !!getDoc("settings", "co-" + id)) }
function coMaps(u) {
  if (!u.cw) { u.cw = {}; u.cp = {}; listCol("projects").forEach(p => { u.cp[p.id] = coOf(p) }); listCol("workers").forEach(w => { u.cw[w.id] = { co: coOf(w), pid: w.projectId } }) }
  return u;
}
const setCo = id => { const m = /^(?:close-|bank|ye-)[^:]*:(.+)$/.exec(id); return m ? m[1] : "main" };
// May a limited login see (wr: change) this record?
function coSees(u, col, d, wr) {
  if (!u.COS) return true;
  const has = c => u.COS.indexOf(c || "main") >= 0; coMaps(u);
  const w = u.cw[d.workerId] || {}, p = d.projectId ? u.cp[d.projectId] || "main" : "";
  if (col === "settings") {
    const id = String(d.id || "");
    if (id === "company") return has("main");
    if (id.indexOf("co-") === 0) return has(id.slice(3));
    if (/^(close-|bank|ye-)/.test(id)) return has(setCo(id));
    return !wr; // shared settings: look only
  }
  if (col === "cands" || col === "regs") return false; // applicants belong to no company yet
  if (col === "workers") return has(d.co) || (!wr && !!p && has(p));
  if (CO_OWN.indexOf(col) >= 0) return has(d.co) && !(wr && col === "payslips" && !has(w.co));
  if (col === "rates") return has(w.co) || (!wr && !!p && has(p));
  if (CO_WP.indexOf(col) >= 0) return has(w.co) || (!!p && has(p));
  if (CO_WV.indexOf(col) >= 0) return has(w.co) || (!wr && !!w.pid && has(u.cp[w.pid]));
  if (CO_W.indexOf(col) >= 0) return has(w.co);
  if (CO_P.indexOf(col) >= 0) return has(p || "main");
  return true;
}
// A worker lent by another company: who they are and where they work, without pay, bank or ID details.
function coView(u, col, d) {
  if (!u.COS || !d) return d;
  if (!coSees(u, col, d)) return null;
  if (col === "workers" && u.COS.indexOf(coOf(d)) < 0) return pick(d, ["id", "co", "first", "last", "position", "nat", "projectId", "status", "start", "end", "kind", "taxProfile", "payType", "phone", "clear"]);
  if (col === "rates" && u.COS.indexOf((u.cw[d.workerId] || {}).co || "main") < 0) return omit(d, ["pay", "payOt", "payDay"]);
  return d;
}
// The company details a worker or client may see: only the companies they work with.
function coMine(u, id) {
  if (!u.CV) {
    u.CV = {}; const P = u.role === "worker" ? u.PJ : u.P;
    listCol("projects").forEach(p => { if ((P || []).indexOf(p.id) >= 0) u.CV[coOf(p)] = 1 });
    if (u.role === "worker") { u.CV[coOfDoc("workers", u.workerId)] = 1; listCol("payslips").forEach(p => { if (p.workerId === u.workerId) u.CV[coOf(p)] = 1 }) }
    else listCol("invoices").forEach(i => { if (i.clientId === u.clientId && i.status !== "draft") u.CV[coOf(i)] = 1 });
  }
  return !!u.CV[id];
}
// Office logins that should hear about this project or worker.
const coHears = (userId, pid, wid) => { const c = coLimit(userId); return !c.length || (!!pid && c.indexOf(coOfDoc("projects", pid)) >= 0) || (!!wid && c.indexOf(coOfDoc("workers", wid)) >= 0) };

// What this person can see of one document (null = nothing).
// HR (the manager login) works with clients, projects and people, but never sees client finances (Alan, 14 Dec):
// no rates we charge, invoices, quotes, contract values or budgets. Money they see: housing, travel and worker expenses.
const HR_HIDE = { projects: ["rate", "otRate", "contractValue", "targetMargin", "bWages", "bCars", "bHousing", "bFlights", "bOther", "retDue1", "retDue2", "retPaid", "retention"], rates: ["bill", "billOt"] };
const HR_NONE = ["invoices", "quotes", "variations", "pos", "bank", "journal", "assets", "bills"];
const HR_COSTS = ["Cars", "Flights", "Housing"];
function hrCost(d) { return HR_COSTS.indexOf(d.category) >= 0 || !!d.workerId }
function hrView(col, d) {
  if (HR_NONE.indexOf(col) >= 0) return null;
  if (col === "costs") return hrCost(d) ? d : null;
  if (col === "settings" && /^(bank|ye-|close-)/.test(d.id || "")) return null;
  let x = HR_HIDE[col] ? omit(d, HR_HIDE[col]) : d;
  if (col === "projects" && Array.isArray(d.sections)) x = Object.assign({}, x, { sections: d.sections.map(s => omit(s, ["value", "budget"])) });
  return x;
}
// Put back what HR could not see, so their saves never wipe it.
function hrMerge(col, old, nw) {
  (HR_HIDE[col] || []).forEach(k => { if (old && old[k] !== undefined) nw[k] = old[k]; else delete nw[k] });
  if (col === "projects" && Array.isArray(nw.sections)) {
    const os = (old && old.sections) || [];
    nw.sections = nw.sections.map(s => { const o = os.find(x => x && s && x.id === s.id); const y = Object.assign({}, s); ["value", "budget"].forEach(k => { if (o && o[k] !== undefined) y[k] = o[k]; else delete y[k] }); return y });
  }
}
function view(u, col, d) {
  if (COLS.indexOf(col) < 0) return null; // _sys and anything unknown: server only, for every role
  if (col === "settings" && d.id === "register" && STAFF.indexOf(u.role) < 0) return null; // holds the secret code of the registration link
  if (STAFF.indexOf(u.role) >= 0) {
    if (u.COS && !coSees(u, col, d)) return null;
    if (col === "regs") { if (u.reg === undefined) u.reg = canDo(u, "workers.edit"); return u.reg ? d : null } // passport and bank details of people who registered
    if (col === "cands") { if (u.rec === undefined) u.rec = canDo(u, "recruit.manage"); return u.rec ? d : null } // people who applied for work
    if (col === "audit") return u.role === "superadmin" || u.role === "admin" ? d : null;
    return coView(u, col, u.role === "manager" ? hrView(col, d) : d);
  }
  if (u.role === "worker") {
    const own = d.workerId === u.workerId;
    switch (col) {
      case "settings": return (/^co-/.test(d.id) && !coMine(u, d.id.slice(3))) || /^(close-|bank|ye-)/.test(d.id) || d.id === "payroll" ? null : d;
      case "projects": return u.PJ.indexOf(d.id) >= 0 ? omit(d, BUDGET.concat(["rate", "otRate", "mainContractor"])) : null;
      case "clients": return u.CL.indexOf(d.id) >= 0 ? pick(d, ["id", "name", "type"]) : null;
      case "workers": return d.id === u.workerId ? d : null;
      case "hours": case "flights": case "docs": case "payslips": case "requests": case "clocks": case "stays": case "cars": case "tools": case "leave": case "terms": case "dsr": case "pack": case "wsizes": case "workwear": case "advances": return own ? d : null;
      case "houses": return u.houses.indexOf(d.id) >= 0 ? omit(d, ["rent", "landlord"]) : null;
      case "rates": return own ? omit(d, ["bill", "billOt", "payOt"]) : null; // old overtime rates are never sent out (no overtime, 14 Dec)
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
      case "settings": return (/^co-/.test(d.id) && !coMine(u, d.id.slice(3))) || /^(close-|bank|ye-)/.test(d.id) || d.id === "payroll" ? null : d;
      case "clients": return d.id === u.clientId ? d : null;
      case "projects": return inP(u, d.id) ? omit(d, u.site ? BUDGET.concat(["rate", "otRate"]) : BUDGET.concat(["otRate"])) : null;
      case "workers": return inP(u, d.projectId) ? pick(d, ["id", "first", "last", "position", "nat", "projectId", "status", "start", "kind"]) : null;
      case "hours": return inP(u, d.projectId) && u.SUB.indexOf(d.projectId) < 0 ? d : null;
      case "diary": case "tasks": case "snags": return inP(u, d.projectId) ? d : null;
      case "pdocs": return inP(u, d.projectId) && d.share ? d : null;
      case "rates": return !u.site && inP(u, d.projectId) ? omit(d, ["pay", "payOt", "billOt"]) : null;
      case "invoices": return !u.site && d.clientId === u.clientId && d.status !== "draft" ? omit(d, ["history", "check", "billId", "imported", "fileUrl", "fileName", "fileType", "mailFiles"]) : null; // our own checks and the file it was read from stay in the office
      case "variations": return !u.site && inP(u, d.projectId) && d.sentOn ? omit(d, ["cost", "note", "sentBy"]) : null;
      case "cusers": return d.id === u.cuserId ? d : null;
      default: return null;
    }
  }
  return null;
}

// A worker's own clock in/out (overnight test 18 Dec): clock in now, on their own site, with no clock-out yet; later set
// only the clock-out of that open shift, at the time it happens. A worker can't back-date, move to another project,
// change a closed shift or delete one (the office fixes shifts). Times are the phone's local time with no zone, so
// "now" allows 14 hours either side of the server's UTC clock (any zone from Finland to Bangkok) plus 15 minutes.
const CLK_T = /^\d{4}-\d\d-\d\dT\d\d:\d\d$/;
const clkNear = t => CLK_T.test(String(t || "")) && Math.abs(Date.parse(t + ":00Z") - Date.now()) <= (14 * 60 + 15) * 60000;
function clockOk(u, old, nw) {
  if (!nw) return false;
  if (!old) return nw.projectId === u.pid && !!u.pid && clkNear(nw.in) && !nw.out && !nw.outLoc;
  if (old.out) return false;
  const FX = ["out", "outLoc"];
  return canon(omit(old, FX)) === canon(omit(nw, FX)) && clkNear(nw.out) && String(nw.out) >= String(old.in);
}
// What the Permissions page allows for the actions the server checks itself. The owner may always; the defaults are the
// same as in ACTS on the page (core/session-pages-permissions.js).
const ACT_DEF = { "advances.approve": ["admin"], "advances.pay": ["admin", "accountant"], "invoices.manage": ["admin", "accountant"], "payslips.manage": ["admin", "accountant"], "recruit.manage": ["admin", "manager"], "workers.edit": ["admin", "manager"], "flights.edit": ["admin", "manager", "accountant"], "flights.buy": ["admin"] };
function canDo(u, act) {
  if (u.role === "superadmin") return true;
  if (STAFF.indexOf(u.role) < 0) return false;
  const p = getDoc("settings", "permissions"), m = p && p.data.matrix;
  const r = m && Array.isArray(m[act]) ? m[act] : ACT_DEF[act] || [];
  return r.indexOf(u.role) >= 0;
}
// Why the office may not save this advance ("" = it may). Asked for, approved or declined, paid: each step only by who
// may do it, the amount is fixed once approved, and a paid one stays unless the payment is undone.
function advRefusal(u, old, nw) {
  const NO = "You can't change this advance.", was = old ? old.status : "", is = nw.status;
  const ap = canDo(u, "advances.approve"), pm = canDo(u, "advances.pay");
  const FX = ["workerId", "amount", "asked", "reason", "created", "needBy"];
  if (old && canon(pick(old, FX)) !== canon(pick(nw, FX)) && !(was === "requested" && is === "approved" && canon(omit(pick(old, FX), ["amount"])) === canon(omit(pick(nw, FX), ["amount"])))) return NO;
  if (is === "paid" ? !(okDate(nw.paidOn) && (nw.how === "bank" || nw.how === "cash")) : nw.paidOn || nw.how) return "Say how and when the advance was paid.";
  const dm = d => String(d || "").slice(0, 7);
  if ((was === "paid" || is === "paid") && (monthClosed(dm(nw.paidOn), coOfDoc("workers", nw.workerId)) || (old && monthClosed(dm(old.paidOn), coOfDoc("workers", old.workerId))))) return "This month is closed, so its advances stay as they are.";
  if (!old) return is === "approved" && ap ? "" : NO;
  if (was === "requested") return (is === "approved" || is === "declined") && ap ? "" : NO;
  if (was === "approved" && is === "declined") return ap ? "" : NO;
  if (was === "approved" && is === "paid") return pm ? "" : NO;
  if (was === "paid" && is === "approved") {
    if (!pm) return NO;
    return listCol("payslips").some(p => (p.deds || []).some(l => l && l.advId === old.id)) ? "This advance already came off a payslip." : "";
  }
  return NO;
}
// May this person write (or delete, when nw is null) this document?
function canWrite(u, col, old, nw) {
  if (u.ro) return false; // a read-only login (outside accountant) changes nothing
  if (col === "audit") return false; // the access log is written by the server only
  if (STAFF.indexOf(u.role) >= 0) {
    if (u.COS && [old, nw].filter(Boolean).some(d => !coSees(u, col, d, true))) return false;
    if (col === "settings") {
      // Company-wide settings. The page hides these buttons from other roles; the server refuses them too.
      const sid = String((old || nw || {}).id || "");
      if (/^(permissions|esign|brand|features)$/.test(sid)) return u.role === "superadmin";
      if (sid === "register") return canDo(u, "workers.edit"); // the registration link: on, off, new code
      if (sid === "apply") return canDo(u, "recruit.manage"); // the public application form on or off
      if (sid === "privacy") return u.role === "superadmin" || u.role === "admin";
      if (sid === "payroll") return canDo(u, "payslips.manage"); // tax rates and contributions per country
      if (sid === "company") return u.role !== "manager"; // the bank account printed on invoices
      if (/^co-/.test(sid)) return u.role === "superadmin" || u.role === "admin" || (u.role === "accountant" && !!old && !!nw); // other companies: added and deleted by the owner or an admin
    }
    if (col === "advances" && !nw) return !!old && old.status !== "paid" && canDo(u, "advances.approve"); // changes: advRefusal
    if (col === "bank" || (col === "settings" && /^(bank|ye-)/.test((old || nw || {}).id || ""))) return u.role !== "manager";
    if (col === "assets") return u.role !== "manager";
    if (col === "cands") return canDo(u, "recruit.manage");
    if (col === "regs") return !nw && canDo(u, "workers.edit"); // made by the public form only; the office deletes or approves
    if (u.role === "manager") {
      if (HR_NONE.indexOf(col) >= 0) return false;
      if (col === "costs") return [old, nw].filter(Boolean).every(hrCost);
      if (col === "settings" && /^(close-)/.test((old || nw || {}).id || "")) return false;
    }
    if (col === "journal") { if (u.role === "manager") return false; const d = nw || old || {}, o = old || d, m = x => String(x.date || "").slice(0, 7); return !monthClosed(m(d), coOf(d)) && !monthClosed(m(o), coOf(o)) }
    return true;
  }
  const both = [old, nw].filter(Boolean);
  if (u.role === "worker") {
    if (!workerFieldsOk(col, old, nw)) return false; // approval, rate and other staff fields can't be set by a worker
    const own = both.every(d => d.workerId === u.workerId);
    if (col === "hours") return own && (!old || old.status !== "approved") && (!nw || (nw.status === "pending" && (nw.projectId === u.pid || (!!old && old.projectId === nw.projectId))));
    if (col === "docs") {
      if (own && !old && nw && nw.type === "Signed agreement" && nw.requestId) { const q = getDoc("requests", nw.requestId); return !!q && q.data.workerId === u.workerId && q.data.status === "signed" }
      return own && (!old || old.status !== "approved") && (!nw || ["pending", undefined].indexOf(nw.status) >= 0);
    }
    if (col === "clocks") return own && clockOk(u, old, nw);
    // Workwear: a worker keeps their own sizes card, asks for workwear and may cancel a request the office has not answered.
    if (col === "wsizes") return own && !!nw && nw.id === "sz-" + u.workerId;
    if (col === "workwear") return own && !!nw && nw.workerId === u.workerId && (old ? old.status === "requested" && nw.status === "cancelled" && canon(omit(old, ["status"])) === canon(omit(nw, ["status"])) : nw.status === "requested" && (nw.qty === undefined || (Number.isInteger(+nw.qty) && +nw.qty >= 1 && +nw.qty <= 20)));
    // Money advances: ask for one at a time, and cancel it while nobody has answered.
    if (col === "advances") {
      if (!own || !nw) return false;
      if (old) return old.status === "requested" && nw.status === "cancelled" && canon(omit(old, ["status"])) === canon(omit(nw, ["status"]));
      return nw.status === "requested" && +nw.asked === +nw.amount && !listCol("advances").some(a => a.workerId === u.workerId && a.status === "requested");
    }
    if (col === "pack") return own && !old && !!nw;
    if (col === "dsr") return own && (!old || old.status === "open") && (!nw || ["open", "cancelled"].indexOf(nw.status) >= 0);
    if (col === "leave") return own && (!old || old.status === "requested") && (!nw || ["requested", "cancelled"].indexOf(nw.status) >= 0);
    if (col === "terms") return own && (!old || (old.status === "requested" && old.by === "worker")) && (!nw || (nw.by === "worker" && ["requested", "cancelled"].indexOf(nw.status) >= 0));
    if (col === "requests") return own && !!old && !!nw && ["submitted", "signed"].indexOf(nw.status) >= 0 && old.status !== "approved";
    if (col === "snags") {
      // The assigned worker closes the snag, and only with a photo of the finished work (Alan, 14 Dec).
      const FX = ["status", "fixNote", "fixPhotos", "fixedBy", "fixedOn", "closedBy", "closedOn", "closedRole"];
      const ph = Array.isArray(nw && nw.fixPhotos) ? nw.fixPhotos.filter(x => x && /^\/_blob\/[a-z0-9]{15}$/.test(String(x.url || ""))) : [];
      return !!old && !!nw && old.projectId === u.pid && nw.projectId === u.pid && old.assignee === u.workerId && old.status === "open" && nw.status === "closed" && nw.closedRole === "worker" && ph.length > 0 && ph.length === nw.fixPhotos.length && canon(omit(old, FX)) === canon(omit(nw, FX));
    }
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
      return !!nw && inP(u, old.projectId) && nw.projectId === old.projectId && ((old.status === "fixed" && ["closed", "open"].indexOf(nw.status) >= 0) || (old.status === "closed" && nw.status === "open")) && canon(omit(old, CL)) === canon(omit(nw, CL));
    }
    return false;
  }
  return false;
}

// Field checks for every write, whoever sends it: dates must be dates, numbers must be numbers in range,
// no HTML or script in text, and no oversized fields.
const DATES = {"cands":["at"],"regs":["at"],"advances":["created","needBy","decidedOn","paidOn","mailed"],"plans":["from","to"],"wsizes":["updated"],"workwear":["created","givenOn","returnedOn"],"bills":["at","read"],"jobs":["end","created"],"issues":["raisedOn"],"quotes":["date","validUntil","start","end","wonOn","sentOn","lostOn"],"snags":["raisedOn","due","fixedOn","closedOn"],"assets":["inUse"],"terms":["lastDay","created"],"variations":["date","approvedOn","sentOn"],"pos":["date","due"],"leave":["from","to","created","decidedAt"],"tasks":["start","end"],"pdocs":["date"],"tools":["serviceDue","issuedOn"],"diary":["date"],"requests":["due","created","submitted","expires","signedAt","cStart","cEnd"],"rates":["updated"],"clients":["contractStart","contractEnd"],"projects":["start","end","retDue1","retDue2"],"workers":["start","a1Expiry","dob","passportExpiry","valttiExpiry","permitExpiry","sodra1At"],"cars":["insurance","inspection"],"stays":["checkIn","checkOut"],"flights":["date","ticketAt"],"docs":["expires","uploaded"],"hours":["date"],"invoices":["issued","due","certOn"],"payslips":["paidOn","issued"],"costs":["date","due"]};
const MONTHS = {"invoices":["period"],"payslips":["period"]};
const NUMS = {"hours":{"hours":[0,24],"ot":[0,24],"dayFrac":[0,1]},"leave":{"days":[0,366]}};
const HTML_OK = ["templates", "settings"]; // these hold formatted text written by staff
// Any field whose name says it is a date (at any depth) must hold a real date, or be empty.
const DKEY = /^(date|due|start|end|issued|expires|dob|created|updated|submitted|uploaded|disposed|inUse|lastDay|checkIn|checkOut|validUntil|serviceDue|insurance|inspection|erased|period)$|[a-z](Date|On|At|Expiry|Due|Start|End)$/;
const DKEY_COL = { leave: ["from", "to"], tasks: ["d"], tools: ["d"], clocks: ["in", "out"] };
const DKEY_SKIP = ["needsExpiry", "toDate"];
function isDateKey(col, k) {
  if (col === "settings" || col === "templates" || col === "_sys") return false;
  if (DKEY_SKIP.indexOf(k) >= 0) return false;
  if (col === "hours" && (k === "start" || k === "end")) return false;
  if (k === "period") return false; // months, checked by MONTHS
  return DKEY.test(k) || (DKEY_COL[col] || []).indexOf(k) >= 0;
}
const RT = /^([01]?\d|2[0-3]):[0-5]\d$/;
// A real calendar date (no 2026-02-31), years 1900-2199, with an optional time.
function okDate(v) {
  if (typeof v !== "string" || !RD.test(v)) return false;
  const y = +v.slice(0, 4), m = +v.slice(5, 7), d = +v.slice(8, 10);
  if (y < 1900 || y > 2199 || m < 1 || m > 12 || d < 1) return false;
  return d <= new Date(Date.UTC(y, m, 0)).getUTCDate();
}
const RD = /^\d{4}-\d{2}-\d{2}(T[0-9:.]+(Z|[+-]\d{2}:?\d{2})?)?$/, RM = /^\d{4}-\d{2}$/, TAG = /<\s*[a-z!\/?]|javascript:|\bon[a-z]+\s*=/i;
// Allowed values for option fields (empty is always fine). Unknown values are refused.
const ENUMS = {
  hours: { status: ["pending", "approved", "rejected"] },
  leave: { status: ["requested", "approved", "rejected", "cancelled", "tobook", "ready", "away", "back"], type: ["rotation", "holiday", "sick", "unpaid", "other"], travel: ["both", "out", "back", "none"] },
  docs: { status: ["pending", "approved", "rejected"] },
  requests: { status: ["open", "pending", "submitted", "signed", "approved", "rejected", "cancelled", "sent"], kind: ["upload", "sign"] },
  templates: { kind: ["upload", "sign"] },
  terms: { status: ["requested", "approved", "rejected", "cancelled"], by: ["worker", "company"] },
  dsr: { status: ["open", "done", "cancelled"], kind: ["access", "correct", "delete", "object"] },
  issues: { status: ["open", "done"] },
  snags: { status: ["open", "fixed", "closed"] },
  tools: { status: ["store", "issued", "repair", "lost"] },
  variations: { status: ["draft", "quoted", "approved", "rejected"] },
  pos: { status: ["ordered", "delivered", "invoiced", "cancelled"] },
  quotes: { status: ["draft", "sent", "expired", "won", "lost"], type: ["recruitment", "subcontracting"] },
  pdocs: { status: ["draft", "issued", "approved", "superseded"] },
  projects: { status: ["active", "planned", "finished"], type: ["recruitment", "subcontracting"] },
  clients: { type: ["recruitment", "subcontracting"] },
  cands: { status: ["new", "talk", "hired", "rejected"] },
  workers: { status: ["active", "inactive"], kind: ["employee", "subcontractor"], payType: ["hourly", "daily", "monthly"], taxProfile: ["a1", "fin", "sub", "lt", "std"] },
  invoices: { status: ["draft", "sent", "paid"], kind: ["claim", "items", "hours"] },
  payslips: { status: ["unpaid", "paid"], payType: ["hourly", "daily", "monthly"] },
  costs: { status: ["unpaid", "paid"] },
  bills: { status: ["new", "failed", "done", "skipped"], src: ["upload", "email"] },
  cusers: { role: ["site", "commercial"] },
  flights: { billTo: ["company", "client", "worker"] },
  bank: { status: ["review", "matched", "done"] },
  sdn: { status: ["prepared", "submitted"] },
  advances: { status: ["requested", "approved", "paid", "declined", "cancelled"], how: ["bank", "cash"] },
  workwear: { status: ["requested", "given", "returned", "cancelled"], item: ["jacket", "tshirt", "trousers", "boots", "hoodie", "hivis", "gloves", "helmet", "glasses", "other"] }
};
// Money and count fields (at any depth) must be numbers, or empty.
const NUMK = {
  assets: ["cost", "life", "residual"], bills: ["net", "vat", "total"], cars: ["mileage", "monthly"], costs: ["amount", "vatRate", "fxAmt", "fxNet", "fxRate", "fxEur"], diary: ["headcount", "temp"], flights: ["cost"],
  hours: ["dayFrac", "hours", "ot"], houses: ["beds", "rent"], journal: ["cr", "dr"], pos: ["value"], stays: ["deduction"], tools: ["value"], rates: ["bill", "billOt", "pay", "payOt"],
  invoices: ["certified", "pct", "prev", "price", "qty", "retention", "value", "vatRate", "total", "net", "paidAmt", "amount", "rate", "fxAmt"],
  payslips: ["days", "deduction", "hours", "ltSalary", "ot", "otPay", "regPay", "wDays", "wage", "wdTotal", "net", "gross", "bonus"],
  projects: ["bCars", "bFlights", "bHousing", "bOther", "bWages", "budget", "contractValue", "defectsMonths", "otRate", "rate", "targetMargin", "value", "lat", "lng", "radius"],
  quotes: ["hours", "labourRate", "materials", "oCars", "oFlights", "oHousing", "oOther", "payDays", "retention", "value"],
  workwear: ["qty", "cost"], cands: ["years"], advances: ["amount", "asked"],
  variations: ["cost", "hours", "rate", "value"], workers: ["dayRate", "finTaxRate", "taxPct", "salary", "wage"], leave: ["days"], clocks: ["lat", "lng", "acc"]
};
const RNUM = /^-?\d+(\.\d+)?$/;
// Fields that must not be empty when a record is saved ("a|b" = at least one of them).
const REQ = {
  workers: ["first|last"], clients: ["name"], projects: ["name"], invoices: ["clientId"], costs: ["supplier"], cars: ["plate"], houses: ["name|address"],
  tools: ["name"], assets: ["name"], jobs: ["projectId", "stage"], issues: ["projectId", "title"], snags: ["projectId", "title"], variations: ["projectId", "title"],
  pdocs: ["projectId", "title"], cusers: ["name", "clientId"], hours: ["workerId", "projectId", "date"], leave: ["workerId", "from", "to"],
  payslips: ["workerId", "period"], plans: ["workerId", "projectId", "from", "to"], wsizes: ["workerId"], workwear: ["workerId", "item"], advances: ["workerId", "amount", "status"], cands: ["first|last", "status"], regs: ["first|last"], rates: ["workerId", "projectId"], stays: ["workerId", "houseId"], flights: ["workerId"]
};
// What a worker may set on their own records. Every other field must stay as it was (or be absent on a new record).
const WORKER_FIELDS = {
  hours: ["workerId", "projectId", "date", "start", "end", "hours", "ot", "dayFrac", "note", "status", "wnote", "dnote", "sectionId"],
  leave: ["workerId", "projectId", "from", "to", "fromCity", "toCity", "travel", "type", "note", "status", "created"],
  clocks: ["workerId", "projectId", "in", "inLoc", "out", "outLoc"],
  dsr: ["workerId", "kind", "note", "status", "created"],
  terms: ["workerId", "by", "ground", "lastDay", "reason", "created", "status"],
  pack: ["workerId", "v", "at"],
  requests: ["status", "fileUrl", "fileId", "fileName", "fileType", "fileSize", "expires", "submitted", "rejectNote", "signedName", "signedAt", "signature"],
  wsizes: ["workerId", "jacket", "tshirt", "trousers", "boots", "updated", "by"],
  workwear: ["workerId", "item", "itemName", "size", "qty", "note", "status", "created"],
  advances: ["workerId", "amount", "asked", "reason", "needBy", "status", "created"],
  issues: ["projectId", "workerId", "taskId", "title", "note", "photos", "status", "raisedBy", "raisedRole", "raisedOn", "at"]
};
const isBlank = v => v === undefined || v === null || String(v).trim() === "";
function workerFieldsOk(col, old, nw) {
  const W = WORKER_FIELDS[col]; if (!W || !nw) return true;
  const o = old || {};
  const keys = Object.keys(nw).concat(Object.keys(o));
  for (const k of keys) { if (k === "id" || W.indexOf(k) >= 0) continue; if (isBlank(o[k]) && isBlank(nw[k]) && typeof nw[k] !== "object") continue; if (canon(o[k]) !== canon(nw[k])) return false }
  return true;
}
function validate(u, col, d) {
  const raw = JSON.stringify(d);
  if (raw.length > 3000000) return "This record is too large.";
  if (col === "settings" && /^co-/.test(String(d.id || ""))) {
    if (!/^co-[A-Za-z0-9_-]{1,40}$/.test(d.id) || !String(d.name || "").trim()) return "Give the company a name.";
    if (!/^[A-Z]{2}$/.test(String(d.country || ""))) return "Choose the country of the company.";
    if (d.vatStd !== undefined && d.vatStd !== "" && !(+d.vatStd >= 0 && +d.vatStd <= 30)) return "Check the VAT rate.";
  }
  for (const k of (DATES[col] || [])) { const v = d[k]; if (v !== undefined && v !== "" && !okDate(v)) return "“" + k + "” must be a date." }
  for (const k of (MONTHS[col] || [])) { const v = d[k]; if (v !== undefined && v !== "" && !(typeof v === "string" && RM.test(v) && +v.slice(5) >= 1 && +v.slice(5) <= 12)) return "“" + k + "” must be a month." }
  const N = NUMS[col] || {};
  for (const k in N) { const v = d[k]; if (v === undefined || v === null || v === "") continue; const n = Number(v); if (!isFinite(n) || n < N[k][0] || n > N[k][1]) return "“" + k + "” must be a number from " + N[k][0] + " to " + N[k][1] + "." }
  const EN = ENUMS[col] || {};
  for (const k in EN) { const v = d[k]; if (v === undefined || v === "") continue; if (typeof v !== "string" || EN[k].indexOf(v) < 0) return "“" + k + "” has a value that is not allowed." }
  if ((col === "projects" && d.country && !/^([A-Z]{2}|other)$/.test(String(d.country))) || (col === "workers" && d.workC && !/^[A-Z]{2}$/.test(String(d.workC)))) return "Choose a country from the list.";
  for (const k of (REQ[col] || [])) { if (k.split("|").every(x => isBlank(d[x]))) return "“" + k.split("|").join(" or ") + "” is required." }
  if (col === "leave" && okDate(d.from) && okDate(d.to)) { const span = (Date.parse(d.to.slice(0, 10)) - Date.parse(d.from.slice(0, 10))) / 864e5; if (span < 0) return "The return date is before the leaving date."; if (span > 366) return "Time off can be at most a year long." }
  if (col === "leave" && d.days !== undefined && d.days !== "" && (!isFinite(Number(d.days)) || Number(d.days) < 0 || Number(d.days) > 366)) return "“days” must be a number from 0 to 366.";
  if (col === "advances" && !(+d.amount > 0 && +d.amount <= 100000)) return "Type an amount above zero.";
  if (u.role === "worker" && col === "hours" && okDate(d.date) && Date.parse(d.date.slice(0, 10)) > Date.now() + 31 * 864e5) return "Hours can't be logged more than a month ahead.";
  const staff = STAFF.indexOf(u.role) >= 0, maxStr = staff ? 200000 : 20000;
  let bad = "";
  const walk = (v, path, depth) => {
    if (bad) return;
    if (depth > 12) { bad = "This record is nested too deeply."; return }
    if (isDateKey(col, path) && !(v === "" || okDate(v))) { bad = "“" + path + "” must be a date."; return }
    if (col === "hours" && (path === "start" || path === "end") && !(v === "" || v === undefined || (typeof v === "string" && RT.test(v)))) { bad = "“" + path + "” must be a time like 07:30."; return }
    if ((NUMK[col] || []).indexOf(path) >= 0 && !(col === "costs" && path === "vatRate" && v === "rc") && !(v === "" || v === undefined || v === null || ((typeof v === "number" || (typeof v === "string" && RNUM.test(v.trim()))) && Math.abs(Number(v)) <= 1e10))) { bad = "“" + path + "” must be a number."; return }
    if (typeof v === "string") {
      const big = /^data:image\/(png|jpe?g|webp);base64,/.test(v); // drawn signatures and small photos
      if (!big && v.length > maxStr) bad = "“" + path + "” is too long.";
      else if (!big && HTML_OK.indexOf(col) < 0 && TAG.test(v)) bad = "“" + path + "” can't contain HTML or script.";
      return;
    }
    if (typeof v === "number" && !isFinite(v)) { bad = "“" + path + "” must be a number."; return }
    if (Array.isArray(v)) { if (v.length > 20000) { bad = "“" + path + "” has too many entries."; return } v.forEach((x, i) => walk(x, path, depth + 1)); return }
    if (v && typeof v === "object") Object.keys(v).forEach(k => walk(v[k], k, depth + 1));
  };
  walk(d, "text", 0);
  return bad;
}

// Personal data fields on a worker: changes to these are written to the access log (field names only, never the values).
const PERSONAL = ["first", "last", "dob", "nat", "personalCode", "phone", "email", "passportNo", "passportExpiry", "permitType", "permitNo", "permitExpiry", "fiTaxNo", "fiHetu", "atSv", "valttiNo", "valttiExpiry", "sodraNo", "a1No", "a1Expiry", "homeAddress", "ltAddress", "emergencyName", "emergencyPhone", "iban", "bank", "bic", "ivNo", "vatNo", "foreignTaxNo", "resCountry", "presence", "npd", "licence", "sizes", "notes", "photoUrl"];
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
    let a = null; try { a = c.get("auth") } catch (_) { }
    if (!a || a.collection().name !== "users" || a.getBool("disabled")) continue; // nothing at all for a connection that is not signed in
    let ok = true;
    if (!del && col !== "jobs") { // job changes and deletions (record ids only) go to every signed-in page, so a worker taken off a crew reloads too
      try { const k = a.id; if (!(k in U)) U[k] = me(a); ok = !!d && !!view(U[k], col, Object.assign({}, d)) } catch (_) { ok = false }
    }
    if (ok) c.send(msg);
  }
}

// A closed month keeps its payslips as they are (Month-end > Close). Only what happens after closing may still change:
// paid or not, the payment date, and the history (which also records emails). Nothing can be added to a closed month or moved
// into or out of it. Owner, admin or accountant reopen the month to correct something.
const PAYSLIP_AFTER_CLOSE = ["id", "status", "paidOn", "history", "emailedAt"];
// Every company closes its own months: close-2026-12 is the main company's, close-2026-12:<id> another one's.
function monthClosed(m, co) { const c = getDoc("settings", "close-" + String(m || "") + (co && co !== "main" ? ":" + co : "")); return !!(c && c.data && c.data.closedAt) }
// the same value whatever the order of the keys; nothing, null and a missing key count as the same
function canon(v) {
  if (v === undefined || v === null) return "null";
  if (Array.isArray(v)) return "[" + v.map(canon).join(",") + "]";
  if (typeof v === "object") return "{" + Object.keys(v).sort().filter(k => v[k] !== undefined && v[k] !== null).map(k => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}";
  return JSON.stringify(v);
}
function payslipFrozen(old, nw) {
  if (old && monthClosed(old.period, coOf(old))) {
    const ks = {}; Object.keys(old).concat(Object.keys(nw)).forEach(k => { ks[k] = 1 });
    if (Object.keys(ks).some(k => PAYSLIP_AFTER_CLOSE.indexOf(k) < 0 && canon(old[k]) !== canon(nw[k]))) return "This month is closed, so its payslips stay as they are.";
    return "";
  }
  if (monthClosed(nw.period, coOf(nw))) return "This month is closed, so its payslips stay as they are.";
  return "";
}

module.exports = { coLimit, coOf, coOfDoc, coExists, coHears, coSees, CO_OWN, canDo, advRefusal, monthClosed, payslipFrozen, validate, hrMerge, STAFF, COLS, PERSONAL, parse, getDoc, listCol, me, view, canWrite, broadcast, canon, pick, omit, audit, changedPersonal, reqMiss, assignMiss };
