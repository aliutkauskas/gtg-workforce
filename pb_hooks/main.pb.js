/// <reference path="../pb_data/types.d.ts" />
// GTG Workforce API. All data access goes through these routes so the role rules in gtg_lib.js always apply.

// The database's own admin accounts (superusers) are never reachable from the internet. The web server already hides
// /_/ and /api/collections/_superusers, but PocketBase also answers to the collection's id (pbc_...), so that address is
// closed here too. A request that came through the web server carries X-Forwarded-For; an admin who opens the panel
// over an SSH tunnel to 127.0.0.1:8090 does not, so that way still works. (Outside security test, 17 Dec 2026.)
routerUse((e) => {
  let path = ""; try { path = decodeURIComponent(String(e.request.url.path || "")).toLowerCase() } catch (_) { path = String(e.request.url.path || "").toLowerCase() }
  if (path.indexOf("/api/collections/") === 0 && String(e.request.header.get("X-Forwarded-For") || "")) {
    let ids = ["_superusers"]; try { ids.push(String($app.findCollectionByNameOrId("_superusers").id).toLowerCase()) } catch (_) { ids.push("pbc_3142635823") }
    const name = path.slice("/api/collections/".length).split("/")[0];
    if (ids.indexOf(name) >= 0) throw new NotFoundError("Not found");
  }
  return e.next();
});

// A read-only login (an outside accountant, Alan 18 Dec 2026) may look and download but never change anything. Only
// signing in, two-step sign-in, its own password, language, the file cookie and the access log (its downloads are logged) are let through.
routerUse((e) => {
  const a = e.auth, m = String(e.request.method || "GET").toUpperCase();
  if (!a || m === "GET" || m === "HEAD" || m === "OPTIONS" || !a.getBool || !a.getBool("readOnly")) return e.next();
  let path = ""; try { path = decodeURIComponent(String(e.request.url.path || "")) } catch (_) { path = String(e.request.url.path || "") }
  if (/^\/api\/(collections\/users\/(auth-|request-password-reset|confirm-password-reset)|gtg\/(2fa|session$|password$|me\/lang$|audit$|pdf$)|realtime$)/.test(path)) return e.next();
  throw new ForbiddenError("This login can only look. Ask the owner if something needs changing.");
});

// A login limited to some companies uses only what is checked record by record. Group-wide tools (bank connection, payment
// reminders, buying flights, keys) need a login for all companies.
routerUse((e) => {
  const a = e.auth; let path = ""; try { path = decodeURIComponent(String(e.request.url.path || "")) } catch (_) { path = String(e.request.url.path || "") }
  if (!a || path.indexOf("/api/gtg/") !== 0 || ["manager", "accountant"].indexOf(a.getString("role")) < 0) return e.next();
  const L = require(`${__hooks}/gtg_lib.js`); if (!L.coLimit(a.id).length) return e.next();
  if (/^\/api\/gtg\/(all|env|me|me\/lang|password|session|pdf|mail\/doc|2fa|2fa\/.*|push|push\/.*|fx|ai|read|bills\/read|geocode|audit|doc\/.*)$/.test(path)) return e.next();
  const m = path.match(/^\/api\/gtg\/(?:(esign)\/(?:send|check)|(var)\/send)\/([^/]+)$/) || path.match(/^\/api\/gtg\/(handover)()\/([^/]+)\/(?:request|paper)$/);
  if (m) {
    const col = m[1] === "esign" ? "requests" : m[1] === "handover" ? "projects" : "variations", d = L.getDoc(col, m[3]);
    if (d && L.coSees(L.me(a), col, Object.assign(d.data, { id: m[3] }), true)) return e.next();
  }
  throw new ForbiddenError("This needs a login for all companies. Ask the owner.");
});

// Everything this person may see, grouped by collection.
routerAdd("GET", "/api/gtg/all", (e) => {
  const L = require(`${__hooks}/gtg_lib.js`);
  const u = L.me(e.auth);
  const out = {}; L.COLS.forEach(c => out[c] = []);
  $app.findAllRecords("docs").forEach(r => {
    const col = r.getString("col"); if (!out[col]) return;
    const v = L.view(u, col, Object.assign(L.parse(r), { id: r.getString("key") }));
    if (v) out[col].push(v);
  });
  return e.json(200, out);
}, $apis.requireAuth("users"));

routerAdd("GET", "/api/gtg/doc/{col}/{key}", (e) => {
  const L = require(`${__hooks}/gtg_lib.js`);
  const col = e.request.pathValue("col"), key = e.request.pathValue("key");
  if (L.COLS.indexOf(col) < 0) throw new NotFoundError("Not found");
  const d = L.getDoc(col, key); if (!d) throw new NotFoundError("Not found");
  const v = L.view(L.me(e.auth), col, Object.assign(d.data, { id: key }));
  if (!v) throw new NotFoundError("Not found");
  return e.json(200, v);
}, $apis.requireAuth("users"));

routerAdd("PUT", "/api/gtg/doc/{col}/{key}", (e) => {
  const L = require(`${__hooks}/gtg_lib.js`);
  const col = e.request.pathValue("col"), key = e.request.pathValue("key");
  if (L.COLS.indexOf(col) < 0) throw new BadRequestError("Unknown collection");
  if (!/^[A-Za-z0-9_.:-]{1,120}$/.test(key)) throw new BadRequestError("Bad record key");
  const body = e.requestInfo().body || {};
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new BadRequestError("Send the record as an object");
  const nw = Object.assign({}, body, { id: key });
  const u = L.me(e.auth), ex = L.getDoc(col, key);
  const old = ex ? Object.assign(ex.data, { id: key }) : null;
  if (col === "clocks") { const C = require(`${__hooks}/gtg_clock.js`); C.SRV.forEach((k) => { if (old && old[k] !== undefined) nw[k] = old[k]; else delete nw[k] }) } // location checks: server only
  if (L.CO_OWN.indexOf(col) >= 0 && u.role !== "worker" && u.role !== "client") { // the company it belongs to must exist
    if (nw.co === "" || nw.co === null || nw.co === "main") delete nw.co;
    if (nw.co !== undefined && !L.coExists(nw.co)) throw new BadRequestError("Choose the company.");
    if (u.COS && old && L.coOf(old) !== L.coOf(nw)) throw new ForbiddenError("Only a login for all companies can move a record to another company.");
  }
  if (!L.canWrite(u, col, old, nw)) throw new ForbiddenError(u.COS ? "This belongs to a company your login doesn't cover, or you can't change it." : "You can't change this.");
  if (col === "clocks" && old && !old.out && nw.out && u.role === "worker") { // clock out only on site (Alan, 19 Dec)
    const C = require(`${__hooks}/gtg_clock.js`), p = L.getDoc("projects", old.projectId);
    const why = C.clockOutRefusal(p && p.data, nw.outLoc);
    if (why) { try { C.note(key, C.cleanLoc(nw.outLoc), nw.out, "out") } catch (_) { } throw new BadRequestError(why) }
  }
  if (u.role === "manager") L.hrMerge(col, old, nw); // HR never saw client finances, so keep them as they were
  // A paid payslip stays paid for our own manager, so "unmark, then delete" is not a way around the delete rule below.
  if (col === "payslips" && u.role === "manager" && old && old.status === "paid" && nw.status !== "paid") throw new ForbiddenError("This payslip is marked as paid. Only the owner, an admin or the accountant can change that.");
  if (col === "snags" && u.role === "worker") { // the closing photo must be a real upload made by this worker
    (nw.fixPhotos || []).forEach((x) => {
      const m = String((x && x.url) || "").match(/^\/_blob\/([a-z0-9]{15})$/); let f = null;
      try { f = m ? $app.findRecordById("files", m[1]) : null } catch (_) { }
      if (!f || f.getString("owner") !== e.auth.id) throw new ForbiddenError("Add a photo of the finished work to close this snag.");
    });
  }
  const vErr = L.validate(u, col, nw); if (vErr) throw new BadRequestError(vErr);
  if (col === "advances") {
    if (u.role !== "worker") { const why = L.advRefusal(u, old, nw); if (why) throw new ForbiddenError(why) }
    if (old && old.mailed && nw.status === "paid") nw.mailed = old.mailed; else delete nw.mailed; // written by the server only
    if (nw.status !== (old && old.status)) { // who approved and who paid comes from the login, not from the page
      if (nw.status === "approved" && !(old && old.status === "paid") || nw.status === "declined") nw.decidedBy = u.name;
      if (nw.status === "paid") nw.paidBy = u.name;
    }
  }
  if (col === "payslips") { const fz = L.payslipFrozen(old, nw); if (fz) throw new ForbiddenError(fz) } // a closed month keeps its payslips
  if (col === "requests") {
    // E-signature fields are written by the server only.
    ["esign", "signedVia", "signedFileUrl"].forEach((k) => { if (old && old[k] !== undefined) nw[k] = old[k]; else delete nw[k] });
    if (old && old.esign && old.esign.token && old.esign.status !== "failed" && nw.status === "signed" && old.status !== "signed") throw new ForbiddenError("This document is signed through Dokobit.");
  }
  if (col === "projects") {
    // Handover signatures are written by the server only (POST /api/gtg/handover/...).
    ["handover", "finalSign", "hoSentOn", "finSentOn"].forEach((k) => { if (old && old[k] !== undefined) nw[k] = old[k]; else delete nw[k] });
  }
  if (col === "variations") {
    // The client's answer and signature are written by the server only (POST /api/gtg/var/sign).
    ["clientSign", "clientNote", "sentOn", "sentBy"].forEach((k) => { if (old && old[k] !== undefined) nw[k] = old[k]; else delete nw[k] });
    if (old && old.clientSign && nw.status !== old.status) throw new ForbiddenError("The client has answered this variation. Add a new one instead.");
  }
  let forced = [];
  if (col === "workers") {
    // Site rules: a worker can't be put on a project while an assignment rule is missing. Only the superadmin can override, and it is logged.
    const ov = !!nw._override; delete nw._override;
    const miss = L.assignMiss(old, nw);
    if (miss.length) {
      if (ov && u.role === "superadmin") forced = miss;
      else throw new BadRequestError("This worker can't go to that site yet. Missing: " + miss.join(", ") + ".");
    }
  }
  if (col === "clocks" && !old && u.role === "worker") {
    const w = L.getDoc("workers", u.workerId), p = w && L.getDoc("projects", nw.projectId || w.data.projectId);
    const miss = w && p ? L.reqMiss(Object.assign(w.data, { id: u.workerId }), Object.assign(p.data, { id: p.rec.getString("key") }), "start") : [];
    if (miss.length) throw new BadRequestError("You can't clock in on this site yet. Missing: " + miss.join(", ") + ".");
    const why = require(`${__hooks}/gtg_clock.js`).clockInRefusal(p && p.data, nw.inLoc); // clock in only on site
    if (why) throw new BadRequestError(why);
  }
  let rec = ex ? ex.rec : new Record($app.findCollectionByNameOrId("docs"));
  rec.set("col", col); rec.set("key", key); rec.set("data", L.omit(nw, ["id"]));
  $app.save(rec);
  L.broadcast(col, key, false);
  require(`${__hooks}/gtg_push.js`).afterSave(u, col, old, nw); // phone reminders (new task, flight, hours sent back ...); never blocks the save
  if (col === "advances") require(`${__hooks}/gtg_advance.js`).afterSave(u, key, old, nw); // messages to the office and the worker
  if (col === "settings" && key.indexOf("close-") === 0) { // closing and reopening a month is kept in the log
    const was = !!(old && old.closedAt), is = !!nw.closedAt;
    if (was !== is) L.audit(u, "change", "", (is ? "Closed " : "Reopened ") + key.slice(6));
  }
  if (col === "workers") {
    if (!old) L.audit(u, "add", key, "Added worker");
    else { const ch = L.changedPersonal(old, nw); if (ch.length) L.audit(u, "change", key, "Changed " + ch.join(", ")) }
    if (forced.length) L.audit(u, "change", key, "Assigned to " + ((L.getDoc("projects", nw.projectId) || { data: {} }).data.name || nw.projectId) + " despite missing: " + forced.join(", "));
  }
  if (col === "issues" && !old && u.role === "worker") {
    // A worker reported a problem from site: email the office (admins and managers). Never blocks the save.
    try {
      const M = require(`${__hooks}/gtg_mail.js`), p = L.getDoc("projects", nw.projectId), t = nw.taskId ? L.getDoc("tasks", nw.taskId) : null;
      const esc = (x) => String(x == null ? "" : x).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
      const pn = p ? p.data.name || "" : "", tn = t ? (t.data.from || t.data.name || "") : "";
      const url = String($app.settings().meta.appURL || "").replace(/\/+$/, "") + "/#progress";
      const to = $app.findRecordsByFilter("users", "role = 'superadmin' || role = 'admin' || role = 'manager'", "", 30, 0).filter((r) => L.coHears(r.id, nw.projectId)).map((r) => r.email()).filter((x) => /@/.test(x));
      to.forEach((a) => { try { M.send(a, "Problem on site: " + String(nw.title || "").slice(0, 100) + (pn ? " · " + pn : ""), M.shell("Problem reported on " + esc(pn), [esc(nw.raisedBy || u.name) + " reported: <b>" + esc(nw.title) + "</b>" + (tn ? " (" + esc(tn) + ")" : ""), nw.note ? esc(nw.note) : "", (nw.photos || []).length ? (nw.photos.length + " photo" + (nw.photos.length > 1 ? "s" : "") + " in the app.") : ""].filter(Boolean), "Open in the app", url)) } catch (_) {} });
    } catch (_) {}
  }
  return e.json(200, { ok: true });
}, $apis.requireAuth("users"));

routerAdd("DELETE", "/api/gtg/doc/{col}/{key}", (e) => {
  const L = require(`${__hooks}/gtg_lib.js`);
  const col = e.request.pathValue("col"), key = e.request.pathValue("key");
  if (L.COLS.indexOf(col) < 0) throw new BadRequestError("Unknown collection");
  const ex = L.getDoc(col, key); if (!ex) return e.json(200, { ok: true });
  if (!L.canWrite(L.me(e.auth), col, Object.assign(ex.data, { id: key }), null)) throw new ForbiddenError("You can't delete this.");
  if (col === "settings" && key.indexOf("co-") === 0) { // a company with records stays
    const id = key.slice(3);
    if (L.CO_OWN.some((c) => L.listCol(c).some((d) => d.co === id))) throw new ForbiddenError("This company has records. Move or delete them first.");
  }
  if (col === "invoices" && ex.data.status && ex.data.status !== "draft") throw new ForbiddenError("Only a draft invoice can be deleted. Make a credit note instead.");
  if (col === "variations" && ex.data.clientSign) throw new ForbiddenError("The client has signed or answered this variation, so it is kept as a record.");
  if (col === "payslips") { // a wrong payslip can be deleted (Alan, 15 Dec), but not in a month that is closed
    // ... and once it is marked paid, not by our own manager: only the owner, an admin or the accountant (Alan, 15 Dec)
    if (ex.data.status === "paid" && L.me(e.auth).role === "manager") throw new ForbiddenError("This payslip is marked as paid. Only the owner, an admin or the accountant can delete it.");
    if (L.monthClosed(ex.data.period, L.coOf(ex.data))) throw new ForbiddenError("This month is closed, so its payslips stay as they are.");
  }
  $app.delete(ex.rec);
  if (col === "cands" || col === "regs") require(`${__hooks}/gtg_recruit.js`).dropFiles(ex.data, key);
  L.broadcast(col, key, true);
  if (col === "workers") L.audit(L.me(e.auth), "delete", key, "Deleted worker record");
  if (col === "settings" && key.indexOf("close-") === 0 && ex.data.closedAt) L.audit(L.me(e.auth), "change", "", "Reopened " + key.slice(6)); // removing the close record reopens the month, so it is logged like Reopen
  if (col === "payslips") L.audit(L.me(e.auth), "delete", ex.data.workerId, "Deleted the " + String(ex.data.period || "") + (ex.data.docNo ? " invoice " + ex.data.docNo : " payslip") + (ex.data.status === "paid" ? " (it was marked as paid)" : ""));
  return e.json(200, { ok: true });
}, $apis.requireAuth("users"));

// Who am I: the session the app uses.
// Which copy this is: "test" shows a ribbon in the app and switches off email and reminders.
routerAdd("GET", "/api/gtg/env", (e) => e.json(200, { env: String($os.getenv("GTG_ENV") || "live").toLowerCase() }));

// No outgoing email at all on the test copy (this also covers PocketBase's own password-reset emails).
onMailerSend((e) => { if (String($os.getenv("GTG_ENV") || "").toLowerCase() === "test") return; e.next() });

routerAdd("GET", "/api/gtg/me", (e) => {
  const a = e.auth, role = a.getString("role");
  const s = { role: role };
  if (a.getBool("readOnly")) s.ro = true;
  if (role === "manager" || role === "accountant") { const cs = require(`${__hooks}/gtg_lib.js`).coLimit(a.id); if (cs.length) s.cos = cs }
  if (role === "worker") s.id = a.getString("workerId");
  if (role === "client") { s.id = a.getString("clientId"); s.u = a.getString("cuserId"); }
  const L = require(`${__hooks}/gtg_lib.js`), lg = L.getDoc("_sys", "langs");
  const lang = lg && lg.data ? (lg.data[a.id] || "") : "";
  return e.json(200, { session: s, name: a.getString("name"), email: a.email(), lang: lang });
}, $apis.requireAuth("users"));

// Save my language (en or lt). Kept in one _sys doc: { userId: lang }.
routerAdd("POST", "/api/gtg/me/lang", (e) => {
  const L = require(`${__hooks}/gtg_lib.js`);
  const v = String((e.requestInfo().body || {}).lang || "");
  if (["en", "lt"].indexOf(v) < 0) throw new BadRequestError("Unknown language.");
  const cur = L.getDoc("_sys", "langs"), data = Object.assign({}, cur && cur.data ? cur.data : {});
  data[e.auth.id] = v;
  const r = cur && cur.rec ? cur.rec : new Record($app.findCollectionByNameOrId("docs"));
  r.set("col", "_sys"); r.set("key", "langs"); r.set("data", data); $app.save(r);
  return e.json(200, { ok: true, lang: v });
}, $apis.requireAuth("users"));

// Change my own password.
routerAdd("POST", "/api/gtg/password", (e) => {
  const b = e.requestInfo().body || {};
  const a = $app.findRecordById("users", e.auth.id);
  if (!a.validatePassword(String(b.old || ""))) throw new BadRequestError("Your current password is wrong.");
  if (String(b.password || "").length < 10) throw new BadRequestError("Use at least 10 characters.");
  a.setPassword(String(b.password)); $app.save(a);
  return e.json(200, { ok: true });
}, $apis.requireAuth("users"));

// Image and file links (/_blob/<id>) work in <img> tags: the HttpOnly sign-in cookie is checked, then the file is
// sent only if this person uploaded it, is staff, or can see a record that links to it.
routerAdd("GET", "/_blob/{id}", (e) => {
  const L = require(`${__hooks}/gtg_lib.js`);
  const m = (e.request.header.get("Cookie") || "").match(/(?:^|;\s*)gtg_s=([^;]+)/);
  if (!m) throw new UnauthorizedError("Sign in first");
  let a; try { a = $app.findAuthRecordByToken(decodeURIComponent(m[1]), "auth") } catch (_) { throw new UnauthorizedError("Sign in again") }
  if (a.getBool("disabled")) throw new UnauthorizedError("Account disabled");
  const id = e.request.pathValue("id"); if (!/^[a-z0-9]{15}$/.test(id)) throw new NotFoundError("File not found");
  let f; try { f = $app.findRecordById("files", id) } catch (_) { throw new NotFoundError("File not found") }
  const u = L.me(a);
  let ok = (L.STAFF.indexOf(u.role) >= 0 && !u.COS) || f.getString("owner") === a.id;
  if (!ok) {
    const R = $app.findRecordsByFilter("docs", "data ~ {:x}", "", 50, 0, { x: "/_blob/" + id });
    ok = R.some(r => { const v = L.view(u, r.getString("col"), Object.assign(L.parse(r), { id: r.getString("key") })); return !!v && JSON.stringify(v).indexOf("/_blob/" + id) >= 0 }); // the link must be in what this person may see, not only in the record
  }
  if (!ok) throw new NotFoundError("File not found");
  const name = f.getString("file"), h = e.response.header(), key = f.baseFilesPath() + "/" + name;
  const fs = $app.newFilesystem();
  try {
    // A real PDF (its content was recognised as PDF when it was stored) opens in the browser's own PDF viewer, which a
    // sandboxed page blocks in Safari; nothing else gets that exception, so an HTML file named .pdf stays sandboxed.
    let pdf = false;
    if (/\.pdf$/i.test(name)) { try { pdf = String(fs.attributes(key).contentType || "").toLowerCase().indexOf("application/pdf") === 0 } catch (_) {} }
    h.set("Content-Security-Policy", "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'" + (pdf ? "" : "; sandbox"));
    h.set("X-Content-Type-Options", "nosniff"); h.set("Cache-Control", "private, max-age=3600");
    h.set("Cross-Origin-Resource-Policy", "same-origin");
    if (!pdf && !/\.(jpe?g|png|webp|gif)$/i.test(name)) h.set("Content-Disposition", "attachment; filename=\"" + name.replace(/["\\]/g, "") + "\"");
    fs.serve(e.response, e.request, key, name);
  } finally { fs.close() }
});

// Uploads are always stamped with who sent them.
onRecordCreateRequest((e) => { if (e.auth && e.auth.getBool("readOnly")) throw new ForbiddenError("This login can only look."); e.record.set("owner", e.auth ? e.auth.id : ""); e.next() }, "files");

// The file cookie: set by the server as HttpOnly, so page scripts can't read it. Bearer tokens (not cookies) are
// what the API accepts, so there is nothing for a cross-site request to ride on.
routerAdd("POST", "/api/gtg/session", (e) => {
  const tok = String(e.request.header.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const sec = String(e.request.header.get("X-Forwarded-Proto") || "") === "https" || !!e.request.tls;
  e.response.header().add("Set-Cookie", "gtg_s=" + encodeURIComponent(tok) + "; Path=/_blob; HttpOnly; SameSite=Strict; Max-Age=1209600" + (sec ? "; Secure" : ""));
  e.response.header().add("Set-Cookie", "gtg_t=; Path=/; Max-Age=0");
  return e.json(200, { ok: true });
}, $apis.requireAuth("users"));
routerAdd("DELETE", "/api/gtg/session", (e) => {
  e.response.header().add("Set-Cookie", "gtg_s=; Path=/_blob; HttpOnly; SameSite=Strict; Max-Age=0");
  return e.json(200, { ok: true });
});

// Logins admin (super admin and admin).
routerAdd("GET", "/api/gtg/users", (e) => {
  const role = e.auth.getString("role"); if (role !== "superadmin" && role !== "admin") throw new ForbiddenError("Admins only");
  const out = $app.findAllRecords("users").map(r => ({ id: r.id, email: r.email(), name: r.getString("name"), role: r.getString("role"), workerId: r.getString("workerId"), cuserId: r.getString("cuserId"), clientId: r.getString("clientId"), disabled: r.getBool("disabled"), readOnly: r.getBool("readOnly"), cos: require(`${__hooks}/gtg_lib.js`).coLimit(r.id), created: r.getString("created"), mfa: require(`${__hooks}/gtg_2fa.js`).status(r) }));
  return e.json(200, out);
}, $apis.requireAuth("users"));

routerAdd("POST", "/api/gtg/users", (e) => {
  const L = require(`${__hooks}/gtg_lib.js`);
  const me = e.auth.getString("role"); if (me !== "superadmin" && me !== "admin") throw new ForbiddenError("Admins only");
  const b = e.requestInfo().body || {};
  const ROLES = ["superadmin", "admin", "manager", "accountant", "client", "worker"];
  if (ROLES.indexOf(b.role) < 0) throw new BadRequestError("Choose a role");
  if (/[<>\u0000-\u001f]/.test(String(b.name || "")) || String(b.name || "").length > 120) throw new BadRequestError("Check the name.");
  let r = null; if (b.id) r = $app.findRecordById("users", b.id);
  if (me !== "superadmin" && (b.role === "superadmin" || (r && r.getString("role") === "superadmin"))) throw new ForbiddenError("Only the super admin can manage super admin logins");
  if (r && r.id === e.auth.id && (b.role !== me || b.disabled)) throw new BadRequestError("You can't change your own role or disable yourself");
  const isNew = !r;
  if (!r) { r = new Record($app.findCollectionByNameOrId("users")); r.setVerified(true); if (!b.password && !b.welcome) throw new BadRequestError("Set a first password, or send a welcome email"); if (!b.password) r.setPassword($security.randomString(32)) }
  r.setEmail(String(b.email || "").trim().toLowerCase()); r.set("name", String(b.name || "").trim()); r.set("role", b.role);
  r.set("workerId", b.role === "worker" ? String(b.workerId || "") : "");
  let clientId = "";
  if (b.role === "client") { const cu = L.getDoc("cusers", String(b.cuserId || "")); if (!cu) throw new BadRequestError("Choose the client user"); clientId = cu.data.clientId || "" }
  if (b.role === "worker" && !L.getDoc("workers", String(b.workerId || ""))) throw new BadRequestError("Choose the worker");
  r.set("cuserId", b.role === "client" ? String(b.cuserId || "") : ""); r.set("clientId", clientId);
  if (!!b.disabled && !isNew && !r.getBool("disabled")) r.refreshTokenKey(); // signs the person out everywhere
  // Moved to an office role without two-step set up: signed out, and the next sign-in sets it up.
  if (!isNew && r.getString("role") !== b.role && !r.getBool("mfaOn") && require(`${__hooks}/gtg_2fa.js`).REQUIRED.indexOf(b.role) >= 0) r.refreshTokenKey();
  r.set("disabled", !!b.disabled);
  const ro = !!b.readOnly && b.role === "accountant";
  if (!isNew && ro && !r.getBool("readOnly")) r.refreshTokenKey(); // made read-only: signed out, so the page knows at the next sign-in
  r.set("readOnly", ro);
  if (b.password) { if (String(b.password).length < 10) throw new BadRequestError("Passwords need at least 10 characters"); r.setPassword(String(b.password)) }
  // Which companies this login covers (none = all). Changed: signed out, so the page starts again with the right records.
  let cos = null;
  if (b.cos !== undefined || ["manager", "accountant"].indexOf(b.role) < 0) {
    cos = ["manager", "accountant"].indexOf(b.role) >= 0 && Array.isArray(b.cos) ? b.cos.map(String).filter((x, i, a) => a.indexOf(x) === i) : [];
    if (cos.some((x) => !L.coExists(x))) throw new BadRequestError("Choose the companies");
    if (!isNew && L.canon(L.coLimit(r.id)) !== L.canon(cos)) r.refreshTokenKey();
  }
  $app.save(r);
  if (cos) {
    const cur = L.getDoc("_sys", "companies"), all = Object.assign({}, cur ? cur.data : {});
    if (cos.length) all[r.id] = cos; else delete all[r.id];
    if (cur || cos.length) { const q = cur ? cur.rec : new Record($app.findCollectionByNameOrId("docs")); q.set("col", "_sys"); q.set("key", "companies"); q.set("data", all); $app.save(q) }
  }
  let mailed = false, mailError = "";
  if (isNew && b.welcome) { try { require(`${__hooks}/gtg_mail.js`).welcome(r); mailed = true } catch (x) { mailError = String(x && x.message || x) } }
  return e.json(200, { id: r.id, mailed: mailed, mailError: mailError });
}, $apis.requireAuth("users"));

routerAdd("DELETE", "/api/gtg/users/{id}", (e) => {
  const me = e.auth.getString("role"); if (me !== "superadmin" && me !== "admin") throw new ForbiddenError("Admins only");
  const r = $app.findRecordById("users", e.request.pathValue("id"));
  if (r.id === e.auth.id) throw new BadRequestError("You can't delete yourself");
  if (me !== "superadmin" && r.getString("role") === "superadmin") throw new ForbiddenError("Only the super admin can do that");
  $app.delete(r);
  require(`${__hooks}/gtg_push.js`).dropUser(r.id); // their phones stop getting reminders
  return e.json(200, { ok: true });
}, $apis.requireAuth("users"));

// ---------- two-step sign-in (gtg_2fa.js) ----------
// A login that needs two-step but has not set it up can't use the API at all: its page signs out and the next sign-in
// sets it up. Covers logins made before two-step existed and people moved into an office role.
routerUse((e) => {
  const a = e.auth;
  if (a && a.collection().name === "users" && !a.getBool("mfaOn") && (a.getBool("mfaWant") || ["superadmin", "admin", "manager", "accountant"].indexOf(a.getString("role")) >= 0))
    throw new UnauthorizedError("Sign in again to set up two-step sign-in.");
  return e.next();
});
// Admins: turn two-step off for a login (lost phone). It is set up again at their next sign-in; they are signed out now.
routerAdd("POST", "/api/gtg/users/{id}/2fa-reset", (e) => {
  const me = e.auth.getString("role"); if (me !== "superadmin" && me !== "admin") throw new ForbiddenError("Admins only");
  const r = $app.findRecordById("users", e.request.pathValue("id"));
  if (r.id === e.auth.id) throw new BadRequestError("Use “Two-step sign-in” in your own menu for your own login.");
  if (me !== "superadmin" && (r.getString("role") === "superadmin" || r.getString("role") === "admin")) throw new ForbiddenError("Only the super admin can reset two-step sign-in for an admin.");
  const T = require(`${__hooks}/gtg_2fa.js`);
  T.reset(r); $app.save(r);
  const L = require(`${__hooks}/gtg_lib.js`);
  try { L.audit(L.me(e.auth), "change", "", "Two-step sign-in reset for the login " + r.email()) } catch (_) { }
  return e.json(200, T.status(r));
}, $apis.requireAuth("users"));
// My own two-step sign-in: what is on, new backup codes, start again on a new phone, turn on or off where optional.
routerAdd("GET", "/api/gtg/2fa", (e) => {
  const r = $app.findRecordById("users", e.auth.id);
  return e.json(200, require(`${__hooks}/gtg_2fa.js`).status(r));
}, $apis.requireAuth("users"));
routerAdd("POST", "/api/gtg/2fa/backup", (e) => {
  const T = require(`${__hooks}/gtg_2fa.js`);
  const r = $app.findRecordById("users", e.auth.id), b = e.requestInfo().body || {};
  if (!r.getBool("mfaOn")) throw new BadRequestError("Two-step sign-in is not on for your login.");
  const s = T.checkCode(r.getString("mfaSecret"), b.otp, r.getInt("mfaLast"));
  if (s < 0) throw new BadRequestError("That code is not right. Use the newest code from your app.");
  const codes = T.newBackupCodes(); T.setBackups(r, codes); r.set("mfaLast", s); $app.save(r);
  return e.json(200, { backup: codes });
}, $apis.requireAuth("users"));
routerAdd("POST", "/api/gtg/2fa/again", (e) => {
  const T = require(`${__hooks}/gtg_2fa.js`);
  const r = $app.findRecordById("users", e.auth.id), b = e.requestInfo().body || {};
  if (!r.validatePassword(String(b.password || ""))) throw new BadRequestError("Your password is wrong.");
  const on = b.on === undefined ? true : !!b.on;
  if (!on && T.required(r)) throw new BadRequestError("Two-step sign-in can't be turned off for office logins.");
  T.reset(r); r.set("mfaWant", on && !T.required(r)); $app.save(r);
  return e.json(200, { ok: true, signedOut: true });
}, $apis.requireAuth("users"));
// Last resort on the server itself, when nobody who can reset it can sign in (for example the only super admin lost
// their phone and their backup codes): docker exec <app container> /pb/pocketbase gtg-2fa-reset <email> --dir=/pb/pb_data --hooksDir=/pb/pb_hooks --migrationsDir=/pb/pb_migrations
$app.rootCmd.addCommand(new Command({
  use: "gtg-2fa-reset",
  short: "Turn two-step sign-in off for one GTG login so it is set up again at the next sign-in",
  run: (cmd, args) => {
    const em = String(args[0] || "").trim().toLowerCase();
    if (!em) { console.log("usage: gtg-2fa-reset <email>"); return }
    let r = null; try { r = $app.findAuthRecordByEmail("users", em) } catch (_) { }
    if (!r) { console.log("No login with that email."); return }
    require(`${__hooks}/gtg_2fa.js`).reset(r); $app.save(r);
    console.log("Two-step sign-in reset for " + em + ". It is set up again at the next sign-in.");
  },
}));

// First run: create the super admin with the setup code printed by install.sh.
routerAdd("GET", "/api/gtg/setup", (e) => {
  let n = 0; try { n = $app.countRecords("users") } catch (_) {}
  return e.json(200, { needed: n === 0 });
});
routerAdd("POST", "/api/gtg/setup", (e) => {
  let n = 0; try { n = $app.countRecords("users") } catch (_) {}
  if (n > 0) throw new BadRequestError("Already set up");
  const b = e.requestInfo().body || {}, code = $os.getenv("GTG_SETUP_CODE");
  if (!code || String(b.code || "") !== code) throw new ForbiddenError("The setup code is wrong");
  if (String(b.password || "").length < 10) throw new BadRequestError("Use at least 10 characters");
  const r = new Record($app.findCollectionByNameOrId("users"));
  r.setEmail(String(b.email || "").trim().toLowerCase()); r.setPassword(String(b.password)); r.setVerified(true);
  r.set("name", String(b.name || "Owner")); r.set("role", "superadmin"); r.set("disabled", false);
  $app.save(r);
  return e.json(200, { ok: true });
});

// Super admin: load the sample data into an empty database (for training and trying things).
routerAdd("POST", "/api/gtg/sample", (e) => {
  if (e.auth.getString("role") !== "superadmin") throw new ForbiddenError("Super admin only");
  if ($app.countRecords("docs") > 0) throw new BadRequestError("The database already has data");
  const makeSeed = require(`${__hooks}/seed.js`);
  const s = makeSeed(), col = $app.findCollectionByNameOrId("docs");
  $app.runInTransaction((tx) => {
    Object.keys(s).forEach(c => (s[c] || []).forEach(d => { const r = new Record(col); r.set("col", c); r.set("key", d.id); const x = Object.assign({}, d); delete x.id; r.set("data", x); tx.save(r) }));
  });
  return e.json(200, { ok: true });
}, $apis.requireAuth("users"));

// ---------- email ----------
routerAdd("GET", "/api/gtg/mail", (e) => {
  if (e.auth.getString("role") !== "superadmin") throw new ForbiddenError("Super admin only");
  const M = require(`${__hooks}/gtg_mail.js`);
  const s = $app.settings(), r = M.sysGet().data;
  return e.json(200, { enabled: s.smtp.enabled, host: s.smtp.host, port: s.smtp.port, tls: s.smtp.tls, username: s.smtp.username, hasPassword: !!s.smtp.password,
    senderAddress: s.meta.senderAddress, senderName: s.meta.senderName, appURL: s.meta.appURL, reminders: r.enabled !== false, log: r.log || [], expiry: r.expiry !== false, expLog: r.expLog || [], tax: r.tax !== false, taxLog: r.taxLog || [] });
}, $apis.requireAuth("users"));
routerAdd("POST", "/api/gtg/mail", (e) => {
  if (e.auth.getString("role") !== "superadmin") throw new ForbiddenError("Super admin only");
  const M = require(`${__hooks}/gtg_mail.js`);
  const b = e.requestInfo().body || {}, s = $app.settings();
  if (b.host !== undefined) {
    s.smtp.host = String(b.host || "").trim(); s.smtp.port = parseInt(b.port, 10) || 465; s.smtp.tls = !!b.tls; s.smtp.username = String(b.username || "").trim(); s.smtp.authMethod = "PLAIN";
    if (b.password) s.smtp.password = String(b.password);
    s.smtp.enabled = !!b.enabled && !!s.smtp.host && !!s.smtp.password;
    s.meta.senderAddress = String(b.senderAddress || "").trim(); s.meta.senderName = String(b.senderName || "GTG Workforce").trim();
    if (b.appURL) s.meta.appURL = String(b.appURL).trim().replace(/\/+$/, "");
    $app.save(s);
  }
  if (b.reminders !== undefined) { const cur = M.sysGet(); M.sysSave(cur, Object.assign({}, cur.data, { enabled: !!b.reminders })) }
  if (b.expiry !== undefined) { const cur = M.sysGet(); M.sysSave(cur, Object.assign({}, cur.data, { expiry: !!b.expiry })) }
  if (b.tax !== undefined) { const cur = M.sysGet(); M.sysSave(cur, Object.assign({}, cur.data, { tax: !!b.tax })) }
  return e.json(200, { ok: true, enabled: s.smtp.enabled });
}, $apis.requireAuth("users"));
routerAdd("POST", "/api/gtg/mail/test", (e) => {
  if (e.auth.getString("role") !== "superadmin") throw new ForbiddenError("Super admin only");
  const M = require(`${__hooks}/gtg_mail.js`);
  try { M.send(e.auth.email(), "GTG Workforce test email", M.shell("Email works", ["This is a test from your GTG Workforce server. Welcome emails, password links and timesheet reminders will look like this."], "Open GTG Workforce", M.appUrl())) }
  catch (x) { throw new BadRequestError("Sending failed: " + (x && x.message || x)) }
  return e.json(200, { ok: true, to: e.auth.email() });
}, $apis.requireAuth("users"));
routerAdd("POST", "/api/gtg/reminders/run", (e) => {
  if (e.auth.getString("role") !== "superadmin") throw new ForbiddenError("Super admin only");
  const M = require(`${__hooks}/gtg_mail.js`);
  if (!$app.settings().smtp.enabled) throw new BadRequestError("Set up email first");
  return e.json(200, M.runReminders("manual"));
}, $apis.requireAuth("users"));
// A document of the app as a PDF, for the Download buttons. It stores nothing and sends nothing.
routerAdd("POST", "/api/gtg/pdf", (e) => {
  const M = require(`${__hooks}/gtg_mail.js`), F = require(`${__hooks}/gtg_pdf.js`);
  const file = String((e.requestInfo().body || {}).html || ""); if (!file || file.length > 3000000 || M.activeHtml(file)) throw new BadRequestError("This document can't be made into a PDF.");
  F.quota(e.auth.id);
  return F.make(M.sealDoc(file), p => e.blob(200, "application/pdf", $os.readFile(p)));
}, $apis.requireAuth("users"));
// Email an invoice or a payslip, with the document attached as a PDF.
routerAdd("POST", "/api/gtg/mail/doc", (e) => {
  const role = e.auth.getString("role");
  if (["superadmin", "admin", "manager", "accountant"].indexOf(role) < 0) throw new ForbiddenError("Staff only");
  const M = require(`${__hooks}/gtg_mail.js`);
  const b = e.requestInfo().body || {};
  const ok = a => /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(a);
  const list = v => String(v || "").split(/[,;\s]+/).map(x => x.trim()).filter(Boolean);
  const to = list(b.to), cc = list(b.cc);
  if (!to.length || to.length + cc.length > 6 || to.concat(cc).some(a => !ok(a))) throw new BadRequestError("Check the email addresses.");
  const file = String(b.fileHtml || ""); if (file.length > 3000000) throw new BadRequestError("The document is too large to email.");
  // The attached page must be a plain document made by the app: a strict reader refuses anything else, the file gets a
  // line that stops the reader's browser running or loading anything, and one login can send a few hundred a day at
  // most, so a stolen login can't be used to mail out traps.
  if (M.activeHtml(file)) throw new BadRequestError("This document can't be emailed.");
  const sealed = M.sealDoc(file);
  const extra = M.extraFiles(e.auth, b.files);
  M.mailQuota(e.auth.id, to.length + cc.length);
  const name = String(b.fileName || "document").replace(/\.html?$/i, "").replace(/[^\w.\-]+/g, "_").slice(0, 80) + ".pdf";
  const paras = String(b.text || "").split(/\n{2,}/).map(p => p.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])).replace(/\n/g, "<br>"));
  try { require(`${__hooks}/gtg_pdf.js`).make(sealed, pdf => M.sendWith(to, cc, String(b.subject || "Document").replace(/[\u0000-\u001f\u007f]+/g, " ").slice(0, 200), M.shell(String(b.title || b.subject || "Document"), paras.concat([extra.length ? "Attached: " + [name].concat(extra.map(x => x.name)).map(x => x.replace(/&/g, "&amp;")).join(", ") + "." : "The document is attached as a PDF."])), name, pdf, extra)) }
  catch (x) { throw new BadRequestError("Sending failed: " + (x && x.message || x)) }
  return e.json(200, { ok: true, to: to, cc: cc, by: e.auth.getString("name") || e.auth.email() });
}, $apis.requireAuth("users"));
// ----- recruitment: the public application form (gtg_recruit.js). These need no login. -----
routerAdd("GET", "/api/gtg/register", (e) => e.json(200, require(`${__hooks}/gtg_recruit.js`).regInfo(e.request.url.query().get("c"))));
routerAdd("POST", "/api/gtg/register", (e) => e.json(200, require(`${__hooks}/gtg_recruit.js`).register(e)), $apis.bodyLimit(80 * 1024 * 1024));
routerAdd("GET", "/api/gtg/apply", (e) => e.json(200, require(`${__hooks}/gtg_recruit.js`).info()));
routerAdd("POST", "/api/gtg/apply", (e) => e.json(200, require(`${__hooks}/gtg_recruit.js`).apply(e)), $apis.bodyLimit(52 * 1024 * 1024));
cronAdd("gtg_recruit_tidy", "20 2 * * *", () => { try { require(`${__hooks}/gtg_recruit.js`).tidy() } catch (x) { console.log("old applications not deleted", x) } });

// ----- automatic payment reminders to clients (gtg_chase.js) -----
routerAdd("GET", "/api/gtg/chase", (e) => { const X = require(`${__hooks}/gtg_chase.js`); X.guard(e.auth); return e.json(200, X.state()) }, $apis.requireAuth("users"));
routerAdd("POST", "/api/gtg/chase", (e) => {
  const X = require(`${__hooks}/gtg_chase.js`); X.guard(e.auth);
  X.turn(!!(e.requestInfo().body || {}).on, e.auth.getString("name")); return e.json(200, X.state());
}, $apis.requireAuth("users"));
routerAdd("POST", "/api/gtg/chase/paper", (e) => { // the page hands over the printed invoice
  const X = require(`${__hooks}/gtg_chase.js`), b = e.requestInfo().body || {}; X.guard(e.auth);
  X.paper(String(b.id || ""), b.html); return e.json(200, { ok: true });
}, $apis.requireAuth("users"));
routerAdd("POST", "/api/gtg/chase/run", (e) => {
  const X = require(`${__hooks}/gtg_chase.js`); X.guard(e.auth);
  if (!X.state().mail) throw new BadRequestError("Email is not switched on here.");
  if (!X.state().on) throw new BadRequestError("Turn automatic reminders on first.");
  return e.json(200, X.run("manual"));
}, $apis.requireAuth("users"));
routerAdd("POST", "/api/gtg/expiry/run", (e) => {
  if (e.auth.getString("role") !== "superadmin") throw new ForbiddenError("Super admin only");
  const M = require(`${__hooks}/gtg_mail.js`);
  if (!$app.settings().smtp.enabled) throw new BadRequestError("Set up email first");
  return e.json(200, M.runExpiry("manual"));
}, $apis.requireAuth("users"));
routerAdd("POST", "/api/gtg/tax/run", (e) => {
  if (e.auth.getString("role") !== "superadmin") throw new ForbiddenError("Super admin only");
  const M = require(`${__hooks}/gtg_mail.js`);
  if (!$app.settings().smtp.enabled) throw new BadRequestError("Set up email first");
  return e.json(200, M.runTax("manual"));
}, $apis.requireAuth("users"));
routerAdd("POST", "/api/gtg/users/{id}/invite", (e) => {
  const me = e.auth.getString("role"); if (me !== "superadmin" && me !== "admin") throw new ForbiddenError("Admins only");
  const M = require(`${__hooks}/gtg_mail.js`);
  const r = $app.findRecordById("users", e.request.pathValue("id"));
  if (me !== "superadmin" && r.getString("role") === "superadmin") throw new ForbiddenError("Only the super admin can do that");
  try { M.welcome(r) } catch (x) { throw new BadRequestError(String(x && x.message || x)) }
  return e.json(200, { ok: true });
}, $apis.requireAuth("users"));
// Every hour; sends at 08:00 Vilnius time, once a day.
cronAdd("gtg_timesheet_reminders", "0 * * * *", () => { require(`${__hooks}/gtg_mail.js`).cronTick() });

// ----- phone reminders (installed app, Web Push); the how is in gtg_push.js -----
// Runs on the test copy too: only phones that turned reminders on there get anything.
// ----- clock in and out: a week of clocked days goes as one timesheet; unsent weeks are sent on Monday 06:00 Vilnius -----
cronAdd("gtg_clock_weeks", "5 * * * *", () => { try { require(`${__hooks}/gtg_clock.js`).tick() } catch (x) { console.log("clock weeks failed", x) } });
// Find a site address on the map (office only). Answers { lat, lng, name } or {} when nothing is found.
routerAdd("GET", "/api/gtg/geocode", (e) => {
  const L = require(`${__hooks}/gtg_lib.js`), u = L.me(e.auth);
  if (!u || L.STAFF.indexOf(u.role) < 0 || u.readOnly) throw new ForbiddenError("Only the office can do that");
  return e.json(200, require(`${__hooks}/gtg_clock.js`).geocode(e.request.url.query().get("q")) || {});
}, $apis.requireAuth("users"));

// Open shifts on pinned sites with no location check for a while: ask the worker, then tell the office (gtg_clock.js).
cronAdd("gtg_clock_checks", "*/15 * * * *", () => { try { require(`${__hooks}/gtg_clock.js`).checks() } catch (x) { console.log("clock checks failed", x) } });
routerAdd("POST", "/api/gtg/clock/checks", (e) => { // test copy only: run the checks now, optionally at another time
  if (e.auth.getString("role") !== "superadmin" || String($os.getenv("GTG_ENV") || "").toLowerCase() !== "test") throw new ForbiddenError("Test copy, super admin only");
  const at = String((e.requestInfo().body || {}).at || "");
  return e.json(200, require(`${__hooks}/gtg_clock.js`).checks(/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?Z$/.test(at) ? new Date(at) : null));
}, $apis.requireAuth("users"));
// A worker's phone reports where it is while clocked in (only while the app is open; phones don't allow more).
routerAdd("POST", "/api/gtg/clock/ping", (e) => {
  const L = require(`${__hooks}/gtg_lib.js`);
  return e.json(200, require(`${__hooks}/gtg_clock.js`).ping(L.me(e.auth), e.requestInfo().body || {}));
}, $apis.requireAuth("users"));

cronAdd("gtg_push", "*/15 * * * *", () => { try { require(`${__hooks}/gtg_push.js`).tick() } catch (x) { console.log("phone reminders failed", x) } });
routerAdd("GET", "/api/gtg/push", (e) => {
  const X = require(`${__hooks}/gtg_push.js`);
  return e.json(200, { key: X.keys().pub, devices: X.mine(e.auth) });
}, $apis.requireAuth("users"));
routerAdd("POST", "/api/gtg/push/subscribe", (e) => e.json(200, require(`${__hooks}/gtg_push.js`).subscribe(e.auth, e.requestInfo().body || {})), $apis.requireAuth("users"));
routerAdd("POST", "/api/gtg/push/unsubscribe", (e) => { require(`${__hooks}/gtg_push.js`).unsubscribe(e.auth, e.requestInfo().body || {}); return e.json(200, { ok: true }) }, $apis.requireAuth("users"));
routerAdd("POST", "/api/gtg/push/test", (e) => {
  const n = require(`${__hooks}/gtg_push.js`).toUsers([e.auth.id], { title: "GTG reminders work", body: "This is how reminders will look on this phone.", url: "#", tag: "test", lt: { title: "GTG priminimai veikia", body: "Taip priminimai atrodys šiame telefone." } });
  return e.json(200, { sent: n });
}, $apis.requireAuth("users"));
// The service worker has no sign-in; it proves itself with the device's own pull key and gets only that device's texts.
routerAdd("POST", "/api/gtg/push/pull", (e) => e.json(200, require(`${__hooks}/gtg_push.js`).pull(e.requestInfo().body || {})));
routerAdd("POST", "/api/gtg/push/run", (e) => {
  if (e.auth.getString("role") !== "superadmin") throw new ForbiddenError("Super admin only");
  const at = String((e.requestInfo().body || {}).at || ""); // the test copy may pretend another time, to check the schedule
  const when = at && String($os.getenv("GTG_ENV") || "").toLowerCase() === "test" && /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?Z$/.test(at) ? new Date(at) : null;
  return e.json(200, require(`${__hooks}/gtg_push.js`).tick(when));
}, $apis.requireAuth("users"));

// GTG's own company details on invoices and payslips (from Alan, 13 Dec 2026). Runs once per server: it fills only
// fields that are empty or still show the sample text, so anything typed on the Company details page is never overwritten.
onBootstrap((e) => {
  e.next();
  try {
    const L = require(`${__hooks}/gtg_lib.js`);
    const ex = L.getDoc("settings", "company");
    const d = ex ? ex.data : {};
    if (d.lecSeeded) return;
    const SAMPLE = { name: "GTGlobal Engineering", tagline: "Electrical engineering and workforce" };
    const CO = { name: "LEC Engineering consultants, MB", tagline: "Trading as GTGlobal Engineering", code: "306285541", vat: "LT100016472518", address: "Rotušės a. 14-2, LT-62141 Alytus, Lithuania", phone: "+370 672 92164", email: "info@gtglobaleng.com", web: "gtglobaleng.com" };
    Object.keys(CO).forEach(k => { const v = String(d[k] || "").trim(); if (!v || v === SAMPLE[k]) d[k] = CO[k] });
    d.lecSeeded = 1;
    const rec = ex ? ex.rec : new Record($app.findCollectionByNameOrId("docs"));
    rec.set("col", "settings"); rec.set("key", "company"); rec.set("data", d);
    $app.save(rec);
  } catch (err) { console.log("company details not filled:", err) }
});
// ---------- Personal data (GDPR) ----------
// Access log entries from the app: who opened or exported whose personal data. The server stamps who and when.
routerAdd("POST", "/api/gtg/audit", (e) => {
  const L = require(`${__hooks}/gtg_lib.js`);
  const u = L.me(e.auth), b = e.requestInfo().body || {};
  if (u.role === "client") return e.json(200, { ok: true });
  // The page may only log what a person looked at, exported or asked for. Changes, deletions and erasures are logged by
  // the server itself where they happen, so nobody can write a made-up "erased" line into the personal-data log.
  const act = String(b.act || ""), OK = u.role === "worker" ? ["ack", "request", "mydata", "view"] : ["view", "export", "download", "ack", "request", "mydata"];
  if (OK.indexOf(act) < 0) throw new BadRequestError("This can't be logged from the page.");
  const wid = u.role === "worker" ? u.workerId : String(b.workerId || "");
  L.audit(u, act, wid, String(b.what || "").replace(/[\u0000-\u001f\u007f<>]/g, " "));
  return e.json(200, { ok: true });
}, $apis.requireAuth("users"));

// Erase a former worker's personal data. Hours, payslips, contracts and Sodra notices stay, because tax and labour law
// require them; the name becomes "Former worker", identity and contact details are cleared, and ID and permit files are deleted.
routerAdd("POST", "/api/gtg/erase/{wid}", (e) => {
  const L = require(`${__hooks}/gtg_lib.js`);
  const u = L.me(e.auth), wid = e.request.pathValue("wid");
  if (u.role !== "superadmin" && u.role !== "admin") throw new ForbiddenError("Only the super admin or an admin can erase personal data.");
  const w = L.getDoc("workers", wid); if (!w) throw new NotFoundError("Worker not found");
  if (w.data.status === "active") throw new BadRequestError("Set the worker to Inactive first.");
  const KEEP = ["Contract", "Signed agreement"];
  let files = 0, docs = 0;
  const dropFile = (url) => { const m = String(url || "").match(/^\/_blob\/([A-Za-z0-9]+)/); if (!m) return; try { $app.delete($app.findRecordById("files", m[1])); files++ } catch (_) {} };
  $app.findRecordsByFilter("docs", "col = 'docs'", "", 0, 0).forEach(r => {
    const d = L.parse(r); if (d.workerId !== wid || KEEP.indexOf(d.type) >= 0) return;
    dropFile(d.fileUrl); $app.delete(r); L.broadcast("docs", r.getString("key"), true); docs++;
  });
  $app.findRecordsByFilter("docs", "col = 'requests'", "", 0, 0).forEach(r => {
    const d = L.parse(r); if (d.workerId !== wid || d.kind === "sign") return;
    dropFile(d.fileUrl); d.fileUrl = ""; d.fileName = d.fileName ? "(erased)" : ""; r.set("data", d); $app.save(r); L.broadcast("requests", r.getString("key"), false);
  });
  dropFile(w.data.photoUrl);
  const sz = L.getDoc("wsizes", "sz-" + wid); if (sz) { $app.delete(sz.rec); L.broadcast("wsizes", "sz-" + wid, true) } // body sizes are personal
  const nw = Object.assign({}, w.data);
  L.PERSONAL.forEach(k => { delete nw[k] });
  nw.first = "Former worker"; nw.last = wid.toUpperCase(); nw.erased = new Date().toISOString().slice(0, 10); nw.status = "inactive";
  w.rec.set("data", nw); $app.save(w.rec); L.broadcast("workers", wid, false);
  $app.findRecordsByFilter("docs", "col = 'dsr'", "", 0, 0).forEach(r => {
    const d = L.parse(r); if (d.workerId !== wid || d.status !== "open") return;
    d.status = "done"; d.doneOn = nw.erased; d.doneBy = u.name; r.set("data", d); $app.save(r); L.broadcast("dsr", r.getString("key"), false);
  });
  let logins = 0;
  try { $app.findRecordsByFilter("users", "workerId = {:w}", "", 0, 0, { w: wid }).forEach((r) => { $app.delete(r); require(`${__hooks}/gtg_push.js`).dropUser(r.id); logins++ }) } catch (x) {}
  L.audit(u, "erase", wid, "Documents removed: " + docs + ", files: " + files + (logins ? ", login removed" : ""));
  return e.json(200, { ok: true, docs: docs, files: files });
}, $apis.requireAuth("users"));

// E-signatures through Dokobit (Smart-ID, Mobile-ID, ID card). The token is kept server-side only.
routerAdd("GET", "/api/gtg/esign", (e) => {
  const L = require(`${__hooks}/gtg_lib.js`); const u = L.me(e.auth);
  if (["superadmin", "admin", "manager"].indexOf(u.role) < 0) throw new ForbiddenError("Staff only");
  const X = require(`${__hooks}/gtg_esign.js`); const c = X.cfgGet().data;
  return e.json(200, { hasToken: !!c.token, base: c.base || X.SANDBOX, signerEmail: c.signerEmail || "", test: X.isTest(), sandbox: String(c.base || X.SANDBOX).indexOf("beta.") >= 0, updated: c.updated || "" });
}, $apis.requireAuth("users"));
routerAdd("POST", "/api/gtg/esign", (e) => {
  if (e.auth.getString("role") !== "superadmin") throw new ForbiddenError("Super admin only");
  const X = require(`${__hooks}/gtg_esign.js`); const b = e.requestInfo().body || {}; const cur = X.cfgGet();
  const d = Object.assign({}, cur.data);
  if (b.token) d.token = String(b.token).trim();
  if (b.clearToken) d.token = "";
  if (b.base !== undefined) { const v = String(b.base || "").trim().replace(/\/+$/, ""); if (v && !/^https:\/\/[a-z0-9.-]*dokobit\.com$/i.test(v)) throw new BadRequestError("Use the address Dokobit gave you, for example " + X.SANDBOX); d.base = v || X.SANDBOX }
  if (b.signerEmail !== undefined) d.signerEmail = String(b.signerEmail || "").trim();
  if (!d.secret) d.secret = $security.randomString(32);
  d.updated = new Date().toISOString();
  X.cfgSave(cur, d);
  return e.json(200, { ok: true, hasToken: !!d.token });
}, $apis.requireAuth("users"));
routerAdd("POST", "/api/gtg/esign/send/{id}", (e) => {
  const L = require(`${__hooks}/gtg_lib.js`); const u = L.me(e.auth);
  if (["superadmin", "admin", "manager"].indexOf(u.role) < 0) throw new ForbiddenError("Staff only");
  const X = require(`${__hooks}/gtg_esign.js`); const id = e.request.pathValue("id");
  const es = X.send(u, id);
  const q = L.getDoc("requests", id); L.audit(u, "export", q ? q.data.workerId : "", "Sent contract for e-signing (Dokobit)");
  return e.json(200, es);
}, $apis.requireAuth("users"));
routerAdd("POST", "/api/gtg/esign/check/{id}", (e) => {
  const L = require(`${__hooks}/gtg_lib.js`); const u = L.me(e.auth);
  if (L.STAFF.indexOf(u.role) < 0) throw new ForbiddenError("Staff only");
  return e.json(200, require(`${__hooks}/gtg_esign.js`).check(e.request.pathValue("id")));
}, $apis.requireAuth("users"));
routerAdd("POST", "/api/gtg/esign/postback", (e) => {
  const X = require(`${__hooks}/gtg_esign.js`); const b = e.requestInfo().body || {};
  let found = false; try { found = X.postback(String(e.request.url.query().get("k") || ""), String(b.token || "")) } catch (x) { if (x instanceof ForbiddenError) throw x; console.log("esign postback:", String(x && x.message || x)) }
  return e.json(200, { ok: true, found: found });
});
cronAdd("gtg_esign_check", "*/20 * * * *", () => {
  const X = require(`${__hooks}/gtg_esign.js`);
  X.pending().forEach((q) => { try { X.check(q.id) } catch (x) { console.log("esign check", q.id, String(x && x.message || x)) } });
});

// ----- variations: client sign-off -----
routerAdd("POST", "/api/gtg/var/send/{id}", (e) => {
  const L = require(`${__hooks}/gtg_lib.js`); const u = L.me(e.auth);
  if (["superadmin", "admin", "manager", "accountant"].indexOf(u.role) < 0) throw new ForbiddenError("Staff only");
  return e.json(200, require(`${__hooks}/gtg_var.js`).send(u, e.request.pathValue("id")));
}, $apis.requireAuth("users"));
routerAdd("POST", "/api/gtg/var/sign/{id}", (e) => {
  const L = require(`${__hooks}/gtg_lib.js`); const u = L.me(e.auth);
  let ip = ""; try { ip = e.realIP() } catch (_) { }
  return e.json(200, require(`${__hooks}/gtg_var.js`).sign(u, e.request.pathValue("id"), e.requestInfo().body || {}, ip));
}, $apis.requireAuth("users"));

// ----- handover and defects period sign-off -----
routerAdd("POST", "/api/gtg/handover/{pid}/request", (e) => {
  const L = require(`${__hooks}/gtg_lib.js`); const u = L.me(e.auth);
  if (["superadmin", "admin", "manager"].indexOf(u.role) < 0) throw new ForbiddenError("Staff only");
  return e.json(200, require(`${__hooks}/gtg_ho.js`).request(u, e.request.pathValue("pid"), e.requestInfo().body || {}));
}, $apis.requireAuth("users"));
routerAdd("POST", "/api/gtg/handover/{pid}/paper", (e) => {
  const L = require(`${__hooks}/gtg_lib.js`); const u = L.me(e.auth);
  if (["superadmin", "admin", "manager"].indexOf(u.role) < 0) throw new ForbiddenError("Staff only");
  return e.json(200, require(`${__hooks}/gtg_ho.js`).paper(u, e.request.pathValue("pid"), e.requestInfo().body || {}));
}, $apis.requireAuth("users"));
routerAdd("POST", "/api/gtg/handover/{pid}/sign", (e) => {
  const L = require(`${__hooks}/gtg_lib.js`); const u = L.me(e.auth);
  let ip = ""; try { ip = e.realIP() } catch (_) { }
  return e.json(200, require(`${__hooks}/gtg_ho.js`).sign(u, e.request.pathValue("pid"), e.requestInfo().body || {}, ip));
}, $apis.requireAuth("users"));

// ----- Luminor bank feed through Enable Banking (open banking, account information only) -----
routerAdd("GET", "/api/gtg/ob", (e) => {
  if (["superadmin", "admin", "accountant"].indexOf(e.auth.getString("role")) < 0) throw new ForbiddenError("Admin or accountant only");
  return e.json(200, require(`${__hooks}/gtg_ob.js`).status());
}, $apis.requireAuth("users"));
routerAdd("POST", "/api/gtg/ob/config", (e) => {
  if (e.auth.getString("role") !== "superadmin") throw new ForbiddenError("Super admin only");
  const X = require(`${__hooks}/gtg_ob.js`); const b = e.requestInfo().body || {}; const cur = X.cfgGet(); const d = Object.assign({}, cur.data);
  if (b.clear) { X.cfgSave(cur, {}); return e.json(200, X.status()) }
  if (b.appId !== undefined) { const v = String(b.appId || "").trim(); if (v && !/^[A-Za-z0-9-]{8,64}$/.test(v)) throw new BadRequestError("The application ID looks wrong. Copy it from the Enable Banking control panel."); d.appId = v }
  if (b.key) {
    const k = String(b.key).trim();
    if (!/-----BEGIN (RSA )?PRIVATE KEY-----/.test(k)) throw new BadRequestError("Paste or upload the private key file (.pem) that Enable Banking gave you.");
    try { const key = X.parseKey(k); X.signRS256("test", key) } catch (x) { throw new BadRequestError("The private key can't be read: " + String(x && x.message || x)) }
    d.key = k;
  }
  ["aspsp", "country", "psu"].forEach(f => { if (b[f]) d[f] = String(b[f]).trim().slice(0, 60) });
  d.updated = new Date().toISOString(); d.updatedBy = e.auth.getString("name") || e.auth.getString("email");
  X.cfgSave(cur, d);
  return e.json(200, X.status());
}, $apis.requireAuth("users"));
routerAdd("POST", "/api/gtg/ob/connect", (e) => {
  if (["superadmin", "admin"].indexOf(e.auth.getString("role")) < 0) throw new ForbiddenError("Admin only");
  const host = String(e.request.host || ""); const local = /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host);
  const X = require(`${__hooks}/gtg_ob.js`);
  try { return e.json(200, X.start((local ? "http://" : "https://") + host + "/api/gtg/ob/callback")) }
  catch (x) { if (x instanceof BadRequestError || x instanceof ForbiddenError) throw x; throw new BadRequestError("Enable Banking: " + String(x && x.message || x)) }
}, $apis.requireAuth("users"));
routerAdd("GET", "/api/gtg/ob/callback", (e) => {
  const q = e.request.url.query(); const X = require(`${__hooks}/gtg_ob.js`);
  if (q.get("error")) return e.redirect(302, "/#bank?ob=no");
  try { const n = X.finish(String(q.get("code") || ""), String(q.get("state") || "")); return e.redirect(302, "/#bank?ob=ok&n=" + n) }
  catch (x) { console.log("ob callback", String(x && x.message || x)); return e.redirect(302, "/#bank?ob=err") }
});
routerAdd("POST", "/api/gtg/ob/sync", (e) => {
  if (["superadmin", "admin", "accountant"].indexOf(e.auth.getString("role")) < 0) throw new ForbiddenError("Admin or accountant only");
  const X = require(`${__hooks}/gtg_ob.js`); const b = e.requestInfo().body || {}; const c = X.cfgGet().data;
  const day = 86400000; const min = new Date(Date.now() - 89 * day).toISOString().slice(0, 10);
  let from = /^\d{4}-\d{2}-\d{2}$/.test(String(b.from || "")) ? String(b.from) : c.lastSync ? new Date(Date.parse(c.lastSync) - 5 * day).toISOString().slice(0, 10) : min;
  if (from < min) from = min;
  try { const r = X.fetchLines(from); return e.json(200, Object.assign({ from }, r)) }
  catch (x) { if (x instanceof BadRequestError) throw x; throw new BadRequestError(String(x && x.message || x)) }
}, $apis.requireAuth("users"));
routerAdd("POST", "/api/gtg/ob/disconnect", (e) => {
  if (e.auth.getString("role") !== "superadmin") throw new ForbiddenError("Super admin only");
  const X = require(`${__hooks}/gtg_ob.js`); const cur = X.cfgGet(); const d = Object.assign({}, cur.data);
  d.session = ""; d.validUntil = ""; d.accounts = []; X.cfgSave(cur, d);
  return e.json(200, X.status());
}, $apis.requireAuth("users"));

// ----- Bills to sort: supplier invoices read with the Claude API (the key stays on the server) -----
routerAdd("GET", "/api/gtg/ai", (e) => {
  const X = require(`${__hooks}/gtg_bills.js`);
  if (X.READERS.indexOf(e.auth.getString("role")) < 0) throw new ForbiddenError("Admin or accountant only");
  return e.json(200, X.status());
}, $apis.requireAuth("users"));
routerAdd("POST", "/api/gtg/ai/config", (e) => {
  if (e.auth.getString("role") !== "superadmin") throw new ForbiddenError("Super admin only");
  return e.json(200, require(`${__hooks}/gtg_bills.js`).config(e.auth, e.requestInfo().body || {}));
}, $apis.requireAuth("users"));
routerAdd("POST", "/api/gtg/bills/read", (e) => {
  const X = require(`${__hooks}/gtg_bills.js`);
  if (X.READERS.indexOf(e.auth.getString("role")) < 0) throw new ForbiddenError("Admin or accountant only");
  if (e.auth.getBool("disabled")) throw new UnauthorizedError("This login is switched off.");
  return e.json(200, X.read(e.auth, e.requestInfo().body || {}));
}, $apis.requireAuth("users"));
// A file being attached in a form (flight ticket, worker document, bill): the fields found on it, nothing stored.
routerAdd("POST", "/api/gtg/read", (e) => {
  const L = require(`${__hooks}/gtg_lib.js`); L.me(e.auth); // refuses a switched-off login
  return e.json(200, require(`${__hooks}/gtg_bills.js`).extract(e.auth, e.requestInfo().body || {}));
}, $apis.requireAuth("users"));
routerAdd("GET", "/api/gtg/read", (e) => {
  const L = require(`${__hooks}/gtg_lib.js`); if (L.STAFF.indexOf(e.auth.getString("role")) < 0) throw new ForbiddenError("Staff only");
  return e.json(200, { on: !!require(`${__hooks}/gtg_bills.js`).status().configured });
}, $apis.requireAuth("users"));

// ----- Buying flights (gtg_fly.js): who may do what is checked there -----
routerAdd("GET", "/api/gtg/fly", (e) => e.json(200, require(`${__hooks}/gtg_fly.js`).status(e.auth)), $apis.requireAuth("users"));
routerAdd("POST", "/api/gtg/fly/config", (e) => e.json(200, require(`${__hooks}/gtg_fly.js`).config(e.auth, e.requestInfo().body || {})), $apis.requireAuth("users"));
routerAdd("POST", "/api/gtg/fly/search", (e) => e.json(200, require(`${__hooks}/gtg_fly.js`).search(e.auth, e.requestInfo().body || {})), $apis.requireAuth("users"));
routerAdd("POST", "/api/gtg/fly/offer", (e) => e.json(200, require(`${__hooks}/gtg_fly.js`).offer(e.auth, (e.requestInfo().body || {}).id)), $apis.requireAuth("users"));
routerAdd("POST", "/api/gtg/fly/buy", (e) => e.json(200, require(`${__hooks}/gtg_fly.js`).buy(e.auth, e.requestInfo().body || {})), $apis.requireAuth("users"));

// The official exchange rate of a day, for invoices and bills in another currency (office only).
routerAdd("GET", "/api/gtg/fx", (e) => {
  const L = require(`${__hooks}/gtg_lib.js`), u = L.me(e.auth), q = e.request.url.query();
  if (!u || L.STAFF.indexOf(u.role) < 0) throw new ForbiddenError("Only the office can do that");
  return e.json(200, require(`${__hooks}/gtg_fx.js`).rate(q.get("cur"), q.get("date")));
}, $apis.requireAuth("users"));

// ---------- sign-in: stop password guessing without locking people out ----------
// The per-address limit is kept high so a whole crew can sign in from one site Wi-Fi.
// Guessing is stopped per account and address: 8 wrong passwords for one email from one address within 10 minutes
// lock that pair for 10 minutes. So somebody who only knows an email cannot keep its owner locked out.
// Guessing one email from many addresses is capped too: after 30 wrong passwords in 10 minutes the email is locked
// for every address that has not signed in to it before (kept in memory since the last restart).
onRecordAuthWithPasswordRequest((e) => {
  const id = String(e.identity || "").trim().toLowerCase().slice(0, 200);
  let ip = ""; try { ip = String(e.realIP() || "") } catch (_) { }
  const KEY = "gtg-signin-fails", now = Date.now(), WIN = 600000, MAX = 8, MAXALL = 30;
  const pk = "p|" + id + "|" + ip, ek = "e|" + id, gk = "g|" + id;
  const load = () => { try { return JSON.parse($app.store().get(KEY) || "{}") || {} } catch (_) { return {} } };
  const save = (m) => {
    Object.keys(m).forEach(k => { if (k[0] !== "g" && (m[k].until || 0) < now && now - (m[k].first || 0) > WIN) delete m[k] });
    if (Object.keys(m).length > 6000) m = {};
    $app.store().set(KEY, JSON.stringify(m));
  };
  const bump = (m, k, max) => { const st = m[k] && now - m[k].first <= WIN ? m[k] : { n: 0, first: now }; st.n++; if (st.n >= max) st.until = now + WIN; m[k] = st };
  let m = load();
  const known = !!ip && ((m[gk] || {}).ips || []).indexOf(ip) >= 0;
  if (id && ((m[pk] && m[pk].until > now) || (!known && m[ek] && m[ek].until > now))) throw new ApiError(429, "Too many wrong passwords. Try again in 10 minutes.", {});
  // Two-step sign-in (gtg_2fa.js): when the password is right and the login needs it, the authenticator code decides.
  // A missing code is not a wrong password, so it is not counted; wrong codes have their own counter per login.
  const rec = e.record;
  if (id && rec && !rec.getBool("disabled") && rec.validatePassword(String(e.password || ""))) {
    const T = require(`${__hooks}/gtg_2fa.js`);
    if (T.needs(rec)) {
      const g = T.gate(rec, String((e.requestInfo().body || {}).otp || "").trim().slice(0, 40));
      if (g && g.status) return e.json(g.status, g.body);
      m = load(); delete m[pk];
      if (ip) { const gg = m[gk] || { ips: [] }; gg.ips = [ip].concat(gg.ips.filter(x => x !== ip)).slice(0, 8); m[gk] = gg }
      save(m);
      // Set-up finished, or a backup code was used: the answer carries what the page must show once.
      if (g && (g.done || g.backupUsed)) return e.json(200, { token: rec.newAuthToken(), record: { id: rec.id, email: rec.email() }, backup: g.backup || null, backupUsed: !!g.backupUsed, backupLeft: g.backupLeft === undefined ? null : g.backupLeft });
    }
  }
  try { e.next() } catch (err) {
    if (id) { m = load(); bump(m, pk, MAX); bump(m, ek, MAXALL); save(m) }
    throw err;
  }
  if (id) {
    m = load(); delete m[pk];
    if (ip) { const g = m[gk] || { ips: [] }; g.ips = [ip].concat(g.ips.filter(x => x !== ip)).slice(0, 8); m[gk] = g }
    save(m);
  }
}, "users");
