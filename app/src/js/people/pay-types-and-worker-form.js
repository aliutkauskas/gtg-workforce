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
// ---------- the worker form: only the fields that fit the worker ----------
// Alan, 21 Dec: pick Employee or Self-employed first; a self-employed worker sees no payroll tax fields, and an
// employee picks the country they are posted to, which opens only the fields that country needs.
const TAXL = {
  a1: 'Posted with an A1: taxed in Lithuania + daily allowance',
  fin: 'Finnish taxes (Finnish tax card)',
  lt: 'Lithuanian employee: monthly salary, paid by days worked',
  sub: 'Self-employed or subcontractor: invoices GTG'
};
// The tax profiles an employee can have in each country (the first is the usual one).
const wkTax = (ty, c) => (ty === 'sub' ? ['sub'] : c === 'LT' ? ['lt'] : c === 'FI' ? ['a1', 'fin'] : ['a1']);
// Which country a saved worker works in, when the form never asked before: their profile, then their project.
function wkCountry(w) {
  if (w.workC) return w.workC;
  const t = profOf(w);
  if (t === 'lt') return 'LT';
  if (t === 'fin') return 'FI';
  const p = by('projects', w.projectId),
    c = p && p.country && p.country !== 'other' ? p.country : '';
  return c && (t === 'sub' || c !== 'LT') ? c : t === 'a1' ? 'FI' : '';
}
const wkVals = cur =>
  cur
    ? { ...cur, taxProfile: profOf(cur), wType: profOf(cur) === 'sub' ? 'sub' : 'emp', workC: wkCountry(cur) }
    : { taxProfile: 'a1', wType: 'emp', workC: '' };
// Each field that depends on the worker: shown only when its rule says so (ty emp|sub, c country, v tax profile).
const WK_SHOW = {
  workC: x => !!x.ty,
  taxProfile: x => x.ty === 'emp' && x.c === 'FI',
  finTaxRate: x => x.v === 'fin',
  a1Gross: x => x.v === 'a1',
  dnRate: x => x.v === 'a1',
  npd: x => x.v === 'a1' || x.v === 'lt',
  profCode: x => x.v === 'a1' || x.v === 'lt',
  pension3: x => x.v === 'a1' || x.v === 'lt',
  contractType: x => x.ty === 'emp',
  payType: x => x.v !== 'lt',
  sodraNo: x => x.ty === 'emp',
  a1No: x => x.v === 'a1',
  a1Expiry: x => x.v === 'a1',
  kvGroup: x => x.ty === 'emp' && x.c === 'AT',
  atSv: x => x.c === 'AT',
  fiTaxNo: x => x.c === 'FI',
  fiHetu: x => x.c === 'FI',
  valttiNo: x => x.c === 'FI',
  valttiExpiry: x => x.c === 'FI',
  ivNo: x => x.ty === 'sub',
  vatNo: x => x.ty === 'sub',
  vatMode: x => x.ty === 'sub',
  selfReg: x => x.ty === 'sub',
  foreignTaxNo: x => x.ty === 'sub'
};
function profToggle() {
  const tp = $('#fld-taxProfile'),
    f = $('#mf');
  if (!tp || !f) return;
  const ty = (f.querySelector('input[name="wType"]:checked') || {}).value || '';
  const cs = $('#fld-workC'),
    c = cs ? cs.value : '';
  if (ty) {
    // The tax choices that fit this type and country; with only one, it is set and the field stays out of sight.
    const ok = wkTax(ty, c);
    if (tp.dataset.ok !== ok.join()) {
      const was = tp.value;
      tp.innerHTML = ok.map(k => `<option value="${k}">${e(TAXL[k])}</option>`).join('');
      tp.value = ok.includes(was) ? was : ok[0];
      tp.dataset.ok = ok.join();
      i18nWalk(tp);
    }
    const cl = f.querySelector('label[for="fld-workC"]');
    if (cl && cl.firstChild && cl.firstChild.nodeType === 3)
      cl.firstChild.textContent = i18nT(ty === 'sub' ? 'Country they work in' : 'Country they are posted to');
  }
  const x = { ty, c, v: !ty || c || ty === 'sub' ? tp.value : '' };
  Object.entries(WK_SHOW).forEach(([k, ok]) => {
    const l = f.querySelector(`label[for="fld-${k}"]`);
    // Until the country is picked, only the type and the country show: the rest opens once they are known.
    if (l) l.classList.toggle('fx', !!ty && (k === 'workC' ? !ok(x) : !c || !ok(x)));
  });
  f.querySelectorAll(':scope>h3.fh').forEach(h => {
    const L = [];
    let n = h.nextElementSibling;
    while (n && !n.matches('h3.fh,.foot')) {
      if (n.matches('label,fieldset')) L.push(n);
      n = n.nextElementSibling;
    }
    h.classList.toggle('fx', L.length > 0 && L.every(x => x.classList.contains('fx')));
    // A part that only this worker's type or country brings opens by itself.
    if (
      h._L &&
      ty &&
      L.length &&
      L.every(y => WK_SHOW[(y.getAttribute('for') || '').slice(4)]) &&
      !h.classList.contains('fx') &&
      h.getAttribute('aria-expanded') !== 'true'
    ) {
      h.setAttribute('aria-expanded', 'true');
      h._L.forEach(y => y.classList.remove('fc'));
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
  if (ev.target.id === 'fld-taxProfile' || ev.target.id === 'fld-workC' || ev.target.name === 'wType') profToggle();
  // Picking a project abroad fills in the country when it is still empty.
  if (ev.target.id === 'fld-projectId' && $('#fld-workC') && !$('#fld-workC').value) {
    const p = by('projects', ev.target.value);
    if (p && p.country && p.country !== 'other' && SITE_CTRY.includes(p.country)) {
      $('#fld-workC').value = p.country;
      profToggle();
    }
  }
});
