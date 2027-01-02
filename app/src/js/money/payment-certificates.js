/*
 * money/payment-certificates.js
 * A client's payment certificate becomes our invoice: upload the file, it is read, and a draft invoice for the certified
 * amount opens. When something has to be decided first, it waits under Bills to sort with the reason.
 */
const certOn = () => billsOn() && perm('invoices.manage');
const certName = x => 'payment certificate' + (x.ref ? ' no. ' + x.ref : '') + (x.date ? ' of ' + fd(x.date) : '');
function certDraft(b) {
  const x = bx(b),
    dr = invDraft(b),
    c = by('clients', dr.clientId) || { vat: x.clientVat };
  const co = dr.projectId ? coOfP(dr.projectId) : billCo(b);
  const vatRate = vatList(co, '', '').some(v => v[0] === x.vatRate && v[0] !== '0')
    ? x.vatRate
    : rcDef(c, co)
      ? 'rc'
      : String(vatStd(co));
  return { ...dr, net: x.net, vatRate, ready: !!(dr.clientId && +x.net > 0) };
}
// The invoice already made from this certificate, or the claim on this project that already asks for the same money.
function certDup(b, dr) {
  const x = bx(b),
    same = new Set(D.bills.filter(k => k.id === b.id || (b.hash && k.hash === b.hash)).map(k => k.id));
  const made = D.invoices.find(
    i =>
      i.certNo !== undefined &&
      (same.has(i.billId) ||
        (x.ref && bKey(i.certNo) === bKey(x.ref) && i.clientId === dr.clientId && (i.projectId || '') === (dr.projectId || '')))
  );
  if (made) return { i: made, t: `Invoice ${made.number} was already made from this certificate` };
  const cl = claimsOf(dr.projectId).find(
    i => i.status !== 'draft' && i.certNo === undefined && Math.abs(invCalcN(i).net - +dr.net) < 1
  );
  return cl ? { i: cl, t: `Invoice ${cl.number} already asks for this amount on this project` } : null;
}
function certNotes(b, dr) {
  const x = bx(b),
    N = [],
    dup = certDup(b, dr);
  if (dup) N.push(['r', dup.t]);
  if (dr.clientId === 'new') N.push(['n', `New client: ${x.client}. It is added with the details on the certificate`]);
  if (!dr.clientId) N.push(['a', 'Pick the client']);
  if (!(+x.net > 0)) N.push(['a', 'No certified amount was found. Type it on the invoice']);
  if (x.sumOff) N.push(['a', 'The amounts do not add up. Check them']);
  if (x.note) N.push(['n', x.note]);
  return N;
}
function certRow(b, fbtn, rm) {
  const x = bx(b),
    dr = certDraft(b),
    N = certNotes(b, dr);
  const meta = [x.ref ? 'No. ' + e(x.ref) : '', x.date ? fd(x.date) : '', x.desc ? e(x.desc) : ''].filter(Boolean).join(' · ');
  return `<div class="bt sale">${fbtn}<div class="btm"><span class="pill b">Payment certificate</span><b>${e(x.client || b.fileName || 'Unknown client')}</b><small>${meta || e(b.fileName || '')}</small></div>
  <div class="bta"><b>${+x.net ? cMoney(x.net, x.currency) : '—'}</b><small>${+x.net ? 'certified, without VAT' : 'amount to check'}</small></div>
  ${N.length ? `<div class="btw">${N.map(([c, t]) => `<span class="${c}">${e(t)}</span>`).join('')}</div>` : ''}
  <div class="btc"><select data-bs="clientId" data-id="${e(b.id)}" aria-label="Client">${opt(invCOpts(b), dr.clientId, 'Pick the client')}</select><select data-bs="projectId" data-id="${e(b.id)}" aria-label="Project">${opt(invPOpts(dr.clientId), dr.projectId, 'No project')}</select>
  <button class="sm pri" data-a="certMake" data-id="${e(b.id)}">${ic('check')}Make the invoice</button>${rm}</div></div>`;
}
// The certificate's own lines when they come to exactly the certified amount, otherwise one line with that amount.
function certBody(x, net) {
  const one = {
    kind: 'items',
    lines: [{ desc: `Works completed as per ${certName(x)}`, qty: 1, unit: '', price: +net || '' }]
  };
  if (!(x.lines || []).length) return one;
  const { diff, sum: _, vatRate: _v, rc: _r, ...o } = invBody(x, '0', net);
  return diff ? one : o;
}
// The draft invoice, not saved yet. A new client is added first.
async function certInvoice(b) {
  const x = bx(b),
    dr = certDraft(b);
  let clientId = dr.clientId === 'new' ? '' : dr.clientId;
  if (dr.clientId === 'new') {
    const c = {
      id: uid('c'),
      name: x.client || 'New client',
      code: x.clientCode || '',
      vat: x.clientVat || '',
      address: x.clientAddress || ''
    };
    if (!(await putOk('clients', c))) return null;
    clientId = c.id;
  }
  const c = by('clients', clientId) || {},
    rc = dr.vatRate === 'rc',
    co = dr.projectId ? coOfP(dr.projectId) : billCo(b);
  const i = {
    id: uid('inv'),
    co,
    ...certBody(x, dr.net),
    number: nextInvNo(co),
    clientId,
    projectId: dr.projectId || '',
    period: (x.periodStart || x.date || today).slice(0, 7),
    periodTxt: x.periodTxt || '',
    issued: today,
    due: addDays(today, +c.terms || 30),
    status: 'draft',
    vatRate: rc ? 0 : +dr.vatRate,
    rc,
    ref: ['Payment certificate' + (x.ref ? ' ' + x.ref : ''), x.custRef].filter(Boolean).join(' · '),
    attn: x.attn || c.contact || '',
    certNo: x.ref || '',
    billId: b.id,
    fileUrl: b.fileUrl || '',
    fileName: b.fileName || '',
    fileType: b.fileType || ''
  };
  if (isFx(x.currency) && CURN[x.currency]) {
    const r = await fxGet(x.currency, today);
    Object.assign(i, { cur: x.currency, rate: r ? r.rate : 0, rateOn: r ? r.date : '', rateBy: r ? 'ecb' : 'hand' });
  }
  if (i.kind === 'claim') {
    if (/^\d{1,4}$/.test(x.ref || '')) i.claimNo = +x.ref;
    if (!isFx(i.cur) || invFx(i)) Object.assign(i, { certified: invCalc(i).sub, certOn: x.date || '' });
  }
  return i;
}
// Saves the draft and shows it. Opens the editor instead when something is still missing.
async function certMake(b) {
  const dr = certDraft(b),
    i = await certInvoice(b);
  if (!i) return;
  if (!dr.ready || (isFx(i.cur) && !invFx(i))) {
    IE = i;
    ieRender();
    return;
  }
  i.history = [{ at: new Date().toISOString(), by: whoName(), what: 'Made from ' + certName(bx(b)) }];
  Object.assign(i, invFxTags(i));
  if (!(await putOk('invoices', i))) return;
  await putOk('bills', { ...b, status: 'done', invoiceId: i.id, doneBy: whoName(), doneAt: today });
  if (F.bsel) delete F.bsel[b.id];
  close();
  render();
  viewInvoice(by('invoices', i.id));
  toast(`Draft invoice ${i.number} is ready. Check it, then send it.`);
}
async function certUpload(file) {
  if (!file) return;
  if (file.size > 25 * 1048576) {
    toast('This file is bigger than 25 MB.');
    return;
  }
  modal(
    `<h2>Reading the payment certificate</h2><p class="rdst busy" style="margin-top:14px"><i class="rdsp"></i><span>${e(file.name)}: this can take up to a minute.</span></p>`
  );
  let b;
  try {
    const st = await storeFile(file);
    const rec = { fileUrl: st.fileUrl, fileName: file.name, fileType: st.fileType || file.type || '', as: 'cert', co: coDef() };
    if (aiSrv()) b = await GTG_SERVER.api('/api/gtg/bills/read', { method: 'POST', json: rec });
    else {
      b = {
        id: uid('b'),
        status: 'failed',
        err: 'noserver',
        src: 'upload',
        by: whoName(),
        at: new Date().toISOString(),
        x: {},
        ...rec
      };
      await put('bills', b);
    }
    billUp(b);
  } catch (er) {
    close();
    toast((er && er.message) || 'It could not be added.');
    return;
  }
  close();
  aiLoad(true);
  if (b.status === 'new') {
    const dr = certDraft(b);
    if (dr.ready && !certDup(b, dr) && !bx(b).sumOff) return certMake(b);
  }
  location.hash = 'costs';
  toast(
    b.status === 'new'
      ? 'The certificate was read. Check it here and make the invoice.'
      : 'It was not read. Make the invoice by hand here.'
  );
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  certNew: () => {
    const i = document.createElement('input');
    i.type = 'file';
    i.id = 'cert-file';
    i.hidden = true;
    i.accept = '.pdf,.jpg,.jpeg,.png,.webp,.xlsx,.docx,image/*,application/pdf';
    document.body.append(i); // Safari only answers when the field is on the page
    i.addEventListener('change', () => {
      certUpload(i.files[0]);
      i.remove();
    });
    i.addEventListener('cancel', () => i.remove());
    i.click();
  },
  certMake: async (d, btn) => {
    const b = by('bills', d.id);
    if (!b || b.status !== 'new') return;
    const dup = certDup(b, certDraft(b));
    if (dup) {
      confirmBox(`${dup.t}. Make another one?`, () => certMake(b), 'Make another');
      return;
    }
    if (btn) btn.disabled = true;
    await certMake(b);
    if (btn) btn.disabled = false;
  },
  // Not read: an empty invoice with the certificate attached.
  certHand: async d => {
    const b = by('bills', d.id);
    if (!b) return;
    const i = await certInvoice({ ...b, x: b.x || {} });
    if (!i) return;
    i.clientId = i.clientId || (D.clients.length ? '' : '__new');
    i.ref = '';
    IE = i;
    NC = {};
    ieRender();
  }
});
