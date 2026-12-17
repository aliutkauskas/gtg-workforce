// GTG Workforce: two-step sign-in with an authenticator app (Microsoft Authenticator, Google Authenticator, Apple
// Passwords, 1Password ...). Standard TOTP (RFC 6238): SHA-1, 6 digits, 30 seconds, so every app reads the same QR code.
//
// Who must use it: every office login (super admin, admin, HR manager, accountant). Clients and workers may turn it on
// for themselves. The secret and the backup codes are hidden fields on the login: no API ever returns them.
//
// How a sign-in goes (see the auth hook in main.pb.js):
//  1. email + password are right, the login needs two-step, no code sent  -> 401 {mfa: "code"} or {mfa: "setup", ...}
//  2. the same request again with "otp": a 6-digit app code or a backup code -> the normal sign-in answer
//  On the first set-up the answer also carries ten backup codes, shown once.
// Nothing is signed in until both steps pass, so there is never a half-signed-in token.

const REQUIRED = ["superadmin", "admin", "manager", "accountant"];
const STEP = 30, DIGITS = 6, WINDOW = 1; // accept the code before and after the current one (clock drift on phones)
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const ISSUER = "GTG Workforce";
const CODE_FAILS = 5, CODE_LOCK = 600000; // 5 wrong codes for one login within 10 minutes lock code entry for 10 minutes

function required(rec) { return REQUIRED.indexOf(rec.getString("role")) >= 0 }
function needs(rec) { return required(rec) || rec.getBool("mfaWant") || rec.getBool("mfaOn") }

// ---------- SHA-1 and HMAC-SHA-1 on byte arrays (the JS runtime has no SHA-1) ----------
function sha1(bytes) {
  const ml = bytes.length, words = [];
  const total = (((ml + 8) >> 6) + 1) * 16;
  for (let i = 0; i < total; i++) words[i] = 0;
  for (let i = 0; i < ml; i++) words[i >> 2] |= (bytes[i] & 0xff) << (24 - (i % 4) * 8);
  words[ml >> 2] |= 0x80 << (24 - (ml % 4) * 8);
  words[total - 1] = ml * 8;
  let h0 = 0x67452301, h1 = 0xefcdab89, h2 = 0x98badcfe, h3 = 0x10325476, h4 = 0xc3d2e1f0;
  const w = new Array(80);
  const rol = (x, n) => (x << n) | (x >>> (32 - n));
  for (let blk = 0; blk < total; blk += 16) {
    for (let t = 0; t < 16; t++) w[t] = words[blk + t] | 0;
    for (let t = 16; t < 80; t++) w[t] = rol(w[t - 3] ^ w[t - 8] ^ w[t - 14] ^ w[t - 16], 1);
    let a = h0, b = h1, c = h2, d = h3, e = h4;
    for (let t = 0; t < 80; t++) {
      let f, k;
      if (t < 20) { f = (b & c) | (~b & d); k = 0x5a827999 }
      else if (t < 40) { f = b ^ c ^ d; k = 0x6ed9eba1 }
      else if (t < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8f1bbcdc }
      else { f = b ^ c ^ d; k = 0xca62c1d6 }
      const tmp = (rol(a, 5) + f + e + k + w[t]) | 0;
      e = d; d = c; c = rol(b, 30); b = a; a = tmp;
    }
    h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0; h4 = (h4 + e) | 0;
  }
  const out = [];
  [h0, h1, h2, h3, h4].forEach(h => { out.push((h >>> 24) & 0xff, (h >>> 16) & 0xff, (h >>> 8) & 0xff, h & 0xff) });
  return out;
}
function hmacSha1(key, msg) {
  if (key.length > 64) key = sha1(key);
  const k = key.slice(); while (k.length < 64) k.push(0);
  const ipad = k.map(b => b ^ 0x36), opad = k.map(b => b ^ 0x5c);
  return sha1(opad.concat(sha1(ipad.concat(msg))));
}

function b32decode(s) {
  s = String(s || "").toUpperCase().replace(/[^A-Z2-7]/g, "");
  const out = []; let bits = 0, val = 0;
  for (let i = 0; i < s.length; i++) {
    val = (val << 5) | B32.indexOf(s[i]); bits += 5;
    if (bits >= 8) { out.push((val >>> (bits - 8)) & 0xff); bits -= 8 }
  }
  return out;
}

// The code an app shows for time step n.
function codeAt(secret, n) {
  const msg = [0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 7; i >= 0 && n > 0; i--) { msg[i] = n % 256; n = Math.floor(n / 256) }
  const h = hmacSha1(b32decode(secret), msg), o = h[19] & 0x0f;
  const bin = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(bin % Math.pow(10, DIGITS)).padStart(DIGITS, "0");
}
const nowStep = () => Math.floor(Date.now() / 1000 / STEP);

// Returns the time step the code belongs to, or -1. A step at or before `last` is refused, so a code that was already
// used (or seen over someone's shoulder) does not work twice.
function checkCode(secret, code, last) {
  code = String(code || "").replace(/\s+/g, "");
  if (!secret || !/^\d{6}$/.test(code)) return -1;
  const n = nowStep();
  for (let d = -WINDOW; d <= WINDOW; d++) {
    const s = n + d;
    if (s > (last || 0) && $security.equal(codeAt(secret, s), code)) return s;
  }
  return -1;
}

// Backup codes: ten of them, xxxx-xxxx, each works once. Only their SHA-256 is stored.
const normBackup = c => String(c || "").toLowerCase().replace(/[^a-z0-9]/g, "");
const hashBackup = c => $security.sha256("gtg-2fa|" + normBackup(c));
function newBackupCodes() {
  const out = [];
  for (let i = 0; i < 10; i++) { const s = $security.randomStringWithAlphabet(8, "abcdefghjkmnpqrstuvwxyz23456789"); out.push(s.slice(0, 4) + "-" + s.slice(4)) }
  return out;
}
function backupList(rec) { try { const v = JSON.parse(rec.getString("mfaCodes") || "[]"); return Array.isArray(v) ? v : [] } catch (_) { return [] } }
function setBackups(rec, codes) { rec.set("mfaCodes", JSON.stringify(codes.map(hashBackup))) }
// Uses up a backup code; true when it was one of theirs.
function useBackup(rec, code) {
  const c = normBackup(code); if (c.length !== 8) return false;
  const h = hashBackup(c), L = backupList(rec), i = L.indexOf(h);
  if (i < 0) return false;
  L.splice(i, 1); rec.set("mfaCodes", JSON.stringify(L)); return true;
}

function newSecret() { return $security.randomStringWithAlphabet(32, B32) } // 160 bits, as RFC 4226 recommends
function otpUri(rec, secret) {
  const label = encodeURIComponent(ISSUER) + ":" + encodeURIComponent(rec.email());
  return "otpauth://totp/" + label + "?secret=" + secret + "&issuer=" + encodeURIComponent(ISSUER) + "&algorithm=SHA1&digits=6&period=30";
}
// The QR code as rows of 0/1 for the page to draw (the page has no QR script of its own).
function qrRows(text) {
  const qrcode = require(`${__hooks}/vendor_qrcode.js`);
  const q = qrcode(0, "M"); q.addData(text); q.make();
  const n = q.getModuleCount(), rows = [];
  for (let r = 0; r < n; r++) { let s = ""; for (let c = 0; c < n; c++) s += q.isDark(r, c) ? "1" : "0"; rows.push(s) }
  return rows;
}
const fmtSecret = s => s.replace(/(.{4})/g, "$1 ").trim();

// Wrong codes per login (kept in memory since the last restart, like the wrong-password counter).
const KEY = "gtg-2fa-fails";
function fails() { try { return JSON.parse($app.store().get(KEY) || "{}") || {} } catch (_) { return {} } }
function locked(id) { const f = fails()[id]; return !!f && (f.until || 0) > Date.now() }
function bumpFail(id) {
  const m = fails(), now = Date.now();
  Object.keys(m).forEach(k => { if ((m[k].until || 0) < now && now - (m[k].first || 0) > CODE_LOCK) delete m[k] });
  const st = m[id] && now - m[id].first <= CODE_LOCK ? m[id] : { n: 0, first: now };
  st.n++; if (st.n >= CODE_FAILS) st.until = now + CODE_LOCK; m[id] = st;
  $app.store().set(KEY, JSON.stringify(m));
}
function clearFail(id) { const m = fails(); if (m[id]) { delete m[id]; $app.store().set(KEY, JSON.stringify(m)) } }

// Turns two-step off for a login so it is set up again at the next sign-in, and signs it out everywhere.
function reset(rec) {
  rec.set("mfaOn", false); rec.set("mfaSecret", ""); rec.set("mfaPending", ""); rec.set("mfaCodes", "[]"); rec.set("mfaLast", 0);
  rec.refreshTokenKey();
}

function status(rec) {
  return { on: rec.getBool("mfaOn"), required: required(rec), wanted: rec.getBool("mfaWant"), backupLeft: rec.getBool("mfaOn") ? backupList(rec).length : 0 };
}

// The second step of a sign-in. Called with the login whose password was already checked. Returns null when the
// normal sign-in answer may go out, or {status, body} to answer instead.
function gate(rec, otp) {
  const id = rec.id;
  if (!rec.getBool("mfaOn")) {
    // First sign-in since two-step became needed: set it up now. The secret waits on the login until a code proves the
    // app has it. A new secret is made only when there is none waiting, so a second press shows the same QR code.
    let sec = rec.getString("mfaPending");
    if (!otp) {
      if (!sec) { sec = newSecret(); rec.set("mfaPending", sec); $app.save(rec) }
      const uri = otpUri(rec, sec);
      return { status: 401, body: { status: 401, message: "Set up two-step sign-in.", mfa: "setup", secret: fmtSecret(sec), uri: uri, qr: qrRows(uri), account: rec.email(), issuer: ISSUER } };
    }
    if (locked(id)) return { status: 429, body: { status: 429, message: "Too many wrong codes. Wait 10 minutes and try again.", mfa: "setup" } };
    const s = checkCode(sec, otp, 0);
    if (s < 0) { bumpFail(id); return { status: 401, body: { status: 401, message: "That code is not right. Check the 6 digits in the app and try again.", mfa: "setup", bad: true } } }
    clearFail(id);
    const codes = newBackupCodes();
    rec.set("mfaSecret", sec); rec.set("mfaPending", ""); rec.set("mfaOn", true); rec.set("mfaLast", s); setBackups(rec, codes);
    $app.save(rec);
    return { done: true, backup: codes };
  }
  if (!otp) return { status: 401, body: { status: 401, message: "Enter the code from your authenticator app.", mfa: "code" } };
  if (locked(id)) return { status: 429, body: { status: 429, message: "Too many wrong codes. Wait 10 minutes and try again, or ask the super admin.", mfa: "code" } };
  const s = checkCode(rec.getString("mfaSecret"), otp, rec.getInt("mfaLast"));
  if (s >= 0) { rec.set("mfaLast", s); $app.save(rec); clearFail(id); return null }
  if (useBackup(rec, otp)) { $app.save(rec); clearFail(id); return { backupUsed: true, backupLeft: backupList(rec).length } }
  bumpFail(id);
  return { status: 401, body: { status: 401, message: "That code is not right. Codes change every 30 seconds: use the newest one.", mfa: "code", bad: true } };
}

module.exports = { REQUIRED, required, needs, gate, reset, status, checkCode, codeAt, newBackupCodes, setBackups, backupList, sha1, hmacSha1, b32decode, newSecret };
