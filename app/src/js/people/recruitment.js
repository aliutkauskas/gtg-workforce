/*
 * people/recruitment.js
 * Recruitment: people who want to work for us. They apply through a public page (web/apply.html, server
 * pb_hooks/gtg_recruit.js) or are added by hand. Accepting one opens the worker form with their details filled in.
 * Registrations: a worker fills in everything we need (web/register.html); the office checks it in the worker form, picks
 * the worker type and approves.
 */
const CANDT = [
  ['new', 'New'],
  ['talk', 'In talks'],
  ['hired', 'Accepted'],
  ['rejected', 'Rejected']
];
const candPill = c =>
  `<span class="pill ${{ new: 'b', talk: 'a', hired: 'g', rejected: 'n' }[c.status] || 'n'}">${(CANDT.find(x => x[0] === c.status) || ['', ''])[1]}</span>`;
const candName = c => [c.first, c.last].filter(Boolean).join(' ');
const candOn = () => (by('settings', 'apply') || {}).on === '1';
const candLink = () => location.origin + '/apply/';
// The same person applied before: same email or same phone number.
const candTwin = c =>
  D.cands.find(x => x.id !== c.id && String(x.at) < String(c.at) && (sameMail(c.email, x.email) || samePhone(c.phone, x.phone)));
const candFiles = c =>
  (c.files || [])
    .filter(f => fileUrlOk(f.fileUrl))
    .map(f => fileBtn(f.fileUrl, f.fileName, f.fileType, f.kind || 'File'))
    .join('');

// ---------- registrations ----------
const regSet = () => by('settings', 'register') || {};
const regOn = () => regSet().on === '1' && !!regSet().code;
const regLink = () => location.origin + '/register/#' + regSet().code;
const regCode = () =>
  [...crypto.getRandomValues(new Uint8Array(18))].map(x => 'abcdefghjkmnpqrstuvwxyz23456789'[x % 31]).join('');
const samePhone = (a, b) => {
  const f = x =>
    String(x || '')
      .replace(/\D/g, '')
      .slice(-8);
  return f(a).length === 8 && f(a) === f(b);
};
const sameMail = (a, b) => !!a && String(a).toLowerCase() === String(b || '').toLowerCase();
// A worker we already have: same personal code, or same surname with the same email or phone.
const regWorker = g =>
  D.workers.find(
    w =>
      (g.personalCode && w.personalCode === g.personalCode) ||
      (String(w.last || '').toLowerCase() === String(g.last || '').toLowerCase() &&
        (sameMail(g.email, w.email) || samePhone(g.phone, w.phone)))
  );
const REGF =
  'first last dob nat personalCode phone email homeAddress emergencyName emergencyPhone position licence sizes ivNo vatNo iban bank bic passportNo passportExpiry permitType permitNo permitExpiry'.split(
    ' '
  );
// What the worker form starts with. A new person has no type yet: the office picks it (self-employed when they said so).
function regVals(g, cur) {
  const v = {};
  REGF.forEach(k => {
    if (g[k]) v[k] = g[k];
  });
  if (g.notes) v.notes = cur && cur.notes ? cur.notes + '\n' + g.notes : g.notes;
  if (cur) return v;
  if (g.start) v.start = g.start;
  return { ...v, wType: g.own ? 'sub' : '', taxProfile: g.own ? 'sub' : 'a1', workC: '' };
}
// The worker is saved: the files become their documents, a matching application is closed, the registration is deleted.
const REGD = {
  'Passport or ID card': ['ID document', 'passportExpiry'],
  'Residence permit or visa': ['Residence permit', 'permitExpiry'],
  'Driving licence': ['Driving licence'],
  'Certificate': ['Certificate'],
  'A1 certificate': ['Certificate']
};
async function regDone(g, workerId, saved) {
  if ((await saved) === false) return;
  for (const f of g.files || []) {
    if (!fileUrlOk(f.fileUrl)) continue;
    const [type, exp] = REGD[f.kind] || ['Other'];
    const ok = await put('docs', {
      id: uid('d'),
      workerId,
      title: f.kind === 'Certificate' ? String(f.fileName || f.kind).replace(/\.\w+$/, '') : f.kind,
      type,
      expires: (exp && g[exp]) || '',
      status: 'approved',
      uploaded: today,
      fileUrl: f.fileUrl,
      fileName: f.fileName,
      fileType: f.fileType
    });
    if (ok === false) return; // the registration stays, so nothing is lost
  }
  const c = D.cands.find(x => x.status !== 'hired' && (sameMail(g.email, x.email) || samePhone(g.phone, x.phone)));
  if (c && perm('recruit.manage')) await candHired(c, workerId, true);
  await del('regs', g.id);
  toast(candName(g) + ' is approved. The documents are in the profile.');
}
function regView(g) {
  if (!g) return;
  const w = regWorker(g),
    row = (l, v) => (v ? `<dt>${l}</dt><dd>${v}</dd>` : ''),
    dt = (v, x) => [v && e(v), x && 'valid until ' + fd(x)].filter(Boolean).join(' · ');
  const part = (h, x) => (x ? `<h3>${h}</h3><dl class="dl">${x}</dl>` : '');
  modal(
    `<h2>${e(candName(g))}</h2><p class="note" style="margin:4px 0 12px">Registered on ${fd(String(g.at || '').slice(0, 10))}</p>${w ? `<p class="warn">Already in your workers. Approving updates that profile.</p>${w.iban && g.iban && String(w.iban).replace(/\s/g, '').toUpperCase() !== g.iban ? `<p class="warn r">The bank account is different from the one in the profile (${e(w.iban)}). Call the worker to check before you approve.</p>` : ''}` : ''}
 ${part('About them', row('Work', e(g.position)) + row('Date of birth', g.dob && fd(g.dob)) + row('Nationality', e(g.nat)) + row('Personal code', e(g.personalCode)) + row('Phone', e(g.phone)) + row('Email', e(g.email)) + row('Home address', e(g.homeAddress)) + row('Emergency contact', [g.emergencyName, g.emergencyPhone].filter(Boolean).map(e).join(' · ')) + row('Can start', g.start && fd(g.start)) + row('Driving licence', e(g.licence)) + row('Clothing / boot size', e(g.sizes)))}
 ${part('Bank', row('Account', e(g.iban)) + row('Bank name', e(g.bank)) + row('SWIFT / BIC', e(g.bic)))}
 ${part('Passport and right to work', row('Passport or ID', dt(g.passportNo, g.passportExpiry)) + row('Right to work', e(g.permitType)) + row('Permit / visa', dt(g.permitNo, g.permitExpiry)))}
 ${g.own ? part('Own business', row('Certificate or company no.', e(g.ivNo || '—')) + row('VAT number', e(g.vatNo))) : ''}
 ${g.notes ? `<h3>Their message</h3><p data-noi18n style="white-space:pre-wrap;overflow-wrap:anywhere">${e(g.notes)}</p>` : ''}
 <h3>Documents</h3><div class="acts candf">${candFiles(g)}</div>
 <div class="foot"><button data-a="regDel" data-id="${e(g.id)}" class="no">Delete</button><span style="flex:1"></span><button data-a="close">Close</button><button class="pri" data-a="regOk" data-id="${e(g.id)}">Edit and approve</button></div>`,
    1
  );
}
const regRows = () =>
  [...D.regs]
    .sort((a, b) => (String(a.at) < String(b.at) ? 1 : -1))
    .map(
      g =>
        `<tr><td><button class="link" data-a="regView" data-id="${e(g.id)}">${e(candName(g))}</button><small>${[g.nat, g.phone].filter(Boolean).map(e).join(' · ')}</small></td><td>${e(g.position)}${g.own ? '<small>Has their own business</small>' : ''}</td><td class="nw">${fd(String(g.at || '').slice(0, 10))}${g.start ? `<small>can start ${fd(g.start)}</small>` : ''}</td><td>${pl((g.files || []).length, 'file', 'files')}${regWorker(g) ? '<small>Already in your workers</small>' : ''}</td><td><div class="acts"><button class="sm pri" data-a="regView" data-id="${e(g.id)}">Check details</button></div></td></tr>`
    );

P.recruit = () => {
  const m = perm('recruit.manage'),
    rg = perm('workers.edit'),
    t =
      F.ctab === 'regs' && !rg
        ? 'new'
        : F.ctab || (rg && D.regs.length && !D.cands.some(c => c.status === 'new') ? 'regs' : 'new');
  if (!m) return head('Recruitment', '') + '<div class="card"><p class="note">You can\'t see job applications.</p></div>';
  const L = D.cands.filter(c => c.status === t).sort((a, b) => (String(a.at) < String(b.at) ? 1 : -1));
  const n = k => (k === 'regs' ? D.regs.length : D.cands.filter(c => c.status === k).length);
  const rows = L.map(
    c =>
      `<tr><td><button class="link" data-a="candView" data-id="${e(c.id)}">${e(candName(c))}</button><small>${[c.nat, c.phone].filter(Boolean).map(e).join(' · ')}</small></td><td>${e(c.trade || '—')}${+c.years > 0 ? `<small>${pl(+c.years, 'year', 'years')} of experience</small>` : ''}</td><td class="nw">${fd(String(c.at || '').slice(0, 10))}${c.canStart ? `<small>can start ${fd(c.canStart)}</small>` : ''}</td><td><div class="acts candf">${candFiles(c) || '<span class="note">No files</span>'}</div></td><td><div class="acts">${candActs(c)}</div></td></tr>`
  );
  return (
    head(
      'Recruitment',
      'People who want to work for you',
      `<button class="pri" data-a="candEdit">${ic('plus')}Add a person</button>`
    ) +
    `<div class="card candl"><div class="ch"><h2>Your application page</h2>${window.GTG_SERVER ? `<label class="tg"><input type="checkbox" data-a="candOn"${candOn() ? ' checked' : ''}><span></span> ${candOn() ? 'On' : 'Off'}</label>` : ''}</div>${
      !window.GTG_SERVER
        ? '<p class="note">The page where people apply works on your server, not in the beta.</p>'
        : candOn()
          ? `<p class="note">Share this link in a job ad, on Facebook or in a message. People fill in their details and add their CV, and they appear here.</p><div class="candu"><input id="cand-url" readonly value="${e(candLink())}" aria-label="Link to your application page"><button data-a="copyTxt" data-t="cand-url">Copy link</button><a class="btn" href="/apply/" target="_blank" rel="noopener">See the page</a></div>`
          : '<p class="note">Turn it on to get a link you can share. People fill in their details, add their CV, and appear here.</p>'
    }</div>${rg && window.GTG_SERVER ? regCard() : ''}
 <div class="tabs" role="tablist">${[...CANDT.slice(0, 2), ...(rg ? [['regs', 'To approve']] : []), ...CANDT.slice(2)].map(([k, l]) => `<button role="tab" aria-selected="${t === k}" class="${t === k ? 'on' : ''}" data-a="candTab" data-s="${k}">${l} <span class="cnt">${n(k) || ''}</span></button>`).join('')}</div>` +
    tbl(
      ['Name', 'Work', t === 'regs' ? 'Registered' : 'Applied', 'Files', ''],
      t === 'regs' ? regRows() : rows,
      'stack',
      t === 'regs' ? 'Nobody is waiting for approval' : t === 'new' ? 'No new applications' : 'Nobody here'
    ) +
    (t === 'regs'
      ? '<p class="note sec">Check the details, pick employee, posted worker (A1) or self-employed, and approve. Registrations nobody approves are deleted after 90 days.</p>'
      : '<p class="note sec">Applications are deleted by themselves after 12 months, as the application page promises.</p>')
  );
};
const regCard = () =>
  `<div class="card candl"><div class="ch"><h2>Worker registration page</h2><label class="tg"><input type="checkbox" data-a="regOn"${regOn() ? ' checked' : ''}><span></span> ${regOn() ? 'On' : 'Off'}</label></div>${
    regOn()
      ? `<p class="note">Send this link to people you are taking on. They fill in their details, bank account and documents, and you approve them here.</p><div class="candu"><input id="reg-url" readonly value="${e(regLink())}" aria-label="Link to the registration page"><button data-a="copyTxt" data-t="reg-url">Copy link</button><a class="btn" href="${e(regLink())}" target="_blank" rel="noopener">See the page</a><button data-a="regNew">New link</button></div>`
      : '<p class="note">Turn it on to get a link for people you are taking on. They fill in their details, bank account and documents themselves, and you approve them.</p>'
  }</div>`;
function candActs(c) {
  const b = (a, l, cl = '', x = '') => `<button class="sm${cl}" data-a="${a}" data-id="${e(c.id)}"${x}>${l}</button>`;
  if (c.status === 'hired')
    return c.workerId && by('workers', c.workerId)
      ? `<button class="sm" data-a="profile" data-id="${e(c.workerId)}">Open worker</button>`
      : '';
  return (
    (perm('workers.edit') ? b('candHire', 'Accept', ' ok') : '') +
    (c.status === 'new' ? b('candSet', 'In talks', '', ' data-s="talk"') : '') +
    (c.status === 'rejected'
      ? b('candSet', 'Move to new', '', ' data-s="new"')
      : b('candSet', 'Reject', ' no', ' data-s="rejected"'))
  );
}
function candView(c) {
  if (!c) return;
  const tw = candTwin(c),
    tel = String(c.phone || '').replace(/[^\d+]/g, '');
  const row = (l, v) => (v ? `<dt>${l}</dt><dd>${v}</dd>` : '');
  modal(
    `<h2>${e(candName(c))}</h2><p style="margin:4px 0 12px">${candPill(c)}</p>${tw ? `<p class="warn">Applied before, on ${fd(String(tw.at).slice(0, 10))}</p>` : ''}<dl class="dl">${row('Work', e(c.trade))}${row('Experience', +c.years > 0 ? pl(+c.years, 'year', 'years') : '')}${row('Phone', tel ? `<a href="tel:${e(tel)}">${e(c.phone)}</a>` : '')}${row('Email', c.email ? `<a href="mailto:${e(encodeURIComponent(c.email).replace('%40', '@'))}">${e(c.email)}</a>` : '')}${row('Nationality', e(c.nat))}${row('Can start', c.canStart ? fd(c.canStart) : '')}${row('Applied', fd(String(c.at || '').slice(0, 10)))}</dl>${c.note ? `<h3>Their message</h3><p data-noi18n style="white-space:pre-wrap;overflow-wrap:anywhere">${e(c.note)}</p>` : ''}
 ${(c.files || []).length ? `<h3>Files</h3><div class="acts candf">${candFiles(c)}</div>` : ''}
 <label style="margin-top:16px">Your notes<textarea id="cand-n" rows="3" maxlength="2000">${e(c.memo || '')}</textarea></label>
 <div class="foot"><button data-a="candDel" data-id="${e(c.id)}" class="no">Delete</button><span style="flex:1"></span><button data-a="candEdit" data-id="${e(c.id)}">Edit</button><button class="pri" data-a="candMemo" data-id="${e(c.id)}">Save notes</button></div>`,
    1
  );
}
// What the worker form starts with when a person is accepted.
const candVals = c => ({ first: c.first, last: c.last, phone: c.phone, email: c.email, nat: c.nat, position: c.trade });
// The worker is saved: their files become the worker's documents and the application is closed.
async function candHired(c, workerId, saved) {
  if ((await saved) === false) return;
  for (const f of c.files || [])
    if (fileUrlOk(f.fileUrl))
      await put('docs', {
        id: uid('d'),
        workerId,
        title: f.kind === 'CV' ? 'CV' : String(f.fileName || 'Certificate').replace(/\.\w+$/, ''),
        type: f.kind === 'Certificate' ? 'Certificate' : 'Other',
        expires: '',
        status: 'approved',
        uploaded: today,
        fileUrl: f.fileUrl,
        fileName: f.fileName,
        fileType: f.fileType
      });
  await put('cands', { ...by('cands', c.id), status: 'hired', workerId, decidedOn: today, decidedBy: whoName() });
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  candTab: d => {
    F.ctab = d.s;
    render();
  },
  candOn: async () => {
    const on = !candOn();
    if (await put('settings', { ...(by('settings', 'apply') || {}), id: 'apply', on: on ? '1' : '' }))
      toast(on ? 'Your application page is open' : 'Your application page is closed');
  },
  candView: d => candView(by('cands', d.id)),
  regView: d => regView(by('regs', d.id)),
  regOk: d => {
    const g = by('regs', d.id),
      w = g && regWorker(g);
    if (g) A.editWorker({ id: w ? w.id : '', reg: g.id });
  },
  regDel: d => {
    const g = by('regs', d.id);
    confirmBox(`Delete the registration of ${candName(g)} and its documents? This cannot be undone.`, async () => {
      if (await del('regs', g.id)) toast('Registration deleted');
    });
  },
  regOn: async () => {
    const s = regSet(),
      on = !regOn();
    if (await put('settings', { ...s, id: 'register', on: on ? '1' : '', code: s.code || regCode() }))
      toast(on ? 'The registration page is open' : 'The registration page is closed');
  },
  regNew: () =>
    confirmBox(
      'Make a new link? The link you sent before stops working.',
      async () => {
        if (await put('settings', { ...regSet(), id: 'register', code: regCode() })) toast('New link ready');
      },
      'Make a new link'
    ),
  candSet: async d => {
    const c = by('cands', d.id);
    if (c && (await put('cands', { ...c, status: d.s, decidedOn: today, decidedBy: whoName() })))
      toast(candName(c) + ': ' + CANDT.find(x => x[0] === d.s)[1].toLowerCase());
  },
  candHire: d => A.editWorker({ cand: d.id }),
  candMemo: async d => {
    const c = by('cands', d.id),
      memo = $('#cand-n').value.trim();
    close();
    if (await put('cands', { ...c, memo })) toast('Saved');
  },
  candDel: d => {
    const c = by('cands', d.id);
    confirmBox(`Delete the application of ${candName(c)} and its files? This cannot be undone.`, async () => {
      if (await del('cands', c.id)) toast('Application deleted');
    });
  },
  candEdit: d => {
    const c = d.id ? by('cands', d.id) : null;
    form(
      c ? 'Edit application' : 'Add a person',
      [
        { k: 'first', l: 'First name', req: 1 },
        { k: 'last', l: 'Last name', req: 1 },
        { k: 'trade', l: 'What work do they do', req: 1 },
        { k: 'years', t: 'number', l: 'Years of experience' },
        { k: 'phone', l: 'Phone' },
        { k: 'email', t: 'email', l: 'Email' },
        { k: 'nat', l: 'Nationality' },
        { k: 'canStart', t: 'date', l: 'Can start from' },
        {
          k: 'cvFile',
          t: 'file',
          l: c && (c.files || []).some(f => f.kind === 'CV') ? 'New CV (replaces the old one)' : 'CV',
          full: 1,
          accept: '.pdf,.docx,image/*'
        },
        { k: 'certFile', t: 'file', l: 'Add a certificate', full: 1, accept: '.pdf,.docx,image/*' }
      ],
      c || {},
      async o => {
        const files = [...((c && c.files) || [])];
        try {
          for (const [k, kind] of [
            ['cvFile', 'CV'],
            ['certFile', 'Certificate']
          ]) {
            const f = o[k];
            delete o[k];
            if (!f || !f.size) continue;
            const s = await storeFile(f);
            const x = { kind, fileUrl: s.fileUrl, fileName: s.fileName, fileType: s.fileType || '' };
            const i = kind === 'CV' ? files.findIndex(y => y.kind === 'CV') : -1;
            if (i >= 0) files[i] = x;
            else if (kind === 'CV') files.unshift(x);
            else files.push(x);
          }
        } catch (x) {
          toast((x && x.message) || 'Upload failed', 'bad');
          return false;
        }
        const rec = c
          ? { ...by('cands', c.id), ...o, files }
          : { id: uid('ap'), status: 'new', at: new Date().toISOString(), via: 'office', ...o, files };
        if (await put('cands', rec)) toast(c ? 'Saved' : candName(rec) + ' added');
      },
      '',
      1
    );
  }
});
