/*
 * signin/login.js
 * The sign-in form and the demo account list.
 */
function login() {
  const srv = !!window.GTG_AUTH;
  const logo = BR().logoUrl && String(BR().logoUrl).match(/^(\/_blob\/|data:)/) ? e(BR().logoUrl) : LOGO_FULL;
  return `<div class="signin dc">${dcBg()}<main class="sgcol">
  <img class="sglogo" src="${logo}" alt="${e(BR().name || 'GTGlobal Engineering')}">
  <form class="sgcard" id="lf" autocomplete="on"><h1>Sign in</h1><p class="sgsub">Use the email address your GTGlobal contact registered for you.</p>
   <label for="le">Email</label><input id="le" name="email" type="email" autocomplete="username" required placeholder="name@company.com">
   <div class="sgpwl"><label for="lp">Password</label><button type="button" class="sglink" data-a="pwForgot">Forgot password?</button></div>
   <div class="sgpw"><input id="lp" name="password" type="password" autocomplete="current-password" required><button type="button" class="sgshow" data-a="pwShow" aria-label="Show password">Show</button></div>
   <p class="lerr" id="lerr" role="alert"></p>
   <button class="sggo" type="submit">Sign in</button></form>
  <div class="sgft">${langSel('sglang')}<p class="sglive"><i></i>Live <span id="lclk">${new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span></p></div>
  ${srv ? '' : `<button type="button" class="sglink sgdemo" data-a="demoList">Try a demo account (password: ${DEMO_PW})</button>`}
  ${mode === 'loading' ? '<p class="sglive">Loading…</p>' : ''}</main></div>`;
}
function demoList() {
  const L = demoAccts();
  const grp = (h, r) => {
    const x = L.filter(a => r.includes(a.r));
    return x.length
      ? `<h3 class="fh">${h}</h3><div class="dacc">${x.map(a => `<button type="button" data-a="login" data-r="${a.r}" data-i="${e(a.i || '')}"${a.u ? ` data-u="${e(a.u)}"` : ''} class="${a.r === 'superadmin' ? 'star' : ''}"><span class="av" style="background:${a.r === 'superadmin' ? 'linear-gradient(135deg,#22d3ee,#1d4ed8)' : hue(a.r + (a.i || a.t))}">${e(a.a)}</span><span><b>${e(a.t)}</b><small>${e(a.s)}</small></span></button>`).join('')}</div>`
      : '';
  };
  modal(
    `<h2>Demo accounts</h2><p class="note" style="margin:4px 0 8px">Pick anyone to see the platform as they do. Every demo password is “${DEMO_PW}”.</p><div class="demol">${grp('Company', ['superadmin', 'admin', 'manager', 'accountant'])}${grp('Clients', ['client'])}${grp('Workers', ['worker'])}</div><div class="foot"><button data-a="close">Close</button></div>`
  );
}

async function doLogin(em, pw) {
  em = String(em || '')
    .trim()
    .toLowerCase();
  const er = $('#lerr');
  if (window.GTG_AUTH) {
    try {
      await GTG_AUTH.login(em, pw);
    } catch (x) {
      if (er) er.textContent = x && x.quiet ? '' : (x && x.message) || 'Email or password is wrong.';
    }
    return;
  }
  const a = demoAccts().find(x => x.e === em);
  if (!a || pw !== DEMO_PW) {
    if (er) er.textContent = 'Email or password is wrong. In the beta every demo password is “' + DEMO_PW + '”.';
    return;
  }
  A.login({ r: a.r, i: a.i || '', u: a.u || '' });
}
document.addEventListener('submit', ev => {
  if (ev.target.id !== 'lf') return;
  ev.preventDefault();
  doLogin($('#le').value, $('#lp').value);
});
setInterval(() => {
  const c = document.getElementById('lclk');
  if (c) c.textContent = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}, 5000);

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  login: d => {
    close();
    S = { role: d.r, id: d.i };
    if (d.u) S.u = d.u;
    try {
      localStorage.setItem('gtg-session', JSON.stringify(S));
    } catch {}
    location.hash = '';
    render();
  },
  demoFill: d => {
    const a = demoAccts().find(x => x.e === d.e);
    if (a) A.login({ r: a.r, i: a.i || '', u: a.u || '' });
  },
  pwShow: () => {
    const i = $('#lp');
    if (i) {
      i.type = i.type === 'password' ? 'text' : 'password';
      i.focus();
    }
  },
  pwForgot: () => {
    if (window.GTG_AUTH) GTG_AUTH.forgot($('#le').value);
    else toast('In the beta every demo password is “' + DEMO_PW + '”.');
  },
  logout: () => {
    S = null;
    try {
      localStorage.removeItem('gtg-session');
    } catch {}
    close();
    render();
  },
  demoList: () => demoList()
});
