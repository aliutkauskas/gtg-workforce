/*
 * timesheets/week-form.js
 * The weekly timesheet form and its saving.
 */
const dnb = (i, d, h) =>
  `<button type="button" class="dnb${h && h.dnote ? ' on' : ''}" data-a="dnShow" data-i="${i}" aria-label="Add a note for ${d}" title="Note for ${d}">${ic('msg')}</button>`;
const dnr = (i, d, h) =>
  `<div class="dnrow" id="dn_${i}"${h && h.dnote ? '' : ' hidden'}><input name="n_${i}" value="${e((h && h.dnote) || '')}" placeholder="Note for ${d}" aria-label="Note for ${d}"></div>`;
function weekForm(wid, ws, o) {
  const isW = S.role === 'worker';
  wid = isW ? S.id : wid || '';
  if (!ws && !isW && page() === 'hours' && F.month !== thisMonth) ws = F.month;
  if (dayOnly(by('workers', wid))) return monthForm(wid, ws ? String(ws).slice(0, 7) : '');
  ws = wkStart(!ws ? today : isMon(ws) ? (ws === thisMonth ? today : ws + '-07') : ws);
  const w = by('workers', wid);
  const es = D.hours.filter(h => h.workerId === wid && wkStart(h.date) === ws);
  const pid = (o && o.pid) || es[0]?.projectId || w?.projectId || '';
  const sh = ['p1', 'p2'].includes(pid) ? ['07:00', '15:30'] : ['08:00', '16:30'];
  const fresh = !es.length;
  const sub = isSub(w);
  const DO = isW && dayOnly(w);
  const rows = DOW.map((d, i) => {
    const day = addDays(ws, i);
    const h = es.find(x => x.date === day);
    const lock = h && h.status === 'approved' && !perm('hours.edit');
    const st = h ? h.start : fresh && i < 5 ? sh[0] : '',
      en = h ? h.end : fresh && i < 5 ? sh[1] : '',
      br = h ? Math.max(0, Math.round((tm(h.end) - tm(h.start) - h.hours) * 60)) : 30;
    if (DO) {
      const fr = h ? dfr(h) : fresh && i < 5 ? 1 : 0;
      return `<div class="dayrow emp tap${lock ? ' lock' : ''}" data-day="${day}"><span><b>${d}</b><small>${fd(day).slice(0, 6)}</small></span><label class="dtap"><input type="checkbox" name="f_${i}" value="${fr || 1}"${fr ? ' checked' : ''}${lock ? ' disabled' : ''} aria-label="${d} ${fd(day)}"><span id="o_${i}"></span></label>${dnb(i, d, h)}</div>${dnr(i, d, h)}`;
    }
    if (!sub) {
      const fr = h ? h.dayFrac || Math.min(1, Math.round((h.hours / DAYH) * 4) / 4) : fresh && i < 5 ? 1 : 0;
      return `<div class="dayrow emp${lock ? ' lock' : ''}" data-day="${day}"><span><b>${d}</b><small>${fd(day).slice(0, 6)}</small></span><div class="seg" role="radiogroup" aria-label="${d}">${[[0, 'Off'], ...FR].map(([v, l]) => `<label><input type="radio" name="f_${i}" value="${v}"${+fr === v ? ' checked' : ''}${lock ? ' disabled' : ''}><span>${l.replace(' day', '')}</span></label>`).join('')}</div><output id="o_${i}"></output>${dnb(i, d, h)}</div>${dnr(i, d, h)}`;
    }
    return `<div class="dayrow${lock ? ' lock' : ''}" data-day="${day}"><span><b>${d}</b><small>${fd(day).slice(0, 6)}</small></span><input type="time" name="s_${i}" value="${e(st)}" aria-label="${d} start"${lock ? ' disabled' : ''}><input type="time" name="e_${i}" value="${e(en)}" aria-label="${d} end"${lock ? ' disabled' : ''}><input type="number" name="b_${i}" value="${br}" min="0" step="5" aria-label="${d} break minutes"${lock ? ' disabled' : ''}><output id="o_${i}">${h ? num(h.hours) + ' h' : ''}</output>${dnb(i, d, h)}</div>${dnr(i, d, h)}`;
  }).join('');
  modal(
    `<h2>${es.length ? 'Edit timesheet' : 'Weekly timesheet'}</h2>${DO ? '' : '<p class="note" style="margin:4px 0 0">Fill in the days you worked and submit the whole week at once. Leave a day empty for a day off.</p>'}
 <form id="wf"${DO ? ' data-days="1"' : ''}><div class="wtop">${isW ? '' : `<label>Worker<select name="w" id="wf-w" required>${opt(wOpts(), wid, 'Choose worker')}</select></label>`}<label>Week starting (Monday)<input type="date" min="1900-01-01" max="2199-12-31" name="ws" id="wf-ws" value="${ws}" required></label><label>Project<select name="p" id="wf-p" required>${opt(pOpts(), pid, pid && pOpts().some(x => x[0] === pid) ? undefined : 'Choose project')}</select></label>${(() => {
   const S_ = secsOf(by('projects', pid));
   if (!S_.length) return '';
   const last =
     es.find(h => h.sectionId)?.sectionId ||
     [...D.hours]
       .filter(h => h.workerId === wid && h.projectId === pid && h.sectionId)
       .sort((a, b) => (a.date < b.date ? 1 : -1))[0]?.sectionId ||
     '';
   return `<label>Section you worked on<select name="sec">${opt(
     S_.map(x => [x.id, x.name]),
     last,
     'Not sure / several'
   )}</select></label>`;
 })()}</div>
 ${DO ? `<p class="note" style="margin:0 0 8px">Tap each day you worked. Tap it again to take it off.</p>` : sub ? `<div class="dayhead"><span>Day</span><span>Start</span><span>End</span><span>Break, min</span><span>Hours</span><span></span></div>` : `<p class="note" style="margin:0 0 8px">${w ? `${e(wn(w))} is an employee: choose how much of each day was worked.` : 'Choose how much of each day was worked.'}</p>`}${rows}
 <div class="wsum"><span>${DO || !sub ? 'Days worked' : 'Week total'}</span><b id="wf-tot"></b></div>
 <label class="wnote">Comment for whoever approves this week (optional)<textarea name="wnote" rows="2" placeholder="${DO ? 'For example: worked Saturday to finish the cable pull' : 'For example: worked Saturday to finish the cable pull, or 2 hours travel on Monday'}">${e(es.find(h => h.wnote)?.wnote || '')}</textarea></label>
 <div class="foot"><button type="button" data-a="close">Cancel</button>${apprBtn()}<button class="pri" type="submit">${ic('check')}Submit week for approval</button></div></form>`,
    1
  );
  calcWeek();
}
function calcWeek() {
  const f = $('#wf');
  if (!f) return;
  let t = 0;
  if (f.dataset.days) {
    for (let i = 0; i < 7; i++) {
      const cb = f['f_' + i];
      if (!cb) continue;
      const v = cb.checked ? +cb.value : 0;
      t += v;
      const o = $('#o_' + i);
      o.textContent = v ? (v === 1 ? 'Full day' : frl(v)) : 'Day off';
      o.closest('.dtap').classList.toggle('on', !!v);
    }
    $('#wf-tot').textContent = dtxt(+t.toFixed(2));
    return;
  }
  let td = 0,
    emp = 0;
  for (let i = 0; i < 7; i++) {
    if (!f['s_' + i]) {
      emp = 1;
      const c = f.querySelector(`[name=f_${i}]:checked`);
      const v = c ? +c.value : 0;
      td += v;
      $('#o_' + i).textContent = '';
      continue;
    }
    const s = f['s_' + i].value,
      en = f['e_' + i].value,
      b = +f['b_' + i].value || 0;
    const o = $('#o_' + i);
    if (s && en) {
      const h = Math.max(0, Math.round((tm(en) - tm(s) - b / 60) * 4) / 4);
      t += h;
      o.textContent = num(h) + ' h';
    } else o.textContent = '—';
  }
  $('#wf-tot').textContent = emp ? dtxt(+td.toFixed(2)) : num(t) + ' h';
}
document.addEventListener('input', ev => {
  if (ev.target.closest && ev.target.closest('#wf')) calcWeek();
});
document.addEventListener('change', ev => {
  const t = ev.target;
  if (t.form && t.form.id === 'wf' && t.name && t.name.startsWith('f_')) {
    if (t.type === 'checkbox' && t.checked) t.value = '1';
    calcWeek();
  }
  if (t.form && t.form.id === 'wf' && (t.id === 'wf-ws' || t.id === 'wf-w')) {
    const f = t.form;
    weekForm(f.w ? f.w.value : S.id, f.ws.value || today);
  }
  // Another project chosen: keep it and keep what was typed (only the section list changes).
  if (t.form && t.form.id === 'wf' && t.id === 'wf-p') {
    const f = t.form;
    const vals = [...f.elements]
      .filter(x => x.name && !['w', 'ws', 'p', 'sec'].includes(x.name))
      .map(x => [x.name, x.type, x.value, x.checked]);
    weekForm(f.w ? f.w.value : S.id, f.ws.value || today, { pid: f.p.value });
    const g = $('#wf');
    if (g) {
      vals.forEach(([n, ty, v, c]) => {
        if (ty === 'radio') {
          const r = [...g.querySelectorAll('input[type=radio]')].find(x => x.name === n && x.value === v);
          if (r && !r.disabled) r.checked = c;
        } else {
          const x = g.elements[n];
          if (x && x.tagName && !x.disabled) {
            if (ty === 'checkbox') x.checked = c;
            else x.value = v;
            if (/^n_/.test(n) && v) {
              const r = $('#dn_' + n.slice(2));
              if (r) r.hidden = false;
            }
          }
        }
      });
      calcWeek();
      const np = $('#wf-p');
      np && np.focus();
    }
  }
  if (t.form && t.form.id === 'wfm') {
    const f = t.form;
    if (t.id === 'wf-w' || t.id === 'wf-ws') weekForm(f.w ? f.w.value : S.id, f.ws.value || thisMonth);
    else if (t.id === 'wf-p')
      monthForm(f.w ? f.w.value : S.id, f.ws.value, {
        pid: f.p.value,
        keep: [...f.elements]
          .filter(x => /^f_/.test(x.name) && !x.disabled)
          .map(x => [x.name, x.type === 'checkbox' ? (x.checked ? +x.value || 1 : 0) : +x.value]),
        wnote: f.wnote.value
      });
    else calcMonth();
  }
});
document.addEventListener('submit', async ev => {
  if (ev.target.id !== 'wf') return;
  ev.preventDefault();
  const f = ev.target;
  const wid = f.w ? f.w.value : S.id;
  const ws = wkStart(f.ws.value);
  const pid = f.p.value;
  if (!wid || !pid) return;
  const st = ev.submitter && ev.submitter.name === 'appr' && perm('hours.approve') ? 'approved' : 'pending';
  const wnote = (f.wnote && f.wnote.value.trim()) || '';
  const sec = (f.sec && f.sec.value) || '';
  const dn = i => (f['n_' + i] && f['n_' + i].value.trim()) || '';
  const out = [],
    dels = [];
  for (let i = 0; i < 7; i++) {
    const day = addDays(ws, i);
    const id = 'h-' + day.replace(/-/g, '') + '-' + wid;
    const ex = D.hours.find(h => h.workerId === wid && h.date === day);
    if (!f['s_' + i]) {
      const cb = f.querySelector(`input[type=checkbox][name=f_${i}]`);
      const c = cb || f.querySelector(`[name=f_${i}]:checked`);
      if (!c || c.disabled) continue;
      const v = cb ? (cb.checked ? +cb.value : 0) : +c.value;
      if (v) {
        out.push({
          ...(ex || {}),
          id: ex ? ex.id : id,
          workerId: wid,
          projectId: pid,
          date: day,
          start: '',
          end: '',
          dayFrac: v,
          hours: v * DAYH,
          ot: 0,
          status: st,
          note: '',
          wnote,
          dnote: dn(i),
          sectionId: sec
        });
      } else if (ex && ex.status !== 'approved') dels.push(ex.id);
      continue;
    }
    if (f['s_' + i].disabled) continue;
    const s = f['s_' + i].value,
      en = f['e_' + i].value,
      b = +f['b_' + i].value || 0;
    if (s && en) {
      const hrs = Math.max(0, Math.round((tm(en) - tm(s) - b / 60) * 4) / 4);
      out.push({
        ...(ex || {}),
        id: ex ? ex.id : id,
        workerId: wid,
        projectId: pid,
        date: day,
        start: s,
        end: en,
        dayFrac: 0,
        hours: hrs,
        ot: 0,
        status: st,
        note: '',
        wnote,
        dnote: dn(i),
        sectionId: sec
      });
    } else if (ex && ex.status !== 'approved') dels.push(ex.id);
  }
  if (!out.length && !dels.length) {
    toast('Fill in at least one day');
    return;
  }
  close();
  await putMany('hours', out);
  for (const id of dels) await del('hours', id);
  tsShow(
    ws.slice(0, 7),
    [ws, addDays(ws, 6)].some(d => d.startsWith(F.month)),
    st,
    pid
  );
  toast(`Week of ${fd(ws)} ${st === 'approved' ? 'saved and approved' : 'sent for approval'} (${mixT(out)})`);
});
// After a save, make sure the Timesheets page shows it: move to its month and drop a filter that would hide it.
function tsShow(m, vis, st, pid) {
  if (page() !== 'hours') return;
  let ch = 0;
  if (!vis && F.month !== m) {
    F.month = m;
    ch = 1;
  }
  if (F.status && F.status !== st) {
    F.status = '';
    ch = 1;
  }
  if (F.project && F.project !== pid) {
    F.project = '';
    ch = 1;
  }
  if (F.q && S.role !== 'worker') {
    F.q = '';
    ch = 1;
  }
  if (ch) render();
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  weekForm: d => weekForm(d.w, d.s),
  dnShow: d => {
    const r = $('#dn_' + d.i);
    if (r) {
      r.hidden = false;
      r.querySelector('input').focus();
    }
  }
});
