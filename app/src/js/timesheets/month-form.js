/*
 * timesheets/month-form.js
 * The monthly timesheet form (employees) and its saving.
 */
const apprBtn = () =>
  S.role !== 'worker' && perm('hours.approve') && perm('hours.edit')
    ? `<button class="ok" type="submit" name="appr" value="1">Save and approve</button>`
    : '';
function monthForm(wid, ms, o) {
  o = o || {};
  const isW = S.role === 'worker';
  const w = by('workers', wid);
  ms = /^\d{4}-\d\d$/.test(ms || '') ? ms : isW && w ? tsDue(w) : thisMonth;
  const es = D.hours.filter(h => h.workerId === wid && h.date.startsWith(ms));
  const last = [...es].sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  const def =
    (ms === thisMonth ? (w && w.projectId) || (last && last.projectId) : (last && last.projectId) || (w && w.projectId)) || '';
  const pid = o.pid || def;
  const fresh = !es.length;
  const ltE = !!w && profOf(w) === 'lt';
  const canEd = perm('hours.edit');
  const lv = D.leave.filter(l => l.workerId === wid && l.status === 'approved');
  const onLv = d => lv.some(l => l.from <= d && l.to >= d);
  const lim = ms < thisMonth ? mEnd(ms) : today;
  const keep = o.keep ? Object.fromEntries(o.keep) : null;
  const cells = monCal(ms, (i, day, dow) => {
    const h = es.find(x => x.date === day);
    const lock = !!h && h.status === 'approved' && !canEd;
    const hol = ltE && ltHol(+day.slice(0, 4)).has(day);
    let fr = h ? dfr(h) : fresh && dow < 5 && !hol && day <= lim && !onLv(day) && (!w || !w.start || w.start <= day) ? 1 : 0;
    if (keep && !lock && 'f_' + i in keep) fr = keep['f_' + i];
    const cls = `mday${dow > 4 ? ' we' : ''}${hol ? ' hol' : ''}${lock ? ' lock' : ''}${h && h.status === 'rejected' ? ' rej' : ''}${onLv(day) ? ' lv' : ''}`;
    const al = `${fd(day)}${hol ? ' · Public holiday in Lithuania' : ''}${onLv(day) ? ' · On approved leave' : ''}${lock ? ' · Approved' : ''}`;
    return isW
      ? `<label class="${cls}" data-day="${day}" data-dow="${dow}" title="${al}"><input type="checkbox" name="f_${i}" value="${fr || 1}"${fr ? ' checked' : ''}${lock ? ' disabled' : ''} aria-label="${al}"><span><b>${i}</b><em data-noi18n></em></span></label>`
      : `<label class="${cls} sel" data-day="${day}" data-dow="${dow}" title="${al}"><b>${i}</b><select name="f_${i}" aria-label="${al}" data-noi18n${lock ? ' disabled' : ''}>${[
          [0, '–'],
          [0.25, '¼'],
          [0.5, '½'],
          [0.75, '¾'],
          [1, '✓']
        ]
          .map(([v, l]) => `<option value="${v}"${+fr === v ? ' selected' : ''}>${l}</option>`)
          .join('')}</select></label>`;
  });
  const S_ = secsOf(by('projects', pid));
  const lastSec =
    es.find(h => h.sectionId)?.sectionId ||
    [...D.hours]
      .filter(h => h.workerId === wid && h.projectId === pid && h.sectionId)
      .sort((a, b) => (a.date < b.date ? 1 : -1))[0]?.sectionId ||
    '';
  modal(
    `<h2>${es.length ? 'Edit timesheet' : 'Monthly timesheet'}</h2>
 <form id="wfm" data-def="${e(def)}"><div class="wtop">${isW ? '' : `<label>Worker<select name="w" id="wf-w" required>${opt(wOpts(), wid, 'Choose worker')}</select></label>`}<label>Month${mSel('name="ws" id="wf-ws" required', ms)}</label><label>Project<select name="p" id="wf-p" required>${opt(pOpts(), pid, pid && pOpts().some(x => x[0] === pid) ? undefined : 'Choose project')}</select></label>${
   S_.length
     ? `<label>Section you worked on<select name="sec">${opt(
         S_.map(x => [x.id, x.name]),
         lastSec,
         'Not sure / several'
       )}</select></label>`
     : ''
 }</div>
 <p class="note" style="margin:0 0 8px">${isW ? 'Tap each day you worked. Tap it again to take it off.' : `${e(wn(w) || 'This person')} is on an employment contract: one timesheet for the whole month. Choose the days worked.`}</p>
 <div class="mrow"><div><div class="mquick"><button type="button" class="sm" data-a="mFill" data-k="5">Tick Mon – Fri</button><button type="button" class="sm" data-a="mFill" data-k="6">Tick Mon – Sat</button><button type="button" class="sm" data-a="mFill" data-k="0">Clear</button></div>
 ${cells}</div>
 <div><div class="wsum"><span>Days worked in ${fm(ms)}</span><b id="wf-tot"></b></div>
 <label class="wnote">Comment for whoever approves this month (optional)<textarea name="wnote" rows="2" placeholder="For example: worked two Saturdays to finish the cable pull">${e(o.wnote != null ? o.wnote : es.find(h => h.wnote)?.wnote || '')}</textarea></label></div></div>
 <div class="foot"><button type="button" data-a="close">Cancel</button>${apprBtn()}<button class="pri" type="submit">${ic('check')}Submit month for approval</button></div></form>`,
    1
  );
  calcMonth();
}
const mVal = c => {
  const i = c.querySelector('input,select');
  return !i ? 0 : i.type === 'checkbox' ? (i.checked ? +i.value || 1 : 0) : +i.value || 0;
};
function calcMonth() {
  const f = $('#wfm');
  if (!f) return;
  let t = 0;
  f.querySelectorAll('.mday').forEach(c => {
    const v = mVal(c);
    t += v;
    c.classList.toggle('on', !!v);
    const em = c.querySelector('em');
    if (em) em.textContent = v ? FSYM[v] || '✓' : '';
  });
  $('#wf-tot').textContent = dtxt(+t.toFixed(2));
}
document.addEventListener(
  'change',
  ev => {
    const t = ev.target;
    if (t.form && t.form.id === 'wfm' && t.type === 'checkbox' && t.checked) t.value = '1';
  },
  true
);
document.addEventListener('submit', async ev => {
  if (ev.target.id !== 'wfm') return;
  ev.preventDefault();
  const f = ev.target;
  const wid = f.w ? f.w.value : S.id;
  const ms = f.ws.value;
  const pid = f.p.value;
  if (!wid || !pid || !/^\d{4}-\d\d$/.test(ms)) return;
  const st = ev.submitter && ev.submitter.name === 'appr' && perm('hours.approve') ? 'approved' : 'pending';
  const wnote = (f.wnote && f.wnote.value.trim()) || '';
  const sec = (f.sec && f.sec.value) || '';
  const pch = pid !== f.dataset.def;
  const out = [],
    dels = [];
  let tot = 0;
  f.querySelectorAll('.mday').forEach(c => {
    const i = c.querySelector('input,select');
    if (!i) return;
    const day = c.dataset.day;
    const ex = D.hours.find(h => h.workerId === wid && h.date === day);
    const v = mVal(c);
    tot += v;
    if (i.disabled) return;
    if (v) {
      const dp = ex && !pch ? ex.projectId : pid;
      if (
        ex &&
        dfr(ex) === v &&
        ex.projectId === dp &&
        (ex.status === 'approved' || (ex.status === st && (ex.wnote || '') === wnote && (ex.sectionId || '') === sec))
      )
        return;
      out.push({
        ...(ex || {}),
        id: ex ? ex.id : 'h-' + day.replace(/-/g, '') + '-' + wid,
        workerId: wid,
        projectId: dp,
        date: day,
        start: '',
        end: '',
        dayFrac: v,
        hours: v * DAYH,
        ot: 0,
        status: st,
        note: '',
        wnote,
        dnote: (ex && ex.dnote) || '',
        sectionId: sec
      });
    } else if (ex && (ex.status !== 'approved' || perm('hours.edit'))) dels.push(ex.id);
  });
  if (!out.length && !dels.length) {
    toast(tot ? 'Nothing was changed' : 'Tick at least one day');
    return;
  }
  close();
  await putMany('hours', out);
  for (const id of dels) await del('hours', id);
  tsShow(ms, F.month === ms, st, pid);
  toast(`Timesheet for ${fm(ms)} ${st === 'approved' ? 'saved and approved' : 'sent for approval'} (${dtxt(+tot.toFixed(2))})`);
});

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  mFill: d => {
    const f = $('#wfm');
    if (!f) return;
    const k = +d.k;
    const ms = f.ws.value;
    const lim = ms < thisMonth ? mEnd(ms) : today;
    f.querySelectorAll('.mday').forEach(c => {
      const i = c.querySelector('input,select');
      if (!i || i.disabled) return;
      const on = k && +c.dataset.dow < k && c.dataset.day <= lim && !c.classList.contains('lv') && !c.classList.contains('hol');
      if (!k) {
        if (i.type === 'checkbox') i.checked = false;
        else i.value = '0';
      } else if (on && !mVal(c)) {
        if (i.type === 'checkbox') {
          i.checked = true;
          i.value = '1';
        } else i.value = '1';
      }
    });
    calcMonth();
  }
});
