/*
 * signin/background.js
 * The animated data hall behind the sign-in page.
 */
// ---------- sign-in background: a data hall aisle with racks, cables and blinking lights ----------
const DCBG = {};
const dcPort = () => false;
function dcBg() {
  const pt = dcPort() ? 1 : 0;
  if (DCBG[pt]) return DCBG[pt];
  const WL = pt ? [548, 1052] : [-120, 1720],
    TR = pt
      ? [
          [600, -40],
          [690, -10],
          [850, -10],
          [940, -40]
        ]
      : [
          [180, -40],
          [420, -10],
          [1180, -10],
          [1420, -40]
        ],
    FS = pt ? [600, 1000] : [60, 1540],
    DO = pt ? 70 : 300;
  const VX = 800,
    VY = 455,
    k = 0.42,
    N = 11,
    sc = z => 1 / (1 + k * z);
  const P = (X, Y, z) => {
    const t = sc(z);
    return [VX + (X - VX) * t, VY + (Y - VY) * t];
  };
  const f = n => n.toFixed(1);
  const out = [];
  let leds = [];
  let seed = 7;
  const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  // floor and ceiling grid
  const fl = [],
    cl = [];
  for (let X = -600; X <= 2200; X += 160) {
    const a = P(X, 1080, 0),
      b = P(X, 1080, N);
    fl.push(`M${f(a[0])} ${f(a[1])}L${f(b[0])} ${f(b[1])}`);
  }
  for (let z = 0; z <= N; z += 0.5) {
    const a = P(-200, 1080, z),
      b = P(1800, 1080, z);
    fl.push(`M${f(a[0])} ${f(a[1])}L${f(b[0])} ${f(b[1])}`);
  }
  out.push(`<path class="dcf" d="${fl.join('')}"/>`);
  // racks, both sides
  WL.map((X, i) => [X, i ? -1 : 1]).forEach(([X, side]) => {
    for (let j = 0; j < N; j++) {
      const z0 = j + 0.06,
        z1 = j + 0.94;
      const a = P(X, 40, z0),
        b = P(X, 40, z1),
        c = P(X, 1040, z1),
        d = P(X, 1040, z0);
      out.push(
        `<path class="dcr" d="M${f(a[0])} ${f(a[1])}L${f(b[0])} ${f(b[1])}L${f(c[0])} ${f(c[1])}L${f(d[0])} ${f(d[1])}Z"/>`
      );
      out.push(`<path class="dce" d="M${f(b[0])} ${f(b[1])}L${f(c[0])} ${f(c[1])}"/>`);
      const U = 16,
        ul = [];
      for (let u = 1; u < U; u++) {
        const y = 40 + (1000 * u) / U;
        const p = P(X, y, z0 + 0.05),
          q = P(X, y, z1 - 0.05);
        ul.push(`M${f(p[0])} ${f(p[1])}L${f(q[0])} ${f(q[1])}`);
      }
      out.push(`<path class="dcu" d="${ul.join('')}"/>`);
      for (let u = 0; u < U; u++) {
        const y = 40 + (1000 * (u + 0.5)) / U;
        const zz = z0 + (z1 - z0) * 0.82;
        const p = P(X, y, zz);
        const r = Math.max(1.1, 5.5 * sc(zz));
        const v = rnd();
        const cls = v < 0.07 ? 'a' : v < 0.32 ? 'c' : v < 0.4 ? 'b' : '';
        leds.push(
          `<circle class="dcl ${cls}" cx="${f(p[0])}" cy="${f(p[1])}" r="${f(r)}" style="animation-duration:${(1 + rnd() * 2.6).toFixed(2)}s;animation-delay:-${(rnd() * 3).toFixed(2)}s"/>`
        );
        if (rnd() < 0.35) {
          const zz2 = z0 + (z1 - z0) * 0.7;
          const p2 = P(X, y, zz2);
          leds.push(
            `<circle class="dcl g" cx="${f(p2[0])}" cy="${f(p2[1])}" r="${f(r * 0.8)}" style="animation-duration:${(0.6 + rnd() * 1.4).toFixed(2)}s;animation-delay:-${(rnd() * 2).toFixed(2)}s"/>`
          );
        }
      }
    }
  });
  out.push(leds.join(''));
  // floor light strips along the aisle, pulses run towards the viewer
  FS.forEach((X, i) => {
    const a = P(X, 1070, 0),
      b = P(X, 1070, N);
    out.push(`<path class="dcs" d="M${f(a[0])} ${f(a[1])}L${f(b[0])} ${f(b[1])}"/>`);
    [0, 1].forEach(c =>
      out.push(
        `<path class="dcc dcrev" pathLength="1000" d="M${f(b[0])} ${f(b[1])}L${f(a[0])} ${f(a[1])}" style="animation-duration:${(3.2 + c * 1.3 + i * 0.4).toFixed(2)}s;animation-delay:-${(c * 1.7 + i).toFixed(2)}s"/>`
      )
    );
  });
  // overhead cable trays with light running along the cables
  const tr = TR;
  const cab = [];
  tr.forEach(([X, Y], i) => {
    const a = P(X, Y, 0),
      b = P(X, Y, N);
    cab.push([a, b, i]);
    const a2 = P(X + 60, Y, 0),
      b2 = P(X + 60, Y, N);
    out.push(
      `<path class="dct" d="M${f(a[0])} ${f(a[1])}L${f(b[0])} ${f(b[1])}M${f(a2[0])} ${f(a2[1])}L${f(b2[0])} ${f(b2[1])}"/>`
    );
  });
  cab.forEach(([a, b, i]) => {
    for (let c = 0; c < 3; c++) {
      const o = c * 18 + 12;
      const p = [a[0] + o * (i < 2 ? 1 : -1) * 0.0 + o, a[1]],
        q = [b[0] + o * sc(N), b[1]];
      out.push(
        `<path class="dcc${c === 1 ? ' b' : ''}" pathLength="1000" d="M${f(p[0])} ${f(p[1])}L${f(q[0])} ${f(q[1])}" style="animation-duration:${(2.4 + c * 0.9 + i * 0.3).toFixed(2)}s;animation-delay:-${(i * 0.7 + c * 0.5).toFixed(2)}s"/>`
      );
    }
  });
  // cables dropping into the racks
  const dr = [];
  WL.forEach((X, ii) => {
    for (let j = 0; j < N; j += 2) {
      const z = j + 0.5;
      const a = P(X + (ii ? -DO : DO), -10, z),
        b = P(X, 40, z);
      dr.push(`M${f(a[0])} ${f(a[1])}Q${f(b[0])} ${f(a[1])} ${f(b[0])} ${f(b[1])}`);
    }
  });
  out.push(`<path class="dcd" d="${dr.join('')}"/>`);
  DCBG[pt] = `<svg class="dcbg" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs>
 <radialGradient id="dcg" cx=".5" cy=".455" r=".5"><stop offset="0" stop-color="#22d3ee" stop-opacity=".55"/><stop offset=".25" stop-color="#2563eb" stop-opacity=".25"/><stop offset="1" stop-color="#071528" stop-opacity="0"/></radialGradient>
 <radialGradient id="dcv" cx=".5" cy=".5" r=".75"><stop offset=".35" stop-color="#040c18" stop-opacity="0"/><stop offset="1" stop-color="#040c18" stop-opacity=".85"/></radialGradient>
 <linearGradient id="dcfl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#22d3ee" stop-opacity=".22"/><stop offset="1" stop-color="#22d3ee" stop-opacity="0"/></linearGradient></defs>
 <rect width="1600" height="1000" fill="#050f1f"/><ellipse cx="800" cy="455" rx="520" ry="300" fill="url(#dcg)"/>
 ${out.join('')}<path class="dcsweep" d="M800 455L640 1000H960Z" fill="url(#dcfl)"/>
 <rect width="1600" height="1000" fill="url(#dcv)"/></svg>`;
  return DCBG[pt];
}
let dcLast = null;
addEventListener('resize', () => {
  if (S) return;
  const p = dcPort();
  if (dcLast !== null && p !== dcLast) render();
  dcLast = p;
});
