/*
 * documents/page.js
 * The Documents page.
 */
P.docs = () => {
  const r = S.role,
    isW = r === 'worker',
    m = perm('docs.review'),
    rq = perm('docs.request');
  const tabs = isW
    ? [
        ['req', 'To do'],
        ['file', 'My documents']
      ]
    : [['req', 'Requests'], ['file', 'On file'], ...(rq ? [['tpl', 'Templates']] : [])];
  if (!tabs.some(t => t[0] === F.dtab)) F.dtab = tabs[0][0];
  const tabBar = `<div class="tabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" aria-selected="${F.dtab === k}" class="${F.dtab === k ? 'on' : ''}" data-a="dtab" data-t="${k}">${l}${k === 'req' ? `<span class="cnt">${(isW ? D.requests.filter(q => q.workerId === S.id && ['open', 'rejected'].includes(q.status)) : D.requests.filter(q => q.status === 'submitted')).length || ''}</span>` : k === 'file' && !isW ? `<span class="cnt">${D.docs.filter(d => d.status === 'pending').length || ''}</span>` : ''}</button>`).join('')}</div>`;
  let body = '';
  if (F.dtab === 'req') {
    let L = isW ? D.requests.filter(q => q.workerId === S.id) : D.requests;
    const ord = { submitted: 0, open: 1, rejected: 1, signed: 3, approved: 3, cancelled: 4 };
    L = [...L].sort((a, b) => (ord[a.status] ?? 5) - (ord[b.status] ?? 5) || (a.created < b.created ? 1 : -1));
    if (isW) {
      const cardW = q => {
        const todo = ['open', 'rejected'].includes(q.status);
        return `<div class="card req"><div class="ch"><div class="li"><span class="ib" style="background:var(--acc2);color:var(--acc)">${ic(q.kind === 'sign' ? 'shield' : 'file')}</span><div><h3>${e(q.name)}</h3><small class="note">${q.kind === 'sign' ? 'Read and sign' : 'Upload a photo or PDF'}${q.due && todo ? ' · due ' + fd(q.due) : ''}</small></div></div>${pill(reqSt(q))}</div>${q.note && todo ? `<p class="note">${e(q.note)}</p>` : ''}${q.status === 'rejected' && q.rejectNote ? `<div class="banner">Sent back: ${e(q.rejectNote)}</div>` : ''}<div class="acts">${todo ? `<button class="pri" data-a="${q.kind === 'sign' ? 'reqSign' : 'reqUpload'}" data-id="${e(q.id)}">${q.kind === 'sign' ? 'Read and sign' : 'Upload'}</button>` : `<button data-a="reqView" data-id="${e(q.id)}">View</button>`}</div></div>`;
      };
      const Lt = L.filter(q => ['open', 'rejected'].includes(q.status)),
        Ld = L.filter(q => !['open', 'rejected', 'cancelled'].includes(q.status));
      body =
        (Lt.length
          ? `<div class="grid c2">${Lt.map(cardW).join('')}</div>`
          : '<div class="card empty">Nothing to do. HR will send you requests here.</div>') +
        (Ld.length
          ? `<details class="sec fin"><summary>Sent and done (${Ld.length})</summary><div class="grid c2">${Ld.map(cardW).join('')}</div></details>`
          : '');
    } else
      body = tbl(
        ['Worker', 'Document', 'Sent', 'Status', ''],
        L.map(
          q =>
            `<tr><td>${wlink(q.workerId)}</td><td><b>${e(q.name)}</b><small>${q.kind === 'sign' ? 'Signature' : 'Upload'}${q.carId ? ' · car ' + e(by('cars', q.carId)?.plate || '') : ''}</small></td><td>${fd(q.created)}<small>${q.due && ['open', 'rejected'].includes(q.status) ? 'due ' + fd(q.due) : ''}</small></td><td>${pill(reqSt(q))}${q.signedAt ? `<small>${fd(q.signedAt)}</small>` : ''}</td><td><div class="acts">${m && q.status === 'submitted' ? `<button class="sm ok" data-a="reqApprove" data-id="${e(q.id)}">Approve</button>` : ''}<button class="sm" data-a="reqView" data-id="${e(q.id)}">Open</button></div></td></tr>`
        ),
        'stack',
        'No requests yet'
      );
  }
  if (F.dtab === 'file') {
    let L = isW ? D.docs.filter(d => d.workerId === S.id) : D.docs;
    L = [...L].sort(
      (a, b) =>
        (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1) || ((a.expires || '9') < (b.expires || '9') ? -1 : 1)
    );
    body = tbl(
      [...(!isW ? ['Worker'] : []), 'Document', 'Type', 'Valid until', 'Status', ''],
      L.map(d => {
        const q = d.requestId ? by('requests', d.requestId) : null;
        return `<tr>${!isW ? `<td>${wlink(d.workerId)}</td>` : ''}<td><b>${e(d.title)}</b><small>Added ${fd(d.uploaded)}</small></td><td>${e(d.type)}</td><td>${exp(d.expires)}</td><td>${pill(docSt(d))}</td><td><div class="acts">${q ? `<button class="sm" data-a="reqView" data-id="${e(q.id)}">View</button>` : docFileOk(d) ? `<button class="sm" data-a="docFile" data-id="${e(d.id)}">${ic('file')}Open</button>` : ''}${m && d.status === 'pending' ? `<button class="sm ok" data-a="docSet" data-id="${e(d.id)}" data-s="approved">Approve</button><button class="sm no" data-a="docSet" data-id="${e(d.id)}" data-s="rejected">Reject</button>` : ''}${m ? `<button class="sm" data-a="editDoc" data-id="${e(d.id)}">Edit</button>` : ''}</div></td></tr>`;
      }),
      'stack',
      'No documents yet'
    );
  }
  if (F.dtab === 'tpl')
    body = `<div class="grid c3">${D.templates.map(t => `<div class="card"><div class="ch"><div class="li"><span class="ib" style="background:var(--acc2);color:var(--acc)">${ic(t.kind === 'sign' ? 'shield' : 'file')}</span><h3>${e(t.name)}</h3></div></div><p class="note" style="margin:10px 0">${t.kind === 'sign' ? 'Worker reads and signs' : 'Worker uploads a file'}${t.needsExpiry ? ' · asks for expiry date' : ''}<br>${{ onboard: 'Sent automatically to new workers', car: 'Sent automatically when a car is assigned', housing: 'Sent automatically on housing check-in' }[t.trigger] || 'Sent by HR when needed'}</p><div class="acts"><button class="sm" data-a="tplEdit" data-id="${e(t.id)}">Edit</button><button class="sm pri" data-a="reqNew" data-t="${e(t.id)}">Send to a worker</button></div></div>`).join('')}</div>`;
  const open = D.requests.filter(q => q.status === 'open' || q.status === 'rejected').length,
    sub = D.requests.filter(q => q.status === 'submitted').length;
  return (
    head(
      isW ? 'My documents' : 'Documents',
      isW
        ? 'Upload what HR asks for and sign agreements here.'
        : `${(n => n + (n === 1 ? ' upload' : ' uploads'))(sub + D.docs.filter(d => d.status === 'pending').length)} to review · ${open} waiting for workers · ${pl(D.docs.filter(d => docSt(d) === 'expired').length, 'expired document', 'expired documents')}`,
      isW
        ? perm('docs.upload')
          ? `<button data-a="editDoc">Add a document</button>`
          : ''
        : rq
          ? `${F.dtab === 'tpl' ? `<button data-a="tplEdit">${ic('file')}New template</button>` : ''}${m ? `<button data-a="editDoc">${ic('file')}Add a document</button>` : ''}<button class="pri" data-a="reqNew">${ic('up')}Request a document</button>`
          : m
            ? `<button class="pri" data-a="editDoc">${ic('file')}Add a document</button>`
            : ''
    ) +
    (isW ? myContractCard() : '') +
    tabBar +
    body
  );
};

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  dtab: d => {
    F.dtab = d.t;
    render();
  },
  editDoc: d => {
    const cur = d.id ? by('docs', d.id) : null;
    form(
      cur ? 'Edit document' : 'Add document',
      FORMS.doc(),
      cur || { workerId: d.w },
      o => saveDoc(cur, o),
      perm('docs.review') ? delBtn('docs', d.id) : ''
    );
  },
  docSet: d => {
    const x = by('docs', d.id);
    put('docs', { ...x, status: d.s });
  },
  docFile: d => {
    const x = by('docs', d.id);
    if (!x || !docFileOk(x)) return;
    modal(
      `<div class="ch"><div><h2>${e(x.title)}</h2><p class="note" style="margin:4px 0 0">${e(wname(x.workerId))}${x.expires ? ' · valid until ' + fd(x.expires) : ''}</p></div>${pill(docSt(x))}</div><div style="margin-top:14px">${fileView({ ...x, name: x.title })}</div><div class="foot" style="display:flex;justify-content:flex-end;margin-top:16px"><button class="pri" data-a="close">Close</button></div>`,
      1
    );
  },
  reqNew: d => {
    if (d.t) {
      const t = by('templates', d.t);
      form(
        'Send: ' + t.name,
        [
          { k: 'workerId', t: 'select', l: 'Worker', o: wOpts(), req: 1 },
          { k: 'due', t: 'date', l: 'Due by', d: addDays(today, 7) },
          { k: 'note', l: 'Message (optional)', full: 1 }
        ],
        {},
        o => {
          if (sendRequest(t, o.workerId, o)) toast(t.name + ' requested from ' + wname(o.workerId));
        }
      );
    } else requestForm(d.w);
  },
  tplEdit: d => tplForm(d.id ? by('templates', d.id) : null)
});
