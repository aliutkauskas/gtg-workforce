/*
 * progress/my-work.js
 * The worker's My work page: only their own assigned tasks.
 */
P.mywork = () => {
  const p = myProj();
  if (!p)
    return (
      head('My work', '') +
      '<div class="card"><p class="note">No tasks have been given to you yet. Your manager adds you to a task when there is work for you.</p></div>'
    );
  const g = progOf(p.id);
  const J = myJobs(p.id).map(jobPrg),
    oJ = J.filter(x => x.d < x.n),
    fJ = J.filter(x => x.d >= x.n);
  const left = sum(oJ, x => x.n - x.d),
    tot = sum(J, x => x.n),
    dn = sum(J, x => x.d),
    pc = tot ? (dn / tot) * 100 : 0;
  return (
    head('My work', `${e(p.name)}${p.site ? ' · ' + e(p.site) : ''}`) +
    `<div class="mwtop">${J.length ? `<div class="ring sm" style="--p:${pc}"><b>${Math.round(pc)}%</b><small>my tasks</small></div>` : ''}<div>${J.length ? (oJ.length ? `<b>${pl(oJ.length, 'task', 'tasks')}</b> · ${left} to do` : '<b>All tasks finished</b>' + `${fJ.length ? `<br><span class="note">${pl(fJ.length, 'task', 'tasks')} finished</span>` : ''}`) : '<b>No tasks yet</b><br><span class="note">Your manager adds you to a task when there is work for you.</span>'}</div><button class="mwrep" data-a="isNew" data-p="${e(p.id)}">${ic('alert')}Report a problem</button></div>` +
    (oJ.length
      ? `<div class="grid c2 jobs">${oJ.map(x => jobCard(x, g.S_, 0, 1)).join('')}</div>`
      : J.length
        ? `<div class="card"><p class="note">All your tasks are finished. Great work.</p></div>`
        : '') +
    myIssues(p) +
    mySnags(p) +
    (fJ.length
      ? `<details class="sec fin"><summary>Finished tasks (${fJ.length})</summary><div class="grid c2 jobs">${fJ.map(x => jobCard(x, g.S_, 0, 0)).join('')}</div></details>`
      : '')
  );
};
function myWorkCard(w) {
  const p = myProj();
  if (!p) return '';
  const oJ = myJobs(p.id)
    .map(jobPrg)
    .filter(x => x.d < x.n);
  if (oJ.length) {
    const x = oJ[0];
    const t = x.T.find(t => !isDone(t, x.j.stage));
    return `<div class="card todo"><div class="ch"><h2>${ic('chart')} ${oJ.length === 1 ? e(x.j.name) : pl(oJ.length, 'task', 'tasks') + ' for you'} · ${sum(oJ, y => y.n - y.d)} to do</h2></div><p class="note" style="margin:0 0 10px"><span>Next</span>: <span>${e(x.j.stage)}</span> · ${t ? cName(t) : ''}</p><div class="acts"><button class="sm pri" data-a="go" data-p="mywork">Open my tasks</button><button class="sm" data-a="isNew" data-p="${e(p.id)}">${ic('alert')}Report a problem</button></div></div>`;
  }
  return '';
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  mwAll: () => {
    F.mwall = 1;
    render();
  },
  mwProj: () => {
    F.mwproj = !F.mwproj;
    F.mwall = 0;
    render();
  }
});
