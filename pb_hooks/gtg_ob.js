// GTG Workforce: automatic Luminor bank feed through Enable Banking (PSD2 account information).
// Alan registers an application at enablebanking.com and pastes its ID and private key (PEM) into the Bank page.
// The key stays on the server (docs _sys/openbank) and is never sent to the browser.
// The server signs a short JWT (RS256) for each call, links the account once with Smart-ID / Mobile-ID,
// then fetches booked transactions and balances. The app imports them like a statement (same matching and duplicate check).
const L = require(`${__hooks}/gtg_lib.js`);

const API = "https://api.enablebanking.com";
function cfgGet() { const d = L.getDoc("_sys", "openbank"); return d ? d : { rec: null, data: {} } }
function cfgSave(cur, data) { let r = cur.rec; if (!r) { try { r = $app.findFirstRecordByFilter("docs", "col = '_sys' && key = 'openbank'") } catch (_) { r = new Record($app.findCollectionByNameOrId("docs")) } } r.set("col", "_sys"); r.set("key", "openbank"); r.set("data", data); $app.save(r); return data }
function api() { return String($os.getenv("GTG_OB_API") || API).replace(/\/+$/, "") }

// ---- bytes, base64, DER ----
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function b64dec(s) {
  s = String(s).replace(/[^A-Za-z0-9+/]/g, ""); const out = []; let buf = 0, bits = 0;
  for (let i = 0; i < s.length; i++) { buf = (buf << 6) | B64.indexOf(s[i]); bits += 6; if (bits >= 8) { bits -= 8; out.push((buf >> bits) & 255) } }
  return out;
}
function b64url(bytes) {
  let out = "", i = 0;
  for (; i + 2 < bytes.length; i += 3) { const t = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2]; out += B64[(t >> 18) & 63] + B64[(t >> 12) & 63] + B64[(t >> 6) & 63] + B64[t & 63] }
  const r = bytes.length - i;
  if (r === 1) { const t = bytes[i] << 16; out += B64[(t >> 18) & 63] + B64[(t >> 12) & 63] }
  else if (r === 2) { const t = (bytes[i] << 16) | (bytes[i + 1] << 8); out += B64[(t >> 18) & 63] + B64[(t >> 12) & 63] + B64[(t >> 6) & 63] }
  return out.replace(/\+/g, "-").replace(/\//g, "_");
}
const strBytes = s => { const u = unescape(encodeURIComponent(s)); const b = []; for (let i = 0; i < u.length; i++) b.push(u.charCodeAt(i)); return b };
const hexBytes = h => { const b = []; for (let i = 0; i < h.length; i += 2) b.push(parseInt(h.substr(i, 2), 16)); return b };
const toHex = b => b.map(x => (x < 16 ? "0" : "") + x.toString(16)).join("");
function der(b, i) { // returns {tag, start, end, next}
  const tag = b[i]; let len = b[i + 1], p = i + 2;
  if (len & 0x80) { const n = len & 0x7f; len = 0; for (let k = 0; k < n; k++) len = len * 256 + b[p + k]; p += n }
  return { tag, start: p, end: p + len, next: p + len };
}
function seqItems(b, node) { const out = []; let i = node.start; while (i < node.end) { const n = der(b, i); out.push(n); i = n.next } return out }
const bigOf = (b, n) => BigInt("0x" + (toHex(b.slice(n.start, n.end)) || "0"));
function parseKey(pem) {
  const isP1 = /BEGIN RSA PRIVATE KEY/.test(pem);
  let b = b64dec(String(pem).replace(/-----[^-]+-----/g, ""));
  let top = der(b, 0);
  if (!isP1) { // PKCS#8: SEQ { INT, SEQ{OID,NULL}, OCTET STRING { RSAPrivateKey } }
    const it = seqItems(b, top); const oct = it[2]; if (!oct || oct.tag !== 0x04) throw new Error("This is not an RSA private key (PKCS#8).");
    b = b.slice(oct.start, oct.end); top = der(b, 0);
  }
  const f = seqItems(b, top); if (f.length < 9) throw new Error("The private key is incomplete.");
  const [n, e, d, p, q, dp, dq, qi] = f.slice(1, 9).map(x => bigOf(b, x));
  return { n, e, d, p, q, dp, dq, qi, k: Math.ceil(n.toString(16).length / 2) };
}
function modpow(base, exp, m) { let r = 1n; base %= m; while (exp > 0n) { if (exp & 1n) r = r * base % m; base = base * base % m; exp >>= 1n } return r }
const DI = "3031300d060960864801650304020105000420"; // DigestInfo prefix for SHA-256
function signRS256(input, key) {
  const h = $security.sha256(input); // hex of the UTF-8 input (JWT signing input is ASCII)
  const t = DI + h; const ps = "ff".repeat(key.k - 3 - t.length / 2);
  const m = BigInt("0x0001" + ps + "00" + t);
  const m1 = modpow(m, key.dp, key.p), m2 = modpow(m, key.dq, key.q);
  let hh = (key.qi * ((m1 - m2) % key.p + key.p)) % key.p; const s = m2 + hh * key.q;
  let hex = s.toString(16); while (hex.length < key.k * 2) hex = "0" + hex;
  return b64url(hexBytes(hex));
}
function jwt(appId, pem) {
  const key = parseKey(pem); const now = Math.floor(Date.now() / 1000);
  const head = b64url(strBytes(JSON.stringify({ typ: "JWT", alg: "RS256", kid: appId })));
  const body = b64url(strBytes(JSON.stringify({ iss: "enablebanking.com", aud: "api.enablebanking.com", iat: now, exp: now + 3600 })));
  return head + "." + body + "." + signRS256(head + "." + body, key);
}

// ---- calls ----
function call(c, method, path, body) {
  const res = $http.send({ url: api() + path, method, timeout: 40, headers: { "Content-Type": "application/json", "Authorization": "Bearer " + jwt(c.appId, c.key) }, body: body ? JSON.stringify(body) : "" });
  let j = null; try { j = res.json } catch (_) { j = null }
  if (res.statusCode >= 300) {
    const msg = (j && (j.message || j.detail || j.error)) || ("Bank service answered " + res.statusCode);
    const err = new Error(String(typeof msg === "string" ? msg : JSON.stringify(msg)).slice(0, 300)); err.status = res.statusCode; throw err;
  }
  return j || {};
}
function status() {
  const c = cfgGet().data; const now = new Date().toISOString();
  return { configured: !!(c.appId && c.key), appId: c.appId || "", bank: c.aspsp || "Luminor", connected: !!(c.session && c.validUntil && c.validUntil > now), validUntil: c.validUntil || "", accounts: (c.accounts || []).map(a => ({ iban: a.iban, name: a.name || "", currency: a.currency || "EUR" })), lastSync: c.lastSync || "", lastError: c.lastError || "", api: api() !== API ? api() : "" };
}
function start(redirect) {
  const cur = cfgGet(); const c = Object.assign({}, cur.data);
  if (!c.appId || !c.key) throw new BadRequestError("Add the Enable Banking application ID and private key first.");
  let maxS = 180 * 86400;
  try { const a = call(c, "GET", "/aspsps?country=" + encodeURIComponent(c.country || "LT")); const hit = (a.aspsps || []).find(x => String(x.name).toLowerCase() === String(c.aspsp || "Luminor").toLowerCase()); if (hit && hit.maximum_consent_validity) maxS = Math.min(maxS, +hit.maximum_consent_validity) } catch (x) { if (x.status === 401 || x.status === 403) throw new BadRequestError("Enable Banking refused the key: " + x.message) }
  const until = new Date(Date.now() + (maxS - 3600) * 1000).toISOString();
  c.state = $security.randomString(24); c.stateAt = Date.now(); c.pendingUntil = until;
  const r = call(c, "POST", "/auth", { access: { valid_until: until }, aspsp: { name: c.aspsp || "Luminor", country: c.country || "LT" }, state: c.state, redirect_url: redirect, psu_type: c.psu || "business" });
  cfgSave(cur, c);
  return { url: r.url };
}
function finish(code, state) {
  const cur = cfgGet(); const c = Object.assign({}, cur.data);
  if (!c.state || state !== c.state || Date.now() - (+c.stateAt || 0) > 30 * 60 * 1000) throw new ForbiddenError("This link has expired. Start the connection again from the Bank page.");
  const s = call(c, "POST", "/sessions", { code });
  c.session = s.session_id; c.accounts = (s.accounts || []).map(a => ({ uid: a.uid, iban: (a.account_id && a.account_id.iban) || "", name: a.name || a.product || "", currency: a.currency || "EUR" }));
  c.validUntil = (s.access && s.access.valid_until) || c.pendingUntil; c.state = ""; c.lastError = ""; c.connectedAt = new Date().toISOString();
  cfgSave(cur, c);
  return c.accounts.length;
}
// Booked transactions since `from` (YYYY-MM-DD), mapped to the same shape as a camt.053 statement line.
function fetchLines(from) {
  const cur = cfgGet(); const c = Object.assign({}, cur.data);
  if (!c.session || !(c.accounts || []).length) throw new BadRequestError("The bank is not connected yet.");
  if (c.validUntil && c.validUntil < new Date().toISOString()) throw new BadRequestError("The bank connection has expired. Connect again with Smart-ID.");
  const lines = [], bal = [];
  try {
    (c.accounts || []).forEach(a => {
      let ck = "", pages = 0;
      do {
        const r = call(c, "GET", "/accounts/" + encodeURIComponent(a.uid) + "/transactions?date_from=" + from + (ck ? "&continuation_key=" + encodeURIComponent(ck) : ""));
        (r.transactions || []).forEach(t => {
          if (t.status && t.status !== "BOOK") return;
          const cr = t.credit_debit_indicator === "CRDT"; const amt = Math.round((+(t.transaction_amount && t.transaction_amount.amount) || 0) * 100) / 100;
          const P = cr ? t.debtor : t.creditor, PA = cr ? t.debtor_account : t.creditor_account;
          lines.push({ acct: a.iban, date: t.booking_date || t.value_date || t.transaction_date || "", amount: cr ? amt : -amt, ccy: (t.transaction_amount && t.transaction_amount.currency) || "EUR", name: (P && P.name) || "", iban: (PA && PA.iban) || "", text: (t.remittance_information || []).join(" ") || t.note || "", sref: t.reference_number || "", ref: t.entry_reference || t.transaction_id || "", e2e: "" });
        });
        ck = r.continuation_key || ""; pages++;
      } while (ck && pages < 25);
      try {
        const b = call(c, "GET", "/accounts/" + encodeURIComponent(a.uid) + "/balances");
        const pick = (b.balances || []).find(x => x.balance_type === "CLBD") || (b.balances || []).find(x => x.balance_type === "ITAV" || x.balance_type === "CLAV" || x.balance_type === "XPCD") || (b.balances || [])[0];
        if (pick) bal.push({ acct: a.iban, type: pick.balance_type === "CLBD" ? "CLBD" : "CLAV", amount: +(pick.balance_amount && pick.balance_amount.amount) || 0, date: String(pick.reference_date || pick.last_change_date_time || "").slice(0, 10) || new Date().toISOString().slice(0, 10) });
      } catch (_) { }
    });
  } catch (x) {
    c.lastError = String(x.message || x).slice(0, 300); c.lastErrorAt = new Date().toISOString();
    if (x.status === 401 || x.status === 403 || /expired|revoked|invalid session/i.test(c.lastError)) { c.session = ""; c.validUntil = "" }
    cfgSave(cur, c); throw new BadRequestError("The bank feed failed: " + c.lastError);
  }
  c.lastSync = new Date().toISOString(); c.lastError = ""; cfgSave(cur, c);
  return { lines, bal };
}
module.exports = { API, cfgGet, cfgSave, status, start, finish, fetchLines, parseKey, jwt, signRS256 };
