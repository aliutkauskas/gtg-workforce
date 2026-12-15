/*
 * budgets/section-editor.js
 * The editor for a project's sections.
 */
// section editor
let SE = null;
function seRender() {
  const p = by('projects', SE.pid);
  const g = progOf(p.id);
  const phs = g.ph.map(x => x[0]);
  const cv = +p.contractValue || 0;
  const rows = SE.rows
    .map(
      (r, j) =>
        `<div class="ie-row se"><input class="d" name="${j}.name" value="${e(r.name || '')}" placeholder="Section, e.g. Level 1 smoke dampers" aria-label="Section name" required><input name="${j}.value" type="number" step="any" inputmode="decimal" value="${e(r.value ?? '')}" placeholder="Value €" aria-label="Value €"><input name="${j}.budget" type="number" step="any" inputmode="decimal" value="${e(r.budget ?? '')}" placeholder="Cost budget €" aria-label="Cost budget €"><input name="${j}.hours" type="number" step="any" inputmode="decimal" value="${e(r.hours ?? '')}" placeholder="Hours" aria-label="Labour hours budget"><select name="${j}.phase" aria-label="Work done from">${opt([['', 'Set % by hand'], ...phs.map(x => [x, 'Progress: ' + x])], r.phase || '')}</select><input name="${j}.done" type="number" step="any" min="0" max="100" value="${e(r.phase ? Math.round(secDone(r, g)) : (r.done ?? ''))}" placeholder="% done" aria-label="Percent done"${r.phase ? ' disabled' : ''}><button type="button" class="ic" data-a="seDel" data-j="${j}" aria-label="Remove section">×</button></div>`
    )
    .join('');
  modal(
    `<div class="ie-top"><div><h2>Sections · ${e(p.name)}</h2><p class="note">Split the contract value into sections. Give each a cost budget for labour and materials, and link it to a phase on the Progress page so the work done updates by itself.</p></div></div>
 <form id="sef" autocomplete="off"><div class="ie-l"><div class="ie-row se hd"><span>Section</span><span class="am">Value €</span><span class="am">Cost budget €</span><span class="am">Hours</span><span>Work done from</span><span class="am">% done</span><span></span></div>${rows || '<p class="note" style="padding:12px">No sections yet.</p>'}</div>
 <div class="ie-add"><button type="button" class="sm" data-a="seAdd">${ic('plus')}Add section</button>${phs.length ? `<button type="button" class="sm" data-a="seFill" data-k="prog">Start from progress phases</button>` : ''}${claimsOf(p.id).length ? `<button type="button" class="sm" data-a="seFill" data-k="claim">Copy from the last claim</button>` : ''}</div>
 <div class="ie-sum" id="se-sum">${seSum()}</div>
 <div class="ie-foot"><span class="sp"></span><button type="button" data-a="close">Cancel</button><button class="pri" type="submit">Save sections</button></div></form>`,
    'ie'
  );
}
function seSum() {
  const p = by('projects', SE.pid);
  const cv = +p.contractValue || 0;
  const t = sum(SE.rows, r => +r.value || 0),
    b = sum(SE.rows, r => +r.budget || 0),
    hb = sum(SE.rows, r => +r.hours || 0);
  const d = t - cv;
  return `<span>Hours<b>${num(hb)} h</b></span><span>Cost budgets<b>${eur(b)}</b></span><span>Contract value<b>${cv ? eur(cv) : 'not set'}</b></span><span class="big">Sections total<b>${eur(t)}</b></span>${cv && Math.abs(d) >= 1 ? `<label class="chk" style="flex-basis:100%;justify-content:flex-end"><input type="checkbox" name="setcv"${SE.setcv ? ' checked' : ''}> Sections are ${eur(Math.abs(d))} ${d > 0 ? 'over' : 'under'} the contract value. Change the contract value to ${eur(t)}</label>` : ''}`;
}
function seSync() {
  const f = $('#sef');
  if (!f) return;
  f.querySelectorAll('[name]').forEach(el => {
    if (el.name === 'setcv') {
      SE.setcv = el.checked;
      return;
    }
    const [j, k] = el.name.split('.');
    const r = SE.rows[+j];
    if (!r) return;
    const v = el.value;
    r[k] = ['value', 'budget', 'done', 'hours'].includes(k) ? (v === '' ? '' : +v) : v;
  });
}
document.addEventListener('input', ev => {
  if (!ev.target.closest('#sef')) return;
  seSync();
  const s = $('#se-sum');
  if (s && ev.target.name !== 'setcv') s.innerHTML = seSum();
});
document.addEventListener('change', ev => {
  if (!ev.target.closest('#sef') || !/\.phase$/.test(ev.target.name || '')) return;
  seSync();
  seRender();
});
document.addEventListener('submit', async ev => {
  if (ev.target.id !== 'sef') return;
  ev.preventDefault();
  seSync();
  const p = by('projects', SE.pid);
  const L = SE.rows
    .filter(r => String(r.name || '').trim())
    .map(r => ({
      id: r.id || uid('sc'),
      name: String(r.name).trim(),
      value: +r.value || 0,
      budget: +r.budget || 0,
      hours: +r.hours || 0,
      phase: r.phase || '',
      done: r.phase ? 0 : Math.min(100, Math.max(0, +r.done || 0))
    }));
  const o = { ...p, sections: L };
  if (SE.setcv) o.contractValue = r2(sum(L, x => x.value));
  await put('projects', o);
  close();
  toast(L.length ? `${L.length} section${L.length > 1 ? 's' : ''} saved for ${p.name}` : 'Sections removed');
});
function secToggle() {
  const ps = $('#fld-projectId'),
    ss = $('#fld-sectionId');
  if (!ss) return;
  const lab = document.querySelector('label[for="fld-sectionId"]');
  const p = ps && by('projects', ps.value);
  const S_ = secsOf(p);
  const cur = ss.value;
  ss.innerHTML = opt(
    S_.map(x => [x.id, x.name]),
    S_.some(x => x.id === cur) ? cur : '',
    'No section (site overhead)'
  );
  if (lab) lab.style.display = S_.length ? '' : 'none';
}
document.addEventListener('change', ev => {
  if (ev.target.id === 'fld-projectId') secToggle();
});
document.addEventListener('change', ev => {
  if (ev.target.id !== 'tx-rem' || !window.GTG_SERVER) return;
  const v = ev.target.checked;
  if (MS) MS.tax = v;
  GTG_SERVER.api('/api/gtg/mail', { method: 'POST', json: { tax: v } })
    .then(() => toast(v ? 'Tax reminders on' : 'Tax reminders off'))
    .catch(x => toast(x.message || 'Could not save'));
});

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  seAdd: () => {
    seSync();
    SE.rows.push({ name: '', value: '', budget: '', phase: '' });
    seRender();
  },
  seDel: d => {
    seSync();
    SE.rows.splice(+d.j, 1);
    seRender();
  },
  seFill: d => {
    seSync();
    const p = by('projects', SE.pid);
    const g = progOf(p.id);
    const keep = n =>
      SE.rows.find(
        r =>
          String(r.name || '')
            .trim()
            .toLowerCase() === String(n).trim().toLowerCase()
      ) || {};
    if (d.k === 'claim') {
      const last = claimsOf(p.id).pop();
      SE.rows = last.lines.map(l => {
        const k = keep(l.desc);
        return {
          id: k.id,
          name: l.desc,
          value: +l.value || 0,
          budget: k.budget ?? '',
          phase: k.phase ?? (g.ph.some(y => y[0] === l.desc) ? l.desc : ''),
          done: +l.pct || 0
        };
      });
    } else {
      const cv = +p.contractValue || 0,
        n = g.T.length || 1;
      SE.rows = g.ph.map(([k, T]) => {
        const o = keep(k);
        return { id: o.id, name: k, value: o.value || r2((cv * T.length) / n), budget: o.budget ?? '', phase: k };
      });
    }
    seRender();
  }
});
