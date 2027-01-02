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
// The same for the office: a posted worker is paid a salary and a daily allowance, so an hourly or day rate says nothing.
const payOff = (wid, pid) => {
  const w = by('workers', wid);
  return profOf(w) === 'a1' ? eur(a1Avg(w).gross) + '/month' : payTxt(wid, pid);
};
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
// Alan, 21 Dec: pick Employee, Posted worker (A1) or Self-employed first; a self-employed worker sees no payroll tax
// fields, and the country they work in opens only the fields that country needs.
const TAXL = {
  a1: 'Posted with an A1 certificate, plus a daily allowance',
  fin: 'Finnish taxes (Finnish tax card)',
  lt: 'Employee: monthly salary, paid by days worked',
  std: 'Employee: tax and contributions of the country they are employed in',
  sub: 'Self-employed or subcontractor: invoices GTG'
};
// The tax profile each type has: posted workers carry an A1; employees are on the payroll of their country.
const wkTax = (ty, c) => (ty === 'sub' ? ['sub'] : ty === 'posted' ? ['a1'] : !c || CP_OWN[c] ? [CP_OWN[c] || 'lt'] : ['std']);
// The countries each type can pick: payroll runs in every country; posting is abroad.
const wkCtry = ty =>
  ty === 'emp'
    ? [
        ...Object.keys(CP_OWN),
        ...actryOpts()
          .map(x => x[0])
          .filter(c => !CP_OWN[c])
      ]
    : ty === 'posted'
      ? SITE_CTRY.filter(c => c !== HOME_C)
      : SITE_CTRY;
const WK_CL = { emp: 'Country they are employed in', posted: 'Country they are posted to', sub: 'Country they work in' };
const wkTy = t => (t === 'sub' ? 'sub' : t === 'a1' ? 'posted' : 'emp');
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
    ? { ...cur, taxProfile: profOf(cur), wType: wkTy(profOf(cur)), workC: wkCountry(cur) }
    : coIsLT(coDef())
      ? { taxProfile: 'a1', wType: 'posted', workC: '' }
      : { taxProfile: CP_OWN[coCtry(coDef())] || 'std', wType: 'emp', workC: coCtry(coDef()) };
// Each field that depends on the worker: shown only when its rule says so (ty emp|sub, c country, v tax profile).
const WK_SHOW = {
  workC: x => !!x.ty,
  taxProfile: () => false,
  finTaxRate: x => x.v === 'fin',
  taxPct: x => x.v === 'std',
  a1Gross: x => x.v === 'a1',
  dnRate: x => x.v === 'a1',
  npd: x => x.v === 'a1' || x.v === 'lt',
  profCode: x => x.v === 'a1' || x.v === 'lt',
  pension3: x => x.v === 'a1' || x.v === 'lt',
  contractType: x => x.ty !== 'sub',
  payType: x => x.v !== 'lt',
  sodraNo: x => x.ty !== 'sub' && x.v !== 'std',
  a1No: x => x.v === 'a1',
  a1Expiry: x => x.v === 'a1',
  kvGroup: x => x.ty !== 'sub' && x.c === 'AT',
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
  // Posting with an A1 is paid by Lithuanian rules, so only a Lithuanian company offers it; others use country payroll.
  const cf = $('#fld-co'),
    po = f.querySelector('input[name="wType"][value="posted"]');
  if (po && cf) {
    const ok = coIsLT(cf.value);
    po.closest('label').style.display = ok ? '' : 'none';
    if (!ok && po.checked) f.querySelector('input[name="wType"][value="emp"]').checked = true;
  }
  const ty = (f.querySelector('input[name="wType"]:checked') || {}).value || '';
  const cs = $('#fld-workC');
  let c = cs ? cs.value : '';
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
    if (cl && cl.firstChild && cl.firstChild.nodeType === 3) cl.firstChild.textContent = i18nT(WK_CL[ty] || WK_CL.posted);
    // Only the countries that fit the type; a country that no longer fits is cleared, so it must be picked again.
    const cl2 = wkCtry(ty);
    if (cs && cs.dataset.ok !== cl2.join()) {
      const was = cs.value;
      cs.innerHTML = opt(
        cl2.map(k => [k, ctryName(k)]),
        cl2.includes(was) ? was : '',
        'Choose the country'
      );
      cs.dataset.ok = cl2.join();
      i18nWalk(cs);
    }
    // A posted worker's contract is a posting, unless the office already chose another.
    const ct = $('#fld-contractType');
    if (ct && ty === 'posted' && !ct.value) ct.value = 'Posted worker';
  }
  c = cs ? cs.value : '';
  const x = { ty, c, v: !ty || c || ty === 'sub' ? tp.value : '' };
  Object.entries(WK_SHOW).forEach(([k, ok]) => {
    const l = f.querySelector(`label[for="fld-${k}"]`);
    // Until the country is picked, only the type and the country show: the rest opens once they are known.
    if (l) l.classList.toggle('fx', !ty || (k === 'workC' ? !ok(x) : !c || !ok(x)));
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
  // Another employer: an employee is employed in that company's country, unless the office picks another.
  if (ev.target.id === 'fld-co' && $('#fld-workC')) {
    profToggle();
    const k = coCtry(ev.target.value),
      c = $('#fld-workC');
    if (
      (document.querySelector('#mf input[name="wType"]:checked') || {}).value === 'emp' &&
      [...c.options].some(o => o.value === k)
    )
      c.value = k;
    profToggle();
  }
  // Picking a project abroad fills in the country when it is still empty.
  if (ev.target.id === 'fld-projectId' && $('#fld-workC') && !$('#fld-workC').value) {
    const p = by('projects', ev.target.value);
    if (p && p.country && p.country !== 'other' && SITE_CTRY.includes(p.country)) {
      $('#fld-workC').value = p.country;
      profToggle();
    }
  }
});
