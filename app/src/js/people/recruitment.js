/*
 * people/recruitment.js
 * Recruitment: people who want to work for us. They apply through a public page (web/apply.html, server
 * pb_hooks/gtg_recruit.js) or are added by hand. Accepting one opens the worker form with their details filled in.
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
const candTwin = c => {
  const ph = x =>
    String(x.phone || '')
      .replace(/\D/g, '')
      .slice(-8);
  return D.cands.find(
    x =>
      x.id !== c.id &&
      String(x.at) < String(c.at) &&
      ((c.email && String(x.email || '').toLowerCase() === c.email.toLowerCase()) || (ph(c).length === 8 && ph(x) === ph(c)))
  );
};
const candFiles = c =>
  (c.files || [])
    .filter(f => fileUrlOk(f.fileUrl))
    .map(f => fileBtn(f.fileUrl, f.fileName, f.fileType, f.kind || 'File'))
    .join('');

P.recruit = () => {
  const m = perm('recruit.manage'),
    t = F.ctab || 'new';
  if (!m) return head('Recruitment', '') + '<div class="card"><p class="note">You can\'t see job applications.</p></div>';
  const L = D.cands.filter(c => c.status === t).sort((a, b) => (String(a.at) < String(b.at) ? 1 : -1));
  const n = k => D.cands.filter(c => c.status === k).length;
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
    }</div>
 <div class="tabs" role="tablist">${CANDT.map(([k, l]) => `<button role="tab" aria-selected="${t === k}" class="${t === k ? 'on' : ''}" data-a="candTab" data-s="${k}">${l} <span class="cnt">${n(k) || ''}</span></button>`).join('')}</div>` +
    tbl(['Name', 'Work', 'Applied', 'Files', ''], rows, 'stack', t === 'new' ? 'No new applications' : 'Nobody here') +
    '<p class="note sec">Applications are deleted by themselves after 12 months, as the application page promises.</p>'
  );
};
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
