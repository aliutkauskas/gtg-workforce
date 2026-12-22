// Shared by the public pages (apply.html, register.html): two languages, checks before sending, smaller phone photos.
// cfg: url, need (field names), files { name: { max, need, none } }, lt (texts by data-t), say { en, lt } (messages), code,
//      check(form, say) -> [message, field] when something is wrong.
function publicForm(cfg) {
  const COMMON = {
    en: { mail: m => ` To have them deleted sooner, write to ${m}.`, need: 'Please fill in the marked fields.', mailBad: 'Check your email address.', yes: 'Please tick the box to agree.', big: n => `${n} is too big. Use a file under 10 MB.`, many: n => `Add up to ${n} files.`, sending: 'Sending…', net: 'It was not sent. Check your internet and try again.', files: n => `${n} files chosen` },
    lt: { mail: m => ` Jei norite, kad juos ištrintume anksčiau, rašykite ${m}.`, need: 'Užpildykite pažymėtus laukus.', mailBad: 'Patikrinkite el. pašto adresą.', yes: 'Pažymėkite, kad sutinkate.', big: n => `${n} per didelis. Naudokite failą iki 10 MB.`, many: n => `Pridėkite iki ${n} failų.`, sending: 'Siunčiama…', net: 'Neišsiųsta. Patikrinkite internetą ir bandykite dar kartą.', files: n => `Pasirinkta failų: ${n}` }
  };
  const TRADES = {
    en: ['Electrician', 'Cable puller', 'Welder', 'Pipe fitter', 'Carpenter', 'Scaffolder', 'Mechanical fitter', 'Site helper', 'Foreman', 'Site manager'],
    lt: ['Elektrikas', 'Kabelių klojėjas', 'Suvirintojas', 'Vamzdynų montuotojas', 'Dailidė', 'Pastolių montuotojas', 'Mechanikas montuotojas', 'Pagalbinis darbininkas', 'Meistras', 'Statybos vadovas']
  };
  const $ = s => document.querySelector(s), all = s => [...document.querySelectorAll(s)], f = $('#f');
  const T = { en: {}, lt: cfg.lt }; all('[data-t]').forEach(x => { T.en[x.dataset.t] = x.textContent });
  let lang = /^lt/i.test(navigator.language || '') ? 'lt' : 'en', co = { name: '', email: '' };
  const say = () => ({ ...COMMON[lang], ...cfg.say[lang] });
  function draw() {
    const M = say();
    document.documentElement.lang = lang; document.title = M.title + (co.name ? ' · ' + co.name : '');
    all('[data-t]').forEach(x => { x.textContent = T[lang][x.dataset.t] || T.en[x.dataset.t] });
    all('.lang button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.l === lang)));
    $('#co').textContent = co.name; $('#agree').textContent = M.agree(co.name || 'the company') + (co.email ? M.mail(co.email) : '');
    $('#trades').replaceChildren(...TRADES[lang].map(t => { const o = document.createElement('option'); o.value = t; return o }));
    Object.entries(cfg.files).forEach(([k, r]) => {
      const L = f[k].files, n = $('#n-' + k);
      n.textContent = L.length > 1 ? M.files(L.length) : L.length ? L[0].name : T[lang][r.none] || T.en[r.none];
      n.parentNode.classList.toggle('on', L.length > 0);
    });
  }
  const show = id => ['wait', 'off', 'done', 'apply'].forEach(x => { $('#' + x).hidden = x !== id });
  all('.lang button').forEach(b => b.addEventListener('click', () => { lang = b.dataset.l; draw() }));
  Object.keys(cfg.files).forEach(k => f[k].addEventListener('change', draw));
  function fail(t, el) { const x = $('#err'); x.textContent = t; x.hidden = false; if (el) { el.setAttribute('aria-invalid', 'true'); el.focus() } }
  f.addEventListener('change', () => { $('#err').hidden = true });
  // Phone photos are often over 5 MB: make them smaller before sending. Anything the phone can't read goes as it is.
  async function small(file) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 1500000) return file;
    try {
      const im = await createImageBitmap(file), k = Math.min(1, 2400 / Math.max(im.width, im.height)), c = document.createElement('canvas');
      c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .85)); return b && b.size < file.size ? new File([b], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file;
    } catch (_) { return file }
  }
  f.addEventListener('submit', async ev => {
    ev.preventDefault(); const M = say(); $('#err').hidden = true; f.querySelectorAll('[aria-invalid]').forEach(x => x.removeAttribute('aria-invalid'));
    const miss = cfg.need.filter(k => !f[k].value.trim()); miss.forEach(k => f[k].setAttribute('aria-invalid', 'true'));
    if (miss.length) return fail(M.need, f[miss[0]]);
    if (!/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(f.email.value.trim())) return fail(M.mailBad, f.email);
    const w = cfg.check && cfg.check(f, M); if (w) return fail(w[0], w[1]);
    for (const [k, r] of Object.entries(cfg.files)) {
      if (r.need && !f[k].files.length) return fail(M[r.need], f[k]);
      if (f[k].files.length > r.max) return fail(M.many(r.max), f[k]);
    }
    if (!f.agree.checked) return fail(M.yes, f.agree);
    const go = $('#go'); go.disabled = true; go.textContent = M.sending;
    try {
      const d = new FormData();
      for (const [k, v] of new FormData(f)) if (typeof v === 'string') d.append(k, v.trim());
      d.append('lang', lang); if (cfg.code) d.append('code', cfg.code());
      for (const k of Object.keys(cfg.files)) for (const x of f[k].files) { const s = await small(x); if (s.size > 10485760) throw { m: M.big(x.name) }; d.append(k, s, s.name) }
      let r; try { r = await fetch(cfg.url, { method: 'POST', body: d }) } catch (_) { throw { m: M.net } }
      const j = await r.json().catch(() => ({})); if (!r.ok) throw { m: j.message || M.net };
      show('done'); f.reset(); scrollTo(0, 0); $('#done').focus();
    } catch (x) { fail(x.m || M.net) } finally { go.disabled = false; go.textContent = T[lang].go }
  });
  draw();
  fetch(cfg.url + (cfg.code ? '?c=' + encodeURIComponent(cfg.code()) : '')).then(r => r.json()).then(j => { co = { name: String(j.name || ''), email: String(j.email || '') }; show(j.on ? 'apply' : 'off'); draw() }).catch(() => { show('off'); draw() });
}
