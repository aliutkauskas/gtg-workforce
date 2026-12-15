/*
 * site/site-rules.js
 * Site rules: what each worker needs before going to a site.
 */
// ---------- site rules: what each worker needs before going to a site ----------
const REQS = {
  a1: ['A1 certificate', 'assign'],
  valtti: ['Valtti card', 'assign'],
  fiTax: ['Finnish tax number', 'assign'],
  zko3: ['ZKO3 notification', 'start'],
  induction: ['Site induction', 'start']
};
const reqSuggest = p =>
  p.country === 'FI' ? ['a1', 'valtti', 'fiTax', 'induction'] : p.country === 'AT' ? ['a1', 'zko3', 'induction'] : ['induction'];
const reqLbl = k => (REQS[k] || [String(k).slice(4)])[0];
const rL = L => L.map(x => i18nT(x.l)).join(', ');
function compl(w, p) {
  const rq = (p && p.reqs) || [];
  if (!w || !rq.length) return [];
  const cl = (w.clear || {})[p.id] || {};
  const soon = addDays(today, 14);
  return rq.map(k => {
    let ok = false,
      why = '',
      exp = '';
    if (k === 'a1') {
      ok = !!w.a1No && !!w.a1Expiry && w.a1Expiry >= today;
      exp = w.a1Expiry;
      why = !w.a1No ? 'no A1 number' : !w.a1Expiry ? 'no valid-until date' : 'expired ' + fd(w.a1Expiry);
    } else if (k === 'valtti') {
      ok = !!w.valttiNo && !!w.valttiExpiry && w.valttiExpiry >= today;
      exp = w.valttiExpiry;
      why = !w.valttiNo ? 'no card number' : !w.valttiExpiry ? 'no valid-until date' : 'expired ' + fd(w.valttiExpiry);
    } else if (k === 'fiTax') {
      ok = /^\d{12}$/.test(String(w.fiTaxNo || '').replace(/\s/g, ''));
      why = w.fiTaxNo ? 'not 12 digits' : 'missing';
    } else if (k === 'zko3') {
      ok = !!cl.zko3;
      why = 'not filed yet';
    } else if (k === 'induction') {
      ok = !!cl.ind;
      why = 'not done yet';
    } else if (String(k).startsWith('doc:')) {
      const t = k.slice(4).trim().toLowerCase();
      const ds = D.docs.filter(
        d =>
          d.workerId === w.id &&
          [d.title, d.type].some(
            x =>
              String(x || '')
                .trim()
                .toLowerCase() === t
          )
      );
      const good = ds
        .filter(d => d.status === 'approved' && (!d.expires || d.expires >= today))
        .sort((a, b) => String(b.expires || '9999').localeCompare(String(a.expires || '9999')))[0];
      ok = !!good;
      exp = good && good.expires;
      why = !ds.length
        ? 'not uploaded'
        : ds.some(d => d.status !== 'approved' && (!d.expires || d.expires >= today))
          ? 'waiting for approval'
          : 'expired';
    }
    const when = (REQS[k] || [0, 'assign'])[1];
    const late = ok && exp && p.end && exp < p.end && (k === 'a1' || k === 'valtti');
    return {
      k,
      l: reqLbl(k),
      when,
      ok,
      why: ok ? '' : why,
      warn: ok && exp && exp < soon ? 'expires ' + fd(exp) : late ? 'ends ' + fd(exp) + ', before the project ends' : '',
      cl
    };
  });
}
const cleared = (w, p) => compl(w, p).every(x => x.ok);
const assignMiss = (cur, rec) => {
  if (!rec.projectId || rec.status === 'inactive' || (cur && cur.projectId === rec.projectId)) return [];
  const p = by('projects', rec.projectId);
  return compl({ ...rec, id: rec.id }, p).filter(x => !x.ok && x.when === 'assign');
};
function compBlock(rec, miss, back, force) {
  const p = by('projects', rec.projectId);
  modal(`<h2>${e(wn(rec))} can't go to ${e(p.name)} yet</h2><p class="note">This site needs these before anyone is assigned:</p><div class="hock sm">${miss.map(x => `<div><span class="hoi"></span><span><b>${e(x.l)}</b><small>${e(x.why)}</small></span></div>`).join('')}</div><p class="note">Add them on the worker's profile, or change the site rules on Projects & clients.</p>
 <div class="foot" style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:16px">${S.role === 'superadmin' ? `<button class="no" data-a="compForce" style="margin-right:auto">Assign anyway</button>` : ''}<button class="pri" data-a="compBack">Back to the form</button></div>`);
  CB = { back, force };
}
let CB = null;
function compSec(w, p, sec) {
  const C = compl(w, p);
  const bad = C.filter(x => !x.ok).length;
  const m = perm('workers.edit');
  const cl = (w.clear || {})[p.id] || {};
  return sec(
    'Site rules · ' + e(p.name),
    bad ? `<span class="pill r">${bad} missing</span>` : '<span class="pill g">Cleared</span>',
    `<div class="hock sm">${C.map(x => `<div class="${x.ok ? 'ok' : ''}"><span class="hoi">${x.ok ? ic('check') : ''}</span><span><b>${e(x.l)}</b><small>${x.ok ? (x.k === 'induction' ? 'done ' + fd(cl.ind) + (cl.indBy ? ' · ' + e(cl.indBy) : '') : x.k === 'zko3' ? 'ref. ' + e(cl.zko3) + (cl.zko3On ? ' · ' + fd(cl.zko3On) : '') : x.warn ? `<span class="neg">${e(x.warn)}</span>` : 'valid') : e(x.why) + (x.when === 'start' ? ' · needed before the first shift' : '')}</small></span></div>`).join('')}</div>
 ${m && (p.reqs || []).some(k => k === 'induction' || k === 'zko3') ? `<div class="acts" style="justify-content:flex-start;margin-top:10px">${(p.reqs || []).includes('induction') ? `<button class="sm" data-a="clrInd" data-id="${e(w.id)}">${cl.ind ? 'Change induction' : 'Record induction'}</button>` : ''}${(p.reqs || []).includes('zko3') ? `<button class="sm" data-a="clrZko" data-id="${e(w.id)}">${cl.zko3 ? 'Change ZKO3' : 'Add ZKO3 reference'}</button>` : ''}</div>` : ''}`
  );
}
function reqForm(p) {
  const cur = p.reqs || reqSuggest(p);
  const docs = (p.reqs || []).filter(k => String(k).startsWith('doc:')).map(k => k.slice(4));
  const known = [...new Set(D.docs.map(d => d.title).filter(Boolean))].sort().slice(0, 40);
  form(
    'Site rules · ' + p.name,
    [
      {
        k: 'std',
        t: 'checks',
        l: 'Every worker on this site needs',
        o: Object.entries(REQS).map(([k, v]) => [k, v[0] + (v[1] === 'start' ? ' (before the first shift)' : '')]),
        full: 1
      },
      {
        k: 'docs',
        t: 'textarea',
        l: 'Documents they need, one per line (matched to the document title or type, must be approved and in date)',
        full: 1,
        rows: 3,
        hint: known.length ? 'Titles in use: ' + known.slice(0, 8).join(', ') + (known.length > 8 ? '…' : '') : ''
      }
    ],
    { std: cur.filter(k => REQS[k]), docs: docs.join('\n') },
    o => {
      const R = [
        ...o.std,
        ...String(o.docs || '')
          .split('\n')
          .map(x => x.trim())
          .filter(Boolean)
          .map(x => 'doc:' + x)
      ];
      put('projects', { ...p, reqs: R });
      const bad = D.workers.filter(w => w.projectId === p.id && w.status !== 'inactive' && !cleared(w, { ...p, reqs: R })).length;
      toast(
        bad
          ? `Site rules saved. ${bad} worker${bad > 1 ? 's' : ''} on this site ${bad > 1 ? 'miss' : 'misses'} something.`
          : 'Site rules saved'
      );
    }
  );
}
const startBlock = w => {
  const p = by('projects', w.projectId);
  return compl(w, p).filter(x => !x.ok && x.when === 'start');
};

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  reqEdit: d => reqForm(by('projects', d.id)),
  clrIndAll: d => {
    const p = by('projects', d.id);
    if (!p) return;
    const W = D.workers
      .filter(w => w.projectId === p.id && w.status !== 'inactive' && !((w.clear || {})[p.id] || {}).ind)
      .sort((a, b) => wn(a).localeCompare(wn(b)));
    if (!W.length) {
      toast('Everyone on this site already has the induction recorded');
      return;
    }
    form(
      'Site induction · ' + p.name,
      [
        { k: 'ind', t: 'date', l: 'Induction done on', req: 1 },
        { k: 'indBy', l: 'Given by' },
        { k: 'who', t: 'checks', l: 'Who had the induction (untick anyone who did not)', o: W.map(w => [w.id, wn(w)]), full: 1 }
      ],
      { ind: today, indBy: whoName(), who: W.map(w => w.id) },
      async o => {
        const ids = (o.who || []).filter(id => by('workers', id));
        if (!ids.length) {
          toast('Tick at least one person');
          return;
        }
        await putMany(
          'workers',
          ids.map(id => {
            const w = by('workers', id);
            const cl = (w.clear || {})[p.id] || {};
            return { ...w, clear: { ...(w.clear || {}), [p.id]: { ...cl, ind: o.ind, indBy: o.indBy } } };
          })
        );
        toast(`Induction recorded for ${pl(ids.length, 'person', 'people')}`);
      }
    );
  },
  compBack: () => {
    const c = CB;
    close();
    CB = null;
    c && c.back();
  },
  compForce: () => {
    const c = CB;
    close();
    CB = null;
    c && c.force();
  },
  clrInd: d => {
    const w = by('workers', d.id);
    const p = by('projects', w.projectId);
    const cl = (w.clear || {})[p.id] || {};
    form(
      'Site induction · ' + wn(w),
      [
        { k: 'ind', t: 'date', l: 'Induction done on', req: 1 },
        { k: 'indBy', l: 'Given by' }
      ],
      { ind: cl.ind || today, indBy: cl.indBy || whoName() },
      o => {
        put('workers', { ...w, clear: { ...(w.clear || {}), [p.id]: { ...cl, ind: o.ind, indBy: o.indBy } } });
        toast('Induction recorded');
      }
    );
  },
  clrZko: d => {
    const w = by('workers', d.id);
    const p = by('projects', w.projectId);
    const cl = (w.clear || {})[p.id] || {};
    form(
      'ZKO3 notification · ' + wn(w),
      [
        { k: 'zko3', l: 'ZKO3 reference number', req: 1 },
        { k: 'zko3On', t: 'date', l: 'Filed on', req: 1 }
      ],
      { zko3: cl.zko3 || '', zko3On: cl.zko3On || today },
      o => {
        put('workers', { ...w, clear: { ...(w.clear || {}), [p.id]: { ...cl, zko3: o.zko3, zko3On: o.zko3On } } });
        toast('ZKO3 saved');
      }
    );
  }
});
