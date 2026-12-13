// GTG Workforce server adapter: gives the app the same db / assets / downloads API it has as an artifact,
// backed by this server's PocketBase API, and real sign-in.
(function () {
  const TK = 'gtg_token';
  const tok = () => localStorage.getItem(TK) || '';
  const cookie = t => { document.cookie = 'gtg_t=' + (t ? encodeURIComponent(t) : '') + ';path=/;SameSite=Strict' + (location.protocol === 'https:' ? ';Secure' : '') + (t ? '' : ';max-age=0') };
  async function api(path, opt) {
    opt = opt || {}; const h = Object.assign({}, opt.headers || {}); if (tok()) h.Authorization = tok();
    if (opt.json !== undefined) { h['Content-Type'] = 'application/json'; opt.body = JSON.stringify(opt.json) }
    const r = await fetch(path, { method: opt.method || 'GET', headers: h, body: opt.body });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 && tok()) { signOut(); throw Object.assign(new Error('Signed out'), { code: 'unauthenticated' }) }
    if (!r.ok) throw Object.assign(new Error(j.message || ('Error ' + r.status)), { code: r.status === 403 ? 'permission-denied' : String(r.status) });
    return j;
  }
  function signOut() { localStorage.removeItem(TK); localStorage.removeItem('gtg-session'); localStorage.removeItem('gtg_me'); cookie(''); location.hash = ''; location.reload() }
  if (!tok()) localStorage.removeItem('gtg-session');
  try { window.GTG_ME = JSON.parse(localStorage.getItem('gtg_me') || 'null') } catch (_) { window.GTG_ME = null }
  window.GTG_SERVER = { api: api };
  // Test copy: a clear ribbon on every page.
  api('/api/gtg/env').then(r => { if (!r || r.env !== 'test') return; window.GTG_ENV = 'test';
    const st = document.createElement('style'); st.textContent = '.gtg-test-rib{position:fixed;z-index:2147483000;top:0;left:50%;transform:translateX(-50%);background:#f59e0b;color:#111;font:800 12px/1 Inter,Arial,sans-serif;letter-spacing:.04em;padding:6px 14px 7px;border-radius:0 0 10px 10px;box-shadow:0 2px 8px rgba(0,0,0,.25);pointer-events:none}html.gtg-test body{box-shadow:inset 0 0 0 3px #f59e0b}';
    document.head.appendChild(st); document.documentElement.classList.add('gtg-test');
    const go = () => { const d = document.createElement('div'); d.className = 'gtg-test-rib'; d.textContent = 'TEST COPY · emails off'; d.setAttribute('role', 'status'); document.body.appendChild(d); document.title = '[TEST] ' + document.title };
    document.body ? go() : addEventListener('DOMContentLoaded', go) }).catch(() => {});

  window.GTG_AUTH = {
    async login(email, pw) {
      let r;
      try { r = await api('/api/collections/users/auth-with-password', { method: 'POST', json: { identity: email, password: pw } }) }
      catch (x) { throw new Error(/^(400|403)$/.test(x.code) ? 'Email or password is wrong.' : (x.message || 'Could not sign in.')) }
      localStorage.setItem(TK, r.token); cookie(r.token);
      const me = await api('/api/gtg/me');
      localStorage.setItem('gtg-session', JSON.stringify(me.session)); localStorage.setItem('gtg_me', JSON.stringify({ name: me.name, email: me.email }));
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
  async function loadAll() { if (!tok()) return; const all = await api('/api/gtg/all'); Object.keys(all).forEach(c => { cache[c] = all[c]; emit(c) }); maybeSample(all) }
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
    es.addEventListener('gtg', ev => { try { const m = JSON.parse(ev.data); refreshDoc(m.col, m.key, m.del) } catch (_) {} });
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
            async set(obj) { await api(p, { method: 'PUT', json: obj }); const L = cache[c] = (cache[c] || []).filter(x => x.id !== id); L.push(Object.assign({}, obj, { id: id })) },
            async delete() { await api(p, { method: 'DELETE' }); cache[c] = (cache[c] || []).filter(x => x.id !== id) },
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
