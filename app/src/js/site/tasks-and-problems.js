/*
 * site/tasks-and-problems.js
 * Crew tasks (jobs) with the circuit picker, and problems reported from site.
 */
// ---------- assigned work and problems reported from site ----------
function jobForm(cur, pid, pre) {
  pid = cur ? cur.projectId : pid;
  const p = by('projects', pid);
  const g = progOf(pid);
  const S_ = g.S_;
  const W = pWorkers(pid);
  form(
    cur ? 'Edit task' : 'New task',
    [
      { k: 'name', l: 'Task, e.g. Wire COLO1 batch 1', req: 1, full: 1 },
      { k: 'stage', t: 'select', l: 'Stage the crew does', o: S_.map(x => [x, x]), req: 1 },
      { k: 'end', t: 'date', l: 'Finish by' },
      { k: 'crew', t: 'checks', l: 'Crew', o: W.map(w => [w.id, wn(w) + (w.position ? ' · ' + w.position : '')]) },
      {
        k: 'ph',
        t: 'select',
        l: 'Circuits from',
        o: g.ph.map(([ph, L]) => [ph, ph + ' · ' + pl(L.length, 'circuit', 'circuits')]),
        blank: 'All phases',
        full: 1
      },
      ...(cur ? [] : [{ k: 'count', t: 'number', l: 'Or take the next … free points automatically (panels last)', full: 1 }]),
      { k: 'note', t: 'textarea', l: 'Note for the crew (optional)', rows: 2, full: 1 }
    ],
    cur
      ? { ...cur, ph: String(cur.ph || '').split('|')[0] }
      : { stage: S_.find(x => g.T.some(t => !isDone(t, x))) || S_[0], ph: F.cph || '', start: today, ...(pre || {}) },
    o => {
      const crew = o.crew || [];
      const oph = String(o.ph || '').split('|')[0];
      const L = g.T.filter(t => !oph || (t.phase || 'General') === oph);
      const where = oph;
      const others = D.jobs.filter(j => j.projectId === pid && j.stage === o.stage && (!cur || j.id !== cur.id));
      const taken = id => others.find(j => (j.taskIds || []).includes(id));
      const save = async ids => {
        if (!ids.length) {
          toast('Choose at least one circuit');
          return false;
        }
        const x = {
          ...(cur || {}),
          name: o.name,
          stage: o.stage,
          ph: o.ph || '',
          end: o.end || '',
          crew,
          note: o.note || '',
          taskIds: ids,
          projectId: pid,
          id: cur ? cur.id : uid('jb'),
          by: cur ? cur.by : whoName(),
          created: cur ? cur.created : today
        };
        await put('jobs', x);
        toast(
          `${o.name}: ${pl(ids.length, 'circuit', 'circuits')}${crew.length ? ', ' + pl(crew.length, 'person', 'people') : ''}`
        );
      };
      if (!cur && +o.count > 0) {
        const fr = L.filter(t => !isDone(t, o.stage) && !taken(t.id));
        const ids = [...fr.filter(t => !isPanel(t)), ...fr.filter(isPanel)].slice(0, +o.count).map(t => t.id);
        if (!ids.length) {
          toast('No free circuits left for ' + o.stage + (where ? ' in ' + where : ''));
          return false;
        }
        return save(ids);
      }
      const keep = new Set(cur ? cur.taskIds || [] : []);
      const C = L.filter(t => !isDone(t, o.stage) || (keep.has(t.id) && !cur));
      const hid = L.filter(t => isDone(t, o.stage) && keep.has(t.id)).map(t => t.id);
      setTimeout(
        () => jobPick({ o, C, L, keep, hid, save, where, taken, back: () => jobForm(cur ? { ...cur, ...o } : null, pid, o) }),
        50
      );
    },
    cur ? delBtn('jobs', cur.id) : '',
    0,
    'Next: choose points'
  );
  const ps = $('#fld-ph'),
    ss = $('#fld-stage');
  if (ps && ss && !cur) {
    const pick = () => {
      const L = g.T.filter(t => !ps.value || (t.phase || 'General') === ps.value);
      const st = S_.find(x => L.some(t => !isDone(t, x)));
      if (st) ss.value = st;
    };
    ps.addEventListener('change', pick);
    if (!pre) pick();
  }
}
// circuit picker: one screen per circuit group (e.g. COLO1 › CE1), with a filter by point type (MSD, MFD …)
let JP = null;
const cTy = t => {
  const a = String(t.from || t.name || '')
    .trim()
    .split('-');
  return ((a[a.length - 1] || '').replace(/\s*\(.*\)\s*$/, '').match(/^[A-Za-z]+/) || [''])[0].toUpperCase();
};
const natCmp = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true });
function jobPick(x) {
  const G = [...new Set(x.L.map(cGrp))]
    .filter(k => x.C.some(t => cGrp(t) === k))
    .sort((a, b) => !a - !b || natCmp(cGrpL(a, x.where || ''), cGrpL(b, x.where || '')));
  JP = { ...x, G, sel: new Set(x.C.filter(t => x.keep.has(t.id)).map(t => t.id)), g: G.length > 1 ? cGrp(x.C[0]) : '', ty: '' };
  modal(
    `<div class="jpk"><h2>${e(x.o.name)} · ${e(x.o.stage)}</h2><p class="note" style="margin:4px 0 10px">${x.where ? `<span>${e(x.where)}</span> · ` : ''}<span>Tick the points for this task.</span> <span>Points where this stage is already done are hidden.</span></p><div class="jpg" id="jp-g" role="tablist" aria-label="Circuit groups"></div><div class="jpt" id="jp-t"></div><div class="jpl" id="jp-l"></div>
 <div class="foot jpf"><b id="jp-n"></b><button type="button" data-a="jpBack">Back</button><button type="button" class="pri" data-a="jpSave">${ic('check')}Save task</button></div></div>`,
    1
  );
  jpDraw();
}
function jpDraw() {
  if (!JP || !$('#jp-l')) return;
  const { C, L, G, sel } = JP;
  const lbl = k => (k ? cGrpL(k, JP.where || '') : 'Other');
  const inG = t => !JP.g || cGrp(t) === JP.g;
  const vis = C.filter(t => inG(t) && (!JP.ty || cTy(t) === JP.ty));
  const dnAll = L.filter(t => inG(t) && isDone(t, JP.o.stage) && !JP.keep.has(t.id)).length;
  $('#jp-g').innerHTML =
    G.length > 1
      ? [['__all', 'All'], ...G.map(k => [k, lbl(k)])]
          .map(([k, l]) => {
            const on = k === '__all' ? !JP.g : JP.g === k;
            const A = C.filter(t => k === '__all' || cGrp(t) === k);
            const n = A.filter(t => sel.has(t.id)).length;
            const dn = L.filter(t => (k === '__all' || cGrp(t) === k) && isDone(t, JP.o.stage) && !JP.keep.has(t.id)).length;
            return `<button type="button" role="tab" aria-selected="${on}" class="${on ? 'on' : ''}${n ? ' has' : ''}" data-a="jpG" data-k="${e(k)}"><b data-noi18n>${e(l)}</b><small>${n ? n + '/' : ''}${A.length}${dn ? ` · ${dn} ✓` : ''}</small></button>`;
          })
          .join('')
      : '';
  const T = [...new Set(C.filter(inG).map(cTy))].filter(Boolean).sort(natCmp);
  $('#jp-t').innerHTML =
    T.length > 1
      ? `<div class="segv" role="group" aria-label="Type">${[['', 'All types'], ...T.map(t => [t, t])].map(([k, l]) => `<button type="button" class="${JP.ty === k ? 'on' : ''}" data-a="jpT" data-k="${e(k)}" aria-pressed="${JP.ty === k}">${k ? `<span data-noi18n>${e(l)}</span>` : e(l)} <small>${(k ? C.filter(t => inG(t) && cTy(t) === k) : C.filter(inG)).length}</small></button>`).join('')}</div>`
      : '';
  const allOn = vis.length && vis.every(t => sel.has(t.id));
  $('#jp-l').innerHTML = vis.length
    ? `<div class="jpa"><span class="note">${pl(vis.length, 'point', 'points')}</span><button type="button" class="link" data-a="jpAll">${allOn ? 'Clear these' : 'Tick all of these'}</button></div>` +
      vis
        .map(t => {
          const tk = JP.taken(t.id);
          return `<label class="jpr${sel.has(t.id) ? ' on' : ''}"><input type="checkbox" value="${e(t.id)}"${sel.has(t.id) ? ' checked' : ''}><span class="jbx"></span><span class="jpn"><b data-noi18n>${e(cTxt(t))}</b>${isPanel(t) ? '<span class="pnl">Panel</span>' : ''}${tk ? `<small><span>Already in</span> <span data-noi18n>${e(tk.name)}</span></small>` : ''}</span></label>`;
        })
        .join('')
    : `<p class="note jpe">${dnAll ? `<b>${dnAll}</b> <span>already done for</span> <span data-noi18n>${e(JP.o.stage)}</span>. ` : ''}<span>Nothing left to do here for this stage.</span> <span>Go back and choose another stage.</span></p>`;
  $('#jp-n').textContent = pl(sel.size, 'point', 'points') + ' ' + (sel.size === 1 ? 'chosen' : 'chosen');
}
document.addEventListener('change', ev => {
  const t = ev.target;
  if (!JP || !t.closest || !t.closest('#jp-l')) return;
  if (t.checked) JP.sel.add(t.value);
  else JP.sel.delete(t.value);
  t.closest('.jpr').classList.toggle('on', t.checked);
  jpDraw();
});
function jobCard(x, S_, staff, tick) {
  const j = x.j;
  const pc = x.n ? (x.d / x.n) * 100 : 0;
  const late = j.end && j.end < today && x.d < x.n;
  const crew = (j.crew || []).map(id => (by('workers', id) || {}).first).filter(Boolean);
  const rows = x.T.map(t => {
    const dn = isDone(t, j.stage),
      nx = cNext(t, S_);
    return `<div class="jr${dn ? ' d' : ''}"><span class="jn"><b>${cName(t)}</b>${isPanel(t) ? '<span class="pnl">Panel</span>' : ''}${staff && !dn && nx && S_.indexOf(nx) < S_.indexOf(j.stage) ? `<small class="jpre"><span>${e(nx)}</span> <span>not ticked yet</span></small>` : ''}</span>${dn ? `<span class="jok">${ic('check')}${fd(t.done[j.stage].d).slice(0, 6)}</span>` : tick ? `<button class="sm pri" data-a="stgTick" data-id="${e(t.id)}" data-s="${e(j.stage)}" data-j="${e(j.id)}">${ic('check')}Done</button>` : ''}${staff ? '' : `<button class="ic sm" data-a="isNew" data-p="${e(j.projectId)}" data-t="${e(t.id)}" aria-label="Report a problem with ${e(cTxt(t))}" title="Report a problem">${ic('alert')}</button>`}</div>`;
  }).join('');
  return `<article class="card job${x.d >= x.n ? ' fin' : ''}"><div class="jh"><div><span class="pill b">${e(j.stage)}</span>${late ? ' <span class="pill r">Overdue</span>' : ''}<h3>${e(j.name)}</h3><small class="note">${crew.length ? ic('users') + ' ' + e(crew.join(', ')) : 'No crew yet'}${j.end ? ' · finish by ' + fd(j.end) : ''}</small></div><div class="jp"><b>${x.d}<small>/${x.n}</small></b><small>done</small></div></div><div class="wbar"><i style="width:${pc}%"></i></div>${j.note ? `<p class="jnote">${e(j.note)}</p>` : ''}
 ${staff ? `<details class="jd"${x.n <= 12 ? ' open' : ''}><summary>${pl(x.n, 'circuit', 'circuits')}</summary><div class="jl">${rows}</div></details><div class="acts">${perm('progress.edit') ? `<button class="sm" data-a="jobEdit" data-id="${e(j.id)}">Edit</button>` : ''}</div>` : `<div class="jl">${rows}</div>`}</article>`;
}
function jobTab(p, g) {
  const L = jobsOf(p.id)
    .map(jobPrg)
    .sort((a, b) => (a.d >= a.n) - (b.d >= b.n) || String(a.j.end || '9').localeCompare(String(b.j.end || '9')));
  const free = g.S_.map(st => [
    st,
    g.T.filter(
      t => !isDone(t, st) && !D.jobs.some(j => j.projectId === p.id && j.stage === st && (j.taskIds || []).includes(t.id))
    ).length
  ]);
  return (
    `<p class="note jhint">A task is a batch of circuits for one stage, for example 8 circuits to wire, with the crew that does it. The crew sees it on their phone, ticks each circuit and can report a problem with a photo.</p>${
      free.some(x => x[1])
        ? `<p class="note jhint"><span>Not given to a crew yet</span>: ${free
            .filter(x => x[1])
            .map(([st, n]) => `<span>${e(st)}</span> <b>${n}</b>`)
            .join(' · ')}</p>`
        : ''
    }` +
    (L.length
      ? `<div class="grid c2 jobs">${L.map(x => jobCard(x, g.S_, 1, perm('progress.tick'))).join('')}</div>`
      : `<div class="card"><p class="note">No tasks yet. Use New task to give a crew a batch of circuits.</p></div>`)
  );
}
const ISST = { open: ['Waiting', 'a'], done: ['Sorted', 'g'] };
function isForm(pid, tid) {
  const p = by('projects', pid);
  if (!p) return;
  const g = progOf(pid);
  const mj = new Set(myJobs(pid).flatMap(j => j.taskIds || []));
  const L = S.role === 'worker' ? g.T.filter(t => mj.has(t.id)) : g.T;
  form(
    'Report a problem',
    [
      { k: 'title', l: 'What is the problem?', req: 1, full: 1 },
      {
        k: 'taskId',
        t: 'select',
        l: 'Which circuit',
        o: L.map(t => [t.id, cTxt(t) + (t.phase ? ' · ' + t.phase : '')]),
        blank: 'Not about one circuit',
        full: 1
      },
      { k: 'note', t: 'textarea', l: 'Details (optional)', rows: 3, full: 1 },
      { k: 'photos', t: 'files', l: 'Photos (up to 4)', full: 1 }
    ],
    { taskId: tid || '' },
    async o => {
      const ph = await snUp((o.photos || []).slice(0, 4));
      delete o.photos;
      await put('issues', {
        ...o,
        id: uid('is'),
        projectId: pid,
        workerId: S.role === 'worker' ? S.id : '',
        photos: ph,
        status: 'open',
        raisedBy: whoName(),
        raisedRole: S.role,
        raisedOn: today,
        at: new Date().toISOString()
      });
      toast(S.role === 'worker' ? 'Sent. The site managers can see it now.' : 'Problem added');
    }
  );
}
function isDoneForm(x) {
  if (!x) return;
  form(
    `Sorted: ${x.title}`,
    [
      {
        k: 'reply',
        t: 'textarea',
        l: 'What was done, or the answer for ' + String(x.raisedBy || 'the worker').split(' ')[0],
        rows: 3,
        full: 1,
        req: 1
      }
    ],
    { reply: x.reply || '' },
    async o => {
      await put('issues', { ...x, status: 'done', reply: o.reply, doneBy: whoName(), doneOn: today });
      toast('Marked as sorted');
    }
  );
}
function isCard(x, staff) {
  const t = x.taskId && by('tasks', x.taskId);
  const st = ISST[x.status] || ISST.open;
  return `<article class="card snag iss ${x.status === 'done' ? 'closed' : ''}"><div class="snh"><span class="snno">${ic('alert')}</span><div><b>${e(x.title)}</b><small>${[t ? cTxt(t) : '', t && t.phase].filter(Boolean).map(e).join(' · ')}</small></div><span class="pill ${st[1]}">${st[0]}</span></div>
 ${x.note ? `<p class="snn">${e(x.note)}</p>` : ''}${thumbs(x.photos) ? `<div class="snph">${thumbs(x.photos)}</div>` : ''}
 ${x.raisedBy || x.raisedOn ? `<small class="note">${x.raisedBy ? 'Reported by ' + e(x.raisedBy) + ' ' : ''}${x.raisedOn ? 'on ' + fd(x.raisedOn) : ''}${x.at ? ' at ' + String(x.at).slice(11, 16) + ' UTC' : ''}</small>` : ''}
 ${x.status === 'done' ? `<div class="snfix"><small>Sorted by ${e(x.doneBy || '')} on ${fd(x.doneOn)}</small>${x.reply ? `<p>${e(x.reply)}</p>` : ''}</div>` : ''}
 ${staff ? `<div class="acts">${x.status !== 'done' ? `<button class="sm ok" data-a="isDone" data-id="${e(x.id)}">${ic('check')}Mark sorted</button>` : `<button class="sm" data-a="isDone" data-id="${e(x.id)}">Edit answer</button>`}${perm('progress.edit') ? delBtn('issues', x.id).replace('<button', '<button class="sm"') : ''}</div>` : ''}</article>`;
}
function issTab(p) {
  const L = D.issues
    .filter(x => x.projectId === p.id)
    .sort((a, b) => (a.status === 'done') - (b.status === 'done') || ((a.at || a.raisedOn) < (b.at || b.raisedOn) ? 1 : -1));
  return L.length
    ? `<div class="grid c2 snags">${L.map(x => isCard(x, 1)).join('')}</div>`
    : `<div class="card"><p class="note">No problems reported. Workers can report one from their phone with a photo, for example missing material, no access or damage. It shows up here and on the dashboard.</p></div>`;
}
function myIssues(p) {
  const L = D.issues
    .filter(x => x.projectId === p.id && x.workerId === S.id)
    .sort((a, b) => (a.status === 'done') - (b.status === 'done') || ((a.at || a.raisedOn) < (b.at || b.raisedOn) ? 1 : -1));
  return L.length
    ? `<div class="sec"><h2>Problems I reported</h2><div class="grid c2 snags">${L.slice(0, 6)
        .map(x => isCard(x, 0))
        .join('')}</div></div>`
    : '';
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  isNew: d => isForm(d.p, d.t),
  isDone: d => isDoneForm(by('issues', d.id)),
  jobNew: d => jobForm(null, d.p),
  jpG: d => {
    JP.g = d.k === '__all' ? '' : d.k;
    JP.ty = '';
    jpDraw();
    $('#jp-l') && ($('#jp-l').scrollTop = 0);
  },
  jpT: d => {
    JP.ty = d.k;
    jpDraw();
  },
  jpBack: () => {
    const x = JP;
    JP = null;
    close();
    if (x && x.back) x.back();
  },
  jpAll: () => {
    const vis = JP.C.filter(t => (!JP.g || cGrp(t) === JP.g) && (!JP.ty || cTy(t) === JP.ty));
    const all = vis.every(t => JP.sel.has(t.id));
    vis.forEach(t => (all ? JP.sel.delete(t.id) : JP.sel.add(t.id)));
    jpDraw();
  },
  jpSave: async () => {
    const ids = JP.C.filter(t => JP.sel.has(t.id)).map(t => t.id);
    if (!ids.length) {
      toast('Choose at least one point');
      return;
    }
    const x = JP;
    close();
    JP = null;
    await x.save([...x.hid, ...ids]);
  },
  jobEdit: d => jobForm(by('jobs', d.id))
});
