/*
 * signin/mimic.js
 * The electrical mimic on the sign-in page (an illustration with made-up values).
 */
// ---------- sign-in: data hall mimic (illustration, simulated values) ----------
const MM = { it: 1.84, pue: 1.27, air: 22.4, ua: 46, ub: 44 };
function dcMimic() {
  const rk = [];
  for (let i = 0; i < 8; i++) {
    const x = 46 + i * 60;
    rk.push(
      `<rect class="rk" x="${x}" y="318" width="44" height="132" rx="5"/>${[0, 1, 2, 3, 4, 5, 6, 7].map(j => `<rect class="rl" x="${x + 7}" y="${330 + j * 14}" width="22" height="6" rx="2"/><circle class="led${(i * 3 + j) % 7 === 0 ? ' c' : (i * 5 + j) % 23 === 0 ? ' a' : ''}" cx="${x + 35}" cy="${333 + j * 14}" r="2.4" style="animation-delay:-${((i * 7 + j * 3) % 17) / 7}s;animation-duration:${1.2 + ((i + j) % 5) * 0.35}s"/>`).join('')}<path class="w" d="M${x + 12} 294V318"/><path class="w" d="M${x + 32} 304V318"/><path class="fl" d="M${x + 12} 294V318" style="animation-delay:-${i * 0.2}s"/><path class="fl b" d="M${x + 32} 304V318" style="animation-delay:-${i * 0.27}s"/>`
    );
  }
  const ub = (x, v, id) =>
    `<rect class="ubar" x="${x}" y="238" width="96" height="6" rx="3"/><rect class="ufill" id="${id}" x="${x}" y="238" width="${v * 0.96}" height="6" rx="3"/>`;
  return `<aside class="sgmim" aria-label="Illustration of a data hall power and cooling mimic"><div class="mmh"><div><h2>Data hall A · power and cooling</h2><small>2N supply, 8 racks, in-row cooling</small></div><span class="mmst"><i></i>All systems normal</span></div>
 <svg class="mmsvg" viewBox="0 0 560 470" role="img" aria-label="Single-line diagram: two grid feeds, transformers, UPS A and B, busbars and a rack row">
 <rect class="box on" x="58" y="8" width="128" height="34" rx="8"/><text class="tl" x="122" y="30" text-anchor="middle">Grid A · 10 kV</text>
 <rect class="box on" x="374" y="8" width="128" height="34" rx="8"/><text class="tl" x="438" y="30" text-anchor="middle">Grid B · 10 kV</text>
 <path class="w" d="M122 42V96M438 42V96M122 150V222M438 150V222"/><path class="fl" d="M122 42V96M122 150V222"/><path class="fl b" d="M438 42V96M438 150V222"/>
 <circle cx="122" cy="110" r="15" fill="none" stroke="#2a4b7a" stroke-width="2"/><circle cx="122" cy="134" r="15" fill="none" stroke="#2a4b7a" stroke-width="2"/><text x="98" y="126" text-anchor="end">TX1</text>
 <circle cx="438" cy="110" r="15" fill="none" stroke="#2a4b7a" stroke-width="2"/><circle cx="438" cy="134" r="15" fill="none" stroke="#2a4b7a" stroke-width="2"/><text x="462" y="126">TX2</text>
 <circle cx="280" cy="112" r="24" class="box"/><text class="tl" x="280" y="117" text-anchor="middle">G1</text><text x="280" y="152" text-anchor="middle">Standby</text>
 <path class="sb" d="M256 112H150M304 112H410"/>
 <rect class="box on" x="66" y="200" width="112" height="56" rx="10"/><text class="tl" x="78" y="222">UPS A</text><text class="tv" x="166" y="222" text-anchor="end" id="mm-ua">${MM.ua}%</text>${ub(74, MM.ua, 'mm-uab')}
 <rect class="box on" x="382" y="200" width="112" height="56" rx="10"/><text class="tl" x="394" y="222">UPS B</text><text class="tv" x="482" y="222" text-anchor="end" id="mm-ub">${MM.ub}%</text>${ub(390, MM.ub, 'mm-ubb')}
 <path class="w" d="M122 256V294M438 256V304M40 294H520M40 304H520"/><path class="fl" d="M122 256V294"/><path class="fl b" d="M438 256V304"/><path class="fl s" d="M122 294H40M122 294H520"/><path class="fl b s" d="M438 304H40M438 304H520"/>
 <text x="524" y="292">A</text><text x="524" y="310">B</text>
 <g transform="translate(250 196)"><rect class="box" x="0" y="0" width="60" height="60" rx="10"/><g class="fan"><path d="M30 18c5 0 6 7 0 12-6-5-5-12 0-12zM42 30c0 5-7 6-12 0 5-6 12-5 12 0zM30 42c-5 0-6-7 0-12 6 5 5 12 0 12zM18 30c0-5 7-6 12 0-5 6-12 5-12 0z" fill="#22d3ee" opacity=".85"/></g><text x="30" y="78" text-anchor="middle">CRAH 1</text></g>
 ${rk.join('')}</svg>
 <div class="mmr"><div><small>IT load</small><b id="mm-it">${MM.it.toFixed(2)}<span>MW</span></b></div><div><small>PUE</small><b id="mm-pue">${MM.pue.toFixed(2)}</b></div><div><small>Supply air</small><b id="mm-air">${MM.air.toFixed(1)}<span>°C</span></b></div><div><small>Racks online</small><b>8<span>/ 8</span></b></div></div>
 <p class="mmcap">Illustration of the systems our engineers install and test. Values are simulated.</p></aside>`;
}
setInterval(() => {
  if (!document.getElementById('mm-it')) return;
  const j = (v, d, lo, hi) => Math.min(hi, Math.max(lo, v + (Math.random() - 0.5) * d));
  MM.it = j(MM.it, 0.04, 1.7, 1.98);
  MM.pue = j(MM.pue, 0.01, 1.22, 1.32);
  MM.air = j(MM.air, 0.2, 21.6, 23.4);
  MM.ua = Math.round(j(MM.ua, 3, 38, 58));
  MM.ub = Math.round(j(MM.ub, 3, 38, 58));
  const st = (id, h) => {
    const x = document.getElementById(id);
    if (x) x.innerHTML = h;
  };
  st('mm-it', MM.it.toFixed(2) + '<span>MW</span>');
  st('mm-pue', MM.pue.toFixed(2));
  st('mm-air', MM.air.toFixed(1) + '<span>°C</span>');
  [
    ['ua', MM.ua],
    ['ub', MM.ub]
  ].forEach(([k, v]) => {
    const t = document.getElementById('mm-' + k);
    if (t) t.textContent = v + '%';
    const b = document.getElementById('mm-' + k + 'b');
    if (b) b.setAttribute('width', v * 0.96);
  });
}, 2000);
