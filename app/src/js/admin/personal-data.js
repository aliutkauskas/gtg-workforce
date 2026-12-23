/*
 * admin/personal-data.js
 * Personal data (GDPR): the audit log, the privacy notice, data requests, export and erase, and their pages.
 */
// ---------- personal data (GDPR): privacy notice, access log, data requests, export and erase ----------
const PERS = [
  'first',
  'last',
  'dob',
  'nat',
  'personalCode',
  'phone',
  'email',
  'passportNo',
  'passportExpiry',
  'permitType',
  'permitNo',
  'permitExpiry',
  'fiTaxNo',
  'fiHetu',
  'atSv',
  'valttiNo',
  'valttiExpiry',
  'sodraNo',
  'a1No',
  'a1Expiry',
  'homeAddress',
  'ltAddress',
  'emergencyName',
  'emergencyPhone',
  'iban',
  'bank',
  'bic',
  'ivNo',
  'vatNo',
  'foreignTaxNo',
  'resCountry',
  'npd',
  'licence',
  'sizes',
  'notes',
  'photoUrl'
];
const AUACT = {
  view: 'Opened profile',
  edit: 'Opened for editing',
  export: 'Downloaded',
  download: 'Downloaded',
  ack: 'Read the privacy notice',
  request: 'Data request',
  erase: 'Erased personal data',
  change: 'Changed',
  add: 'Added',
  delete: 'Deleted',
  mydata: 'Downloaded own data'
};
function audit(act, workerId, what) {
  if (!S) return;
  if (S.role === 'client') return;
  const wid = S.role === 'worker' ? S.id : workerId || '';
  if (window.GTG_SERVER) {
    GTG_SERVER.api('/api/gtg/audit', {
      method: 'POST',
      json: { act, workerId: wid, what: String(what || '').slice(0, 300) }
    }).catch(() => {});
    return;
  }
  const who =
    (window.GTG_ME && GTG_ME.name) ||
    (S.role === 'worker'
      ? wname(S.id)
      : { superadmin: 'Alan', admin: 'Rasa Vaitkienė', manager: 'Laura Stankevičienė', accountant: 'Vaida Jankauskienė' }[
          S.role
        ] || S.role);
  put('audit', {
    id: uid('au'),
    at: new Date().toISOString(),
    by: S.id || S.role,
    byName: who,
    role: S.role,
    act,
    workerId: wid,
    what: String(what || '').slice(0, 300)
  });
}
const PRIV = () => by('settings', 'privacy') || {};
const privV = () => +PRIV().v || 1;
function privDefault() {
  const co = COMP();
  const nm = co.name || 'GTGlobal Engineering';
  const em = co.email || 'info@gtglobaleng.com';
  return `${nm}${co.code ? ' (company code ' + co.code + ')' : ''}${co.address ? ', ' + co.address : ''} is the controller of your personal data. Contact: ${em}.

What we keep: your name, date of birth, personal code, nationality, contact details, address, ID, passport, permit, A1 and Valtti details, bank account, tax and Sodra details, timesheets, clock-in times and places, payslips, contracts, documents you upload, car, housing and travel records.

Why: to employ or contract you and pay you (employment or service contract), to meet tax, Sodra, labour, posting and immigration law (legal obligation), and to run sites safely and bill clients for approved hours (legitimate interest). Clock-in location is recorded only when you clock in or out.

Who sees it: GTG office staff according to their role. Clients see your name, position and the hours you worked on their site, never your personal code, address, pay or documents. We pass data to VMI, Sodra and other authorities when the law requires it, and to our accountant, IT host, email provider and the service that reads uploaded tickets, bills and documents, who work for us under contract.

How long: payroll, tax and contract records are kept for as long as Lithuanian law requires. Other data, such as ID and permit copies, is deleted when it is no longer needed after you leave.

Your rights: you can see and download your data, ask us to correct it, ask us to delete what we no longer need, or object. Use the My data page or write to ${em}. You can also complain to the State Data Protection Inspectorate (VDAI, vdai.lrv.lt).`;
}
const privText = () => PRIV().text || privDefault();
const ackOf = wid => D.pack.filter(x => x.workerId === wid).sort((a, b) => (a.at < b.at ? 1 : -1))[0];
const ackOk = wid => {
  const a = ackOf(wid);
  return !!a && +a.v >= privV();
};
function privModal(force) {
  const w = by('workers', S.id);
  if (!w) return;
  modal(
    `<h2>How we use your personal data</h2><p class="note" style="margin:4px 0 12px">Version ${privV()}${PRIV().updated ? ' · updated ' + fd(PRIV().updated) : ''}. Please read it once. You can open it again any time under My data.</p><div class="paper priv">${privHTML()}</div>
 <div class="foot" style="display:flex;justify-content:flex-end;gap:8px;margin-top:16px">${force ? '' : '<button data-a="close">Close</button>'}${ackOk(S.id) ? '' : '<button class="pri" data-a="privAck">I have read this</button>'}</div>`,
    1
  );
}
let privAsked = '';
function privHTML() {
  return String(privText())
    .split(/\n\s*\n/)
    .map(x => x.trim())
    .filter(Boolean)
    .map(x => '<p>' + e(x).replace(/\n/g, '<br>') + '</p>')
    .join('');
}
let privT = 0;
function privCheck() {
  if (window.__noPriv || !S || S.role !== 'worker' || privAsked === S.id || privT || !by('workers', S.id)) return;
  if (ackOk(S.id)) return;
  privT = setTimeout(() => {
    privT = 0;
    if (!S || S.role !== 'worker' || privAsked === S.id || ackOk(S.id)) return;
    if (document.querySelector('.modal')) {
      privCheck();
      return;
    }
    privAsked = S.id;
    privModal(1);
  }, 700);
}
function workerData(wid) {
  const w = by('workers', wid);
  const own = x => x.workerId === wid;
  const o = {
    exported: new Date().toISOString(),
    worker: w,
    timesheets: D.hours.filter(own),
    clockIns: D.clocks.filter(own),
    payslips: D.payslips.filter(own),
    documents: D.docs.filter(own).map(d => ({ ...d, fileUrl: d.fileUrl ? '(file kept on the server)' : '' })),
    requests: D.requests.filter(own).map(q => ({ ...q, signature: q.signature ? '(signature image)' : '' })),
    contractEnds: D.terms.filter(own),
    sodraNotices: D.sdn.filter(own),
    leave: D.leave.filter(own),
    flights: D.flights.filter(own),
    housing: D.stays.filter(own).map(x => ({ ...x, house: by('houses', x.houseId)?.name })),
    car: D.cars.filter(own).map(c => ({ plate: c.plate, model: c.model })),
    rates: D.rates.filter(own),
    tools: D.tools.filter(own),
    workwearSizes: D.wsizes.filter(own),
    workwear: D.workwear.filter(own),
    advances: D.advances.filter(own),
    dataRequests: D.dsr.filter(own),
    privacyNotice: D.pack.filter(own)
  };
  return JSON.stringify(o, null, 2);
}
const DSRK = {
  access: 'See or download my data',
  correct: 'Correct something',
  delete: 'Delete my data',
  object: 'Object to how my data is used'
};
P.mydata = () => {
  const w = by('workers', S.id);
  if (!w) return head('My data', '');
  const a = ackOf(S.id);
  const R = D.dsr.filter(x => x.workerId === S.id).sort((x, y) => (x.created < y.created ? 1 : -1));
  return (
    head(
      'My data',
      'What GTG keeps about you, and your rights.',
      `<button data-a="myExport">${ic('down')}Download my data</button><button class="pri" data-a="dsrNew">Ask GTG about my data</button>`
    ) +
    `<div class="grid c2"><div class="card"><div class="ch"><h2>Privacy notice</h2>${ackOk(S.id) ? `<span class="pill g">Read ${fd(a.at.slice(0, 10))}</span>` : '<span class="pill a">Not read yet</span>'}</div><div class="paper priv" style="max-height:420px;overflow:auto">${privHTML()}</div>${ackOk(S.id) ? '' : '<div class="acts"><button class="pri" data-a="privAck">I have read this</button></div>'}</div>
 <div class="card"><h2>Your requests</h2><div class="list" style="margin-top:8px">${R.map(x => `<div><div><div class="t">${e(DSRK[x.kind] || x.kind)}</div><small>${fd(x.created.slice(0, 10))}${x.note ? ' · ' + e(x.note) : ''}${x.reply ? ' · Reply: ' + e(x.reply) : ''}</small></div>${pill(x.status === 'open' ? 'pending' : x.status === 'done' ? 'approved' : 'cancelled')}</div>`).join('') || '<div class="note">No requests yet.</div>'}</div>
 <p class="note" style="margin-top:12px">Payroll, tax and contract records have to be kept for as long as Lithuanian law requires, even after you leave. Everything else can be deleted when it is no longer needed.</p></div></div>`
  );
};
P.privacy = () => {
  const L = [...D.audit].sort((a, b) => (a.at < b.at ? 1 : -1));
  const fw = F.auW || '';
  const L2 = fw ? L.filter(x => x.workerId === fw) : L;
  const act = D.workers.filter(w => w.status !== 'inactive' && !w.erased);
  const notAck = act.filter(w => !ackOk(w.id));
  const open = D.dsr.filter(x => x.status === 'open');
  const former = D.workers.filter(w => w.status === 'inactive' && !w.erased);
  return (
    head(
      'Personal data',
      'The privacy notice workers read, their requests, and a log of who opened or downloaded personal data.',
      `<button data-a="privEdit">${ic('edit')}Edit privacy notice</button>`
    ) +
    `<div class="grid k4">${kpi('Privacy notice', `v${privV()}`, PRIV().updated ? 'updated ' + fd(PRIV().updated) : 'standard text', 0, 'shield')}${kpi('Read by workers', `${act.length - notAck.length} / ${act.length}`, notAck.length ? pl(notAck.length, 'person has not read it yet', 'people have not read it yet') : 'everyone has read it', notAck.length > 0, 'check')}${kpi('Open requests', open.length, open.length ? 'answer within one month' : 'none waiting', open.length > 0, 'msg')}${kpi('Log entries', L.length, 'kept on the server, cannot be edited', 0, 'file')}</div>
 ${
   open.length || D.dsr.length
     ? `<div class="sec"><h2>Requests from workers</h2>${tbl(
         ['Worker', 'Request', 'Sent', 'Status', ''],
         [...D.dsr]
           .sort((a, b) => (a.status === 'open' ? 0 : 1) - (b.status === 'open' ? 0 : 1) || (a.created < b.created ? 1 : -1))
           .map(
             x =>
               `<tr><td>${wlink(x.workerId)}</td><td><b>${e(DSRK[x.kind] || x.kind)}</b><small>${e(x.note || '')}</small></td><td class="nw">${fd(x.created.slice(0, 10))}<small>${x.status === 'open' ? 'answer by ' + fd(addDays(x.created.slice(0, 10), 30)) : ''}</small></td><td>${pill(x.status === 'open' ? 'pending' : x.status === 'done' ? 'approved' : 'cancelled')}${x.reply ? `<small>${e(x.reply)}</small>` : ''}</td><td><div class="acts">${x.status === 'open' ? `<button class="sm ok" data-a="dsrDone" data-id="${e(x.id)}">Mark answered</button>` : ''}<button class="sm" data-a="wExport" data-id="${e(x.workerId)}">${ic('down')}Data</button></div></td></tr>`
           ),
         'stack'
       )}</div>`
     : ''
 }
 ${notAck.length ? `<div class="sec"><h2>Not read the privacy notice yet</h2><p class="note" style="margin:0 0 8px">Workers see it the next time they sign in.</p><div class="chips">${notAck.map(w => `<span class="chip">${av(w)}${e(wn(w))}</span>`).join('')}</div></div>` : ''}
 ${
   former.length
     ? `<div class="sec"><h2>Former workers</h2><p class="note" style="margin:0 0 8px">When someone has left and nothing is pending, you can erase what is no longer needed. Hours, payslips, contracts and Sodra notices stay, because tax and labour law require them.</p>${tbl(
         ['Worker', 'Ended', 'Documents', ''],
         former.map(
           w =>
             `<tr><td>${wlink(w.id)}</td><td>${w.end ? fd(w.end) : '—'}</td><td>${D.docs.filter(d => d.workerId === w.id).length}</td><td><div class="acts"><button class="sm" data-a="wExport" data-id="${e(w.id)}">${ic('down')}Data</button><button class="sm no" data-a="wErase" data-id="${e(w.id)}">Erase personal data</button></div></td></tr>`
         ),
         'stack'
       )}</div>`
     : ''
 }
 <div class="sec"><div class="ch"><h2>Access log</h2><div class="bar"><select data-f="auW" id="f-auW">${opt(
   D.workers.map(w => [w.id, wn(w)]),
   fw,
   'Everyone'
 )}</select><button class="sm" data-a="auCsv">${ic('down')}Export (CSV)</button></div></div>
 ${tbl(
   ['When', 'Who', 'What', 'Worker'],
   L2.slice(0, 300).map(
     x =>
       `<tr><td class="nw">${fd(x.at.slice(0, 10))}<small>${x.at.slice(11, 16)} UTC</small></td><td>${e(x.byName || '')}<small>${e(ROLE[x.role] || x.role || '')}</small></td><td><b>${e(AUACT[x.act] || x.act)}</b><small>${e(x.what || '')}</small></td><td>${x.workerId ? e(wname(x.workerId)) : '<span class="note">—</span>'}</td></tr>`
   ),
   'stack',
   'Nothing logged yet. Opening a profile, downloading a list or changing personal details is recorded here.'
 )}</div>`
  );
};
function eraseLocal(wid) {
  const w = by('workers', wid);
  if (!w) return;
  const KEEP = ['Contract', 'Signed agreement'];
  let n = 0;
  D.docs
    .filter(d => d.workerId === wid && !KEEP.includes(d.type))
    .forEach(d => {
      del('docs', d.id);
      n++;
    });
  D.requests
    .filter(q => q.workerId === wid && q.kind !== 'sign' && (q.fileUrl || q.fileName))
    .forEach(q => put('requests', { ...q, fileUrl: '', fileName: q.fileName ? '(erased)' : '' }));
  const nw = { ...w };
  PERS.forEach(k => delete nw[k]);
  nw.first = 'Former worker';
  nw.last = wid.toUpperCase();
  nw.erased = today;
  nw.status = 'inactive';
  put('workers', nw);
  D.dsr
    .filter(x => x.workerId === wid && x.status === 'open')
    .forEach(x => put('dsr', { ...x, status: 'done', doneOn: today, reply: 'Personal data erased' }));
  audit('erase', wid, 'Documents removed: ' + n);
  return n;
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  privAck: async () => {
    await put('pack', { id: 'pk-' + S.id + '-' + privV(), workerId: S.id, v: privV(), at: new Date().toISOString() });
    audit('ack', S.id, 'Privacy notice version ' + privV());
    close();
    toast('Thank you');
    render();
  },
  privOpen: () => privModal(0),
  privEdit: () =>
    form(
      'Privacy notice for workers',
      [
        { k: 'text', t: 'textarea', rows: 16, l: 'Text workers read and confirm', full: 1, req: 1 },
        {
          k: 'bump',
          t: 'select',
          l: 'After saving',
          o: [
            ['1', 'Ask every worker to read it again'],
            ['', 'Small correction, no need to read again']
          ],
          full: 1
        }
      ],
      { text: privText(), bump: '' },
      async o => {
        const pv = PRIV();
        await put('settings', { ...pv, id: 'privacy', text: o.text, updated: today, v: (+pv.v || 1) + (o.bump ? 1 : 0) });
        toast('Privacy notice saved');
      },
      '<p class="note full">The standard text is filled in from your company details. Have it checked by whoever advises you on data protection.</p>',
      1
    ),
  myExport: () => {
    audit('mydata', S.id, 'Downloaded own data');
    saveText('my_data_' + today + '.json', workerData(S.id), 'application/json');
  },
  wExport: d => {
    const w = by('workers', d.id);
    audit('export', d.id, 'All data for ' + wn(w));
    saveText('personal_data_' + String(wn(w)).replace(/\W+/g, '_') + '_' + today + '.json', workerData(d.id), 'application/json');
  },
  dsrNew: () =>
    form(
      'Ask GTG about your data',
      [
        { k: 'kind', t: 'select', l: 'What would you like?', o: Object.entries(DSRK), req: 1, full: 1 },
        { k: 'note', t: 'textarea', l: 'Details (what to correct, which data, why)', full: 1 }
      ],
      { kind: 'access' },
      async o => {
        await put('dsr', {
          id: uid('ds'),
          workerId: S.id,
          kind: o.kind,
          note: o.note || '',
          status: 'open',
          created: new Date().toISOString()
        });
        audit('request', S.id, DSRK[o.kind]);
        toast('Request sent. GTG answers within one month.');
      },
      '',
      0,
      'Send request'
    ),
  dsrDone: d => {
    const x = by('dsr', d.id);
    form(
      'Mark request answered · ' + wname(x.workerId),
      [{ k: 'reply', t: 'textarea', l: 'What you did (the worker sees this)', full: 1, req: 1 }],
      {},
      async o => {
        await put('dsr', { ...x, status: 'done', reply: o.reply, doneOn: today, doneBy: S.role });
        toast('Request marked answered');
      }
    );
  },
  wErase: d => {
    const w = by('workers', d.id);
    if (w.status !== 'inactive') {
      toast('Set the worker to Inactive first');
      return;
    }
    confirmBox(
      `Erase personal data of ${wn(w)}? Name, personal code, contacts, address, bank, passport, permit and ID documents are removed for good. Hours, payslips, contracts and Sodra notices stay, as the law requires.`,
      async () => {
        if (window.GTG_SERVER) {
          try {
            const r = await GTG_SERVER.api('/api/gtg/erase/' + encodeURIComponent(d.id), { method: 'POST' });
            toast('Erased. ' + r.docs + ' documents and ' + r.files + ' files removed.');
          } catch (x) {
            toast(x.message, 'bad');
          }
        } else {
          const n = eraseLocal(d.id);
          toast('Erased. ' + n + ' documents removed.');
        }
        close();
        render();
      },
      'Erase'
    );
  },
  auCsv: () => {
    const L = [...D.audit].sort((a, b) => (a.at < b.at ? 1 : -1));
    saveText(
      'access_log_' + today + '.csv',
      csv([
        ['When (UTC)', 'Who', 'Role', 'What', 'Details', 'Worker'],
        ...L.map(x => [
          x.at.replace('T', ' ').slice(0, 16),
          x.byName || '',
          ROLE[x.role] || x.role || '',
          AUACT[x.act] || x.act,
          x.what || '',
          x.workerId ? wname(x.workerId) : ''
        ])
      ])
    );
  }
});
