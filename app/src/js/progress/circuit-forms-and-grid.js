/*
 * progress/circuit-forms-and-grid.js
 * Adding and editing circuits (one by one or pasted), stages, the circuit grid and list.
 */
function cirForm(cur, pid) {
  form(
    cur ? 'Edit circuit' : 'Add circuit',
    [
      { k: 'phase', l: 'Phase', req: 1, full: 1 },
      { k: 'from', l: 'Name, e.g. COLO1-CE1-MSD02', req: 1, full: 1 },
      ...(cur && cur.to ? [{ k: 'to', l: 'To (older entries only)' }] : []),
      { k: 'start', t: 'date', l: 'Planned start', req: 1 },
      { k: 'end', t: 'date', l: 'Planned finish', req: 1 },
      { k: 'seq', t: 'number', l: 'Order in the phase' },
      {
        k: 'panel',
        t: 'select',
        l: 'Panel',
        o: [
          ['1', 'Yes, a panel: always first in its phase'],
          ['0', 'No']
        ],
        blank: 'Work it out from the name'
      }
    ],
    cur ? { ...cur, panel: cur.panel === true ? '1' : cur.panel === false ? '0' : cur.panel || '' } : { projectId: pid },
    o => {
      const pj = cur ? cur.projectId : pid;
      const k = cKey(o.from);
      const ex = D.tasks.find(t => t.projectId === pj && (!cur || t.id !== cur.id) && cKey(t.from || t.name) === k && !t.to);
      if (ex) {
        toast(`${o.from.trim()} is already in this project (${ex.phase})`);
        return false;
      }
      return put('tasks', {
        ...(cur || { done: {}, log: [] }),
        ...o,
        projectId: cur ? cur.projectId : pid,
        id: cur ? cur.id : uid('cr')
      });
    },
    cur ? delBtn('tasks', cur.id) : ''
  );
}
function bulkForm(pid) {
  const g = progOf(pid);
  form(
    'Add circuits',
    [
      { k: 'phase', l: 'Phase, e.g. Level 1 smoke dampers', req: 1, full: 1 },
      { k: 'start', t: 'date', l: 'Phase starts', req: 1, d: today },
      { k: 'end', t: 'date', l: 'Phase finishes', req: 1 },
      {
        k: 'list',
        t: 'textarea',
        rows: 8,
        l: 'Circuits, one name per line',
        ph: 'COLO1-CE1-MSD01\nCOLO1-CE1-MSD02\nCOLO1-CE1-MSD03',
        hint: 'Each line becomes its own circuit that can be ticked off. Names already in this project are skipped. Panels, such as …-MSDP01, go to the top of the phase.',
        full: 1
      }
    ],
    {},
    async o => {
      const seen = new Set(g.T.map(t => cKey(cTxt(t)))),
        dup = [],
        L = [];
      String(o.list || '')
        .split(/\r?\n/)
        .map(x => x.trim())
        .filter(Boolean)
        .flatMap(x => x.split(/\s*(?:>|→|->|;|\t)\s*/))
        .map(x => x.trim())
        .filter(Boolean)
        .forEach(x => {
          const k = cKey(x);
          if (seen.has(k)) {
            dup.push(x);
            return;
          }
          seen.add(k);
          L.push([x, '']);
        });
      if (!L.length) {
        toast(dup.length ? 'All of these are already in the project' : 'Paste at least one circuit');
        return;
      }
      if (o.end < o.start) {
        toast('The finish date is before the start', 'bad');
        return false;
      }
      const n = L.length,
        span = days(o.start, o.end) + 1,
        base = Math.max(0, ...g.T.filter(t => t.phase === o.phase).map(t => +t.seq || 0));
      if (dup.length)
        setTimeout(
          () =>
            toast(
              `Skipped ${pl(dup.length, 'name', 'names')} already in the project: ${dup.slice(0, 5).join(', ')}${dup.length > 5 ? '…' : ''}`
            ),
          2600
        );
      for (let i = 0; i < n; i++) {
        const a = Math.floor((span * i) / n),
          b = Math.max(a, Math.ceil((span * (i + 1)) / n) - 1);
        await put('tasks', {
          id: uid('cr'),
          projectId: pid,
          phase: o.phase,
          from: L[i][0],
          to: L[i][1],
          seq: base + i + 1,
          start: addDays(o.start, a),
          end: addDays(o.start, b),
          done: {},
          log: []
        });
      }
      toast(`${n} circuit${n > 1 ? 's' : ''} added to ${o.phase}`);
    },
    '',
    1
  );
}
function stagesForm(pid) {
  const p = by('projects', pid);
  const W = stW(p);
  form(
    'Stages and weights · ' + p.name,
    [
      {
        k: 'stages',
        t: 'textarea',
        rows: 3,
        l: 'Stages in order with how much of a circuit each one is worth, separated by commas. Leave out the numbers to split evenly.',
        full: 1
      }
    ],
    {
      stages: stgOf(p)
        .map(x => x + ' ' + Math.round(W[x] * 10) / 10 + '%')
        .join(', ')
    },
    o => {
      const L = String(o.stages || '')
        .split(',')
        .map(x => x.trim())
        .filter(Boolean)
        .map(x => {
          const m = x.match(/^(.*?)\s+(\d+(?:[.,]\d+)?)\s*%?$/);
          return m ? [m[1].trim(), +m[2].replace(',', '.')] : [x, 0];
        })
        .filter(x => x[0]);
      if (!L.length) return;
      const t = sum(L, x => x[1]);
      const sw = t ? Object.fromEntries(L.map(x => [x[0], x[1]])) : null;
      const o2 = { ...p, stages: L.map(x => x[0]) };
      if (sw) o2.stageW = sw;
      else delete o2.stageW;
      put('projects', o2);
      toast(
        t
          ? `${pl(L.length, 'stage', 'stages')} saved: ${L.map(x => x[0] + ' ' + Math.round((x[1] / t) * 100) + '%').join(', ')}`
          : `${pl(L.length, 'stage', 'stages')}, ${Math.round(100 / L.length)}% each`
      );
    }
  );
}
const phStat = (L, S_) => {
  const act = sum(L, t => cPct(t, S_)) / (L.length || 1),
    plan = sum(L, t => planPct(t)) / (L.length || 1);
  return {
    act,
    plan,
    var: act - plan,
    done: L.filter(t => cPct(t, S_) >= 100).length,
    n: L.length,
    start: L.map(t => t.start).sort()[0] || '',
    end:
      L.map(t => t.end)
        .sort()
        .pop() || ''
  };
};
const phPill = x =>
  x.act >= 99.5
    ? '<span class="pill g">Done</span>'
    : x.act < 0.5 && x.plan < 0.5
      ? '<span class="pill n">Not started</span>'
      : varPill(x.var);
const isLate = (t, S_) => cPct(t, S_) < 100 && today > t.end;
function cirGrid(g, groups, tick, m) {
  const W = stW(g.p);
  const S_ = g.S_;
  const hd = `<tr><th class="cgn">Circuit</th>${S_.map(s => {
    const n = g.T.filter(t => isDone(t, s)).length;
    return `<th class="cgs"><span class="cgf">${e(s)}</span><span class="cga" title="${e(s)}">${e(s.length > 5 ? s.slice(0, 4) + '.' : s)}</span><small>${Math.round(W[s])}% · ${n}/${g.T.length}</small></th>`;
  }).join('')}<th class="cgp">Done</th></tr>`;
  const cell = (t, s, nx) => {
    if (isDone(t, s)) {
      const d = t.done[s];
      return `<td><button class="cgc d" data-a="stgView" data-id="${e(t.id)}" data-s="${e(s)}" title="${e(s)} done ${fd(d.d)}${d.by ? ' by ' + e(d.by) : ''}" aria-label="${e(s)} done">${ic('check')}</button></td>`;
    }
    if (tick)
      return `<td><button class="cgc ${s === nx ? 'n' : 'l'}" data-a="stgTick" data-id="${e(t.id)}" data-s="${e(s)}" title="Mark ${e(s)} done" aria-label="Mark ${e(s)} done for ${e(cTxt(t))}">${ic('plus')}</button></td>`;
    return `<td><span class="cgc${s === nx ? ' nx' : ''}" aria-hidden="true"></span></td>`;
  };
  const rows = groups
    .map(
      ([ph, L]) =>
        `<tr class="cgph"><td colspan="${S_.length + 2}">${e(ph)}</td></tr>` +
        L.map(t => {
          const nx = cNext(t, S_);
          const late = isLate(t, S_),
            pc = cPct(t, S_);
          return `<tr class="${late ? 'late' : ''}${pc >= 100 ? ' fin' : ''}"><th scope="row" class="cgn"><b>${cName(t)}</b>${cTag(t)}<small>${late ? '<i class="lt">Overdue</i> · ' : ''}${fd(t.start).slice(0, 6)} – ${fd(t.end).slice(0, 6)}</small></th>${S_.map(s => cell(t, s, nx)).join('')}<td class="cgp"><b>${Math.round(pc)}%</b>${m ? `<button class="ic sm" data-a="cirEdit" data-id="${e(t.id)}" aria-label="Edit circuit" title="Edit circuit">${ic('edit')}</button>` : ''}</td></tr>`;
        }).join('')
    )
    .join('');
  return `<div class="card cgw"><table class="cg"><thead>${hd}</thead><tbody>${rows}</tbody></table></div>`;
}
function cirList(g, groups, tick, m) {
  const big = sum(groups, x => x[1].length) > 60 && groups.length > 1;
  return groups
    .map(
      ([ph, L]) =>
        `${big ? `<details class="sec phd"><summary class="phh"><h2>${e(ph)}</h2><span class="note">${pl(L.length, 'circuit', 'circuits')} · ${Math.round(sum(L, t => cPct(t, g.S_)) / L.length)}%</span></summary>` : `<div class="sec"><h2>${e(ph)}</h2>`}<div class="card cirs">${L.map(t => `<div class="cir"><div class="cn"><span class="seq">${e(String(t.seq || ''))}</span><div><b>${cName(t)}</b>${cTag(t)}<small class="note">${fd(t.start).slice(0, 6)} – ${fd(t.end).slice(0, 6)}</small></div></div>${chips(t, g.S_, tick)}<div class="acts">${when(t, g.S_)}<b class="num">${Math.round(cPct(t, g.S_))}%</b>${m ? `<button class="sm" data-a="cirEdit" data-id="${e(t.id)}" aria-label="Edit circuit">Edit</button>` : ''}</div></div>`).join('')}</div>${big ? '</details>' : '</div>'}`
    )
    .join('');
}
function weekCard(g, tick) {
  const ws = wkStart(today),
    we = addDays(ws, 6);
  const S_ = g.S_;
  const wk = g.T.filter(t => cPct(t, S_) < 100 && t.start <= we && t.end >= ws && !isLate(t, S_)),
    od = g.T.filter(t => isLate(t, S_));
  const row = (t, late) => {
    const nx = cNext(t, S_);
    return `<div class="wkr${late ? ' late' : ''}"><div><b>${cName(t)}</b>${cTag(t)}<small>${e(t.phase || '')} · ${late ? 'was due ' + fd(t.end).slice(0, 6) : 'planned ' + fd(t.start).slice(0, 6) + ' – ' + fd(t.end).slice(0, 6)}</small></div><div class="wkn"><small>Next</small><b>${e(nx)}</b></div>${tick ? `<button class="sm${late ? '' : ' pri'}" data-a="stgTick" data-id="${e(t.id)}" data-s="${e(nx)}">${ic('check')}Done</button>` : ''}</div>`;
  };
  const ticks = g.feed.filter(l => !l.undo && (l.d || '') >= ws).length;
  return `<div class="card wkc"><div class="ch"><h2>This week</h2><span class="note">${fd(ws).slice(0, 6)} – ${fd(we).slice(0, 6)} · ${ticks} stage${ticks === 1 ? '' : 's'} ticked so far</span></div>
 ${
   od.length
     ? `<div class="wkh lr">${od.length} overdue</div>${od
         .slice(0, F.wkall ? 99 : 4)
         .map(t => row(t, 1))
         .join('')}`
     : ''
 }
 <div class="wkh">${wk.length ? `${wk.length} planned this week` : 'Nothing else planned this week'}</div>${wk
   .slice(0, F.wkall ? 99 : 6)
   .map(t => row(t, 0))
   .join('')}
 ${!F.wkall && (od.length > 4 || wk.length > 6) ? `<button class="link" data-a="wkAll">Show all ${od.length + wk.length}</button>` : ''}</div>`;
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  wkAll: () => {
    F.wkall = 1;
    render();
  },
  cirEdit: d => cirForm(d.id ? by('tasks', d.id) : null, d.p),
  stgTick: d => {
    const t = by('tasks', d.id);
    if (!t) return;
    const S_ = stgOf(by('projects', t.projectId));
    if (isDone(t, d.s)) {
      toast(d.s + ' is already done');
      return;
    }
    const pre = S_.slice(0, Math.max(0, S_.indexOf(d.s))).filter(s => !isDone(t, s));
    const mk = (note, photo) => {
      const at = new Date().toISOString(),
        by_ = whoName(),
        dn = { ...(t.done || {}) },
        lg = [...(t.log || [])];
      pre.forEach(s => {
        dn[s] = { d: today, at, by: by_, note: '', photo: '', auto: d.s };
        lg.push({ d: today, at, s, by: by_, note: 'Filled in with ' + d.s });
      });
      dn[d.s] = { d: today, at, by: by_, note, photo };
      lg.push({ d: today, at, s: d.s, by: by_, note });
      return { ...t, done: dn, log: lg.slice(-40) };
    };
    if (d.j) {
      put('tasks', mk('', '')).then(() =>
        toast(pre.length ? `${cTxt(t)}: ${d.s} done, with ${pre.join(', ')}` : `${cTxt(t)}: ${d.s} done`)
      );
      return;
    }
    form(
      `${d.s} done · ${cTxt(t)}`,
      [
        { k: 'note', t: 'textarea', l: 'Comment (optional)', full: 1 },
        { k: 'photo', t: 'file', l: 'Photo (optional)', full: 1 }
      ],
      {},
      async o => {
        let ph = '';
        if (o.photo) {
          toast('Uploading…');
          try {
            ph = (await storeFile(o.photo)).fileUrl;
          } catch {
            toast('Photo upload failed, saved without it');
          }
        }
        const x = mk(o.note || '', ph);
        await put('tasks', x);
        toast(`${d.s} done. ${cTxt(t)} is now ${Math.round(cPct(x, S_))}%`);
      },
      pre.length
        ? `<p class="note" style="margin:0 auto 0 0"><span>This also marks done:</span> <span>${e(pre.join(', '))}</span></p>`
        : ''
    );
  },
  stgView: d => {
    const t = by('tasks', d.id);
    const x = t && t.done && t.done[d.s];
    if (!x) return;
    const S_ = stgOf(by('projects', t.projectId));
    const last = S_.filter(s => isDone(t, s)).pop() === d.s;
    modal(
      `<h2>${e(d.s)} · ${cName(t)}</h2><dl class="dl" style="margin-top:12px"><dt>Done</dt><dd>${fd(x.d)}</dd><dt>By</dt><dd>${e(x.by || '')}</dd><dt>Comment</dt><dd>${e(x.note || (x.auto ? 'Filled in with: ' + x.auto : '—'))}</dd></dl>${/^(\/_blob\/|data:image)/.test(x.photo || '') ? `<img class="prev" src="${e(x.photo)}" alt="Photo of ${e(d.s)}">` : ''}<div class="foot">${perm('progress.edit') && last ? `<button class="no" data-a="stgUndo" data-id="${e(t.id)}" data-s="${e(d.s)}" style="margin-right:auto">Mark not done</button>` : ''}<button data-a="close">Close</button></div>`
    );
  },
  stgUndo: async d => {
    const t = by('tasks', d.id);
    const dn = { ...(t.done || {}) };
    delete dn[d.s];
    Object.keys(dn).forEach(k => {
      if (dn[k] && dn[k].auto === d.s) delete dn[k];
    });
    close();
    await put('tasks', {
      ...t,
      done: dn,
      log: [...(t.log || []), { d: today, at: new Date().toISOString(), s: d.s, by: whoName(), undo: 1 }].slice(-40)
    });
    toast(d.s + ' reopened');
  }
});
