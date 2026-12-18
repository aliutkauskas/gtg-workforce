/*
 * ui/top-tools.js
 * The tools on the right of the top bar: quick search (Ctrl K or /), the alerts bell and the light/dark switch.
 * The search panel and the alerts panel live outside #app, so the page can redraw underneath them.
 */
// ---------- light / dark ----------
const THEMES = ['auto', 'light', 'dark'];
const thGet = () => {
  try {
    return localStorage.getItem('gtg-theme') || 'auto';
  } catch {
    return 'auto';
  }
};
function thApply() {
  const t = thGet();
  if (t === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.dataset.theme = t;
}
thApply();
const thIcon = t => (t === 'dark' ? 'moon' : t === 'light' ? 'sun' : 'half');
const thLabel = t => (t === 'dark' ? 'Dark colours' : t === 'light' ? 'Light colours' : 'Colours follow the device');

// ---------- the buttons in the top bar ----------
const hasBell = () => navFor0().some(x => x[0] === 'dash');
function topTools() {
  const mac = /Mac|iPhone|iPad/.test(navigator.platform || '');
  return `<button class="qs" data-a="qsOpen" aria-label="Quick search">${ic('search')}<span>Search people, projects, pages…</span><kbd>${mac ? '⌘ K' : 'Ctrl K'}</kbd></button>${
    hasBell()
      ? `<button class="tb bell" data-a="bellOpen" aria-label="Alerts" title="Alerts">${ic('bell')}<span class="bn" id="bellN" hidden></span></button>`
      : ''
  }${xmasBtn()}<button class="tb" data-a="appOpen" aria-label="Phone app & reminders" title="Phone app & reminders">${ic('phone')}</button><button class="tb" data-a="thNext" aria-label="${thLabel(thGet())}" title="${thLabel(thGet())}">${ic(thIcon(thGet()))}</button>`;
}
// The bell's number is worked out just after the page is drawn, so it never slows the drawing down.
let bellT = 0;
function bellCount() {
  clearTimeout(bellT);
  bellT = setTimeout(() => {
    const el = document.getElementById('bellN');
    if (!el || !S) return;
    let n = 0;
    try {
      n = attList().filter(a => a[3] !== 'b').length;
    } catch {
      n = 0;
    }
    el.hidden = !n;
    el.textContent = n > 99 ? '99+' : String(n);
  }, 60);
}

// ---------- quick search ----------
let QS = null;
function qsItems(q) {
  const out = [];
  const nav = navFor0();
  const can = k => nav.some(x => x[0] === k);
  const has = t => !q || t.toLowerCase().includes(q);
  if (can('workers'))
    D.workers
      .filter(w => has(wn(w) + ' ' + (w.position || '') + ' ' + (w.nat || '')))
      .slice(0, q ? 6 : 3)
      .forEach(w =>
        out.push({
          g: 'People',
          t: wn(w),
          s: [w.position, pname(w.projectId)].filter(Boolean).join(' · '),
          av: av(w),
          run: () => A.profile({ id: w.id })
        })
      );
  if (can('projects') || can('progress'))
    D.projects
      .filter(p => has(p.name + ' ' + cname(p.clientId)))
      .slice(0, q ? 5 : 2)
      .forEach(p =>
        out.push({
          g: 'Projects',
          t: p.name,
          s:
            cname(p.clientId) +
            ' · ' +
            pl(D.workers.filter(w => w.projectId === p.id && w.status === 'active').length, 'person', 'people'),
          i: 'brief',
          run: () => {
            if (can('progress')) F.pp = p.id;
            A.go({ p: can('progress') && !can('projects') ? 'progress' : 'projects' });
          }
        })
      );
  if (can('projects'))
    D.clients
      .filter(c => q && has(c.name))
      .slice(0, 4)
      .forEach(c => out.push({ g: 'Clients', t: c.name, s: 'Client', i: 'building', run: () => A.go({ p: 'projects' }) }));
  nav
    .filter(([k, l]) => has(l + ' ' + i18nT(l)))
    .slice(0, q ? 8 : 6)
    .forEach(([k, l]) => {
      const g = gOf(k);
      out.push({ g: 'Pages', t: l, s: g ? NGRP[g][0] : 'Page', i: PIC[g || k] || PIC[k] || 'grid', run: () => A.go({ p: k }) });
    });
  [
    ['New timesheet', 'clock', () => perm('hours.edit') || perm('hours.log'), () => A.weekForm({})],
    ['Register worker', 'users', () => perm('workers.edit'), () => A.editWorker({})],
    ['Add project', 'brief', () => perm('projects.edit'), () => A.editProject({})],
    ['Switch light / dark', 'half', () => true, () => A.thNext()],
    ['Christmas look on / off', 'snow', () => xmasSeason(), () => A.xmasToggle()]
  ]
    .filter(([t, i, ok]) => has(t + ' ' + i18nT(t)) && ok())
    .forEach(([t, i, ok, run]) => out.push({ g: 'Actions', t, s: '', i, run }));
  return out;
}
function qsDraw() {
  if (!QS) return;
  const q = QS.q.trim().toLowerCase();
  QS.items = qsItems(q);
  if (QS.sel >= QS.items.length) QS.sel = Math.max(0, QS.items.length - 1);
  let g = '';
  const list = QS.items
    .map((it, i) => {
      const h = it.g !== g ? `<div class="qsg">${it.g}</div>` : '';
      g = it.g;
      return `${h}<button class="qsi${i === QS.sel ? ' on' : ''}" data-a="qsPick" data-i="${i}" role="option" aria-selected="${i === QS.sel}">${it.av || `<span class="qsic">${ic(it.i)}</span>`}<span class="qst"><b>${e(it.t)}</b>${it.s ? `<small>${e(it.s)}</small>` : ''}</span>${i === QS.sel ? '<kbd>Enter</kbd>' : ''}</button>`;
    })
    .join('');
  QS.box.querySelector('.qsl').innerHTML = list || '<p class="note qse">Nothing found.</p>';
  const on = QS.box.querySelector('.qsi.on');
  if (on) on.scrollIntoView({ block: 'nearest' });
}
function qsOpen() {
  if (!S) return;
  if (QS) return QS.box.querySelector('input').focus();
  const box = document.createElement('div');
  box.className = 'qsov';
  box.dataset.a = 'qsBack';
  box.innerHTML = `<div class="qsp" role="dialog" aria-label="Quick search"><label class="qsin">${ic('search')}<input id="qsq" autocomplete="off" spellcheck="false" placeholder="Search people, projects, pages…" aria-label="Search"><kbd>Esc</kbd></label><div class="qsl" role="listbox"></div><div class="qsf">↑ ↓ to move · Enter to open · Esc to close</div></div>`;
  document.body.appendChild(box);
  QS = { box, q: '', sel: 0, items: [] };
  const inp = box.querySelector('input');
  inp.addEventListener('input', () => {
    QS.q = inp.value;
    QS.sel = 0;
    qsDraw();
  });
  qsDraw();
  inp.focus();
}
function qsClose() {
  if (!QS) return;
  QS.box.remove();
  QS = null;
}
function qsRun(i) {
  const it = QS && QS.items[i];
  qsClose();
  if (it) it.run();
}

// ---------- alerts panel ----------
function bellOpen(el) {
  const old = document.querySelector('.bellp');
  if (old) return old.remove();
  const L = attList();
  const ord = { r: 0, a: 1, b: 2 };
  L.sort((x, y) => ord[x[3]] - ord[y[3]] || (x[0] < y[0] ? -1 : 1));
  const p = document.createElement('div');
  p.className = 'bellp';
  p.setAttribute('role', 'dialog');
  p.setAttribute('aria-label', 'Alerts');
  p.innerHTML = `<div class="ch"><h3>Alerts</h3>${L.some(a => a[3] === 'r') ? `<span class="pill r">${L.filter(a => a[3] === 'r').length} urgent</span>` : '<span class="pill g">Nothing urgent</span>'}</div><div class="bl">${
    L.length
      ? L.slice(0, 12)
          .map(
            a =>
              `<div class="li"><span class="ib ${a[3]}">${ic(a[3] === 'b' ? 'info' : 'alert')}</span><div><div class="t">${e(unE(a[1]))}</div><small>${e(a[2])}</small></div></div>`
          )
          .join('')
      : '<p class="note">All clear.</p>'
  }</div><button class="sm" data-a="bellAll">${L.length > 12 ? `See all ${L.length} on the dashboard` : 'Open the dashboard'}</button>`;
  document.body.appendChild(p);
  const r = el.getBoundingClientRect();
  p.style.top = r.bottom + 8 + 'px';
  p.style.right = Math.max(8, innerWidth - r.right) + 'px';
}

// ---------- keys ----------
document.addEventListener('keydown', ev => {
  const k = ev.key;
  if ((ev.ctrlKey || ev.metaKey) && (k === 'k' || k === 'K')) {
    ev.preventDefault();
    if (QS) qsClose();
    else qsOpen();
    return;
  }
  if (QS) {
    if (k === 'Escape') {
      ev.preventDefault();
      qsClose();
    } else if (k === 'ArrowDown' || k === 'ArrowUp') {
      ev.preventDefault();
      const n = QS.items.length;
      if (n) QS.sel = (QS.sel + (k === 'ArrowDown' ? 1 : n - 1)) % n;
      qsDraw();
    } else if (k === 'Enter') {
      ev.preventDefault();
      qsRun(QS.sel);
    }
    return;
  }
  if (k === 'Escape') {
    const b = document.querySelector('.bellp');
    if (b) b.remove();
  }
  const t = ev.target;
  if (
    k === '/' &&
    S &&
    !ev.ctrlKey &&
    !ev.metaKey &&
    !/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) &&
    !t.isContentEditable &&
    !$('.modal')
  ) {
    ev.preventDefault();
    qsOpen();
  }
});
// A click anywhere else (another button, a form opening) closes the search panel first.
document.addEventListener(
  'click',
  ev => {
    if (QS && !ev.target.closest('.qsov')) qsClose();
  },
  true
);
document.addEventListener('click', ev => {
  const b = document.querySelector('.bellp');
  if (b && !b.contains(ev.target) && !ev.target.closest('[data-a="bellOpen"]')) b.remove();
});

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  qsOpen: () => qsOpen(),
  qsBack: (d, el, ev) => {
    if (ev.target === el) qsClose();
  },
  qsPick: d => qsRun(+d.i),
  bellOpen: (d, el) => bellOpen(el),
  bellAll: () => {
    const b = document.querySelector('.bellp');
    if (b) b.remove();
    F.attAll = 1;
    A.go({ p: 'dash' });
  },
  thNext: () => {
    const t = THEMES[(THEMES.indexOf(thGet()) + 1) % THEMES.length];
    try {
      localStorage.setItem('gtg-theme', t);
    } catch {}
    thApply();
    XS?.tint();
    toast(thLabel(t));
    render();
  }
});
