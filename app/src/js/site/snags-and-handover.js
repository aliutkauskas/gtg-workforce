/*
 * site/snags-and-handover.js
 * Snag list, handover pack and retention release.
 */
// ---------- snag list and handover: photos, fixes the client accepts, handover pack, retention release ----------
const SNST = { open: ['To fix', 'r'], fixed: ['Fixed, to check', 'a'], closed: ['Closed', 'g'] };
const snagsOf = pid =>
  D.snags
    .filter(s => s.projectId === pid)
    .sort((a, b) => (a.status === 'closed') - (b.status === 'closed') || (+a.no || 0) - (+b.no || 0));
const snImgs = L => (L || []).filter(x => /^(\/_blob\/|data:image)/.test(x.url || ''));
const thumbs = L =>
  snImgs(L)
    .map(
      x =>
        `<button type="button" class="snth" data-a="snPhoto" data-u="${e(x.url)}" aria-label="Open photo"><img src="${e(x.url)}" alt="" loading="lazy"></button>`
    )
    .join('');
const snStaff = () => S.role !== 'client' && S.role !== 'worker';
function snCard(s, p) {
  const st = SNST[s.status] || SNST.open;
  const cli = S.role === 'client';
  const staff = snStaff();
  const w = s.assignee && by('workers', s.assignee);
  const sec = s.sectionId && secsOf(p).find(x => x.id === s.sectionId);
  const late = s.status === 'open' && s.due && s.due < today;
  const meta = [s.location, sec && sec.name, w && !cli ? 'fixer: ' + wn(w) : ''].filter(Boolean).map(e).join(' · ');
  return `<article class="card snag ${e(s.status)}"><div class="snh"><span class="snno">${e(String(s.no || ''))}</span><div><b>${e(s.title)}</b>${meta ? `<small>${meta}</small>` : ''}</div><span class="pill ${st[1]}">${st[0]}</span></div>
 ${s.note ? `<p class="snn">${e(s.note)}</p>` : ''}${thumbs(s.photos) ? `<div class="snph">${thumbs(s.photos)}</div>` : ''}
 <small class="note">Raised by ${e(s.raisedBy || '')} on ${fd(s.raisedOn)}${s.status === 'open' && s.due ? ` · <span class="${late ? 'neg' : ''}">fix by ${fd(s.due)}</span>` : ''}</small>
 ${s.reopenNote && s.status === 'open' ? `<p class="warn a">Sent back: ${e(s.reopenNote)}</p>` : ''}
 ${s.status !== 'open' ? `<div class="snfix"><small>Fixed by ${e(s.fixedBy || '')} on ${fd(s.fixedOn)}</small>${s.fixNote ? `<p>${e(s.fixNote)}</p>` : ''}${thumbs(s.fixPhotos) ? `<div class="snph">${thumbs(s.fixPhotos)}</div>` : ''}</div>` : ''}
 ${s.status === 'closed' && s.closedBy !== s.fixedBy ? `<small class="note">${ic('check')} Accepted by ${e(s.closedBy || '')} on ${fd(s.closedOn)}</small>` : ''}
 <div class="acts">${staff ? `<button class="sm" data-a="snEdit" data-id="${e(s.id)}">Edit</button>` : ''}${s.status === 'open' && (staff || S.role === 'worker') ? `<button class="sm pri" data-a="snFix" data-id="${e(s.id)}">${ic('camera')}Close with photo</button>` : ''}${(s.status === 'fixed' || s.status === 'closed') && (cli || staff) ? `<button class="sm" data-a="snReopen" data-id="${e(s.id)}">Not fixed</button>` : ''}${s.status === 'fixed' && (cli || staff) ? `<button class="sm ok" data-a="snClose" data-id="${e(s.id)}">${ic('check')}Accept</button>` : ''}</div></article>`;
}
function snagTab(p) {
  const L = snagsOf(p.id);
  const f = F.snf || 'open';
  const n = {
    open: L.filter(s => s.status === 'open').length,
    fixed: L.filter(s => s.status === 'fixed').length,
    closed: L.filter(s => s.status === 'closed').length
  };
  const sh = L.filter(s => f === 'all' || (f === 'open' ? s.status !== 'closed' : s.status === f));
  return (
    `<div class="filters snbar"><div class="segv" role="group" aria-label="Show">${[
      ['open', `Not closed (${n.open + n.fixed})`],
      ['fixed', `To check (${n.fixed})`],
      ['closed', `Closed (${n.closed})`],
      ['all', 'All']
    ]
      .map(
        ([k, l]) => `<button class="${f === k ? 'on' : ''}" data-a="snF" data-v="${k}" aria-pressed="${f === k}">${l}</button>`
      )
      .join('')}</div></div>` +
    (sh.length
      ? `<div class="grid c2 snags">${sh.map(s => snCard(s, p)).join('')}</div>`
      : `<div class="card"><p class="note">${L.length ? 'Nothing here.' : 'No snags yet. Anyone on the project can add one with a photo of what is wrong and where. The team marks it fixed with a photo, then the client accepts it.'}</p></div>`)
  );
}
function snForm(cur, pid) {
  const p = by('projects', cur ? cur.projectId : pid);
  if (!p) return;
  const staff = snStaff();
  const no = cur ? cur.no : Math.max(0, ...D.snags.filter(s => s.projectId === p.id).map(s => +s.no || 0)) + 1;
  form(
    cur ? `Edit snag ${cur.no}` : 'Add a snag',
    [
      { k: 'title', l: 'What is wrong?', req: 1, full: 1 },
      { k: 'location', l: 'Where? (level, room, circuit)' },
      { k: 'due', t: 'date', l: 'Fix by' },
      ...(staff
        ? [
            { k: 'sectionId', t: 'select', l: 'Section', o: secsOf(p).map(s => [s.id, s.name]), blank: 'None' },
            {
              k: 'assignee',
              t: 'select',
              l: 'Who fixes it',
              o: D.workers.filter(w => w.projectId === p.id && w.status === 'active').map(w => [w.id, wn(w)]),
              blank: 'Not assigned'
            }
          ]
        : []),
      { k: 'note', t: 'textarea', l: 'Details', full: 1, rows: 2 },
      { k: 'photos', t: 'files', l: 'Photos (up to 4)', full: 1 }
    ],
    cur || { due: addDays(today, 7) },
    async o => {
      const files = (o.photos || []).slice(0, 4);
      delete o.photos;
      const ph = [...((cur && cur.photos) || [])];
      if (files.length) {
        toast('Uploading photos…');
        for (const f of files) {
          try {
            const st = await storeFile(f);
            ph.push({ url: st.fileUrl, name: st.fileName });
          } catch (er) {
            toast((er && er.message) || 'Photo upload failed');
          }
        }
      }
      await put('snags', {
        ...(cur || {}),
        ...o,
        photos: ph.slice(-6),
        projectId: p.id,
        no,
        id: cur ? cur.id : uid('sn'),
        status: cur ? cur.status : 'open',
        raisedBy: cur ? cur.raisedBy : whoName(),
        raisedRole: cur ? cur.raisedRole : S.role,
        raisedOn: cur ? cur.raisedOn : today
      });
      toast(cur ? 'Snag saved' : `Snag ${no} added`);
    },
    cur && staff ? delBtn('snags', cur.id) : ''
  );
}
async function snUp(files) {
  const ph = [];
  if (files.length) {
    toast('Uploading photos…');
    for (const f of files) {
      try {
        const st = await storeFile(f);
        ph.push({ url: st.fileUrl, name: st.fileName });
      } catch (er) {
        toast((er && er.message) || 'Photo upload failed');
      }
    }
  }
  return ph;
}
// handover readiness and sign-off
const HOCAT = [
  ['Quality (ITP, test reports)', 'Test reports and ITPs'],
  ['Certificates', 'Certificates'],
  ['Drawings', 'As-built drawings'],
  ['Handover', 'O&M manuals and warranties']
];
const addMonths = (d, m) => {
  const x = new Date(d + 'T00:00:00Z');
  x.setUTCMonth(x.getUTCMonth() + (+m || 0));
  return x.toISOString().slice(0, 10);
};
function hoCheck(p) {
  const g = progOf(p.id);
  const L = snagsOf(p.id);
  const docs = D.pdocs.filter(d => d.projectId === p.id && d.share);
  const secs = secsOf(p);
  const tv = sum(secs, s => +s.value || 0);
  const done = secs.length && tv ? sum(secs, s => (+s.value || 0) * (+secDone(s, g) || 0)) / tv : g.act;
  const op = L.filter(s => s.status === 'open').length,
    fx = L.filter(s => s.status === 'fixed').length,
    cl = L.filter(s => s.status === 'closed').length;
  const items = [
    { l: 'Work complete', ok: done >= 99.5, sub: `${Math.round(done)}% done` },
    { l: 'Snags closed', ok: !op && !fx, sub: L.length ? `${op} open · ${fx} to check · ${cl} closed` : 'none raised' },
    ...HOCAT.map(([c, l]) => {
      const n = docs.filter(d => (d.category || 'Other') === c).length;
      return { l, ok: n > 0, sub: n ? `${n} shared with the client` : 'nothing shared yet' };
    })
  ];
  return { items, ready: items.every(x => x.ok), done, docs, L, op, fx };
}
function hoTab(p) {
  const H = hoCheck(p);
  const cli = S.role === 'client';
  const staff = !cli;
  const ho = p.handover,
    fs = p.finalSign;
  const canSign = cli && !isSite();
  const money = !cli || !isSite();
  const ed = perm('progress.edit');
  const cx = claimPay(p);
  const r1 = cx.rels[0],
    r2_ = cx.rels[1];
  const dm = +p.defectsMonths || 12;
  const dEnd = ho ? addMonths(String(ho.at).slice(0, 10), dm) : '';
  const who = x => `<b>${e(x.name)}</b> on ${fd(String(x.at || '').slice(0, 10))}${x.paper ? ' (signed on paper)' : ''}`;
  const step = (n, st, t, body) =>
    `<div class="card hos ${st}"><div class="hon">${st === 'done' ? ic('check') : n}</div><div class="hob"><h3>${t}</h3>${body}</div></div>`;
  const ck = `<div class="hock">${H.items.map(x => `<div class="${x.ok ? 'ok' : ''}"><span class="hoi">${x.ok ? ic('check') : ''}</span><span><b>${e(x.l)}</b><small>${e(x.sub)}</small></span></div>`).join('')}</div>`;
  const b1 = ho
    ? `<p>Accepted by ${who(ho)}${ho.openSnags ? `, with ${ho.openSnags} snag${ho.openSnags > 1 ? 's' : ''} still open at the time` : ''}.</p>${money && cx.held ? `<p class="note">First half of the retention, ${eur(r1.amt)}, ${r1.ok ? 'has been paid back' : 'is due back now'}.</p>` : ''}`
    : `${ck}<div class="acts" style="justify-content:flex-start">${p.hoSentOn ? `<span class="note">Sent to the client for acceptance on ${fd(p.hoSentOn)}.</span>` : ''}${staff && ed && !p.hoSentOn ? `<button class="sm pri" data-a="hoReq" data-id="${e(p.id)}" data-s="handover">Ask the client to accept</button>` : ''}${staff && ed ? `<button class="sm" data-a="hoPaper" data-id="${e(p.id)}" data-s="handover">Signed on paper</button>` : ''}${canSign && p.hoSentOn ? `<button class="sm pri" data-a="hoSign" data-id="${e(p.id)}" data-s="handover">${ic('check')}Accept the handover</button>` : ''}</div>${staff && !H.ready ? `<p class="note">You can still ask for acceptance. The client sees what is missing.</p>` : ''}`;
  const b2 = !ho
    ? `<p class="note">Starts when the handover is accepted and runs for ${dm} months. Snags found in that time go on the snag list.</p>`
    : fs
      ? `<p>Signed off by ${who(fs)}. ${money && cx.held ? `The second half of the retention, ${eur(r2_.amt)}, ${r2_.ok ? 'has been paid back' : 'is due back now'}.` : ''}</p>`
      : `<p>Runs until <b>${fd(dEnd)}</b>. ${H.op + H.fx ? `${H.op + H.fx} snag${H.op + H.fx > 1 ? 's' : ''} not closed yet.` : 'All snags are closed.'}</p><div class="acts" style="justify-content:flex-start">${p.finSentOn ? `<span class="note">Sent for final sign-off on ${fd(p.finSentOn)}.</span>` : ''}${staff && ed && !p.finSentOn && !(H.op + H.fx) ? `<button class="sm pri" data-a="hoReq" data-id="${e(p.id)}" data-s="final">Ask for final sign-off</button>` : ''}${staff && ed && !(H.op + H.fx) ? `<button class="sm" data-a="hoPaper" data-id="${e(p.id)}" data-s="final">Signed on paper</button>` : ''}${canSign && p.finSentOn && !(H.op + H.fx) ? `<button class="sm pri" data-a="hoSign" data-id="${e(p.id)}" data-s="final">${ic('check')}Sign off the defects period</button>` : ''}</div>`;
  return `<div class="hohd"><div><h2>Handover</h2><p class="note">The pack lists the shared documents, approved variations and the snag register, with the acceptance signature.</p></div><button data-a="hoDl" data-id="${e(p.id)}">${ic('down')}Handover pack</button></div><div class="hosteps">
 ${step(1, ho ? 'done' : 'now', 'Handover accepted', b1)}${step(2, fs ? 'done' : ho ? 'now' : '', `Defects period, ${dm} months`, b2)}
 ${staff && cx.held ? step(3, r1.ok && r2_.ok ? 'done' : ho ? 'now' : '', 'Retention paid back', `<div class="horet">${cx.rels.map(x => `<div><small>${x.l === 'first half' ? 'First half, at handover' : 'Second half, after the defects period'}</small><b>${eur(x.amt)}</b><small>${x.ok ? '<span class="pill g">Paid back</span>' : x.d ? (x.od ? `<span class="pill r">Due ${fd(x.d)}</span>` : `due ${fd(x.d)}`) : 'not due yet'}</small></div>`).join('')}</div>${staff && perm('invoices.manage') && ho ? `<div class="acts" style="justify-content:flex-start"><button class="sm" data-a="retLetter" data-id="${e(p.id)}">${ic('down')}Release request letter</button>${cx.rels.filter(x => !x.ok && x.d && x.d <= today).length ? `<button class="sm" data-a="retBack" data-id="${e(p.id)}">Mark paid back</button>` : ''}</div>` : ''}`) : ''}</div>`;
}
async function hoSet(p, stage, sig) {
  const t = String(sig.at || new Date().toISOString()).slice(0, 10);
  const dm = +p.defectsMonths || 12;
  const x =
    stage === 'final'
      ? { ...p, finalSign: sig, retDue2: t }
      : {
          ...p,
          handover: { ...sig, openSnags: snagsOf(p.id).filter(s => s.status !== 'closed').length },
          retDue1: t,
          retDue2: addMonths(t, dm)
        };
  await put('projects', x);
}
function hoSignBox(p, stage) {
  const fin = stage === 'final';
  const H = hoCheck(p);
  modal(
    `<h2>${fin ? 'Sign off the defects period' : 'Accept the handover'} · ${e(p.name)}</h2><p class="note">${fin ? 'All snags are closed. Signing ends the defects period and releases the second half of the retention.' : `Signing confirms the work is handed over to you${H.op + H.fx ? `, with ${H.op + H.fx} snag${H.op + H.fx > 1 ? 's' : ''} still to finish` : ''}. It starts the ${+p.defectsMonths || 12}-month defects period and releases the first half of the retention.`}</p>
 ${fin ? '' : `<div class="hock sm">${H.items.map(x => `<div class="${x.ok ? 'ok' : ''}"><span class="hoi">${x.ok ? ic('check') : ''}</span><span><b>${e(x.l)}</b><small>${e(x.sub)}</small></span></div>`).join('')}</div>`}
 <form id="hof" class="cvf" data-id="${e(p.id)}" data-s="${stage}"><label>Your full name<input name="who" required value="${e(CU()?.name || '')}" autocomplete="name"></label><div><div class="ch"><b style="font-size:13px">Signature</b><button type="button" class="sm" data-a="sigClear">Clear</button></div><canvas id="sig" width="560" height="170" aria-label="Draw your signature"></canvas></div>
 <label class="chk"><input type="checkbox" name="agree"> ${fin ? 'I confirm the defects period is complete' : 'I accept the handover of this work'}</label><div class="foot"><button type="button" data-a="close">Not now</button><button class="pri" type="submit">${ic('check')}Sign</button></div></form>`,
    1
  );
  sigInit($('#sig'));
}
document.addEventListener('submit', async ev => {
  if (ev.target.id !== 'hof') return;
  ev.preventDefault();
  const f = ev.target;
  const p = by('projects', f.dataset.id);
  const stage = f.dataset.s;
  if (!p) return;
  const who = f.elements.who.value.trim();
  const c = $('#sig');
  if (who.length < 3) {
    toast('Type your full name');
    return;
  }
  if (!c.dataset.drew) {
    toast('Please draw your signature');
    return;
  }
  if (!f.elements.agree.checked) {
    toast('Tick the box to confirm');
    return;
  }
  const sig = c.toDataURL('image/png');
  if (window.GTG_SERVER) {
    try {
      await GTG_SERVER.api(`/api/gtg/handover/${encodeURIComponent(p.id)}/sign`, {
        method: 'POST',
        json: { stage, name: who, sig }
      });
    } catch (x) {
      toast(x.message || 'Could not save', 'bad');
      return;
    }
  } else await hoSet(p, stage, { name: who, at: new Date().toISOString(), sig, cuserId: S.u || '' });
  close();
  toast(stage === 'final' ? 'Defects period signed off. Thank you.' : 'Handover accepted. Thank you.');
});
function hoDoc(p, forFile) {
  const c = by('clients', p.clientId) || {};
  const co = COMP(coOf(p));
  const nm = co.name || (BR().name && BR().name + ' Engineering') || 'GTGlobal Engineering';
  const H = hoCheck(p);
  const g = progOf(p.id);
  const vs = varsOf(p.id).filter(v => v.status === 'approved');
  const ho = p.handover,
    fs = p.finalSign;
  const cats = [...HOCAT.map(x => x[0]), ...DCAT.filter(c => !HOCAT.some(x => x[0] === c))].filter(c =>
    H.docs.some(d => (d.category || 'Other') === c)
  );
  const sigB = (t, x) =>
    `<div class="bank"><h4>${t}</h4>${x ? `<dl class="meta"><dt>Name</dt><dd>${e(x.name)}</dd><dt>Date</dt><dd>${fd(String(x.at || '').slice(0, 10))}</dd></dl>${String(x.sig || '').startsWith('data:image/png') ? `<img class="vsig" src="${e(x.sig)}" alt="Signature">` : x.paper ? '<p>Signed on paper.</p>' : ''}` : `<div class="qsign"><p>Name</p><p>Signature</p><p>Date</p></div>`}</div>`;
  return `<article class="ivd"><header class="ih"><div class="ifrom"><img class="ilogo" src="${logoSrc(forFile)}" alt=""><div><b>${e(nm)}</b><span>${e(co.tagline || 'Electrical engineering and workforce')}</span></div></div><div class="it"><h1>Handover</h1><div class="no">${e(p.name)}</div><div class="sub">${fd(ho ? String(ho.at).slice(0, 10) : today)}</div></div></header><div class="rule"></div>
 <section class="parties"><div><h4>Contractor</h4><b>${e(nm)}</b><p>${[co.address, co.code && 'Company code ' + co.code].filter(Boolean).map(e).join('<br>')}</p></div><div><h4>Client</h4><b>${e(c.name || '')}</b><p>${[c.address, c.contractNo && 'Contract ' + c.contractNo].filter(Boolean).map(e).join('<br>')}</p></div><div><dl class="meta">${[
   ['Site', p.site],
   ['Work period', (p.start ? fd(p.start) : '') + (p.end ? ' – ' + fd(p.end) : '')],
   ['Work done', Math.round(H.done) + '%']
 ]
   .filter(x => x[1])
   .map(([a, b]) => `<dt>${a}</dt><dd>${e(b)}</dd>`)
   .join('')}</dl></div></section>
 ${
   secsOf(p).length
     ? `<h4 class="hdh">Scope</h4><div class="tw"><table><thead><tr><th>Section</th><th class="am">Done</th></tr></thead><tbody>${secsOf(
         p
       )
         .map(s => `<tr><td>${e(s.name)}</td><td class="am">${Math.round(+secDone(s, g) || 0)}%</td></tr>`)
         .join('')}</tbody></table></div>`
     : ''
 }
 <h4 class="hdh">Documents</h4>${
   cats.length
     ? `<div class="tw"><table><thead><tr><th>Document</th><th>Ref.</th><th>Rev.</th><th class="am">Date</th></tr></thead><tbody>${cats
         .map(
           ct =>
             `<tr class="st"><td colspan="4">${e(ct)}</td></tr>` +
             H.docs
               .filter(d => (d.category || 'Other') === ct)
               .sort((a, b) => a.title.localeCompare(b.title))
               .map(
                 d =>
                   `<tr><td>${e(d.title)}</td><td>${e(d.ref || '')}</td><td>${e(d.rev || '')}</td><td class="am">${fd(d.date)}</td></tr>`
               )
               .join('')
         )
         .join('')}</tbody></table></div>`
     : '<p class="nt">No documents shared yet.</p>'
 }
 ${vs.length ? `<h4 class="hdh">Approved variations</h4><div class="tw"><table><tbody>${vs.map(v => `<tr><td>V${e(String(v.no))} · ${e(v.title)}</td><td class="am">${v.clientSign ? 'signed by ' + e(v.clientSign.name) + ', ' : ''}${fd(v.approvedOn)}</td></tr>`).join('')}</tbody></table></div>` : ''}
 <h4 class="hdh">Snag register</h4>${
   H.L.length
     ? `<div class="tw"><table><thead><tr><th>No.</th><th>Snag</th><th>Raised</th><th>Fixed</th><th>Status</th></tr></thead><tbody>${H.L.slice()
         .sort((a, b) => (+a.no || 0) - (+b.no || 0))
         .map(
           s =>
             `<tr><td>${e(String(s.no))}</td><td>${e(s.title)}${s.location ? `<small>${e(s.location)}</small>` : ''}</td><td>${fd(s.raisedOn)}</td><td>${s.fixedOn ? fd(s.fixedOn) : ''}</td><td>${(SNST[s.status] || SNST.open)[0]}${s.status === 'closed' ? `<small>${e(s.closedBy || '')}, ${fd(s.closedOn)}</small>` : ''}</td></tr>`
         )
         .join('')}</tbody></table></div>`
     : '<p class="nt">No snags were raised.</p>'
 }
 <section class="pay">${sigB('Handover accepted for the client', ho)}${sigB('Defects period signed off', fs)}</section>
 <footer class="if"><span>${e(nm)}</span><span>${[co.email, co.phone, co.web].filter(Boolean).map(e).join(' · ')}</span></footer></article>`;
}
function retDoc(p) {
  const c = by('clients', p.clientId) || {};
  const co = COMP(coOf(p));
  const nm = co.name || 'GTGlobal Engineering';
  const cx = claimPay(p);
  const due = cx.rels.filter(x => !x.ok && x.d && x.d <= today);
  const amt = sum(due, x => x.amt);
  return `<article class="ivd"><header class="ih"><div class="ifrom"><img class="ilogo" src="${logoSrc(1)}" alt=""><div><b>${e(nm)}</b><span>${e(co.tagline || 'Electrical engineering and workforce')}</span></div></div><div class="it"><h1>Retention</h1><div class="no">Release request</div><div class="sub">${fd(today)}</div></div></header><div class="rule"></div>
 <section class="parties"><div><h4>To</h4><b>${e(c.name || '')}</b><p>${e(c.address || '')}</p></div><div><h4>Project</h4><b>${e(p.name)}</b><p>${e(p.site || '')}${c.contractNo ? '<br>Contract ' + e(c.contractNo) : ''}</p></div><div></div></section>
 <p class="nt">${p.finalSign ? `The defects period was signed off by ${e(p.finalSign.name)} on ${fd(String(p.finalSign.at).slice(0, 10))}.` : p.handover ? `The handover was accepted by ${e(p.handover.name)} on ${fd(String(p.handover.at).slice(0, 10))}.` : ''} Under the contract, please pay back the retention below.</p>
 <div class="tot"><table><tbody><tr><td>Retention held on our claims</td><td class="am">${eur(cx.held)}</td></tr>${cx.rel ? `<tr><td>Already paid back</td><td class="am">− ${eur(cx.rel)}</td></tr>` : ''}${due.map(x => `<tr class="sb"><td>${x.l === 'first half' ? 'First half, due at handover' : 'Second half, due after the defects period'}</td><td class="am">${eur(x.amt)}</td></tr>`).join('')}<tr class="due"><td>Please pay</td><td class="am">${eur(amt)}</td></tr></tbody></table></div>
 <section class="pay"><div class="bank"><h4>Bank transfer</h4><dl class="meta">${[
   co.bank && ['Bank', co.bank],
   co.iban && ['IBAN', co.iban],
   co.bic && ['BIC / SWIFT', co.bic],
   ['Reference', 'Retention ' + p.name]
 ]
   .filter(Boolean)
   .map(([a, b]) => `<dt>${a}</dt><dd>${e(b)}</dd>`)
   .join('')}</dl></div><div class="terms"><p>Thank you for working with us.</p></div></section>
 <footer class="if"><span>${e(nm)}</span><span>${[co.email, co.phone, co.web].filter(Boolean).map(e).join(' · ')}</span></footer></article>`;
}
function mySnags(p) {
  const L = D.snags
    .filter(s => s.projectId === p.id && s.status === 'open' && (S.role !== 'worker' || s.assignee === S.id))
    .sort(
      (a, b) =>
        (a.assignee === S.id ? 0 : 1) - (b.assignee === S.id ? 0 : 1) || String(a.due || '9').localeCompare(String(b.due || '9'))
    );
  return L.length
    ? `<div class="sec"><h2>Snags to fix (${L.length})</h2><div class="grid c2 snags">${L.map(s => snCard(s, p)).join('')}</div></div>`
    : '';
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  snF: d => {
    F.snf = d.v;
    render();
  },
  snNew: d => snForm(null, d.p),
  snEdit: d => snForm(by('snags', d.id)),
  snFix: d => {
    const s = by('snags', d.id);
    form(
      `Close: ${s.title}`,
      [
        { k: 'fixPhotos', t: 'files', l: 'Photo of the finished work (needed to close it)', full: 1 },
        { k: 'fixNote', t: 'textarea', l: 'Comment (optional)', full: 1, rows: 2 }
      ],
      {},
      async o => {
        if (!(o.fixPhotos || []).length) {
          toast("Add a photo of the finished work. A snag can't be closed without one.");
          return false;
        }
        const ph = await snUp((o.fixPhotos || []).slice(0, 3));
        if (!ph.length) {
          toast('The photo did not upload. Try again.');
          return false;
        }
        await put('snags', {
          ...s,
          status: 'closed',
          fixNote: o.fixNote || '',
          fixPhotos: ph,
          fixedBy: whoName(),
          fixedOn: today,
          closedBy: whoName(),
          closedOn: today,
          closedRole: S.role
        });
        toast(`Snag ${s.no} closed`);
      },
      '',
      0,
      'Close snag'
    );
  },
  snClose: async d => {
    const s = by('snags', d.id);
    await put('snags', { ...s, status: 'closed', closedBy: whoName(), closedOn: today, closedRole: S.role });
    toast(`Snag ${s.no} closed`);
  },
  snReopen: d => {
    const s = by('snags', d.id);
    form(
      `Not fixed: ${s.title}`,
      [{ k: 'reopenNote', t: 'textarea', l: 'What is still wrong?', req: 1, full: 1 }],
      {},
      o => {
        put('snags', { ...s, status: 'open', reopenNote: o.reopenNote, reopened: (+s.reopened || 0) + 1 });
        toast(`Snag ${s.no} sent back`);
      },
      '',
      0,
      'Send back'
    );
  },
  snPhoto: d =>
    modal(
      `<img class="prev snbig" src="${e(d.u)}" alt="Photo">${fileActs(d.u, 'photo.jpg')}<div class="foot" style="display:flex;justify-content:flex-end;margin-top:12px"><button class="pri" data-a="close">Close</button></div>`
    ),
  hoGo: d => {
    F.pp = d.id;
    F.ptab = 'hand';
    if (location.hash.slice(1) !== 'progress') location.hash = 'progress';
    else render();
    scrollTo(0, 0);
  },
  hoReq: async d => {
    const p = by('projects', d.id);
    const st = d.s;
    const sg = varClientSigners(p);
    if (!sg.length) {
      toast(`${cname(p.clientId)} has no commercial login yet. Add one on the Logins page first.`);
      return;
    }
    if (window.GTG_SERVER) {
      try {
        const r = await GTG_SERVER.api(`/api/gtg/handover/${encodeURIComponent(p.id)}/request`, {
          method: 'POST',
          json: { stage: st }
        });
        toast(
          r.mailed && r.mailed.length
            ? `Sent. ${r.mailed.length} email${r.mailed.length > 1 ? 's' : ''} went to the client.`
            : `Marked as sent. The client sees it when they sign in${r.note ? ' (' + r.note + ')' : ''}.`
        );
      } catch (x) {
        toast(x.message || 'Could not send');
      }
      return;
    }
    await put('projects', { ...p, [st === 'final' ? 'finSentOn' : 'hoSentOn']: today });
    toast(`Sent to ${sg.map(u => u.name).join(', ')} (in the beta no email goes out)`);
  },
  hoPaper: d => {
    const p = by('projects', d.id);
    const st = d.s;
    form(
      st === 'final' ? 'Defects period signed off on paper' : 'Handover signed on paper',
      [
        { k: 'name', l: 'Signed for the client by', req: 1 },
        { k: 'date', t: 'date', l: 'Date signed', req: 1, d: today }
      ],
      {},
      async o => {
        if (window.GTG_SERVER) {
          try {
            await GTG_SERVER.api(`/api/gtg/handover/${encodeURIComponent(p.id)}/paper`, {
              method: 'POST',
              json: { stage: st, name: o.name, date: o.date }
            });
          } catch (x) {
            toast(x.message || 'Could not save');
            return false;
          }
        } else await hoSet(p, st, { name: o.name, at: o.date + 'T12:00:00.000Z', paper: true, by: whoName() });
        toast(st === 'final' ? 'Final sign-off saved' : 'Handover saved');
      },
      '',
      0,
      'Save'
    );
  },
  hoSign: d => hoSignBox(by('projects', d.id), d.s),
  hoDl: d => {
    const p = by('projects', d.id);
    saveText(
      'Handover_' +
        String(p.name)
          .replace(/[^\w-]+/g, '_')
          .slice(0, 50) +
        '.html',
      docFile('Handover ' + p.name, hoDoc(p, 1)),
      'text/html'
    );
  },
  retLetter: d => {
    const p = by('projects', d.id);
    saveText(
      'Retention_release_' +
        String(p.name)
          .replace(/[^\w-]+/g, '_')
          .slice(0, 40) +
        '.html',
      docFile('Retention release ' + p.name, retDoc(p)),
      'text/html'
    );
  },
  retBack: d => {
    const p = by('projects', d.id);
    const cx = claimPay(p);
    const due = cx.rels.filter(x => !x.ok && x.d && x.d <= today);
    const amt = sum(due, x => x.amt);
    confirmBox(
      `Mark ${eur(amt)} of retention as paid back?`,
      () => {
        put('projects', { ...p, retPaid: r2(cx.rel + amt) });
        toast('Retention marked as paid back');
      },
      'Paid back'
    );
  }
});
