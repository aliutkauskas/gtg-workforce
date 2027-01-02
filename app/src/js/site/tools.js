/*
 * site/tools.js
 * Tools register.
 */
// ---------- tools register ----------
const TST = { store: ['In store', 'g'], issued: ['Issued', 'b'], repair: ['In repair', 'a'], lost: ['Lost / damaged', 'r'] };
const tst = t => `<span class="pill ${(TST[t.status] || TST.store)[1]}">${(TST[t.status] || TST.store)[0]}</span>`;
P.tools = () => {
  const m = perm('tools.edit');
  let L = [...D.tools];
  if (F.q) {
    const q = F.q.toLowerCase();
    L = L.filter(t =>
      (t.name + ' ' + (t.serial || '') + ' ' + (t.category || '') + ' ' + wname(t.workerId)).toLowerCase().includes(q)
    );
  }
  if (F.status && TST[F.status]) L = L.filter(t => (t.status || 'store') === F.status);
  L.sort((a, b) => a.name.localeCompare(b.name));
  const due = D.tools.filter(t => t.serviceDue && days(today, t.serviceDue) <= 30);
  return (
    head(
      'Tools and equipment',
      `${pl(D.tools.length, 'item', 'items')} · ${D.tools.filter(t => t.status === 'issued').length} issued · ${eur(sum(D.tools, t => +t.value || 0))} total value${due.length ? ` · ${due.length} service due` : ''}`,
      m ? `<button class="pri" data-a="editTool">Add tool</button>` : ''
    ) +
    `<div class="bar" style="margin-bottom:12px"><input type="search" placeholder="Search tool, serial or person" data-f="q" id="f-q" value="${e(F.q)}"><select data-f="status" id="f-st">${opt(
      Object.entries(TST).map(([k, v]) => [k, v[0]]),
      F.status,
      'All statuses'
    )}</select></div>` +
    tbl(
      ['Tool', 'Status', 'With', 'Site', 'Service due', '#Value', ''],
      L.map(
        t =>
          `<tr><td><b>${e(t.name)}</b><small>${e(t.category || '')}${t.serial ? ' · S/N ' + e(t.serial) : ''}</small></td><td>${tst(t)}</td><td>${t.workerId ? wlink(t.workerId) : '<span class="note">Store</span>'}${t.issuedOn ? `<small>since ${fd(t.issuedOn)}</small>` : ''}</td><td>${t.projectId ? e(by('projects', t.projectId)?.site || pname(t.projectId)) : '<span class="note">Warehouse</span>'}</td><td>${t.serviceDue ? exp(t.serviceDue) : '—'}</td><td class="num">${t.value ? eur(t.value) : '—'}</td><td><div class="acts">${m ? (t.status === 'issued' ? `<button class="sm" data-a="toolBack" data-id="${e(t.id)}">Returned</button>` : `<button class="sm" data-a="toolIssue" data-id="${e(t.id)}">Issue</button>`) + `<button class="sm" data-a="editTool" data-id="${e(t.id)}">Edit</button>` : ''}</div></td></tr>`
      ),
      'stack',
      'No tools registered yet'
    )
  );
};
const myTools = wid => D.tools.filter(t => t.workerId === wid && t.status === 'issued');

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  editTool: d => {
    const cur = d.id ? by('tools', d.id) : null;
    form(
      cur ? 'Edit tool' : 'Add tool',
      [
        ...coField(),
        { k: 'name', l: 'Tool / equipment', req: 1, full: 1 },
        {
          k: 'category',
          t: 'select',
          l: 'Category',
          o: ['Power tool', 'Hand tool', 'Measuring', 'Welding', 'Lifting', 'Access / ladders', 'Safety equipment', 'Other'].map(
            x => [x, x]
          )
        },
        { k: 'serial', l: 'Serial / asset no.' },
        { k: 'value', t: 'number', l: 'Value €' },
        { k: 'serviceDue', t: 'date', l: 'Next service / inspection' },
        { k: 'status', t: 'select', l: 'Status', o: Object.entries(TST).map(([k, v]) => [k, v[0]]) },
        { k: 'projectId', t: 'select', l: 'Site', o: pOpts(), blank: 'Warehouse' },
        { k: 'notes', t: 'textarea', l: 'Notes', full: 1 }
      ],
      cur || { status: 'store' },
      o => {
        if (o.status !== 'issued') {
          o.workerId = '';
          o.issuedOn = '';
        }
        put('tools', { ...(cur || {}), ...o, id: cur ? cur.id : uid('t') });
      },
      cur ? delBtn('tools', cur.id) : ''
    );
  },
  toolIssue: d => {
    const t = by('tools', d.id);
    form(
      'Issue · ' + t.name,
      [
        { k: 'workerId', t: 'select', l: 'Give to', o: wOpts(), req: 1 },
        { k: 'issuedOn', t: 'date', l: 'Date', d: today }
      ],
      {},
      o => {
        const w = by('workers', o.workerId);
        put('tools', {
          ...t,
          ...o,
          status: 'issued',
          projectId: w?.projectId || t.projectId || '',
          log: [...(t.log || []), { d: o.issuedOn, a: 'issued', w: o.workerId }].slice(-20)
        });
        toast(t.name + ' issued to ' + wname(o.workerId));
      }
    );
  },
  toolBack: d => {
    const t = by('tools', d.id);
    put('tools', {
      ...t,
      status: 'store',
      workerId: '',
      issuedOn: '',
      log: [...(t.log || []), { d: today, a: 'returned', w: t.workerId }].slice(-20)
    });
    toast(t.name + ' returned');
  }
});
