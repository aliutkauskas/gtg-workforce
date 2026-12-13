// GTG Workforce: qualified e-signatures through Dokobit (Smart-ID, Mobile-ID, ID card).
// The access token stays on the server (docs _sys/esign) and is never sent to the browser.
const L = require(`${__hooks}/gtg_lib.js`);

const SANDBOX = "https://beta.dokobit.com";
function isTest() { return String($os.getenv("GTG_ENV") || "").toLowerCase() === "test" }
function cfgGet() { const d = L.getDoc("_sys", "esign"); return d ? d : { rec: null, data: {} } }
function cfgSave(cur, data) { const r = cur.rec || new Record($app.findCollectionByNameOrId("docs")); r.set("col", "_sys"); r.set("key", "esign"); r.set("data", data); $app.save(r); return data }
function putDoc(col, key, data) {
  const ex = L.getDoc(col, key); const r = ex ? ex.rec : new Record($app.findCollectionByNameOrId("docs"));
  r.set("col", col); r.set("key", key); r.set("data", L.omit(data, ["id"])); $app.save(r); L.broadcast(col, key, false);
}
function uid(p) { return p + Date.now().toString(36) + $security.randomString(4).toLowerCase() }
function today() { return new Date().toISOString().slice(0, 10) }

// ---- bytes helpers (goja has no btoa / binary sha256) ----
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function b64(b) {
  const n = b.length; const out = [];
  for (let i = 0; i < n; i += 3) {
    const a = b[i] & 255, c = i + 1 < n ? b[i + 1] & 255 : 0, d = i + 2 < n ? b[i + 2] & 255 : 0;
    const t = (a << 16) | (c << 8) | d;
    out.push(B64[(t >> 18) & 63] + B64[(t >> 12) & 63] + (i + 1 < n ? B64[(t >> 6) & 63] : "=") + (i + 2 < n ? B64[t & 63] : "="));
  }
  return out.join("");
}
const K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
function sha256hex(b) {
  const n = b.length, bl = ((n + 9 + 63) >> 6) << 6; const m = new Uint8Array(bl);
  for (let i = 0; i < n; i++) m[i] = b[i] & 255;
  m[n] = 0x80; const bits = n * 8; for (let i = 0; i < 8; i++) m[bl - 1 - i] = Math.floor(bits / Math.pow(2, 8 * i)) & 255;
  const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]; const W = new Array(64);
  const r = (x, k) => (x >>> k) | (x << (32 - k));
  for (let o = 0; o < bl; o += 64) {
    for (let t = 0; t < 16; t++) W[t] = (m[o + 4 * t] << 24) | (m[o + 4 * t + 1] << 16) | (m[o + 4 * t + 2] << 8) | m[o + 4 * t + 3];
    for (let t = 16; t < 64; t++) { const s0 = r(W[t - 15], 7) ^ r(W[t - 15], 18) ^ (W[t - 15] >>> 3), s1 = r(W[t - 2], 17) ^ r(W[t - 2], 19) ^ (W[t - 2] >>> 10); W[t] = (W[t - 16] + s0 + W[t - 7] + s1) | 0 }
    let [a, bb, c, d, e, f, g, h] = H;
    for (let t = 0; t < 64; t++) {
      const S1 = r(e, 6) ^ r(e, 11) ^ r(e, 25), ch = (e & f) ^ (~e & g), t1 = (h + S1 + ch + K[t] + W[t]) | 0;
      const S0 = r(a, 2) ^ r(a, 13) ^ r(a, 22), mj = (a & bb) ^ (a & c) ^ (bb & c), t2 = (S0 + mj) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = bb; bb = a; a = (t1 + t2) | 0;
    }
    H[0] = (H[0] + a) | 0; H[1] = (H[1] + bb) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0; H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
  }
  return H.map(x => ("00000000" + (x >>> 0).toString(16)).slice(-8)).join("");
}
function form(obj, pre, out) {
  out = out || [];
  Object.keys(obj).forEach(k => {
    const v = obj[k], key = pre ? pre + "[" + k + "]" : k;
    if (v === undefined || v === null || v === "") return;
    if (typeof v === "object") form(v, key, out); else out.push(encodeURIComponent(key) + "=" + encodeURIComponent(String(v)));
  });
  return out.join("&");
}

function fileBytes(url) {
  const m = String(url || "").match(/^\/_blob\/([A-Za-z0-9]+)/); if (!m) return null;
  const rec = $app.findRecordById("files", m[1]); const fs = $app.newFilesystem();
  try { const rd = fs.getReader(rec.baseFilesPath() + "/" + rec.getString("file")); try { return toBytes(rd, 20 * 1024 * 1024) } finally { rd.close() } } finally { fs.close() }
}
function saveFile(bytes, name, owner) {
  const rec = new Record($app.findCollectionByNameOrId("files"));
  rec.set("file", $filesystem.fileFromBytes(bytes, name)); rec.set("owner", owner || ""); $app.save(rec);
  return "/_blob/" + rec.id;
}

function base(cfg) { return String(cfg.base || SANDBOX).trim().replace(/\/+$/, "") }
function call(cfg, method, path, body) {
  if (!cfg.token) throw new BadRequestError("Add the Dokobit access token first (Contracts & Sodra, E-signature).");
  let res; try { res = $http.send({ url: base(cfg) + path, method: method, body: body ? form(body) : "", headers: { "Content-Type": "application/x-www-form-urlencoded", "X-Access-Token": cfg.token, "Accept": "application/json" }, timeout: 90 }) }
  catch (x) { console.log("dokobit", path, String(x && x.message || x)); throw new BadRequestError("Could not reach Dokobit. Try again in a few minutes.") }
  if (res.statusCode >= 300) {
    const j = res.json || {}; const msg = j.message || j.error || (j.errors && JSON.stringify(j.errors)) || ("HTTP " + res.statusCode);
    throw new BadRequestError("Dokobit: " + String(msg).slice(0, 200));
  }
  return res;
}
function guard(cfg) { if (isTest() && base(cfg).indexOf("beta.") < 0) throw new BadRequestError("The test copy can only use the Dokobit sandbox (" + SANDBOX + ").") }

// Send one signing request (a work contract PDF) to the worker, and to the company signer if set.
function send(u, reqId) {
  const cfg = cfgGet().data; guard(cfg);
  const q = L.getDoc("requests", reqId); if (!q) throw new NotFoundError("Request not found");
  const d = q.data; if (d.kind !== "sign") throw new BadRequestError("Only documents to sign can go to Smart-ID signing.");
  if (["signed", "approved", "cancelled"].indexOf(d.status) >= 0) throw new BadRequestError("This document is already closed.");
  if (d.esign && d.esign.token && d.esign.status !== "failed") throw new BadRequestError("Already sent for e-signing.");
  const isPdf = /pdf/i.test(d.fileType || "") || /\.pdf$/i.test(d.fileName || "");
  if (!isPdf || !d.fileUrl) throw new BadRequestError("Attach the contract as a PDF. Smart-ID signing works on PDF files only.");
  const w = L.getDoc("workers", d.workerId); if (!w) throw new BadRequestError("Worker not found");
  const em = String(w.data.email || "").trim(); if (!/@/.test(em)) throw new BadRequestError("Add the worker's email first: Dokobit sends the signing link by email.");
  const bytes = fileBytes(d.fileUrl); if (!bytes || !bytes.length) throw new BadRequestError("The contract file could not be read.");
  const lt = /lithuan|lietuv/i.test(String(w.data.nat || "")) || !!w.data.personalCode && /^[3-6]\d{10}$/.test(String(w.data.personalCode));
  const signers = [{ external_id: "w-" + d.workerId, email: em, role: "signer", notifications_language: lt ? "lt" : "en" }];
  if (lt && /^[3-6]\d{10}$/.test(String(w.data.personalCode || ""))) { signers[0].code = String(w.data.personalCode); signers[0].country_code = "lt" }
  if (cfg.signerEmail) signers.push({ external_id: "company", email: cfg.signerEmail, role: "signer", notifications_language: "lt" });
  const app = String($app.settings().meta.appURL || "").replace(/\/+$/, "");
  const name = String(d.name || "Contract") + " - " + [w.data.first, w.data.last].filter(Boolean).join(" ");
  const body = { type: "pdf", name: name.slice(0, 120), comment: String(d.note || "").slice(0, 400), files: [{ name: (d.fileName || "contract.pdf").replace(/[^\w.\- ]+/g, "_"), content: b64(bytes), digest: sha256hex(bytes) }], signers: signers };
  if (app && /^https:/.test(app)) body.postback_url = app + "/api/gtg/esign/postback?k=" + encodeURIComponent(cfg.secret || "");
  const res = call(cfg, "POST", "/api/signing-external/create.json", body); const j = res.json || {};
  if (!j.token) throw new BadRequestError("Dokobit did not return a document token.");
  const es = { provider: "dokobit", token: j.token, status: "sent", sentAt: new Date().toISOString(), sandbox: base(cfg).indexOf("beta.") >= 0,
    signers: signers.map(s => ({ id: s.external_id, email: s.email, status: "pending" })) };
  putDoc("requests", reqId, Object.assign({}, d, { esign: es }));
  return es;
}

// Ask Dokobit for the status; when everyone has signed, store the signed PDF and close the request.
function check(reqId) {
  const cfg = cfgGet().data; const q = L.getDoc("requests", reqId); if (!q) throw new NotFoundError("Request not found");
  const d = q.data, es = d.esign; if (!es || !es.token) throw new BadRequestError("Not sent for e-signing.");
  if (es.status === "signed") return es;
  const j = call(cfg, "GET", "/api/signing-external/" + encodeURIComponent(es.token) + "/status.json").json || {};
  const st = (j.signers || []).map(s => ({ id: s.external_id || "", status: String(s.status || "pending"), name: [s.name, s.surname].filter(Boolean).join(" ") || [s.first_name, s.last_name].filter(Boolean).join(" "), at: s.signing_time || s.signed_at || "" }));
  const signers = (es.signers || []).map(s => { const m = st.filter(x => x.id === s.id)[0]; return m ? Object.assign({}, s, { status: m.status, name: m.name || s.name || "", at: m.at || s.at || "" }) : s });
  const done = String(j.status || "").toLowerCase() === "completed" || (signers.length && signers.every(s => s.status === "signed"));
  const nes = Object.assign({}, es, { signers: signers, checkedAt: new Date().toISOString(), remote: String(j.status || "") });
  if (/declin|reject|expired|deleted/i.test(String(j.status || ""))) nes.status = "failed";
  if (!done) { putDoc("requests", reqId, Object.assign({}, d, { esign: nes })); return nes }
  const pdf = call(cfg, "GET", "/api/signing-external/" + encodeURIComponent(es.token) + "/download").body;
  const fname = (d.fileName || "contract.pdf").replace(/\.pdf$/i, "") + "_signed.pdf";
  const url = saveFile(pdf, fname, d.workerId);
  const ws = signers.filter(s => s.id === "w-" + d.workerId)[0] || {};
  nes.status = "signed"; nes.signedFileUrl = url; nes.signedAt = new Date().toISOString();
  const day = String(ws.at || "").slice(0, 10) || today();
  putDoc("requests", reqId, Object.assign({}, d, { esign: nes, status: "signed", signedName: ws.name || "", signedAt: day, signedVia: "Dokobit (qualified e-signature)", signedFileUrl: url }));
  putDoc("docs", uid("d"), { workerId: d.workerId, title: d.name, type: "Signed agreement", expires: "", status: "approved", uploaded: today(), requestId: reqId, fileUrl: url, fileName: fname, fileType: "application/pdf" });
  return nes;
}

function pending() { return L.listCol("requests").filter(q => q.esign && q.esign.token && ["sent", "partly"].indexOf(q.esign.status) >= 0) }
function postback(k, token) {
  const cfg = cfgGet().data; if (!cfg.secret || k !== cfg.secret) throw new ForbiddenError("Bad key");
  const q = pending().filter(x => x.esign.token === token)[0]; if (q) check(q.id);
  return !!q;
}

module.exports = { SANDBOX, isTest, cfgGet, cfgSave, send, check, pending, postback, b64, sha256hex, form };
