/*
 * people/pay-types-and-worker-form.js
 * Pay types (hour, day, month), and the worker form: fields per worker type and parts that start folded.
 */
// ---------- pay types ----------
const PAYT = { hourly: 'Hourly rate', daily: 'Day rate', monthly: 'Monthly salary' };
const payT = w => (w && w.payType) || 'hourly';
function payTxt(wid, pid) {
  const w = by('workers', wid);
  const t = payT(w);
  if (t === 'monthly') return eur(+w.salary || 0) + '/month';
  const rt = rateOf(wid, pid || w?.projectId);
  return t === 'daily' ? eur(rt.payDay) + '/day' : eur(rt.pay) + '/h';
}
function payToggle() {
  const s = $('#fld-payType');
  if (!s) return;
  const v = s.value;
  const tp = $('#fld-taxProfile'),
    lt = !!tp && tp.value === 'lt';
  [
    ['wage', 'hourly'],
    ['dayRate', 'daily'],
    ['salary', 'monthly']
  ].forEach(([k, t]) => {
    const l = document.querySelector(`label[for="fld-${k}"]`);
    if (l) l.style.display = v === t || (k === 'salary' && lt) ? '' : 'none';
  });
}
const PROF_F = {
  finTaxRate: ['fin'],
  a1Gross: ['a1'],
  dnRate: ['a1'],
  npd: ['a1', 'lt'],
  profCode: ['a1', 'lt'],
  pension3: ['a1', 'lt'],
  ivNo: ['sub'],
  vatNo: ['sub'],
  vatMode: ['sub'],
  selfReg: ['sub'],
  foreignTaxNo: ['sub']
};
function profToggle() {
  const tp = $('#fld-taxProfile'),
    f = $('#mf');
  if (!tp || !f) return;
  const v = tp.value;
  Object.entries(PROF_F).forEach(([k, ok]) => {
    const l = f.querySelector(`label[for="fld-${k}"]`);
    if (l) l.classList.toggle('fx', !!v && !ok.includes(v));
  });
  f.querySelectorAll(':scope>h3.fh').forEach(h => {
    const L = [];
    let n = h.nextElementSibling;
    while (n && !n.matches('h3.fh,.foot')) {
      if (n.matches('label,fieldset')) L.push(n);
      n = n.nextElementSibling;
    }
    h.classList.toggle('fx', L.length > 0 && L.every(x => x.classList.contains('fx')));
    if (
      h._L &&
      v &&
      L.length &&
      L.every(x => PROF_F[(x.getAttribute('for') || '').slice(4)]) &&
      !h.classList.contains('fx') &&
      h.getAttribute('aria-expanded') !== 'true'
    ) {
      h.setAttribute('aria-expanded', 'true');
      h._L.forEach(x => x.classList.remove('fc'));
    }
  });
  payToggle();
}
// Long forms: a part with nothing in it and nothing required starts folded, one click opens it.
function secFold() {
  const f = $('#mf');
  if (!f) return;
  const hs = [...f.querySelectorAll(':scope>h3.fh')];
  if (hs.length < 5) return;
  hs.forEach((h, i) => {
    const L = [];
    let n = h.nextElementSibling;
    while (n && !n.matches('h3.fh,.foot')) {
      if (n.matches('label,fieldset')) L.push(n);
      n = n.nextElementSibling;
    }
    const used = L.some(x =>
      [...x.querySelectorAll('input,select,textarea')].some(
        c =>
          c.required ||
          (c.type === 'checkbox'
            ? c.checked
            : c.type === 'file'
              ? false
              : c.tagName === 'SELECT'
                ? c.selectedIndex > 0
                : String(c.value || '').trim() !== '')
      )
    );
    h.classList.add('fold');
    h.tabIndex = 0;
    h.setAttribute('role', 'button');
    h._L = L;
    const set = o => {
      h.setAttribute('aria-expanded', o ? 'true' : 'false');
      L.forEach(x => x.classList.toggle('fc', !o));
    };
    set(i === 0 || used);
  });
}
document.addEventListener('click', ev => {
  const h = ev.target.closest && ev.target.closest('#mf>h3.fold');
  if (!h || !h._L) return;
  const o = h.getAttribute('aria-expanded') !== 'true';
  h.setAttribute('aria-expanded', o ? 'true' : 'false');
  h._L.forEach(x => x.classList.toggle('fc', !o));
  if (o) {
    const c = h._L.map(x => x.querySelector('input,select,textarea')).find(Boolean);
    c && c.focus();
  }
});
document.addEventListener('keydown', ev => {
  if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches && ev.target.matches('#mf>h3.fold')) {
    ev.preventDefault();
    ev.target.click();
  }
});
document.addEventListener('change', ev => {
  if (ev.target.id === 'fld-payType') payToggle();
  if (ev.target.id === 'fld-taxProfile') profToggle();
});
