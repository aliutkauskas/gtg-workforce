/*
 * people/contracts-esign-and-page.js
 * E-signatures (drawn, or Smart-ID / Mobile-ID through Dokobit), the contract forms and the Contracts & Sodra
 * page.
 */
// ---------- e-signatures: draw on screen, or Smart-ID / Mobile-ID / ID card through Dokobit ----------
const ESM = () => (by('settings', 'esign') || {}).mode === 'dokobit';
let ESC = null,
  ESCl = 0;
async function esLoad() {
  if (!window.GTG_SERVER || ESCl) return;
  ESCl = 1;
  try {
    ESC = await GTG_SERVER.api('/api/gtg/esign');
  } catch (x) {
    ESC = { err: x.message || 'Could not load' };
  }
  schedule();
}
const esSt = s =>
  ({ pending: 'Waiting', sent: 'Waiting', signed: 'Signed', declined: 'Declined', failed: 'Stopped' })[s] || s || 'Waiting';
function esCard() {
  const on = ESM(),
    sa = S.role === 'superadmin';
  if (on && window.GTG_SERVER && !ESCl) esLoad();
  const c = ESC || {};
  const st = !on
    ? ''
    : window.GTG_SERVER
      ? c.err
        ? `<span class="pill r">${e(c.err)}</span>`
        : !ESCl || !ESC
          ? '<span class="pill">Checking…</span>'
          : c.hasToken
            ? `<span class="pill g">Connected</span> ${c.sandbox ? '<span class="pill a">Sandbox</span>' : '<span class="pill b">Live</span>'}`
            : '<span class="pill a">Token not added</span>'
      : '<span class="pill a">Beta: simulated</span>';
  return `<div class="card sec esc"><div class="ch"><div><h2>How workers sign contracts</h2><p class="note" style="margin:4px 0 0">${on ? 'Workers sign with Smart-ID, Mobile-ID or an ID card through Dokobit. That is a qualified e-signature, legally the same as signing on paper.' : 'Workers draw their signature on the screen. Simple and free, but it is not a qualified e-signature.'}</p></div>${st}</div>
 <div class="seg2">${[
   ['draw', 'Draw on screen', 'Free, works now'],
   ['dokobit', 'Smart-ID, Mobile-ID, ID card', 'Through Dokobit, paid per signature']
 ]
   .map(
     ([k, t, d]) =>
       `<button class="${(on ? 'dokobit' : 'draw') === k ? 'on' : ''}" data-a="esMode" data-m="${k}"${sa ? '' : ' disabled'}><b>${t}</b><small>${d}</small></button>`
   )
   .join('')}</div>
 ${
   on
     ? `<dl class="dl" style="margin-top:12px"><dt>Signs for the company</dt><dd>${e((window.GTG_SERVER ? c.signerEmail : (by('settings', 'esign') || {}).signerEmail) || 'Nobody: only the worker signs')}</dd><dt>Dokobit address</dt><dd>${e((window.GTG_SERVER ? c.base : '') || 'https://beta.dokobit.com')}</dd></dl>
 <p class="note" style="margin-top:8px">Contracts must be sent as PDF. Dokobit emails each signer a link, and the signed PDF comes back here by itself. Then the 1-SD is prepared.</p>${sa ? `<div class="acts" style="margin-top:10px"><button class="sm" data-a="esCfg">${ic('edit')}Dokobit settings</button></div>` : ''}`
     : ''
 }</div>`;
}
function esPanel(q) {
  const es = q.esign;
  const st = S.role !== 'worker' && S.role !== 'client';
  if (q.signedVia && q.signedFileUrl)
    return `<div class="esp ok"><b>${ic('check')}Signed with a qualified e-signature</b><small>${e(q.signedVia)}${q.signedName ? ' · ' + e(q.signedName) : ''} · ${fd(q.signedAt)}</small>${fileView({ fileUrl: q.signedFileUrl, fileName: 'signed.pdf', fileType: 'application/pdf' })}</div>`;
  if (es && es.token && es.status !== 'failed')
    return `<div class="esp"><b>Sent for Smart-ID signing ${fd(String(es.sentAt || '').slice(0, 10))}${es.sandbox ? ' <span class="pill a">Sandbox</span>' : ''}${es.demo ? ' <span class="pill a">Beta</span>' : ''}</b><div class="list">${(es.signers || []).map(x => `<div><span>${x.id === 'company' ? 'Company' : e(wname(q.workerId))}<small>${e(x.email || '')}</small></span>${pill(x.status === 'signed' ? 'approved' : 'pending')}</div>`).join('')}</div>${st ? `<div class="acts" style="margin-top:8px">${es.demo ? `<button class="sm pri" data-a="esDemo" data-id="${e(q.id)}">Simulate signing</button>` : `<button class="sm" data-a="esCheck" data-id="${e(q.id)}">Check now</button>`}</div>` : ''}</div>`;
  if (es && es.status === 'failed' && st)
    return `<div class="esp bad"><b>E-signing stopped</b><small>${e(es.remote || 'Declined or expired')}</small><div class="acts" style="margin-top:8px"><button class="sm pri" data-a="esSend" data-id="${e(q.id)}">Send again</button></div></div>`;
  if (st && ESM() && q.kind === 'sign' && ['open', 'rejected'].includes(q.status) && perm('workers.edit'))
    return `<div class="esp"><b>Not sent to Dokobit yet</b><small>Needs the contract as a PDF and the worker's email.</small><div class="acts" style="margin-top:8px"><button class="sm pri" data-a="esSend" data-id="${e(q.id)}">Send for Smart-ID signing</button></div></div>`;
  return '';
}
async function esSend(id) {
  const q = by('requests', id);
  if (!q) return;
  const w = by('workers', q.workerId);
  const isPdf = /pdf/i.test(q.fileType || '') || /\.pdf$/i.test(q.fileName || '');
  if (!isPdf || !q.fileUrl) {
    toast('Attach the contract as a PDF first');
    return false;
  }
  if (!/@/.test((w && w.email) || '')) {
    toast("Add the worker's email first");
    return false;
  }
  if (window.GTG_SERVER) {
    try {
      toast('Sending to Dokobit…');
      await GTG_SERVER.api('/api/gtg/esign/send/' + encodeURIComponent(id), { method: 'POST' });
      toast('Sent. Dokobit emails the signing link.');
      return true;
    } catch (x) {
      toast(x.message, 'bad');
      return false;
    }
  }
  const cfg = by('settings', 'esign') || {};
  await put('requests', {
    ...q,
    esign: {
      provider: 'dokobit',
      token: 'demo-' + uid('t'),
      status: 'sent',
      sentAt: new Date().toISOString(),
      demo: 1,
      sandbox: 1,
      signers: [
        { id: 'w-' + q.workerId, email: w.email, status: 'pending' },
        ...(cfg.signerEmail ? [{ id: 'company', email: cfg.signerEmail, status: 'pending' }] : [])
      ]
    }
  });
  toast('Sent (simulated in the beta).');
  return true;
}
function ctForm(wid) {
  form(
    'Send a work contract to sign',
    [
      { k: 'workerId', t: 'select', l: 'Worker', o: wOpts(), req: 1, full: 1 },
      ESM()
        ? { k: 'file', t: 'file', l: 'The contract as PDF (for Smart-ID signing)', accept: 'application/pdf', req: 1, full: 1 }
        : { k: 'file', t: 'file', l: 'The contract: PDF or photo', full: 1 },
      { k: 'cStart', t: 'date', l: 'Work starts (insurance starts)', req: 1 },
      {
        k: 'cType',
        t: 'select',
        l: 'Contract',
        o: [
          ['open', 'Open-ended'],
          ['fixed', 'Fixed-term']
        ]
      },
      { k: 'cEnd', t: 'date', l: 'Fixed-term: ends on' },
      { k: 'cPos', l: 'Position' },
      { k: 'note', l: 'Message to the worker (optional)', full: 1 }
    ],
    { workerId: wid || '', cStart: addDays(today, 7), cPos: wid ? by('workers', wid)?.position : '' },
    async o => {
      const w = by('workers', o.workerId);
      if (!w) return;
      let st = {};
      if (o.file) {
        toast('Uploading the contract…');
        try {
          st = await storeFile(o.file);
        } catch (er) {
          toast((er && er.message) || 'Upload failed');
          return false;
        }
      }
      const body = `WORK CONTRACT\n\nEmployer: ${COMP(coOf(w)).name || 'GTGlobal Engineering'}\nWorker: ${wn(w)}\nPosition: ${o.cPos || w.position || ''}\nWork starts: ${fd(o.cStart)}\nContract: ${o.cType === 'fixed' ? 'fixed-term' + (o.cEnd ? ', until ' + fd(o.cEnd) : '') : 'open-ended'}\n\n${ESM() ? 'The full contract is attached above. You sign the PDF itself with Smart-ID, Mobile-ID or an ID card, through the link Dokobit emails you.' : (st.fileUrl ? 'The full contract is attached above. ' : '') + 'By signing here you confirm that you have read the contract and agree to it.'}`;
      const rid = uid('rq');
      await put('requests', {
        id: rid,
        workerId: w.id,
        templateId: '',
        name: 'Work contract',
        kind: 'sign',
        docType: 'Contract',
        isContract: 1,
        needsExpiry: false,
        note: o.note || 'Please read your work contract and sign it.',
        due: prevWd(o.cStart) < today ? today : prevWd(o.cStart),
        status: 'open',
        created: today,
        body,
        cStart: o.cStart,
        cType: o.cType,
        cEnd: o.cType === 'fixed' ? o.cEnd : '',
        cPos: o.cPos || w.position || '',
        ...st,
        carId: ''
      });
      if (ESM()) {
        await esSend(rid);
        return;
      }
      toast('Contract sent to ' + wn(w) + '. The 1-SD is prepared when they sign.');
    }
  );
}
function tmForm(wid, own) {
  const w = by('workers', wid);
  const who = own ? 'worker' : 'company';
  form(
    own ? 'Ask to end my contract' : 'End a contract' + (w ? ' · ' + wn(w) : ''),
    [
      ...(own || wid ? [] : [{ k: 'workerId', t: 'select', l: 'Worker', o: wOpts(), req: 1, full: 1 }]),
      { k: 'ground', t: 'select', l: own ? 'Why are you leaving?' : 'Ground (Labour Code)', o: tgOpts(who), req: 1, full: 1 },
      { k: 'lastDay', t: 'date', l: 'Last working day', req: 1 },
      {
        k: 'reason',
        t: 'textarea',
        l: own ? 'Tell us more' : 'Reason, as it will be written in the order',
        req: 1,
        full: 1,
        rows: 3
      }
    ],
    { ground: own ? 'dk55' : 'dk54', lastDay: addDays(today, own ? 20 : 14) },
    async o => {
      const id = own ? S.id : wid || o.workerId;
      const x = {
        id: uid('tm'),
        workerId: id,
        by: who,
        ground: o.ground,
        lastDay: o.lastDay,
        reason: o.reason,
        created: today,
        status: own ? 'requested' : 'approved',
        decidedBy: own ? '' : whoName(),
        decidedAt: own ? '' : today
      };
      await put('terms', x);
      if (!own) {
        const ww = by('workers', id);
        if (ww) await put('workers', { ...ww, end: o.lastDay });
      }
      toast(own ? 'Sent. The office will reply here.' : 'Contract end saved. The 2-SD is prepared.');
    }
  );
  const m = $('#mf');
  if (m)
    m.insertAdjacentHTML(
      'afterbegin',
      `<div class="note full tgl"><p>${own ? "Your employer approves the request. Usually you give 20 calendar days' notice." : 'The worker sees this on their documents page.'}</p><ul>${Object.values(
        TGR
      )
        .filter(v => v[0] === who || v[0] === 'both')
        .map(v => `<li><b>${e(v[1].split(' (')[0])}</b> <span>${e(v[2])}</span></li>`)
        .join('')}</ul></div>`
    );
}
function myContractCard() {
  const w = by('workers', S.id);
  if (!w) return '';
  const q = ctOf(w.id);
  const T = D.terms.filter(t => t.workerId === w.id).sort((a, b) => (a.created < b.created ? 1 : -1));
  const open = T.find(t => t.status === 'requested');
  const ap = T.find(t => t.status === 'approved');
  return `<div class="card sec ctc"><div class="ch"><div><h2>My work contract</h2><p class="note" style="margin:4px 0 0">${q ? (q.status === 'open' || q.status === 'rejected' ? 'Waiting for your signature' : 'Signed ' + fd(q.signedAt) + ' · started ' + fd(q.cStart)) : 'No contract in the app yet'}${ap ? ` · ends ${fd(ap.lastDay)}` : ''}</p></div>${!open && !ap ? `<button data-a="tmMine">Ask to end my contract</button>` : ''}</div>
 ${
   T.length
     ? `<div class="list sdl">${T.slice(0, 3)
         .map(
           t =>
             `<div><div><div class="t">${t.by === 'worker' ? 'You asked to end the contract' : 'The company ended the contract'} · last day ${fd(t.lastDay)}</div><small>${e((TGR[t.ground] || TGR.other)[1])}${t.reason ? ' · ' + e(t.reason) : ''}${t.status === 'rejected' && t.note ? ' · reply: ' + e(t.note) : ''}</small></div><span class="acts">${tmPill(t)}${t.status === 'requested' ? `<button class="sm" data-a="tmCancel" data-id="${e(t.id)}">Cancel</button>` : ''}</span></div>`
         )
         .join('')}</div>`
     : ''
 }</div>`;
}
P.sodra = () => {
  const L = sdList();
  const todo = L.filter(x => x.state !== 'submitted');
  const T = [...D.terms].sort(
    (a, b) => (a.status === 'requested' ? 0 : 1) - (b.status === 'requested' ? 0 : 1) || (a.created < b.created ? 1 : -1)
  );
  const C = D.requests.filter(q => q.isContract).sort((a, b) => (a.created < b.created ? 1 : -1));
  const ed = perm('workers.edit');
  return (
    head(
      'Contracts & Sodra',
      `${todo.length} Sodra notice${todo.length === 1 ? '' : 's'} to file · ${(n => n + (n === 1 ? ' request' : ' requests'))(T.filter(t => t.status === 'requested').length)} to end a contract`,
      ed
        ? `<button data-a="tmNew">End a contract</button><button class="pri" data-a="ctNew">${ic('up')}Send a work contract</button>`
        : ''
    ) +
    `<div class="card sec"><div class="ch"><div><h2>Sodra notices</h2><p class="note" style="margin:4px 0 0">A signed contract prepares the 1-SD (due one working day before work starts). An approved contract end prepares the 2-SD (due the next working day). File them in EDAS with your e-signature, then mark them submitted.</p></div><a class="btn sm" href="https://draudejai.sodra.lt/" target="_blank" rel="noopener">Open EDAS</a></div>
 ${tbl(
   ['Notice', 'Worker', '#Date', 'Due', 'Status', ''],
   L.map(
     x =>
       `<tr><td><b>${x.type}</b><small>${x.type === '1-SD' ? 'Insurance starts' : 'Insurance ends'}</small></td><td>${wlink(x.w.id)}<small>${e(x.why)}</small></td><td class="num">${fd(x.date)}</td><td>${fd(x.due)}${sdMissing(x.w).length ? `<small class="neg">missing ${e(sdMissing(x.w).join(', '))}</small>` : ''}</td><td>${sdPill(x)}</td><td><div class="acts"><button class="sm${x.state !== 'submitted' ? ' pri' : ''}" data-a="sdView" data-id="${e(x.id)}">${x.state !== 'submitted' ? 'Prepare' : 'View'}</button></div></td></tr>`
   ),
   'stack',
   'No notices yet. They appear when a worker signs a work contract, or when a contract end is approved.'
 )}</div>
 <div class="grid c2 sec"><div class="card"><div class="ch"><h2>Ending contracts</h2></div><div class="list sdl">${T.map(t => `<div><div><div class="t">${e(wname(t.workerId))} · last day ${fd(t.lastDay)}</div><small>${t.by === 'worker' ? 'Worker asks' : 'Company'} · ${e((TGR[t.ground] || TGR.other)[1])}${t.reason ? ' · ' + e(t.reason) : ''}</small></div><span class="acts">${tmPill(t)}${ed && t.status === 'requested' ? `<button class="sm no" data-a="tmNo" data-id="${e(t.id)}">Reject</button><button class="sm ok" data-a="tmYes" data-id="${e(t.id)}">Approve</button>` : ''}</span></div>`).join('') || '<div class="note">No contract ends yet. Workers can ask from their documents page.</div>'}</div></div>
 <div class="card"><div class="ch"><h2>Work contracts</h2></div><div class="list sdl">${C.map(q => `<div><div><div class="t">${e(wname(q.workerId))}</div><small>Starts ${fd(q.cStart)} · ${q.cType === 'fixed' ? 'fixed-term' : 'open-ended'}${q.fileName ? ' · ' + e(q.fileName) : ''}</small></div><span class="acts">${pill(reqSt(q))}<button class="sm" data-a="reqView" data-id="${e(q.id)}">View</button></span></div>`).join('') || '<div class="note">No contracts sent through the app yet.</div>'}</div></div></div>
 ${esCard()}
 <p class="note">Sending straight to Sodra: EDAS has a web interface for software. It needs your EDAS user to switch on "Naudoti pranešimų teikimo naudojant tinklinę sąsają paslaugą" and a separate password, and each notice still needs your e-signature in EDAS. Until that is set up, file the prepared notice in EDAS yourself.</p>`
  );
};
function sigBg() {
  const L = [];
  const ang = (-58 * Math.PI) / 180,
    dx = Math.cos(ang),
    dy = Math.sin(ang);
  const groups = [
    [-520, [0, 34, 68]],
    [260, [0, 34, 68]],
    [760, [0, 34]]
  ];
  groups.forEach(([x0, offs], gi) =>
    offs.forEach((o, j) => {
      const x = 800 + x0 + o,
        y = 500;
      const a = [x - dx * 900, y - dy * 900],
        b = [x + dx * 900, y + dy * 900];
      L.push({ d: `M${a[0].toFixed(0)} ${a[1].toFixed(0)}L${b[0].toFixed(0)} ${b[1].toFixed(0)}`, k: gi * 3 + j });
    })
  );
  return `<svg class="sgbg" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="sgp" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#22d3ee" stop-opacity="0"/><stop offset=".7" stop-color="#22d3ee"/><stop offset="1" stop-color="#e0fbff"/></linearGradient><radialGradient id="sgv" cx=".5" cy=".5" r=".6"><stop offset="0" stop-color="#071528" stop-opacity=".92"/><stop offset=".55" stop-color="#071528" stop-opacity=".35"/><stop offset="1" stop-color="#071528" stop-opacity="0"/></radialGradient></defs>
 ${L.map(l => `<path d="${l.d}" class="sgw"/>`).join('')}${L.map(l => `<path d="${l.d}" class="sgc" pathLength="1000" style="animation-duration:${7 + ((l.k * 1.7) % 5)}s;animation-delay:${-(l.k * 2.3) % 7}s"/>`).join('')}<rect width="1600" height="1000" fill="url(#sgv)"/></svg>`;
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  esMode: async d => {
    if (S.role !== 'superadmin') return;
    const c = by('settings', 'esign') || { id: 'esign' };
    await put('settings', { ...c, id: 'esign', mode: d.m });
    toast(d.m === 'dokobit' ? 'Contracts now go to Smart-ID signing' : 'Workers draw their signature on screen');
    render();
  },
  esCfg: () => {
    const c = ESC || {};
    const loc = by('settings', 'esign') || {};
    form(
      'Dokobit settings',
      [
        {
          k: 'token',
          t: 'password',
          l: window.GTG_SERVER && c.hasToken ? 'Access token (saved; type a new one to replace it)' : 'Access token from Dokobit',
          full: 1
        },
        { k: 'base', l: 'Dokobit address', full: 1 },
        { k: 'signerEmail', t: 'email', l: 'Who signs for the company (email, optional)', full: 1 }
      ],
      {
        base: c.base || 'https://beta.dokobit.com',
        signerEmail: window.GTG_SERVER ? c.signerEmail || '' : loc.signerEmail || ''
      },
      async o => {
        if (window.GTG_SERVER) {
          try {
            await GTG_SERVER.api('/api/gtg/esign', {
              method: 'POST',
              json: { token: o.token || '', base: o.base, signerEmail: o.signerEmail }
            });
            ESCl = 0;
            ESC = null;
            toast('Dokobit settings saved');
            esLoad();
          } catch (x) {
            toast(x.message, 'bad');
            return false;
          }
        } else {
          await put('settings', { ...loc, id: 'esign', signerEmail: o.signerEmail || '' });
          toast('Saved. The beta never sends anything to Dokobit.');
        }
      },
      '<p class="note" style="margin:0 auto 0 0;max-width:340px">The token stays on the server and is never shown again. Dokobit gives a sandbox token first, then the live token and address after their review.</p>',
      0,
      'Save'
    );
  },
  esSend: async d => {
    if (await esSend(d.id)) close();
  },
  esCheck: async d => {
    try {
      const r = await GTG_SERVER.api('/api/gtg/esign/check/' + encodeURIComponent(d.id), { method: 'POST' });
      toast(r.status === 'signed' ? 'Signed. The signed PDF is saved.' : 'Still waiting for a signature.');
      close();
    } catch (x) {
      toast(x.message, 'bad');
    }
  },
  esDemo: async d => {
    const q = by('requests', d.id);
    const es = q.esign;
    const at = new Date().toISOString();
    const nm = wname(q.workerId);
    await put('requests', {
      ...q,
      esign: {
        ...es,
        status: 'signed',
        signers: es.signers.map(x => ({ ...x, status: 'signed', at })),
        signedFileUrl: q.fileUrl || ''
      },
      status: 'signed',
      signedName: nm,
      signedAt: today,
      signedVia: 'Dokobit (qualified e-signature, simulated)',
      signedFileUrl: q.fileUrl || ''
    });
    await put('docs', {
      id: uid('d'),
      workerId: q.workerId,
      title: q.name,
      type: 'Signed agreement',
      expires: '',
      status: 'approved',
      uploaded: today,
      requestId: q.id,
      fileUrl: q.fileUrl || '',
      fileName: q.fileName || '',
      fileType: q.fileType || ''
    });
    close();
    toast('Signed (simulated). The 1-SD is prepared.');
  },
  ctNew: d => ctForm(d.w),
  tmNew: d => tmForm(d.w, false),
  tmMine: () => tmForm(S.id, true),
  tmCancel: d => {
    const t = by('terms', d.id);
    confirmBox('Cancel your request to end the contract?', () => put('terms', { ...t, status: 'cancelled' }), 'Cancel request');
  },
  tmYes: d => {
    const t = by('terms', d.id);
    form(
      'Approve · ' + wname(t.workerId),
      [
        { k: 'lastDay', t: 'date', l: 'Last working day', req: 1 },
        { k: 'note', l: 'Note to the worker (optional)', full: 1 }
      ],
      { lastDay: t.lastDay },
      async o => {
        await put('terms', {
          ...t,
          status: 'approved',
          lastDay: o.lastDay,
          note: o.note || '',
          decidedBy: whoName(),
          decidedAt: today
        });
        const w = by('workers', t.workerId);
        if (w) await put('workers', { ...w, end: o.lastDay });
        toast('Approved. The 2-SD is prepared.');
      }
    );
  },
  tmNo: d => {
    const t = by('terms', d.id);
    form('Reject · ' + wname(t.workerId), [{ k: 'note', l: 'Why (the worker sees this)', req: 1, full: 1 }], {}, o =>
      put('terms', { ...t, status: 'rejected', note: o.note, decidedBy: whoName(), decidedAt: today })
    );
  }
});
