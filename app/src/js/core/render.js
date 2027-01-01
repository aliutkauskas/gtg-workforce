/*
 * core/render.js
 * Drawing the page: render() rebuilds the open page after every change.
 */
// ---------- render ----------
let raf = 0;
let lastPg = '';
const schedule = () => {
  WSH = null;
  RM = {};
  SCV = {};
  if (!raf)
    raf = requestAnimationFrame(() => {
      raf = 0;
      render();
    });
};
function render() {
  WSH = null;
  RM = {};
  SCV = {};
  const app = $('#app');
  const ae = document.activeElement;
  const fid = ae && ae.id,
    sel = ae && ae.selectionStart;
  LANG = curLang();
  document.documentElement.lang = LANG;
  applyBrand();
  if (!S) {
    app.innerHTML = login();
    i18nWalk(app);
    return;
  }
  if (/^#bank\?/.test(location.hash)) obLanding();
  const pg = page();
  const nav = navFor();
  const who =
    S.role === 'client'
      ? CU()
        ? CU().name
        : cname(S.id)
      : S.role === 'worker'
        ? wname(S.id)
        : (window.GTG_ME && GTG_ME.name) ||
          { superadmin: 'Alan', admin: 'Rasa Vaitkienė', manager: 'Laura Stankevičienė', accountant: 'Vaida Jankauskienė' }[
            S.role
          ];
  const cnt = {
    leave: perm('leave.manage') && S.role !== 'worker' ? lvTodo().length : 0,
    hours: !perm('hours.approve') ? 0 : pendWeeks().length,
    docs:
      S.role === 'worker'
        ? D.requests.filter(q => q.workerId === S.id && ['open', 'rejected'].includes(q.status)).length
        : perm('docs.review')
          ? D.docs.filter(d => d.status === 'pending').length + D.requests.filter(q => q.status === 'submitted').length
          : 0
  };
  cnt.ops = cnt.leave;
  cnt.costs = billsOn() ? billsOpen().length : 0;
  rdLoad();
  chaseSync();
  cnt.recruit = perm('recruit.manage')
    ? D.cands.filter(c => c.status === 'new').length + (perm('workers.edit') ? D.regs.length : 0)
    : 0;
  cnt.advances = advTodo().length;
  cnt.money = cnt.costs + cnt.advances;
  cnt.sodra =
    S.role !== 'worker' && S.role !== 'client'
      ? D.terms.filter(t => t.status === 'requested').length + sdList().filter(x => x.state !== 'submitted').length
      : 0;
  appBadge(cnt);
  const banner =
    mode === 'preview'
      ? `<div class="banner">Preview mode: the saved database isn't reachable here, so you're seeing sample data and changes won't be kept.</div>`
      : mode === 'slow'
        ? `<div class="banner">Still connecting to the saved data…</div>`
        : '';
  app.innerHTML = `<div class="shell"><nav class="side">${brandHTML()}${coSwitch('side')}${(() => {
    let g = '';
    return nav
      .map(([k, l]) => {
        const gg = S.role === 'worker' || S.role === 'client' ? '' : PGRP[k] || '';
        const h = gg && gg !== g ? `<div class="grp">${gg}</div>` : '';
        g = gg || g;
        return (
          h +
          `<button class="${k === pg ? 'on' : ''}" data-a="go" data-p="${k}"${k === pg ? ' aria-current="page"' : ''}>${ic(PIC[k])}${l}${cnt[k] ? `<span class="cnt">${cnt[k]}</span>` : ''}</button>`
        );
      })
      .join('');
  })()}<div class="me"><span class="av" style="background:${S.role === 'superadmin' ? 'linear-gradient(135deg,#22d3ee,#1d4ed8)' : hue(S.role + S.id)}">${e(
    who
      .split(' ')
      .map(x => x[0])
      .join('')
      .slice(0, 2)
  )}</span><div class="mi"><b title="${e(CU() ? CU().name : who)}">${e(CU() ? CU().name : who)}</b><small>${CU() ? (CU().role === 'site' ? 'Site manager' : 'Commercial') + ' · ' + e(cname(S.id)) : e(myRole())}</small></div><div class="mb">${window.GTG_AUTH ? `<button data-a="secMenu">${ic('key')}<span>Security</span></button>` : ''}<button data-a="logout">${ic('out')}<span>Sign out</span></button></div></div>${langSel('side')}</nav><header class="mtop">${brandMini()}<b>${e(navFor().find(x => x[0] === pg)?.[1] || '')}</b><button class="mqs" data-a="qsOpen" aria-label="Quick search">${ic('search')}</button><button class="mav" data-a="mMore" aria-label="Account and more pages" style="background:${S.role === 'superadmin' ? 'linear-gradient(135deg,#22d3ee,#1d4ed8)' : hue(S.role + S.id)}">${e(
    String(whoName())
      .split(' ')
      .map(x => x[0])
      .join('')
      .slice(0, 2)
  )}</button></header><main class="${pg !== lastPg ? 'enter' : ''}"><div class="top"><span class="crumb">${fd(today)} · ${e(navFor().find(x => x[0] === pg)?.[1] || '')}<span class="rc" title="${ROLE[S.role]}"><span class="dot"></span>${mode === 'live' ? 'Saved' : 'Sample data'}</span></span><span class="tools">${topTools()}</span></div>${coSwitch('top')}${banner}${mode === 'loading' ? '<p class="note">Loading data…</p>' : P[pg] ? (coNeed(pg) ? coAsk(navFor().find(x => x[0] === pg)[1]) : coNote(pg) + P[pg]()) : head('No pages', 'This role has no pages switched on. Ask the super admin to change the permissions.')}</main>${mTabs(nav, pg, cnt)}</div>`;
  if (fid) {
    const el = document.getElementById(fid);
    if (el) {
      el.focus();
      try {
        if (sel != null) el.setSelectionRange(sel, sel);
      } catch {}
    }
  }
  // phones: the tab row scrolls sideways, so bring the open tab into view
  for (const t of app.querySelectorAll('.tabs')) {
    const on = t.querySelector('.on');
    if (on && t.scrollWidth > t.clientWidth) t.scrollLeft = on.offsetLeft - t.offsetLeft - 40;
  }
  privCheck();
  lastPg = pg;
  bellCount();
}
