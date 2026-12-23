// GTG Workforce server adapter: gives the app the same db / assets / downloads API it has as an artifact,
// backed by this server's PocketBase API, and real sign-in.
(function () {
  const TK = 'gtg_token';
  const tok = () => localStorage.getItem(TK) || '';
  // The file cookie is set by the server (HttpOnly). Page scripts never write the token into a cookie.
  const cookie = t => { document.cookie = 'gtg_t=;path=/;max-age=0'; return fetch('/api/gtg/session', { method: t ? 'POST' : 'DELETE', headers: t ? { Authorization: t } : {} }).catch(() => {}) };
  async function api(path, opt) {
    opt = opt || {}; const h = Object.assign({}, opt.headers || {}); if (tok()) h.Authorization = tok();
    if (opt.json !== undefined) { h['Content-Type'] = 'application/json'; opt.body = JSON.stringify(opt.json) }
    const r = await fetch(path, { method: opt.method || 'GET', headers: h, body: opt.body });
    if (opt.blob && r.ok) return r.blob();
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 && tok()) { signOut(); throw Object.assign(new Error('Signed out'), { code: 'unauthenticated' }) }
    if (!r.ok) throw Object.assign(new Error(j.message || ('Error ' + r.status)), { code: r.status === 403 ? 'permission-denied' : String(r.status), data: j });
    return j;
  }
  function signOut() {
    const off = Promise.race([pushQuietOff(), new Promise(r => setTimeout(r, 2000))]);
    try { indexedDB.deleteDatabase('gtg') } catch (_) { } localStorage.removeItem(TK); localStorage.removeItem('gtg-session'); localStorage.removeItem('gtg_me'); location.hash = '';
    Promise.all([off, cookie('')]).finally(() => location.reload());
  }
  if (!tok()) localStorage.removeItem('gtg-session');
  try { window.GTG_ME = JSON.parse(localStorage.getItem('gtg_me') || 'null') } catch (_) { window.GTG_ME = null }
  window.GTG_SERVER = { api: api };
  // Test copy: a clear ribbon on every page.
  api('/api/gtg/env').then(r => { if (!r || r.env !== 'test') return; window.GTG_ENV = 'test';
    const st = document.createElement('style'); st.textContent = '.gtg-test-rib{position:fixed;z-index:2147483000;top:0;left:50%;transform:translateX(-50%);background:#f59e0b;color:#111;font:800 12px/1 Inter,Arial,sans-serif;letter-spacing:.04em;padding:6px 14px 7px;border-radius:0 0 10px 10px;box-shadow:0 2px 8px rgba(0,0,0,.25);pointer-events:none}@media(max-width:900px){.gtg-test-rib{top:auto;bottom:calc(78px + env(safe-area-inset-bottom));left:8px;transform:none;border-radius:8px;font-size:10px;padding:4px 8px;opacity:.92}}html.gtg-test body{box-shadow:inset 0 0 0 3px #f59e0b}';
    document.head.appendChild(st); document.documentElement.classList.add('gtg-test');
    const go = () => { const d = document.createElement('div'); d.className = 'gtg-test-rib'; d.textContent = 'TEST COPY · emails off'; d.setAttribute('role', 'status'); document.body.appendChild(d); document.title = '[TEST] ' + document.title };
    document.body ? go() : addEventListener('DOMContentLoaded', go) }).catch(() => {});

  // ----- two-step sign-in: the second step after a right password (server: pb_hooks/gtg_2fa.js) -----
  const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const qrSvg = rows => { const n = rows.length, q = 4; let d = ''; rows.forEach((r, y) => { for (let x = 0; x < n; x++) if (r[x] === '1') d += 'M' + (x + q) + ' ' + (y + q) + 'h1v1h-1z' });
    return '<svg class="mfaqr" viewBox="0 0 ' + (n + 2 * q) + ' ' + (n + 2 * q) + '" role="img" aria-label="QR code for your authenticator app" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="' + d + '" fill="#000"/></svg>' };
  const phoneish = () => matchMedia('(max-width: 900px), (pointer: coarse)').matches;
  function mfaBox(info, email, pw) {
    return new Promise((done, fail) => {
      const old = document.querySelector('.srvbox.mfa'); if (old) old.remove();
      const w = document.createElement('div'); w.className = 'srvbox mfa'; const setup = info.mfa === 'setup';
      w.innerHTML = '<form role="dialog" aria-modal="true" aria-labelledby="mfat" autocomplete="off">' + (setup
        ? '<h2 id="mfat">Set up two-step sign-in</h2><p>Your login sees sensitive data, so it needs a code from an app on your phone as well as your password.</p>' +
          '<ol class="mfasteps"><li>Install <b>Microsoft Authenticator</b> on your phone (any authenticator app works).</li>' +
          '<li>In the app press <b>+</b>, choose <b>Other account</b> and scan this code.' + (phoneish() ? ' On this phone, press <b>Add to app</b> instead.' : '') + '</li>' +
          '<li>Type the 6-digit code the app shows for <b>' + esc(info.issuer || 'GTG Workforce') + '</b>.</li></ol>' +
          '<div class="mfaqrw">' + qrSvg(info.qr || []) + '</div>' +
          '<div class="mfakey"><a class="mfaadd" href="' + esc(info.uri) + '">Add to app</a><details><summary>Can\'t scan? Type this key</summary><p>Account: <b>' + esc(info.account) + '</b></p><code data-noi18n>' + esc(info.secret) + '</code><button type="button" class="mfacopy">Copy key</button></details></div>'
        : '<h2 id="mfat">Two-step sign-in</h2><p>Open your authenticator app and type the 6-digit code for <b>GTG Workforce</b>.</p>') +
        '<label>' + (setup ? 'Code from the app' : 'Code') + '<input name="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="9" required pattern="[0-9 ]{6,7}|[A-Za-z0-9]{4}-?[A-Za-z0-9]{4}" placeholder="123 456"></label>' +
        (setup ? '' : '<p class="mfahint">Lost your phone? Type one of your backup codes instead (like abcd-1234), or ask the super admin to reset two-step sign-in.</p>') +
        '<p class="srverr" role="alert"></p><div class="srvb"><button type="button" class="mfaback">Back</button><button class="pri" type="submit">' + (setup ? 'Turn on and sign in' : 'Sign in') + '</button></div></form>';
      document.body.appendChild(w);
      const inp = w.querySelector('input'), er = w.querySelector('.srverr'), go = w.querySelector('button[type=submit]');
      if (info.bad) er.textContent = info.message || '';
      inp.focus();
      const cp = w.querySelector('.mfacopy'); if (cp) cp.onclick = () => { navigator.clipboard && navigator.clipboard.writeText(String(info.secret || '').replace(/\s+/g, '')).then(() => { cp.textContent = 'Copied' }).catch(() => {}) };
      w.querySelector('.mfaback').onclick = () => { w.remove(); fail(Object.assign(new Error(''), { quiet: true })) };
      w.querySelector('form').onsubmit = async ev => {
        ev.preventDefault(); er.textContent = ''; go.disabled = true;
        try { const r = await api('/api/collections/users/auth-with-password', { method: 'POST', json: { identity: email, password: pw, otp: inp.value.trim() } }); w.remove(); done(r) }
        catch (x) { go.disabled = false; inp.select(); er.textContent = x.code === '429' ? (x.message || 'Too many wrong codes. Wait 10 minutes.') : (x.data && x.data.mfa ? x.message : x.message || 'Could not sign in.') }
      };
    });
  }
  function backupBox(codes) {
    return new Promise(done => {
      const w = document.createElement('div'); w.className = 'srvbox mfa';
      const txt = 'GTG Workforce backup codes\nEach code works once, instead of the code from your app.\n\n' + codes.join('\n') + '\n';
      w.innerHTML = '<form role="dialog" aria-modal="true" aria-labelledby="mfab"><h2 id="mfab">Save your backup codes</h2><p>If you lose your phone, sign in with one of these instead of the app code. Each works once. Keep them somewhere safe, for example in your password manager. They are not shown again.</p>' +
        '<ol class="mfacodes" data-noi18n>' + codes.map(c => '<li><code>' + esc(c) + '</code></li>').join('') + '</ol>' +
        '<div class="srvb"><button type="button" class="mfacopy">Copy</button><button type="button" class="mfadl">Download</button><button class="pri" type="submit">I have saved them</button></div></form>';
      document.body.appendChild(w);
      const cp = w.querySelector('.mfacopy'); cp.onclick = () => { navigator.clipboard && navigator.clipboard.writeText(txt).then(() => { cp.textContent = 'Copied' }).catch(() => {}) };
      w.querySelector('.mfadl').onclick = () => { const u = URL.createObjectURL(new Blob([txt], { type: 'text/plain' })); const a = document.createElement('a'); a.href = u; a.download = 'gtg-backup-codes.txt'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000) };
      w.querySelector('form').onsubmit = ev => { ev.preventDefault(); w.remove(); done() };
    });
  }
  window.GTG_MFA = { backupBox: backupBox };

  window.GTG_AUTH = {
    async login(email, pw) {
      let r;
      try { r = await api('/api/collections/users/auth-with-password', { method: 'POST', json: { identity: email, password: pw } }) }
      catch (x) {
        if (x.data && x.data.mfa && x.code === '401') { try { r = await mfaBox(x.data, email, pw) } catch (y) { if (y && y.quiet) throw Object.assign(new Error(''), { quiet: true }); throw y } }
        else throw new Error(/^(400|403)$/.test(x.code) ? 'Email or password is wrong.' : x.code === '429' ? 'Too many tries. Wait 10 minutes and try again, or use “Forgot password”.' : (x.message || 'Could not sign in.'))
      }
      if (r.backup && r.backup.length) await backupBox(r.backup);
      if (r.backupUsed) await new Promise(ok => alertBox('Backup code used', 'You have ' + r.backupLeft + ' backup ' + (r.backupLeft === 1 ? 'code' : 'codes') + ' left. If you lost your phone, open “Two-step sign-in” in your menu and press “Move to a new phone”.', [['OK', ok, true]]));
      localStorage.setItem(TK, r.token); cookie(r.token);
      const me = await api('/api/gtg/me');
      localStorage.setItem('gtg-session', JSON.stringify(me.session)); localStorage.setItem('gtg_me', JSON.stringify({ name: me.name, email: me.email }));
      if (me.lang) { try { localStorage.setItem('gtg-lang:' + me.email, me.lang); localStorage.setItem('gtg-lang', me.lang) } catch (_) { } }
      location.hash = ''; location.reload();
    },
    async forgot(email) {
      email = String(email || '').trim();
      if (!email) { alertBox('Forgotten password', 'Type your email address in the Email box first, then press “Forgot password?” again.'); return }
      try { await api('/api/collections/users/request-password-reset', { method: 'POST', json: { email: email } }) } catch (_) { }
      alertBox('Check your email', 'If ' + email + ' has a login, we have sent it a link to choose a new password. The link works for 3 days. If nothing arrives in a few minutes, check spam or ask your administrator.');
    },
    signOut: signOut,
  };
  // Sign-out button in the app.
  document.addEventListener('click', ev => { const b = ev.target.closest && ev.target.closest('[data-a=logout]'); if (b && tok()) { ev.preventDefault(); ev.stopImmediatePropagation(); signOut() } }, true);

  // Keep the session fresh, and drop it if the login was disabled.
  if (tok()) api('/api/collections/users/auth-refresh', { method: 'POST' }).then(r => { localStorage.setItem(TK, r.token); cookie(r.token) }).catch(() => {});

  // ----- data -----
  const cache = {}, subs = {}; let loaded = null;
  const snap = c => ({ docs: (cache[c] || []).map(d => ({ id: d.id, data: () => d })), metadata: { fromCache: false } });
  const emit = c => (subs[c] || []).forEach(f => { try { f(snap(c)) } catch (_) {} });
  // ----- offline: a copy of the data on the device, and hours, clock-ins and task ticks saved on the phone until the network is back -----
  const QCOLS = ['hours', 'clocks', 'tasks'];
  const me = () => { try { return (JSON.parse(localStorage.getItem('gtg_me') || '{}').email || '') } catch (_) { return '' } };
  const isNet = x => x instanceof TypeError || (x && x.name === 'TypeError') || !navigator.onLine;
  const idb = (() => { let p; const open = () => p || (p = new Promise((res, rej) => { const r = indexedDB.open('gtg', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error) }));
    return {
      async get(k) { const d = await open(); return new Promise(res => { const t = d.transaction('kv').objectStore('kv').get(k); t.onsuccess = () => res(t.result); t.onerror = () => res(undefined) }) },
      async set(k, v) { const d = await open(); return new Promise(res => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = () => res(); t.onerror = () => res() }) },
    } })();
  const obKey = () => 'gtg-outbox:' + me();
  const outbox = () => { try { return JSON.parse(localStorage.getItem(obKey()) || '[]') } catch (_) { return [] } };
  const saveOutbox = q => { if (q.length) localStorage.setItem(obKey(), JSON.stringify(q)); else localStorage.removeItem(obKey()); badge() };
  function queue(it) {
    const was = outbox().find(x => x.col === it.col && x.id === it.id); if (was && was.base !== undefined) it.base = was.base; // keep the copy from before the first offline change
    saveOutbox(outbox().filter(x => !(x.col === it.col && x.id === it.id)).concat([Object.assign({ at: new Date().toISOString() }, it)]));
  }
  // A circuit ticked offline: someone else may have ticked other stages meanwhile, so only this phone's new ticks are
  // added to the circuit as it is on the server now (the server only lets a worker add ticks, never change others).
  async function mergeTicks(it, p) {
    const base = it.base || {}, cur = await api(p).catch(x => { if (isNet(x)) throw x; return null }); if (!cur) return it.obj;
    const bd = base.done || {}, od = it.obj.done || {}, dn = Object.assign({}, cur.done || {});
    const add = Object.keys(od).filter(s => !bd[s] && !dn[s]); add.forEach(s => dn[s] = od[s]);
    const seen = {}; (base.log || []).concat(cur.log || []).forEach(l => seen[(l.at || '') + '|' + (l.s || '')] = 1);
    const lg = (cur.log || []).concat((it.obj.log || []).filter(l => l && add.indexOf(l.s) >= 0 && !seen[(l.at || '') + '|' + (l.s || '')]));
    if (!add.length) return null; const out = Object.assign({}, cur, { done: dn, log: lg.slice(-40) }); delete out.id; return out;
  }
  function overlay(all) { outbox().forEach(it => { const L = (all[it.col] || []).filter(x => x.id !== it.id); if (!it.del) L.push(Object.assign({}, it.obj, { id: it.id })); all[it.col] = L }) }
  let offline = false;
  function badge() {
    if (!document.body) return; let b = document.querySelector('.gtg-off'); const n = outbox().length;
    if (!offline && !n) { if (b) b.remove(); return }
    if (!b) { b = document.createElement('div'); b.className = 'gtg-off'; b.setAttribute('role', 'status'); document.body.appendChild(b) }
    b.textContent = n ? (n + (n === 1 ? ' entry' : ' entries') + ' saved on this device' + (offline ? ', sending when you are back online' : ', sending now…')) : 'Offline: showing what was saved on this device';
    b.classList.toggle('q', !!n);
  }
  const say = t => { if (typeof window.toast === 'function') window.toast(t) };
  let flushing = false;
  async function flush() {
    if (flushing || !tok() || !outbox().length) return; flushing = true; let sent = 0; const bad = [];
    try {
      while (outbox().length) {
        const it = outbox()[0], p = '/api/gtg/doc/' + encodeURIComponent(it.col) + '/' + encodeURIComponent(it.id);
        try {
          const obj = it.col === 'tasks' && !it.del ? await mergeTicks(it, p) : it.obj;
          if (obj || it.del) await api(p, it.del ? { method: 'DELETE' } : { method: 'PUT', json: obj }); sent++; offline = false;
        }
        catch (x) { if (isNet(x) || x.code === 'unauthenticated') { offline = isNet(x); break } bad.push(it) }
        saveOutbox(outbox().slice(1));
      }
    } finally { flushing = false; badge() }
    if (sent) say(sent + (sent === 1 ? ' saved entry was' : ' saved entries were') + ' sent');
    if (bad.length) alertBox('Some entries were not accepted', bad.length + (bad.length === 1 ? ' entry' : ' entries') + ' saved on this device were refused, usually because the week was already approved or the task changed. Please check your timesheet and My work.');
    if (sent || bad.length) loadAll().catch(() => {});
  }
  addEventListener('online', () => { offline = false; badge(); flush() });
  addEventListener('offline', () => { offline = true; badge() });
  setInterval(flush, 30000);
  async function loadAll() {
    if (!tok()) return; let all;
    try { all = await api('/api/gtg/all'); offline = false; idb.set('snap:' + me(), all).catch(() => {}) }
    catch (x) { if (!isNet(x)) throw x; all = await idb.get('snap:' + me()).catch(() => null); if (!all) throw x; offline = true }
    overlay(all); Object.keys(all).forEach(c => { cache[c] = all[c]; emit(c) }); badge(); if (!offline) { maybeSample(all); flush() }
  }
  async function refreshDoc(col, key, del) {
    let d = null; if (!del) { try { d = await api('/api/gtg/doc/' + encodeURIComponent(col) + '/' + encodeURIComponent(key)) } catch (_) { d = null } }
    const L = cache[col] = (cache[col] || []).filter(x => x.id !== key); if (d) L.push(d); emit(col);
  }
  function realtime() {
    if (!tok() || !window.EventSource) return;
    const es = new EventSource('/api/realtime');
    es.addEventListener('PB_CONNECT', async ev => {
      try { const id = JSON.parse(ev.data).clientId; await api('/api/realtime', { method: 'POST', json: { clientId: id, subscriptions: ['gtg'] } }); if (loaded) loadAll() } catch (_) {}
    });
    es.addEventListener('gtg', ev => { try { const m = JSON.parse(ev.data); if (m.col === 'jobs') loadAll().catch(() => {}); else refreshDoc(m.col, m.key, m.del) } catch (_) {} });
  }
  const db = {
    collection(c) {
      return {
        onSnapshot(cb, err) {
          (subs[c] = subs[c] || []).push(cb);
          if (!tok()) { cb(snap(c)); return () => {} }
          if (!loaded) { loaded = loadAll().catch(x => { Object.values(subs).flat().forEach(() => {}); err && err(x) }); realtime() }
          else if (cache[c]) cb(snap(c));
          return () => { subs[c] = subs[c].filter(f => f !== cb) };
        },
        doc(id) {
          const p = '/api/gtg/doc/' + encodeURIComponent(c) + '/' + encodeURIComponent(id);
          return {
            async set(obj) {
              let q = false;
              const before = (cache[c] || []).find(x => x.id === id);
              try { await api(p, { method: 'PUT', json: obj }) } catch (x) { if (!isNet(x)) throw x; if (QCOLS.indexOf(c) < 0) throw new Error('You are offline. Hours, clock-ins and ticks on My work are saved offline, but this needs the internet. Try again when you are back online.'); queue({ col: c, id: id, obj: obj, base: c === 'tasks' ? (before || null) : undefined }); offline = true; q = true }
              const L = cache[c] = (cache[c] || []).filter(x => x.id !== id); L.push(Object.assign({}, obj, { id: id })); if (q) { emit(c); badge() }
            },
            async delete() {
              let q = false;
              try { await api(p, { method: 'DELETE' }) } catch (x) { if (!isNet(x)) throw x; if (QCOLS.indexOf(c) < 0) throw new Error('You are offline. Try again when you are back online.'); queue({ col: c, id: id, del: true }); offline = true; q = true }
              cache[c] = (cache[c] || []).filter(x => x.id !== id); if (q) { emit(c); badge() }
            },
          };
        },
      };
    },
  };
  const assets = {
    async upload(file) { const fd = new FormData(); fd.append('file', file, file.name || 'file'); const r = await api('/api/collections/files/records', { method: 'POST', body: fd }); return { id: r.id, url: '/_blob/' + r.id } },
  };
  const downloads = {
    async save(o) { const b = o.data instanceof Blob ? o.data : new Blob([o.data], { type: o.mimeType || 'application/octet-stream' }); const u = URL.createObjectURL(b); const a = document.createElement('a'); a.href = u; a.download = o.filename || 'download'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); return { ok: true } },
  };
  window.claude = { use: async n => n === 'db' ? db : n === 'assets' ? assets : n === 'downloads' ? downloads : null };

  // ----- installable app -----
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname))) navigator.serviceWorker.register('/sw.js').catch(() => {});
  let deferredInstall = null;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; setTimeout(installHint, 1500) });
  function installHint() {
    if (!tok() || localStorage.getItem('gtg-noinstall') || document.querySelector('.gtg-inst')) return;
    if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) return;
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) && !/crios|fxios/i.test(navigator.userAgent);
    if (!deferredInstall && !ios) return; if (!matchMedia('(max-width: 900px)').matches) return;
    const w = document.createElement('div'); w.className = 'gtg-inst'; w.setAttribute('role', 'dialog'); w.setAttribute('aria-label', 'Install the app');
    w.innerHTML = '<img src="/icons/icon-192.png" alt=""><div><b>Put GTG on your home screen</b><span></span></div><div class="srvb"></div>';
    w.querySelector('span').textContent = deferredInstall ? 'It opens like an app and saves your hours even without signal.' : 'Tap Share, then “Add to Home Screen”. It opens like an app and saves your hours even without signal.';
    const b = w.querySelector('.srvb'); const btn = (l, f, pri) => { const x = document.createElement('button'); x.textContent = l; if (pri) x.className = 'pri'; x.onclick = f; b.appendChild(x) };
    btn('Not now', () => { localStorage.setItem('gtg-noinstall', '1'); w.remove() });
    if (deferredInstall) btn('Install', async () => { w.remove(); deferredInstall.prompt(); try { await deferredInstall.userChoice } catch (_) { } deferredInstall = null }, true);
    else btn('Got it', () => { localStorage.setItem('gtg-noinstall', '1'); w.remove() }, true);
    document.body.appendChild(w);
  }
  addEventListener('load', () => setTimeout(installHint, 2500));

  // ----- phone reminders (Web Push). The page asks; gtg_push.js on the server sends; sw.js shows them. -----
  const ios = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const pushable = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && window.isSecureContext;
  const b64u = s => { const p = '='.repeat((4 - s.length % 4) % 4), r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, c => c.charCodeAt(0)) };
  const devName = () => { const u = navigator.userAgent; return (ios() ? (/ipad/i.test(u) || !/iphone/i.test(u) ? 'iPad' : 'iPhone') : /android/i.test(u) ? 'Android phone' : /mac/i.test(u) ? 'Mac' : /windows/i.test(u) ? 'Windows computer' : 'Browser') + (standalone() ? ' (app)' : '') };
  async function subNow() { const r = await navigator.serviceWorker.ready; return r.pushManager.getSubscription() }
  async function register(sub) { const j = await api('/api/gtg/push/subscribe', { method: 'POST', json: { endpoint: sub.endpoint, device: devName() } }); await idb.set('push', { id: j.id, pull: j.pull }); localStorage.setItem('gtg-push-sync', String(Date.now())); return j }
  window.GTG_PUSH = {
    installed: standalone, ios: ios,
    // 'on' | 'off' | 'denied' | 'install' (iPhone: only an app on the home screen can get reminders) | 'unsupported'
    async state() {
      if (!pushable()) return ios() && !standalone() ? 'install' : 'unsupported';
      if (Notification.permission === 'denied') return 'denied';
      try { const s = await subNow(); return s && Notification.permission === 'granted' && (await idb.get('push')) ? 'on' : 'off' } catch (_) { return 'off' }
    },
    async on() {
      if (!pushable()) throw new Error(ios() && !standalone() ? 'Add GTG to your home screen first, then open it from there and turn reminders on.' : 'This browser cannot show reminders.');
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') throw new Error(perm === 'denied' ? 'Notifications are blocked for GTG. Allow them in the phone settings, then try again.' : 'Reminders were not allowed.');
      const k = await api('/api/gtg/push'), reg = await navigator.serviceWorker.ready;
      let s = await reg.pushManager.getSubscription();
      if (s && s.options && s.options.applicationServerKey) { const a = new Uint8Array(s.options.applicationServerKey), b = b64u(k.key); if (a.length !== b.length || a.some((x, i) => x !== b[i])) { await s.unsubscribe(); s = null } }
      if (!s) { try { s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(k.key) }) } catch (x) { throw new Error('The phone did not accept reminders (' + (x && x.message || x) + '). Check that notifications are allowed for GTG, then try again.') } }
      await register(s); return true;
    },
    async off() {
      try { const s = await subNow(); if (s) { await api('/api/gtg/push/unsubscribe', { method: 'POST', json: { endpoint: s.endpoint } }).catch(() => {}); await s.unsubscribe() } } catch (_) { }
      await idb.set('push', null); return true;
    },
    test: () => api('/api/gtg/push/test', { method: 'POST', json: {} }),
    canInstall: () => !!deferredInstall,
    async install() { if (!deferredInstall) return false; const d = deferredInstall; deferredInstall = null; d.prompt(); try { return (await d.userChoice).outcome === 'accepted' } catch (_) { return false } },
    devices: () => api('/api/gtg/push').then(j => j.devices || []),
  };
  // Keep the server's copy of this phone's address fresh (once a day), in case the browser renewed it.
  async function pushSync() {
    if (!tok() || !pushable() || Notification.permission !== 'granted') return;
    if (Date.now() - +(localStorage.getItem('gtg-push-sync') || 0) < 864e5) return;
    try { const s = await subNow(); if (s && (await idb.get('push'))) await register(s) } catch (_) { }
  }
  addEventListener('load', () => setTimeout(pushSync, 4000));
  // Signing out: this phone stops getting the reminders of the person who signed out.
  function pushQuietOff() {
    try {
      const t = tok(); localStorage.removeItem('gtg-push-sync');
      if (!('serviceWorker' in navigator) || !navigator.serviceWorker.controller || !('PushManager' in window)) return Promise.resolve();
      return navigator.serviceWorker.ready.then(r => r.pushManager.getSubscription()).then(s => {
        if (!s) return;
        const tell = t ? fetch('/api/gtg/push/unsubscribe', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', Authorization: t }, body: JSON.stringify({ endpoint: s.endpoint }) }).catch(() => {}) : null;
        return Promise.all([tell, s.unsubscribe().catch(() => {})]);
      }).catch(() => {});
    } catch (_) { return Promise.resolve() }
  }

  // ----- small dialogs -----
  function alertBox(t, msg, btns) {
    const w = document.createElement('div'); w.className = 'srvbox';
    w.innerHTML = '<div role="dialog" aria-modal="true" aria-labelledby="srvt"><h2 id="srvt"></h2><p></p><div class="srvb"></div></div>';
    w.querySelector('h2').textContent = t; w.querySelector('p').textContent = msg;
    (btns || [['OK', () => {}]]).forEach(([l, f, pri]) => { const b = document.createElement('button'); b.textContent = l; if (pri) b.className = 'pri'; b.onclick = () => { w.remove(); f() }; w.querySelector('.srvb').appendChild(b) });
    document.body.appendChild(w); w.querySelector('button').focus();
  }
  function maybeSample(all) {
    let s; try { s = JSON.parse(localStorage.getItem('gtg-session') || 'null') } catch (_) { }
    if (!s || s.role !== 'superadmin' || sessionStorage.getItem('gtg_nosample')) return;
    const n = Object.values(all).reduce((a, L) => a + L.length, 0); if (n) return;
    alertBox('Your database is empty', 'Load the sample data to try every feature, or start empty and add your own clients, projects and workers.', [
      ['Start empty', () => sessionStorage.setItem('gtg_nosample', '1')],
      ['Load sample data', async () => { try { await api('/api/gtg/sample', { method: 'POST' }); await loadAll() } catch (x) { alertBox('Could not load', x.message) } }, true]]);
  }

  // ----- set-password links from emails: /#reset=TOKEN -----
  const rm = location.hash.match(/^#reset=([\w.\-]+)/);
  if (rm) {
    const token = rm[1]; history.replaceState(null, '', location.pathname);
    const show = () => {
      const w = document.createElement('div'); w.className = 'srvbox';
      w.innerHTML = '<form role="dialog" aria-modal="true" aria-labelledby="rst"><h2 id="rst">Choose your password</h2><p>Use at least 10 characters. A short sentence is easy to remember.</p>' +
        '<label>New password<input name="password" type="password" minlength="10" required autocomplete="new-password"></label><label>New password again<input name="again" type="password" minlength="10" required autocomplete="new-password"></label><p class="srverr" role="alert"></p><div class="srvb"><button class="pri" type="submit">Save password</button></div></form>';
      document.body.appendChild(w); w.querySelector('input').focus();
      w.querySelector('form').onsubmit = async ev => {
        ev.preventDefault(); const f = Object.fromEntries(new FormData(ev.target)); const er = w.querySelector('.srverr');
        if (f.password !== f.again) { er.textContent = 'The two passwords are different.'; return }
        try { await api('/api/collections/users/confirm-password-reset', { method: 'POST', json: { token: token, password: f.password, passwordConfirm: f.again } }); w.remove(); alertBox('Password saved', 'Now sign in with your email address and your new password.') }
        catch (x) { er.textContent = /token/i.test(x.message || '') || x.code === '400' ? 'This link has expired or was already used. Use “Forgot password?” to get a new one.' : x.message }
      };
    };
    if (document.body) show(); else document.addEventListener('DOMContentLoaded', show);
  }

  // ----- first run: create the owner account -----
  if (!tok()) fetch('/api/gtg/setup').then(r => r.json()).then(j => {
    if (!j.needed) return;
    const w = document.createElement('div'); w.className = 'srvbox';
    w.innerHTML = '<form role="dialog" aria-modal="true" aria-labelledby="sut"><h2 id="sut">Create the owner account</h2><p>This is a new installation. Enter the setup code that install.sh printed, then your own login.</p>' +
      '<label>Setup code<input name="code" required autocomplete="off"></label><label>Your name<input name="name" required></label><label>Email<input name="email" type="email" required autocomplete="username"></label><label>Password (10+ characters)<input name="password" type="password" minlength="10" required autocomplete="new-password"></label><p class="srverr" role="alert"></p><div class="srvb"><button class="pri" type="submit">Create and sign in</button></div></form>';
    document.body.appendChild(w);
    w.querySelector('form').onsubmit = async ev => { ev.preventDefault(); const f = Object.fromEntries(new FormData(ev.target)); try { await api('/api/gtg/setup', { method: 'POST', json: f }); await window.GTG_AUTH.login(f.email, f.password) } catch (x) { w.querySelector('.srverr').textContent = x.message } };
  }).catch(() => {});
})();
