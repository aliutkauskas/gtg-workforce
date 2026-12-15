/*
 * money/supplier-bills-reading-and-sorting.js
 * Files read automatically (Claude API on the server): forms that fill themselves in, and the Bills to sort
 * list.
 */
// ---------- bills to sort: invoices dropped in are read automatically on the server, then confirmed here ----------
const BCATS = ['Materials', 'Housing', 'Cars', 'Flights', 'Subcontractor', 'Other'];
let AIS = null,
  AIT = 0;
const BQ = [];
const aiSrv = () => !!(window.GTG_SERVER && mode !== 'preview');
// ---------- forms that fill themselves in from the attached file (flight ticket, bill, worker document) ----------
let RDON = null,
  RDT = 0;
const RD = { k: '', p: null, ret: null, seq: 0 };
const rdStaff = () => ['superadmin', 'admin', 'manager', 'accountant'].includes(S.role);
const readOn = kind => aiSrv() && RDON === true && (kind === 'bill' ? billsOn() : rdStaff());
async function rdLoad(force) {
  if (!aiSrv() || !rdStaff()) return;
  if (!force && RDT && Date.now() - RDT < 300000) return;
  RDT = Date.now();
  try {
    RDON = !!(await GTG_SERVER.api('/api/gtg/read')).on;
  } catch (er) {
    RDON = false;
  }
}
// One upload per chosen file: the form reads it first, and saving reuses the same stored file.
function storeOnce(file) {
  const k = file.name + '|' + file.size + '|' + file.lastModified;
  if (RD.k === k && RD.p) return RD.p;
  RD.k = k;
  const p = (RD.p = storeFile(file));
  p.catch(() => {
    if (RD.p === p) {
      RD.k = '';
      RD.p = null;
    }
  });
  return p;
}
const rdDone = () => {
  RD.k = '';
  RD.p = null;
  RD.ret = null;
};
function wMatch(name) {
  const ws = nrm(name).split(' ').filter(Boolean);
  if (ws.length < 2) return null;
  const hit = D.workers.filter(w => {
    const a = nrm(w.first).split(' ')[0],
      b = nrm(w.last).split(' ').pop();
    return a && b && ws.includes(a) && ws.includes(b);
  });
  return hit.length === 1 ? hit[0] : null;
}
// Fills one field unless the person already typed in it. On a record that exists, only empty fields are filled.
function rdSet(fm, k, v, isNew) {
  const el = fm.elements[k];
  if (!el || (el.length !== undefined && el.tagName !== 'SELECT') || v === '' || v == null || el.dataset.touched) return 0;
  if (!isNew && String(el.value || '') !== '' && !(el.type === 'number' && +el.value === 0)) return 0;
  if (el.tagName === 'SELECT' && ![...el.options].some(o => o.value === String(v))) return 0;
  if (String(el.value) === String(v)) return 0;
  el.value = v;
  el.classList.add('rdf');
  return 1;
}
const rdWho = (fm, name, what) => {
  const sel = fm.elements.workerId,
    w = wMatch(name);
  if (!sel || !name) return [0, ''];
  const given = !!sel.dataset.touched || !!(lastForm && lastForm[2] && lastForm[2].workerId); // the list starts on its first name, so "not chosen" means not touched
  if (w) {
    if (!given) {
      sel.value = w.id;
      sel.classList.add('rdf');
      return [1, ''];
    }
    return [0, sel.value !== w.id ? `${what} is for ${wn(w)}, but the form says ${wname(sel.value)}.` : ''];
  }
  return [0, given ? '' : `Choose the worker yourself. The name on ${what.toLowerCase()} matches nobody here: ${name}`];
};
const RDFILL = {
  flight: (x, fm, isNew) => {
    if (!x.isTicket) return { cls: 'warn', t: 'This does not look like a ticket.', w: [x.note, 'Fill the form in by hand.'] };
    const j = x.journeys[0] || {},
      eu = !x.currency || x.currency === 'EUR',
      W = [];
    let n = 0;
    ['date', 'time', 'from', 'to'].forEach(k => (n += rdSet(fm, k, j[k], isNew)));
    n += rdSet(fm, 'airline', x.airline, isNew) + rdSet(fm, 'ref', x.ref, isNew) + (eu ? rdSet(fm, 'cost', x.price, isNew) : 0);
    const who = rdWho(fm, x.passenger, 'The ticket', isNew);
    n += who[0];
    W.push(who[1]);
    if (!eu && x.price !== '') W.push(`The price is not in euros: ${x.price} ${x.currency}. Enter the cost in euros.`);
    W.push(x.note);
    const r = x.journeys[1];
    RD.ret = isNew && r && r.date ? r : null;
    return {
      n,
      t: 'Filled in from the ticket.',
      w: W,
      extra: RD.ret
        ? `<label class="chk"><input type="checkbox" name="_ret" value="1" checked> <span>Book the return flight too: <b>${fd(r.date)}${r.time ? ' · ' + e(r.time) : ''}</b>, ${e(r.from)} → ${e(r.to)}. The price stays on the outbound flight.</span></label>`
        : ''
    };
  },
  bill: (x, fm, isNew) => {
    if (x.isInvoice === false)
      return { cls: 'warn', t: 'This does not look like an invoice.', w: [x.note, 'Fill the form in by hand.'] };
    const b = { status: 'new', x },
      dr = billDraft(b);
    let n = 0;
    ['supplier', 'supplierCode', 'supplierVat', 'ref', 'date', 'due', 'amount', 'vatRate', 'category'].forEach(
      k => (n += rdSet(fm, k, dr[k], isNew))
    );
    return {
      n,
      t: 'Filled in from the bill.',
      w: [...billNotes(b, dr).map(c => c[1] + '.'), x.note && !billNotes(b, dr).some(c => c[1] === x.note) ? x.note : '']
    };
  },
  doc: (x, fm, isNew) => {
    if (!x.isDocument)
      return { cls: 'warn', t: 'This document could not be recognised.', w: [x.note, 'Fill the form in by hand.'] };
    let n = rdSet(fm, 'title', x.title, isNew) + rdSet(fm, 'type', x.type, isNew) + rdSet(fm, 'expires', x.expires, isNew);
    const who = rdWho(fm, x.holder, 'The document', isNew);
    n += who[0];
    return { n, t: 'Filled in from the document.', w: [who[1], x.expires ? '' : 'No expiry date was found on it.', x.note] };
  }
};
document.addEventListener('input', ev => {
  const t = ev.target;
  if (t.closest && t.closest('#mf') && t.type !== 'file') {
    t.dataset.touched = '1';
    t.classList.remove('rdf');
  }
});
document.addEventListener('change', async ev => {
  const t = ev.target;
  if (!t.matches || !t.matches('#mf input[type=file][data-read]')) return;
  const file = t.files && t.files[0],
    kind = t.dataset.read,
    my = ++RD.seq;
  RD.ret = null;
  const say = (cls, html) => {
    const s = document.getElementById('rd-' + t.name);
    if (!s || my !== RD.seq || !document.contains(t)) return false;
    s.className = 'rdst ' + cls;
    s.innerHTML = html;
    return true;
  };
  if (!file) {
    say('', '');
    return;
  }
  if (!readOn(kind) || !RDFILL[kind]) {
    say('', '');
    return;
  }
  if (file.size > 8e6) {
    say('warn', 'This file is bigger than 8 MB, so it is not read automatically. Fill the form in by hand.');
    return;
  }
  say('busy', '<i class="rdsp"></i><span>Reading the file… You can keep typing.</span>');
  try {
    const st = await storeOnce(file);
    const r = await GTG_SERVER.api('/api/gtg/read', { method: 'POST', json: { kind, fileUrl: st.fileUrl, fileName: file.name } });
    if (my !== RD.seq || !document.contains(t)) return;
    if (!r || !r.ok) {
      if (r && r.err === 'nokey') {
        RDON = false;
        say('', '');
        return;
      }
      say('warn', e('It was not read automatically. ' + ((r && r.err) || '') + ' Fill the form in by hand.'));
      return;
    }
    const isNew = !(lastForm && lastForm[2] && lastForm[2].id),
      m = RDFILL[kind](r.x || {}, t.form, isNew),
      W = (m.w || []).filter(Boolean);
    say(
      m.cls || (W.length ? 'warn' : 'ok'),
      `<b>${e(m.cls ? m.t : m.n ? m.t : 'The file was read. Nothing new to fill in.')}</b>${m.cls ? '' : ' Check it before you save.'}${W.map(w => '<br>' + e(w)).join('')}${m.extra || ''}`
    );
  } catch (er) {
    say('warn', e('It was not read automatically. ' + ((er && er.message) || '') + ' Fill the form in by hand.'));
  }
});
document.addEventListener('keydown', ev => {
  const t = ev.target;
  if ((ev.key === 'Enter' || ev.key === ' ') && t.classList && t.classList.contains('btpick')) {
    ev.preventDefault();
    const i = t.querySelector('input[type=file]');
    if (i) i.click();
  }
});
async function saveDoc(cur, o, d) {
  const file = o.file;
  delete o.file;
  let x = {};
  if (file) {
    toast('Uploading the document…');
    try {
      const st = await storeOnce(file);
      x = { fileUrl: st.fileUrl, fileName: st.fileName, fileType: st.fileType };
    } catch (er) {
      toast((er && er.message) || 'Upload failed');
    }
  }
  rdDone();
  await put('docs', {
    ...(cur || { status: 'pending', uploaded: today }),
    ...o,
    ...x,
    workerId: o.workerId || cur?.workerId || S.id,
    id: cur ? cur.id : uid('d')
  });
}
const docFileOk = d => {
  const u = String(d.fileUrl || '');
  return u.startsWith('/_blob/') || u.startsWith('data:');
};
const billsOn = () => !!S && ['superadmin', 'admin', 'accountant'].includes(S.role) && perm('costs.manage');
async function aiLoad(force) {
  if (!aiSrv() || !billsOn()) return;
  if (!force && AIS && Date.now() - AIT < 60000) return;
  AIT = Date.now();
  try {
    AIS = await GTG_SERVER.api('/api/gtg/ai');
  } catch (er) {
    AIS = { err: (er && er.message) || 'error' };
  }
  if (document.querySelector('.bts')) render();
}
const billsOpen = () =>
  (D.bills || []).filter(b => b.status === 'new' || b.status === 'failed').sort((a, b) => ((a.at || '') < (b.at || '') ? 1 : -1));
const bKey = v =>
  String(v || '')
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase();
// What was chosen for this supplier last time (same company code, VAT code or name).
function supMem(x) {
  const c = bKey(x.supplierCode),
    v = bKey(x.supplierVat),
    n = nrm(x.supplier);
  const L = [...D.costs].sort((a, b) => ((a.date || '') < (b.date || '') ? 1 : -1));
  return (
    (c && L.find(k => bKey(k.supplierCode) === c)) ||
    (v && L.find(k => bKey(k.supplierVat) === v)) ||
    (n && L.find(k => nrm(k.supplier) === n)) ||
    null
  );
}
function billDup(x) {
  const r = bKey(x.ref);
  if (!r) return null;
  const c = bKey(x.supplierCode),
    n = nrm(x.supplier);
  return D.costs.find(k => bKey(k.ref) === r && ((c && bKey(k.supplierCode) === c) || (n && nrm(k.supplier) === n))) || null;
}
// The supplier bill this would become. Foreign VAT and totals without a VAT line go in as the full amount at 0%.
function billDraft(b) {
  const x = b.x || {},
    m = b.status === 'new' ? supMem(x) : null,
    sel = (F.bsel || {})[b.id] || {};
  const fx = !!x.currency && x.currency !== 'EUR',
    foreign = x.vatRate === 'other',
    gross = foreign || !!x.onlyTotal;
  const amt = fx ? '' : gross ? x.total : x.net,
    has = amt !== '' && amt != null;
  const vatRate = gross ? '0' : x.vatRate || (m && m.vatRate != null ? String(m.vatRate) : '21');
  const category =
    sel.category || (m && BCATS.includes(m.category) ? m.category : BCATS.includes(x.category) ? x.category : 'Other');
  const projectId =
    sel.projectId !== undefined ? sel.projectId : m && m.projectId && by('projects', m.projectId) ? m.projectId : '';
  return {
    category,
    projectId,
    supplier: x.supplier || '',
    supplierCode: x.supplierCode || '',
    supplierVat: x.supplierVat || '',
    ref: x.ref || x.desc || '',
    date: x.date || '',
    due: x.due || '',
    amount: has ? amt : '',
    vatRate,
    status: 'unpaid',
    mem: !!m && !sel.category && BCATS.includes(m.category),
    fx,
    foreign,
    ready: !!(x.supplier && has && x.date && !x.sumOff && x.isInvoice !== false)
  };
}
// A flight already on the Flights page with the same price: the invoice belongs to it, not to a second cost.
function billFl(b, dr) {
  if (dr.category !== 'Flights') return null;
  const x = b.x || {},
    t = +x.total || +x.net || 0;
  if (!t) return null;
  const who = nrm(x.person)
    .split(' ')
    .filter(w => w.length > 2);
  const L = D.flights.filter(f => +f.cost && !f.billUrl && Math.abs(+f.cost - t) < 0.015);
  if (!L.length) return null;
  const sc = f => {
    const n = nrm(wname(f.workerId)).split(' ');
    return (
      (who.filter(w => n.includes(w)).length ? 100 : 0) - Math.min(60, Math.abs(days(f.bookedOn || f.date, x.date || today)))
    );
  };
  return L.sort((a, c) => sc(c) - sc(a))[0];
}
function billNotes(b, dr) {
  const x = b.x || {},
    N = [],
    dup = billDup(x);
  if (x.isInvoice === false) N.push(['a', 'This does not look like an invoice']);
  if (dup) N.push(['r', `Already in bills: ${dup.ref || dup.supplier || ''} · ${fd(dup.date)}`]);
  else if (b.dupOf) N.push(['a', 'The same file was added before']);
  if (dr.fx) N.push(['a', `Amounts are not in euros: ${x.currency}. Enter the euro amount`]);
  if (x.sumOff) N.push(['a', 'The amounts do not add up. Check them']);
  if (dr.foreign && !dr.fx) N.push(['n', 'Foreign VAT is counted as part of the cost']);
  if (x.onlyTotal && !dr.foreign && !dr.fx) N.push(['n', 'Only the total is on the document. Check the VAT']);
  if (x.docType === 'credit_note') N.push(['n', 'Credit note']);
  if (x.note) N.push(['n', x.note]);
  if (dr.mem) N.push(['g', 'Category remembered from last time']);
  return N;
}
const billImg = b =>
  (/^image\//.test(b.fileType || '') || /\.(jpe?g|png|webp|gif)$/i.test(b.fileName || '')) &&
  /^(\/_blob\/[a-z0-9]{15}$|data:image\/)/.test(b.fileUrl || '');
function billPrev(b) {
  return `<div class="bprev">${billImg(b) ? `<img class="prev" src="${e(b.fileUrl)}" alt="The bill">` : `<span class="note">${ic('file')}${e(b.fileName || 'file')}</span>`}<button type="button" class="sm" data-a="fileDl" data-u="${e(b.fileUrl || '')}" data-n="${e(b.fileName || 'bill')}">${ic('down')}Download the file</button></div>`;
}
function billRow(b) {
  const x = b.x || {};
  const fbtn = `<button class="btf" data-a="billFile" data-id="${e(b.id)}" title="${e(b.fileName || '')}" aria-label="Open the file">${billImg(b) ? `<img src="${e(b.fileUrl)}" alt="" loading="lazy">` : ic('file')}</button>`;
  const rm = `<button class="sm btx" data-a="billSkip" data-id="${e(b.id)}" aria-label="Remove from the list" title="Remove from the list">${ic('x')}</button>`;
  if (b.status === 'failed') {
    const why =
      b.err === 'nokey'
        ? 'Not read: automatic reading is not switched on yet.'
        : b.err === 'noserver'
          ? 'Automatic reading works on the server version. Here you fill it in by hand.'
          : b.err || 'It could not be read.';
    return `<div class="bt bad">${fbtn}<div class="btm"><b>${e(b.fileName || 'File')}</b><small>${e(why)}</small></div><div class="btc">${aiSrv() && b.err !== 'noserver' && !(b.err === 'nokey' && !(AIS && AIS.configured)) ? `<button class="sm" data-a="billRetry" data-id="${e(b.id)}">Read again</button>` : ''}<button class="sm pri" data-a="billCheck" data-id="${e(b.id)}">Fill in by hand</button>${rm}</div></div>`;
  }
  const dr = billDraft(b),
    N = billNotes(b, dr),
    fl = billFl(b, dr),
    vat = dr.amount === '' ? 0 : cVat({ amount: dr.amount, vatRate: dr.vatRate }).vat;
  const meta = [x.ref ? e(x.ref) : '', x.date ? fd(x.date) : '', x.due ? 'due ' + fd(x.due) : '', x.desc ? e(x.desc) : '']
    .filter(Boolean)
    .join(' · ');
  return `<div class="bt">${fbtn}<div class="btm"><b>${e(x.supplier || b.fileName || 'Unknown supplier')}</b><small>${meta || e(b.fileName || '')}</small></div>
  <div class="bta">${dr.amount !== '' ? `<b>${eur(dr.amount)}</b><small>${dr.vatRate === 'rc' ? 'reverse charge' : 'VAT ' + eur(vat)}</small>` : `<b>${x.total !== '' && x.total != null ? e(x.currency || '') + ' ' + num(x.total) : '—'}</b><small>amount to check</small>`}</div>
  ${N.length ? `<div class="btw">${N.map(([c, t]) => `<span class="${c}">${e(t)}</span>`).join('')}</div>` : ''}
  ${fl ? `<div class="btw"><span class="b">Already on the Flights page: ${e(wname(fl.workerId))} · ${e(fl.from || '')} → ${e(fl.to || '')} · ${fd(fl.date)}</span></div>` : ''}
  <div class="btc"><select data-bs="category" data-id="${e(b.id)}" aria-label="Category">${opt(
    BCATS.map(c => [c, c]),
    dr.category
  )}</select><select data-bs="projectId" data-id="${e(b.id)}" aria-label="Charge to project">${opt(pOpts(), dr.projectId, 'Company overhead')}</select>
  ${fl ? `<button class="sm pri" data-a="billFlAttach" data-id="${e(b.id)}" data-f="${e(fl.id)}">${ic('plane')}Attach to that flight</button>` : ''}<button class="sm${fl ? '' : ' pri'}" data-a="billAdd" data-id="${e(b.id)}">${ic('check')}${dr.ready && !billDup(x) ? 'Add to bills' : 'Check and add'}</button><button class="sm" data-a="billCheck" data-id="${e(b.id)}">Check</button>${rm}</div></div>`;
}
function billsCard() {
  if (!billsOn()) return '';
  const srv = aiSrv(),
    own = S.role === 'superadmin';
  if (srv && !AIS) aiLoad();
  const L = billsOpen(),
    on = srv && AIS && AIS.configured,
    off = srv && AIS && !AIS.err && !AIS.configured;
  const pick = `<label class="btpick" tabindex="0" role="button">${ic('up')}Add invoices<input type="file" id="bt-file" multiple hidden accept=".pdf,.jpg,.jpeg,.png,.webp,.xlsx,.docx,.csv,.txt,.xml,image/*,application/pdf"></label>`;
  const st = !srv
    ? `<span class="pill n">Reading on the server version</span>`
    : on
      ? `<span class="pill g">Read automatically</span>`
      : off
        ? `<span class="pill a">Automatic reading is off</span>`
        : '';
  const setup = off
    ? `<div class="btset"><div><b>Let the platform read your invoices</b><p class="note">${own ? 'It uses Claude with your own key, kept on the server. Reading one invoice costs a few cents. Flight tickets and worker documents then fill in their forms too.' : 'The owner switches this on with a Claude API key. Until then every bill is filled in by hand.'}</p>${own ? `<ol class="obsteps"><li>Open <a href="https://platform.claude.com" target="_blank" rel="noopener">platform.claude.com</a> and sign up with the company email.</li><li>Add a little credit under Billing, then create a key under API keys.</li><li>Press Set up and paste the key.</li></ol>` : ''}</div>${own ? `<button class="pri" data-a="aiSetup">Set up</button>` : ''}</div>`
    : '';
  const q = BQ.map(
    x =>
      `<div class="bt ${x.st === 'err' ? 'bad' : 'wait'}"><span class="btf">${ic('file')}</span><div class="btm"><b>${e(x.name)}</b><small>${x.st === 'err' ? e(x.err || 'It could not be added.') : x.st === 'up' ? 'Uploading…' : x.st === 'read' ? (srv ? 'Reading…' : 'Saving…') : 'Waiting…'}</small></div>${x.st === 'err' ? `<div class="btc"><button class="sm btx" data-a="billQx" data-k="${e(x.k)}" aria-label="Remove from the list" title="Remove from the list">${ic('x')}</button></div>` : ''}</div>`
  ).join('');
  return `<div class="card bts${!L.length && !BQ.length ? ' none' : ''}"><div class="ch"><h2>${ic('receipt')}Bills to sort${L.length ? `<span class="cnt">${L.length}</span>` : ''}</h2><div class="acts">${st}${pick}</div></div>
 ${setup}<div class="btdrop">${ic('up')}<span><b>Drop invoices here</b> or press Add invoices.</span><small>${on ? 'PDF, photo, Excel or Word, many at once. Each one is read for you: supplier, number, dates and amounts. You check it and pick where it goes.' : 'PDF, photo, Excel or Word, many at once. They wait here until you sort them.'}</small></div>
 ${AIS && AIS.lastError && on ? `<p class="warn r" style="margin-top:10px">${e(AIS.lastError)}</p>` : ''}${q}${L.map(billRow).join('')}
 ${on && own ? `<p class="note btfoot">Key: ${e(AIS.hint || '')} · ${pl(+AIS.read || 0, 'file read', 'files read')} so far <button class="link" data-a="aiSetup">Change the key</button></p>` : ''}</div>`;
}
// Saves without losing track: false when the server refuses, and the local copy is put back as it was.
async function putOk(col, obj) {
  const i = D[col].findIndex(x => x.id === obj.id),
    old = i < 0 ? null : D[col][i];
  if (i < 0) D[col].push(obj);
  else D[col][i] = obj;
  schedule();
  if (mode === 'live' || mode === 'slow') {
    try {
      await db.collection(col).doc(obj.id).set(strip(obj));
    } catch (er) {
      const j = D[col].findIndex(x => x.id === obj.id);
      if (j >= 0) {
        if (old) D[col][j] = old;
        else D[col].splice(j, 1);
      }
      schedule();
      toast(er && er.code === '400' && er.message ? er.message : 'Could not save: ' + ((er && er.code) || 'error'));
      return false;
    }
  }
  return true;
}
async function billSave(b, o) {
  const c = {
    id: uid('c'),
    category: BCATS.includes(o.category) ? o.category : 'Other',
    supplier: o.supplier || '',
    supplierCode: o.supplierCode || '',
    supplierVat: o.supplierVat || '',
    ref: o.ref || '',
    date: o.date || today,
    due: o.due || '',
    amount: +o.amount || 0,
    vatRate: o.vatRate || '21',
    status: o.status || 'unpaid',
    projectId: o.projectId || '',
    sectionId: o.projectId ? o.sectionId || '' : '',
    receiptUrl: b.fileUrl || '',
    receiptName: b.fileName || '',
    receiptType: b.fileType || '',
    billId: b.id
  };
  if (!(await putOk('costs', c))) return false;
  await putOk('bills', { ...b, status: 'done', costId: c.id, doneBy: whoName(), doneAt: today });
  if (F.bsel) delete F.bsel[b.id];
  return true;
}
const billUp = b => {
  const i = D.bills.findIndex(x => x.id === b.id);
  if (i < 0) D.bills.push(b);
  else D.bills[i] = b;
};
async function billFiles(files) {
  const L = [...files].slice(0, 40);
  if (!L.length || !billsOn()) return;
  if (files.length > 40) toast('The first 40 files are taken. Add the rest after these.');
  L.forEach(f => BQ.push({ k: uid('q'), name: f.name, st: 'wait', f }));
  render();
  if (billFiles.busy) return;
  billFiles.busy = true;
  let n = 0,
    bad = 0;
  try {
    for (;;) {
      const q = BQ.find(x => x.st === 'wait');
      if (!q) break;
      q.st = 'up';
      schedule();
      try {
        if (!q.f.size) throw new Error('This file is empty.');
        if (q.f.size > 25 * 1048576) throw new Error('This file is bigger than 25 MB.');
        const st = await storeFile(q.f);
        q.st = 'read';
        schedule();
        if (aiSrv()) {
          const b = await GTG_SERVER.api('/api/gtg/bills/read', {
            method: 'POST',
            json: { fileUrl: st.fileUrl, fileName: q.f.name, fileType: st.fileType || q.f.type || '' }
          });
          billUp(b);
          if (b.status === 'failed') bad++;
          else n++;
        } else {
          await put('bills', {
            id: uid('b'),
            status: 'failed',
            err: 'noserver',
            src: 'upload',
            fileUrl: st.fileUrl,
            fileName: st.fileName,
            fileType: st.fileType || '',
            by: whoName(),
            at: new Date().toISOString(),
            x: {}
          });
          bad++;
        }
        BQ.splice(BQ.indexOf(q), 1);
      } catch (er) {
        q.st = 'err';
        q.err = (er && er.message) || 'It could not be added.';
        q.f = null;
      }
      schedule();
    }
  } finally {
    billFiles.busy = false;
    aiLoad(true);
  }
  if (n || bad)
    toast(
      n
        ? pl(n, 'invoice read', 'invoices read') + (bad ? ' · ' + bad + ' to fill in by hand' : '')
        : pl(bad, 'file added', 'files added') + ' to fill in by hand'
    );
}
function aiSetup() {
  if (!aiSrv() || S.role !== 'superadmin') return;
  form(
    'Automatic reading · set-up',
    [
      {
        k: 'key',
        t: 'password',
        l: 'Claude API key (it starts with sk-ant-)',
        req: 1,
        full: 1,
        hint: 'The key is saved on the server only. Nobody can read it back, not even on this page.'
      }
    ],
    {},
    async o => {
      try {
        AIS = await GTG_SERVER.api('/api/gtg/ai/config', { method: 'POST', json: { key: o.key } });
        AIT = Date.now();
        toast('Saved. Invoices are now read automatically.');
        RDON = true;
        render();
      } catch (er) {
        toast((er && er.message) || 'Could not save');
        return false;
      }
    },
    AIS && AIS.configured ? `<button type="button" class="no" data-a="aiOff" style="margin-right:auto">Switch off</button>` : '',
    0,
    'Save'
  );
}
Object.assign(A, {
  aiSetup: () => aiSetup(),
  aiOff: () => {
    close();
    confirmBox(
      'Switch off automatic reading? The key is deleted from the server.',
      async () => {
        try {
          AIS = await GTG_SERVER.api('/api/gtg/ai/config', { method: 'POST', json: { clear: true } });
          AIT = Date.now();
          toast('Automatic reading is off');
          RDON = false;
          render();
        } catch (er) {
          toast((er && er.message) || 'Could not save');
        }
      },
      'Switch off'
    );
  },
  billFile: d => {
    const b = by('bills', d.id);
    if (!b) return;
    modal(
      `<h2>${e(b.fileName || 'File')}</h2><p class="note" style="margin:4px 0 12px">${e(b.by || '')}${b.at ? ' · ' + fd(String(b.at).slice(0, 10)) : ''}</p>${billPrev(b)}<div class="foot"><button data-a="close">Close</button></div>`,
      1
    );
  },
  fileDl: async d => {
    const u = String(d.u || '');
    if (!/^(\/_blob\/[a-z0-9]{15}$|data:)/.test(u)) return;
    const x = await getDl();
    if (!x) {
      toast('Downloads are not available here');
      return;
    }
    try {
      const blob = await (await fetch(u)).blob();
      await x.save({ filename: d.n || 'file', data: blob });
      toast('Saved to your downloads');
    } catch (er) {
      toast('Could not download the file');
    }
  },
  billQx: d => {
    const i = BQ.findIndex(x => x.k === d.k);
    if (i >= 0) BQ.splice(i, 1);
    render();
  },
  billSkip: d => {
    const b = by('bills', d.id);
    if (!b) return;
    put('bills', { ...b, status: 'skipped', doneBy: whoName(), doneAt: today });
    toast('Removed from the list');
  },
  billRetry: async (d, btn) => {
    const b = by('bills', d.id);
    if (!b || !aiSrv()) return;
    if (btn) btn.disabled = true;
    toast('Reading…');
    try {
      const r = await GTG_SERVER.api('/api/gtg/bills/read', {
        method: 'POST',
        json: { id: b.id, fileUrl: b.fileUrl, fileName: b.fileName, fileType: b.fileType || '' }
      });
      if (r.id !== b.id) D.bills = D.bills.filter(x => x.id !== b.id);
      billUp(r);
      toast(
        r.status === 'failed'
          ? r.err === 'nokey'
            ? 'Automatic reading is not switched on yet'
            : r.err || 'It could not be read'
          : 'Read. Check it and add it.'
      );
    } catch (er) {
      toast((er && er.message) || 'It could not be read');
    }
    aiLoad(true);
    render();
  },
  billAdd: async (d, btn) => {
    const b = by('bills', d.id);
    if (!b || b.status !== 'new') return;
    const dr = billDraft(b);
    if (!dr.ready || billDup(b.x || {})) {
      A.billCheck(d);
      return;
    }
    if (btn) btn.disabled = true;
    if (await billSave(b, dr)) toast('Added to bills · ' + dr.category + (dr.projectId ? ' · ' + pname(dr.projectId) : ''));
  },
  billCheck: d => {
    const b = by('bills', d.id);
    if (!b) return;
    const dr = b.status === 'new' ? billDraft(b) : { category: 'Other', vatRate: '21', status: 'unpaid', projectId: '' };
    form(
      b.status === 'new' ? 'Check the bill' : 'Add the bill by hand',
      FORMS.cost().filter(f => f.k !== 'receipt'),
      { ...dr, date: dr.date || today },
      async o => {
        if (!(await billSave(b, o))) return false;
        toast('Bill added' + (o.projectId ? ' to ' + pname(o.projectId) : ''));
      },
      '',
      0,
      'Add to bills'
    );
    const f = $('#mf');
    if (f) f.insertAdjacentHTML('beforebegin', billPrev(b));
  },
  billFlAttach: async d => {
    const b = by('bills', d.id),
      f = by('flights', d.f);
    if (!b || !f) return;
    if (!(await putOk('flights', { ...f, billUrl: b.fileUrl, billName: b.fileName || '', billType: b.fileType || '' }))) return;
    await putOk('bills', { ...b, status: 'done', flightId: f.id, doneBy: whoName(), doneAt: today });
    toast('Attached to the flight of ' + wname(f.workerId));
  },
  flBill: d => {
    const f = by('flights', d.id);
    if (!f || !f.billUrl) return;
    modal(
      `<h2>Invoice · ${e(f.from || '')} → ${e(f.to || '')}</h2><p class="note" style="margin:4px 0 12px">${e(wname(f.workerId))} · ${fd(f.date)} · ${eur(f.cost)}</p>${billPrev({ fileUrl: f.billUrl, fileName: f.billName, fileType: f.billType })}<div class="foot"><button data-a="close">Close</button></div>`,
      1
    );
  }
});
document.addEventListener('change', ev => {
  const t = ev.target;
  if (!t) return;
  if (t.id === 'bt-file') {
    const f = [...t.files];
    t.value = '';
    billFiles(f);
  } else if (t.dataset && t.dataset.bs && t.dataset.id) {
    F.bsel = F.bsel || {};
    (F.bsel[t.dataset.id] = F.bsel[t.dataset.id] || {})[t.dataset.bs] = t.value;
    schedule();
  }
});
// Files can be dropped anywhere on the page while the card is showing, so a missed drop never opens the file instead.
const btZone = ev => {
  const z = document.querySelector('.bts');
  return z && !document.querySelector('.modal') && ev.dataTransfer && [...(ev.dataTransfer.types || [])].includes('Files')
    ? z
    : null;
};
document.addEventListener('dragover', ev => {
  const z = btZone(ev);
  if (!z) return;
  ev.preventDefault();
  ev.dataTransfer.dropEffect = 'copy';
  z.classList.add('over');
});
document.addEventListener('dragleave', ev => {
  const z = document.querySelector('.bts');
  if (z && (!ev.relatedTarget || ev.relatedTarget === document.documentElement)) z.classList.remove('over');
});
document.addEventListener('drop', ev => {
  const z = btZone(ev);
  if (!z) return;
  ev.preventDefault();
  z.classList.remove('over');
  billFiles([...ev.dataTransfer.files]);
});

document.addEventListener('input', ev => {
  const k = ev.target.dataset.f;
  if (k) {
    F[k] = ev.target.value;
    schedule();
  }
});
document.addEventListener('keydown', ev => {
  if (ev.key === 'Escape') close();
});
addEventListener('hashchange', () => {
  close();
  render();
});
