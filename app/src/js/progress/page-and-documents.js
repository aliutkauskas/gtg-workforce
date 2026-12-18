/*
 * progress/page-and-documents.js
 * The Project progress page and project documents.
 */
P.progress = () => {
  const ps = progProjects();
  const m = perm('progress.edit');
  if (!ps.length)
    return (
      head('Project progress', '') +
      `<div class="card"><p class="note">No subcontracting projects yet. Set a client or a project to Subcontracting and its progress and documents appear here.</p></div>`
    );
  const p = ps.find(x => x.id === F.pp) || ps[0];
  const g = progOf(p.id);
  const cli = S.role === 'client';
  const tab = ['docs', 'snags', 'hand', ...(cli ? [] : ['iss', 'jobs'])].includes(F.ptab) ? F.ptab : 'prog';
  const tick = perm('progress.tick');
  const dl = D.diary.filter(d => d.projectId === p.id).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  const docs = D.pdocs.filter(d => d.projectId === p.id && (!cli || d.share));
  const top = head(
    e(p.name) + ' ' + tpill('subcontracting'),
    [e(cname(p.clientId)), e(p.site || ''), p.start ? `${fd(p.start)}${p.end ? ' – ' + fd(p.end) : ''}` : '']
      .filter(Boolean)
      .join(' · '),
    (ps.length > 1
      ? `<select data-f="pp" id="f-pp" aria-label="Project">${opt(
          ps.map(x => [x.id, x.name]),
          p.id
        )}</select>`
      : '') +
      (tab === 'jobs'
        ? m
          ? `<button class="pri" data-a="jobNew" data-p="${e(p.id)}">${ic('plus')}New task</button>`
          : ''
        : tab === 'iss'
          ? `<button class="pri" data-a="isNew" data-p="${e(p.id)}">${ic('alert')}Report a problem</button>`
          : tab === 'snags'
            ? m || cli
              ? `<button class="pri" data-a="snNew" data-p="${e(p.id)}">${ic('plus')}Add snag</button>`
              : ''
            : tab === 'hand'
              ? ''
              : m
                ? tab === 'docs'
                  ? `<button class="pri" data-a="pdocEdit" data-p="${e(p.id)}">${ic('up')}Upload document</button>`
                  : `<button data-a="stgEdit" data-p="${e(p.id)}">Stages and weights</button><button class="pri" data-a="cirBulk" data-p="${e(p.id)}">${ic('plus')}Add circuits</button>`
                : '') +
      (tab === 'prog' ? `<button data-a="prgRep" data-p="${e(p.id)}">${ic('down')}Export report</button>` : '')
  );
  const ws = wkStart(today);
  const wt = g.feed.filter(l => !l.undo && (l.d || '') >= ws).length;
  const od = g.T.filter(t => isLate(t, g.S_)).length;
  const hero = `<div class="card pgh"><div class="pgh-m"><small>Work done</small><div class="pgh-n"><b>${Math.round(g.act)}<span>%</span></b>${g.T.length ? varPill(g.var) : ''}</div><div class="track big"><i style="width:${Math.min(100, g.act)}%"></i><s style="left:${Math.min(100, g.plan)}%" title="Planned by today"></s></div><small>Planned by today ${Math.round(g.plan)}% · ${Math.round(g.var) === 0 ? 'on plan' : Math.abs(Math.round(g.var)) + (g.var > 0 ? ' points ahead' : ' points behind')}</small></div>
  <dl class="pgh-f"><div><dt>Circuits finished</dt><dd>${g.done}<small> / ${g.T.length}</small></dd></div><div><dt>Ticked this week</dt><dd>${wt}</dd></div><div><dt>Overdue</dt><dd class="${od ? 'neg' : ''}">${od}</dd></div><div><dt>Last update</dt><dd class="sm">${g.last ? fd(g.last) : '—'}</dd></div></dl>
  <div class="pglast"><small>Latest site diary</small>${
    dl
      ? `<div class="t">${fd(dl.date)} · ${num(+dl.headcount || 0)} on site${dl.weather ? ' · ' + e(dl.weather) : ''}</div><p>${e(dl.work || '')}</p>${dl.delays ? `<p class="warn a">Delay: ${e(dl.delays)}</p>` : ''}${(
          dl.photos || []
        )
          .filter(x => /^(\/_blob\/|data:image)/.test(x.url || ''))
          .slice(0, 3)
          .map(x => `<img src="${e(x.url)}" alt="Site photo">`)
          .join('')}`
      : '<p class="note">No diary entries yet.</p>'
  }</div></div>`;
  const pval = pValCard(p);
  const tabs = `<div class="tabs" role="tablist"><button role="tab" aria-selected="${tab === 'prog'}" class="${tab === 'prog' ? 'on' : ''}" data-a="ptab" data-t="prog">Progress</button>${
    cli
      ? ''
      : `<button role="tab" aria-selected="${tab === 'jobs'}" class="${tab === 'jobs' ? 'on' : ''}" data-a="ptab" data-t="jobs">Tasks<span class="cnt">${
          jobsOf(p.id).filter(j => {
            const x = jobPrg(j);
            return x.d < x.n;
          }).length || ''
        }</span></button>`
  }<button role="tab" aria-selected="${tab === 'docs'}" class="${tab === 'docs' ? 'on' : ''}" data-a="ptab" data-t="docs">Documents<span class="cnt">${docs.length || ''}</span></button><button role="tab" aria-selected="${tab === 'snags'}" class="${tab === 'snags' ? 'on' : ''}" data-a="ptab" data-t="snags">Snags<span class="cnt">${D.snags.filter(x => x.projectId === p.id && x.status !== 'closed').length || ''}</span></button>${cli ? '' : `<button role="tab" aria-selected="${tab === 'iss'}" class="${tab === 'iss' ? 'on' : ''}" data-a="ptab" data-t="iss">Problems<span class="cnt">${D.issues.filter(x => x.projectId === p.id && x.status !== 'done').length || ''}</span></button>`}<button role="tab" aria-selected="${tab === 'hand'}" class="${tab === 'hand' ? 'on' : ''}" data-a="ptab" data-t="hand">Handover</button></div>`;
  let body = '';
  if (tab === 'prog') {
    if (!g.T.length)
      body = `<div class="card"><p class="note">No circuits yet.${m ? ' Use Add circuits to paste the names, such as “COLO1-CE1-MSD01”, one per line. Each circuit gets the stages ' + e(g.S_.join(', ')) + '.' : ''}</p></div>`;
    else {
      const pf = F.cph || '',
        q = (F.cq || '').toLowerCase();
      const phs = `<div class="card pho"><div class="ch"><h2>Phases</h2><span class="note">Bar: work done · line: planned by today</span></div>${g.ph
        .map(([ph, L]) => {
          const x = phStat(L, g.S_);
          return `<button class="phr${pf === ph ? ' on' : ''}" data-a="phSel" data-k="${e(ph)}" aria-pressed="${pf === ph}"><span class="phn"><b>${e(ph)}</b><small>${x.done}/${x.n} circuits · ${fd(x.start).slice(0, 6)} – ${fd(x.end).slice(0, 6)}</small></span><span class="track"><i style="width:${Math.min(100, x.act)}%"></i><s style="left:${Math.min(100, x.plan)}%"></s></span><b class="num">${Math.round(x.act)}%</b>${phPill(x)}</button>`;
        })
        .join('')}</div>`;
      const fw = F.cwho || '',
        okW = t => !fw || (fw === '-' ? !cWho(t).length : cWho(t).includes(fw));
      const groups = g.ph
        .filter(x => !pf || x[0] === pf)
        .map(([ph, L]) => [ph, L.filter(t => (!q || cTxt(t).toLowerCase().includes(q)) && okW(t))])
        .filter(x => x[1].length);
      const wOpt = (() => {
        const ids = [...new Set([...pWorkers(p.id).map(w => w.id), ...g.T.flatMap(cWho)])];
        return ids.map(id => [id, wname(id) + ' (' + g.T.filter(t => cWho(t).includes(id) && cPct(t, g.S_) < 100).length + ')']);
      })();
      const vw = F.cview === 'list' ? 'list' : 'grid';
      const bar = `<div class="filters cgbar"><h2>Circuits</h2><input type="search" data-f="cq" id="f-cq" placeholder="Search circuits" value="${e(F.cq || '')}" aria-label="Search circuits">${
        g.ph.length > 1
          ? `<select data-f="cph" id="f-cph" aria-label="Phase"><option value="">All phases</option>${opt(
              g.ph.map(x => [x[0], x[0]]),
              pf
            )}</select>`
          : ''
      }${!cli && wOpt.length ? `<select data-f="cwho" id="f-cwho" aria-label="Person"><option value="">Everyone</option><option value="-"${fw === '-' ? ' selected' : ''}>Not assigned</option>${opt(wOpt, fw)}</select>` : ''}<div class="segv" role="group" aria-label="View"><button class="${vw === 'grid' ? 'on' : ''}" data-a="cview" data-v="grid" aria-pressed="${vw === 'grid'}">Grid</button><button class="${vw === 'list' ? 'on' : ''}" data-a="cview" data-v="list" aria-pressed="${vw === 'list'}">List</button></div></div>`;
      body =
        `<div class="pgtop">${phs}${weekCard(g, tick)}</div>` +
        bar +
        (groups.length
          ? vw === 'grid'
            ? cirGrid(g, groups, tick, m) +
              `<p class="note cgkey"><span class="cgc d">${ic('check')}</span> done <span class="cgc n">${ic('plus')}</span> next, tap to tick <span class="cgc${tick ? ' l' : ''}"></span> ${tick ? 'later (ticking it also fills in the earlier stages)' : 'later'}</p>`
            : cirList(g, groups, tick, m)
          : '<div class="card"><p class="note">No circuits match.</p></div>');
    }
    body += feedCard(g);
  } else if (tab === 'snags') body = snagTab(p);
  else if (tab === 'iss') body = issTab(p);
  else if (tab === 'jobs') body = jobTab(p, g);
  else if (tab === 'hand') body = hoTab(p);
  else {
    body = docs.length
      ? DCAT.filter(c => docs.some(d => (d.category || 'Other') === c))
          .map(
            c =>
              `<div class="sec"><h2>${e(c)}</h2>` +
              tbl(
                ['Document', 'Rev.', 'Status', 'Date', ...(cli ? [] : ['Client']), ''],
                docs
                  .filter(d => (d.category || 'Other') === c)
                  .sort((a, b) => a.title.localeCompare(b.title))
                  .map(
                    d =>
                      `<tr><td><b>${e(d.title)}</b><small>${e(d.ref || '')}${d.fileName ? ' · ' + e(d.fileName) : ''}</small></td><td>${e(d.rev || '—')}</td><td><span class="pill ${(DST[d.status] || DST.draft)[1]}">${(DST[d.status] || DST.draft)[0]}</span></td><td>${fd(d.date)}</td>${cli ? '' : `<td>${d.share ? '<span class="pill g">Shared</span>' : '<span class="pill n">Internal</span>'}</td>`}<td><div class="acts">${/^(\/_blob\/|data:)/.test(d.fileUrl || '') ? `<button class="sm" data-a="pdocView" data-id="${e(d.id)}">${ic('file')}Open</button>` : '<span class="note">No file</span>'}${m ? `<button class="sm" data-a="pdocEdit" data-id="${e(d.id)}">Edit</button>` : ''}</div></td></tr>`
                  )
              ) +
              `</div>`
          )
          .join('')
      : `<div class="card"><p class="note">No documents ${cli ? 'shared yet' : 'yet. Upload drawings, RAMS, ITPs, certificates and handover documents, and choose which ones the client can see'}.</p></div>`;
  }
  return top + hero + pval + tabs + body;
};
function pdocForm(cur, pid) {
  form(
    cur ? 'Edit document' : 'Upload project document',
    [
      { k: 'file', t: 'file', l: 'File: PDF, drawing or photo', full: 1 },
      { k: 'title', l: 'Title', req: 1, full: 1 },
      { k: 'category', t: 'select', l: 'Type', o: DCAT.map(x => [x, x]) },
      { k: 'ref', l: 'Document number' },
      { k: 'rev', l: 'Revision', d: 'A' },
      { k: 'status', t: 'select', l: 'Status', o: Object.entries(DST).map(([k, v]) => [k, v[0]]) },
      { k: 'date', t: 'date', l: 'Date', d: today },
      {
        k: 'share',
        t: 'select',
        l: 'Client can see it',
        o: [
          ['1', 'Yes, share with the client'],
          ['', 'No, internal only']
        ]
      }
    ],
    cur ? { ...cur, share: cur.share ? '1' : '' } : { projectId: pid, status: 'issued', share: '1' },
    async o => {
      const f = o.file;
      delete o.file;
      let x = {};
      if (f) {
        toast('Uploading…');
        try {
          const st = await storeFile(f);
          x = { fileUrl: st.fileUrl, fileName: st.fileName, fileType: st.fileType };
        } catch (er) {
          toast((er && er.message) || 'Upload failed', 'bad');
          return false;
        }
      }
      o.share = !!o.share;
      await put('pdocs', {
        ...(cur || {}),
        ...o,
        ...x,
        projectId: cur ? cur.projectId : pid,
        id: cur ? cur.id : uid('pd'),
        by: cur ? cur.by : whoName()
      });
      toast('Document saved');
    },
    cur ? delBtn('pdocs', cur.id) : ''
  );
}
function pdocView(d) {
  const u = String(d.fileUrl || '');
  if (!/^(\/_blob\/|data:)/.test(u)) return;
  const img = (d.fileType || '').startsWith('image/');
  modal(
    `<h2>${e(d.title)}</h2><p class="note" style="margin:4px 0 12px">${e(d.category || '')} · Rev. ${e(d.rev || '—')} · ${fd(d.date)}</p>${img ? `<img class="prev" src="${e(u)}" alt="${e(d.title)}">` : `<p class="note">${e(d.fileName || 'file')} is a PDF. Download it to open it.</p>`}<div class="foot"><button data-a="close">Close</button><button class="pri" data-a="pdocDl" data-id="${e(d.id)}" id="pd-dl" hidden>Download</button></div>`,
    1
  );
  getDl().then(x => {
    const b = $('#pd-dl');
    if (x && b) b.hidden = false;
  });
}

const whoName = () =>
  S.role === 'client'
    ? CU()?.name || cname(S.id)
    : S.role === 'worker'
      ? wname(S.id)
      : (window.GTG_ME && GTG_ME.name) ||
        { superadmin: 'Alan', admin: 'Rasa Vaitkienė', manager: 'Laura Stankevičienė', accountant: 'Vaida Jankauskienė' }[
          S.role
        ] ||
        '';

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  ptab: d => {
    F.ptab = d.t;
    render();
  },
  phSel: d => {
    F.cph = F.cph === d.k ? '' : d.k;
    render();
  },
  cview: d => {
    F.cview = d.v;
    render();
  },
  cirBulk: d => bulkForm(d.p),
  stgEdit: d => stagesForm(d.p),
  pdocEdit: d => pdocForm(d.id ? by('pdocs', d.id) : null, d.p),
  pdocView: d => pdocView(by('pdocs', d.id)),
  pdocDl: async d => {
    const x = by('pdocs', d.id);
    const dl = await getDl();
    if (!dl || !x) return;
    try {
      const b = await (await fetch(x.fileUrl)).blob();
      await dl.save({ filename: x.fileName || x.title, data: b });
      toast('Saved');
    } catch {
      toast('Download cancelled or not allowed');
    }
  }
});
