/*
 * ui/christmas.js
 * The Christmas look: falling snow, a string of twinkling lights along the top, a Santa hat on the logo,
 * hanging baubles in the page headers and a festive greeting on the dashboard.
 * It switches itself on from 1 December to 6 January. Each person can turn it off with the snowflake
 * button in the top bar (kept in localStorage gtg-xmas). Phones get fewer flakes; people who ask their
 * device for less motion get the decorations without the moving snow.
 */
const XMAS_KEY = 'gtg-xmas';
const xmasSeason = (d = new Date()) => (d.getMonth() === 11 && d.getDate() >= 1) || (d.getMonth() === 0 && d.getDate() <= 6);
const xmasPref = () => {
  try {
    return localStorage.getItem(XMAS_KEY) || '';
  } catch {
    return '';
  }
};
const xmasOn = () => xmasSeason() && xmasPref() !== 'off';
const xmasCalm = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- snow ----------
let XS = null;
function xmasSnowStart() {
  if (XS || xmasCalm()) return;
  const cv = document.createElement('canvas');
  cv.className = 'xm-snow';
  cv.setAttribute('aria-hidden', 'true');
  document.body.appendChild(cv);
  const cx = cv.getContext('2d');
  const st = { cv, cx, raf: 0, fl: [], w: 0, h: 0, last: 0 };
  const size = () => {
    const r = Math.min(2, window.devicePixelRatio || 1);
    st.w = innerWidth;
    st.h = innerHeight;
    cv.width = st.w * r;
    cv.height = st.h * r;
    cx.setTransform(r, 0, 0, r, 0, 0);
    const want = Math.round(Math.min(90, Math.max(24, (st.w * st.h) / 16000)));
    while (st.fl.length < want) st.fl.push(flake(true));
    st.fl.length = want;
  };
  const flake = any => ({
    x: Math.random() * (st.w || innerWidth),
    y: any ? Math.random() * (st.h || innerHeight) : -10,
    r: 1 + Math.random() * 2.6,
    v: 18 + Math.random() * 38,
    s: Math.random() * Math.PI * 2,
    a: 0.35 + Math.random() * 0.5
  });
  // White flakes on dark colours, pale blue ones on light colours so they still show.
  const tint = () =>
    (st.col =
      document.documentElement.dataset.theme === 'dark' ||
      (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches)
        ? '#fff'
        : '#9fb8d9');
  tint();
  st.tint = tint;
  const tick = t => {
    const dt = Math.min(0.05, (t - (st.last || t)) / 1000);
    st.last = t;
    cx.clearRect(0, 0, st.w, st.h);
    cx.fillStyle = st.col;
    for (const f of st.fl) {
      f.y += f.v * dt;
      f.s += dt * 0.9;
      f.x += Math.sin(f.s) * 12 * dt;
      if (f.y > st.h + 6) Object.assign(f, flake(false));
      cx.globalAlpha = f.a;
      cx.beginPath();
      cx.arc(f.x, f.y, f.r, 0, 6.2832);
      cx.fill();
    }
    st.raf = requestAnimationFrame(tick);
  };
  st.size = size;
  st.vis = () => {
    cancelAnimationFrame(st.raf);
    st.last = 0;
    if (!document.hidden) st.raf = requestAnimationFrame(tick);
  };
  addEventListener('resize', size);
  document.addEventListener('visibilitychange', st.vis);
  size();
  st.raf = requestAnimationFrame(tick);
  XS = st;
}
function xmasSnowStop() {
  if (!XS) return;
  cancelAnimationFrame(XS.raf);
  removeEventListener('resize', XS.size);
  document.removeEventListener('visibilitychange', XS.vis);
  XS.cv.remove();
  XS = null;
}

// ---------- lights along the top ----------
function xmasLights() {
  if (document.querySelector('.xm-lights')) return;
  const cols = ['#ef4444', '#facc15', '#22c55e', '#38bdf8', '#f97316'];
  const n = Math.ceil(Math.max(innerWidth, 1600) / 46);
  const d = document.createElement('div');
  d.className = 'xm-lights';
  d.setAttribute('aria-hidden', 'true');
  d.innerHTML =
    '<svg class="xm-wire" viewBox="0 0 100 10" preserveAspectRatio="none"><path d="M0 2 Q2.5 9 5 2 T10 2 T15 2 T20 2 T25 2 T30 2 T35 2 T40 2 T45 2 T50 2 T55 2 T60 2 T65 2 T70 2 T75 2 T80 2 T85 2 T90 2 T95 2 T100 2"/></svg>' +
    Array.from({ length: n }, (_, i) => `<i style="--c:${cols[i % cols.length]};--d:${((i * 37) % 23) / 10}s"></i>`).join('');
  document.body.appendChild(d);
}

// ---------- switching on and off ----------
function xmasApply() {
  const on = xmasOn();
  document.documentElement.classList.toggle('xmas', on);
  if (on) {
    xmasLights();
    xmasSnowStart();
  } else {
    xmasSnowStop();
    document.querySelector('.xm-lights')?.remove();
  }
}
xmasApply();

// The top bar button, shown only in the season.
const xmasBtn = () =>
  xmasSeason()
    ? `<button class="tb xm-tb${xmasOn() ? ' on' : ''}" data-a="xmasToggle" aria-pressed="${xmasOn()}" aria-label="Christmas look" title="${xmasOn() ? 'Christmas look on' : 'Christmas look off'}">${ic('snow')}</button>`
    : '';

// Baubles hanging in the page header.
const xmasBaubles = () =>
  xmasOn()
    ? `<div class="xm-baubles" aria-hidden="true">${[
        ['#ef4444', 34, 0],
        ['#facc15', 58, 0.6],
        ['#22c55e', 22, 1.2],
        ['#38bdf8', 46, 0.3]
      ]
        .map(([c, l, d], i) => `<span style="--c:${c};--l:${l}px;--d:${d}s;right:${18 + i * 34}px"><i></i></span>`)
        .join('')}</div>`
    : '';

// The line under the dashboard greeting: days to Christmas, then to New Year.
function xmasGreeting(d = new Date()) {
  if (!xmasOn()) return '';
  const y = d.getMonth() === 0 ? d.getFullYear() - 1 : d.getFullYear();
  const day = 86400000;
  const at = (m, dd, yy) => Math.ceil((new Date(yy, m, dd) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / day);
  const toXmas = at(11, 25, y),
    toNy = at(0, 1, y + 1);
  const left =
    toXmas > 1
      ? `${toXmas} days to Christmas`
      : toXmas === 1
        ? 'Christmas Eve tomorrow'
        : toXmas === 0
          ? 'Merry Christmas!'
          : toNy > 1
            ? `${toNy} days to the New Year`
            : toNy === 1
              ? 'New Year’s Eve'
              : 'Happy New Year!';
  return `<span class="xm-greet"><span class="xm-tree" aria-hidden="true">${xmasTree()}</span><span><b>Merry Christmas and a happy New Year from GTG</b><small>${left}</small></span></span>`;
}
const xmasTree = () =>
  '<svg viewBox="0 0 40 48"><path class="xm-star" d="M20 1l2.4 4.9 5.4.8-3.9 3.8.9 5.4L20 13.4l-4.8 2.5.9-5.4-3.9-3.8 5.4-.8z"/><path fill="#16a34a" d="M20 9 8 24h6L5 35h8L3 45h34L27 35h8l-9-11h6z"/><rect x="17" y="44" width="6" height="4" rx="1" fill="#92400e"/><circle class="xm-b" cx="15" cy="27" r="1.8"/><circle class="xm-b" cx="25" cy="31" r="1.8"/><circle class="xm-b" cx="12" cy="40" r="1.8"/><circle class="xm-b" cx="27" cy="41" r="1.8"/><circle class="xm-b" cx="20" cy="21" r="1.6"/></svg>';

Object.assign(A, {
  xmasToggle: () => {
    const off = xmasOn();
    try {
      localStorage.setItem(XMAS_KEY, off ? 'off' : 'on');
    } catch {}
    xmasApply();
    toast(off ? 'Christmas look off' : 'Christmas look on');
    render();
  }
});
