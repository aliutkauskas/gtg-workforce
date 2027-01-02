/*
 * money/invoices-email.js
 * Emailing an invoice or a payslip.
 */
// ---------- email an invoice or a payslip ----------
const mailNote = () =>
  window.GTG_SERVER
    ? ''
    : '<p class="warn a full">This is the beta, so nothing is really sent. On your server the email goes out from your company mailbox with the document attached.</p>';
async function mailDoc(o) {
  if (!window.GTG_SERVER) return { beta: 1 };
  return GTG_SERVER.api('/api/gtg/mail/doc', { method: 'POST', json: o });
}
// ---------- the files that go with an invoice email ----------
// The invoice itself always goes. Next to it: the payment certificate it was made from, files sent with it before, and
// whatever is added here. The server takes PDFs, photos, Word and Excel files (gtg_mail.js, extraFiles).
const MAILF_MAX = 8;
let MF = null; // { inv, files: [{ fileUrl, fileName, fileType }], busy }
const mailFOf = i =>
  (
    i.mailFiles ||
    (i.certNo !== undefined && i.fileUrl
      ? [{ fileUrl: i.fileUrl, fileName: i.fileName || 'Payment certificate', fileType: i.fileType || '' }]
      : [])
  ).filter(f => fileUrlOk(f.fileUrl));
// Certificates already in the app for this client that are not on the email yet: one tap adds them.
const mailFMore = () =>
  D.bills
    .filter(
      b =>
        b.as === 'cert' &&
        fileUrlOk(b.fileUrl) &&
        !MF.files.some(f => f.fileUrl === b.fileUrl) &&
        invDraft(b).clientId === MF.inv.clientId
    )
    .slice(-3);
function mailFRows() {
  const row = (n, sub, acts) =>
    `<li>${ic('file')}<span><b>${e(n)}</b>${sub ? `<small>${e(sub)}</small>` : ''}</span><span class="mfa">${acts}</span></li>`;
  const i = MF.inv;
  return `<ul>${row('Invoice_' + i.number + (window.GTG_SERVER ? '.pdf' : '.html'), 'The invoice, always attached', `<button type="button" class="sm" data-a="invDl" data-id="${e(i.id)}">${ic('down')}Download</button>`)}${MF.files
    .map((f, n) =>
      row(
        f.fileName,
        '',
        `${fileTab(f.fileUrl) ? fileBtn(f.fileUrl, f.fileName, f.fileType) : `<button type="button" class="sm" data-a="fileDl" data-u="${e(f.fileUrl)}" data-n="${e(f.fileName)}">${ic('down')}Download</button>`}<button type="button" class="sm" data-a="mailFDrop" data-n="${n}">Remove</button>`
      )
    )
    .join('')}</ul>${MF.busy ? '<p class="note" role="status">Uploading…</p>' : ''}<div class="mfadd">${
    MF.files.length < MAILF_MAX
      ? `<label class="btn sm" for="mailf-add">${ic('plus')}<span>Add files</span><input id="mailf-add" type="file" multiple accept="image/*,.pdf,.docx,.xlsx"></label>`
      : ''
  }${mailFMore()
    .map(
      b =>
        `<button type="button" class="sm" data-a="mailFCert" data-id="${e(b.id)}">${ic('plus')}<span>Add ${e(certName(bx(b)))}</span></button>`
    )
    .join('')}</div>`;
}
const mailFBox = () =>
  `<fieldset class="full mailf"><legend>Attached files</legend><div id="mailf">${mailFRows()}</div></fieldset>`;
function mailFDraw() {
  const b = $('#mailf');
  if (!b) return;
  b.innerHTML = mailFRows();
  const s = $('#mf button.pri[type=submit]');
  if (s) s.disabled = !!MF.busy;
}
document.addEventListener('change', async ev => {
  if (ev.target.id !== 'mailf-add') return;
  const st = MF,
    L = [...ev.target.files];
  st.busy = 1;
  mailFDraw();
  for (const f of L) {
    if (st.files.length >= MAILF_MAX) {
      toast(`At most ${MAILF_MAX} extra files on one email`, 'bad');
      break;
    }
    try {
      if (!/\.(pdf|docx|xlsx|jpe?g|png|webp|gif|heic|heif)$/i.test(f.name))
        throw new Error('Add a PDF, a photo, or a Word or Excel file (.docx, .xlsx).');
      const r = await storeFile(f);
      st.files.push({ fileUrl: r.fileUrl, fileName: r.fileName, fileType: r.fileType || '' });
    } catch (x) {
      toast(f.name + ': ' + x.message, 'bad');
    }
  }
  st.busy = 0;
  if (MF === st) mailFDraw();
});

function invMailForm(i) {
  MF = { inv: i, files: mailFOf(i), busy: 0 };
  const c = by('clients', i.clientId) || {};
  const co = COMP(coOf(i));
  const t = invCalcN(i);
  const to = c.billingEmail || c.email || '';
  const txt = `Hello${c.contact ? ' ' + c.contact.split(' ')[0] : ''},\n\nPlease find attached invoice ${i.number} for ${cMoney(t.total, i.cur)}, due on ${fd(i.due)}.${co.iban ? `\n\nPayment to ${co.name || 'GTGlobal Engineering'}, IBAN ${co.iban}${co.bic ? ', BIC ' + co.bic : ''}, reference ${i.number}.` : ''}\n\nKind regards,\n${whoName()}\n${co.name || 'GTGlobal Engineering'}`;
  form(
    'Email invoice ' + i.number,
    [
      { k: 'to', t: 'email', l: 'To', req: 1, full: 1 },
      { k: 'cc', l: 'Copy to (optional, several with a space or a comma)', full: 1 },
      { k: 'subject', l: 'Subject', req: 1, full: 1 },
      { t: 'box', html: mailFBox },
      { k: 'text', t: 'textarea', rows: 9, l: 'Message', full: 1 }
    ],
    { to, subject: `Invoice ${i.number} from ${co.name || 'GTGlobal Engineering'}`, text: txt },
    async o => {
      const files = MF.files.slice();
      try {
        const r = await mailDoc({
          to: o.to,
          cc: o.cc,
          subject: o.subject,
          title: 'Invoice ' + i.number,
          text: o.text,
          fileName: 'Invoice_' + i.number + '.html',
          fileHtml: invFile(i),
          files: files.map(f => ({ url: f.fileUrl, name: f.fileName }))
        });
        const h = [
          ...(i.history || []),
          {
            at: new Date().toISOString(),
            by: whoName(),
            what: `Emailed to ${o.to}${o.cc ? ', copy ' + o.cc : ''}${files.length ? ', with ' + files.map(f => f.fileName).join(', ') : ''}${r.beta ? ' (beta, not really sent)' : ''}`
          }
        ];
        await put('invoices', {
          ...i,
          history: h,
          mailFiles: files,
          status: i.status === 'draft' ? 'sent' : i.status,
          emailedAt: today
        });
        toast(r.beta ? 'Beta: recorded, not really sent' : 'Invoice emailed to ' + o.to);
      } catch (x) {
        toast(x.message, 'bad');
        return false;
      }
    },
    '',
    1,
    'Send email'
  );
  const m = $('#mf');
  if (m)
    m.insertAdjacentHTML(
      'afterbegin',
      mailNote() + (i.status === 'draft' ? '<p class="note full">Sending marks this draft invoice as sent.</p>' : '')
    );
}
function payMailForm(p) {
  const w = by('workers', p.workerId) || {};
  const co = COMP(coOf(p));
  const pw = payWord(p),
    pl = pw.toLowerCase();
  form(
    'Email ' + pl + ' · ' + wn(w),
    [
      { k: 'to', t: 'email', l: 'To', req: 1, full: 1 },
      { k: 'subject', l: 'Subject', req: 1, full: 1 },
      { k: 'text', t: 'textarea', rows: 6, l: 'Message', full: 1 }
    ],
    { to: w.email || '', ...payMailTxt(p, w, co) },
    async o => {
      try {
        const r = await mailDoc({
          to: o.to,
          subject: o.subject,
          title: pw + ' ' + (isInvP(p) ? docNoOf(p) : fm(p.period)),
          text: o.text,
          fileName: payFName(p, w),
          fileHtml: payFile(p)
        });
        await put('payslips', {
          ...p,
          history: [
            ...(p.history || []),
            { at: new Date().toISOString(), by: whoName(), what: `Emailed to ${o.to}${r.beta ? ' (beta, not really sent)' : ''}` }
          ],
          emailedAt: today
        });
        toast(r.beta ? 'Beta: recorded, not really sent' : pw + ' emailed to ' + o.to);
      } catch (x) {
        toast(x.message, 'bad');
        return false;
      }
    },
    '',
    0,
    'Send email'
  );
  const m = $('#mf');
  if (m) m.insertAdjacentHTML('afterbegin', mailNote());
}
const payFName = (p, w) =>
  isInvP(p)
    ? 'Invoice_' + docNoOf(p) + '_' + wn(w).replace(/\s+/g, '_') + '.html'
    : 'Payslip_' + wn(w).replace(/\s+/g, '_') + '_' + p.period + '.html';
const payMailTxt = (p, w, co) =>
  isInvP(p)
    ? {
        subject: `Invoice ${docNoOf(p)} for your work in ${fm(p.period)}`,
        text: `Hello ${w.first || ''},\n\nWe have prepared your invoice ${docNoOf(p)} for your work in ${fm(p.period)} (self-billing). It is attached. Please check it and tell us if anything is wrong.\n\nTotal: ${eur(pay(p).net)}\n\n${co.name || 'GTGlobal Engineering'}`
      }
    : {
        subject: `Your payslip for ${fm(p.period)}`,
        text: `Hello ${w.first || ''},\n\nYour payslip for ${fm(p.period)} is attached.\n\n${co.name || 'GTGlobal Engineering'}`
      };
async function payMailAll() {
  const L = D.payslips.filter(p => p.period === F.period);
  const ok = L.filter(p => by('workers', p.workerId)?.email && !p.emailedAt),
    no = L.filter(p => !by('workers', p.workerId)?.email);
  if (!ok.length) {
    toast(
      no.length
        ? `No email address for ${no.length} worker${no.length > 1 ? 's' : ''}`
        : 'All payslips for this month were emailed already'
    );
    return;
  }
  confirmBox(
    `Email ${ok.length} payslip${ok.length > 1 ? 's and invoices' : ''} for ${fm(F.period)} to each worker?${no.length ? ` ${no.length} worker${no.length > 1 ? 's have' : ' has'} no email address and will be skipped.` : ''}${window.GTG_SERVER ? '' : ' This is the beta, so nothing is really sent.'}`,
    async () => {
      let n = 0,
        bad = [];
      for (const p of ok) {
        const co = COMP(coOf(p));
        const w = by('workers', p.workerId);
        try {
          const r = await mailDoc({
            to: w.email,
            ...payMailTxt(p, w, co),
            title: payWord(p) + ' ' + (isInvP(p) ? docNoOf(p) : fm(p.period)),
            fileName: payFName(p, w),
            fileHtml: payFile(p)
          });
          await put('payslips', {
            ...p,
            history: [
              ...(p.history || []),
              {
                at: new Date().toISOString(),
                by: whoName(),
                what: `Emailed to ${w.email}${r.beta ? ' (beta, not really sent)' : ''}`
              }
            ],
            emailedAt: today
          });
          n++;
        } catch (x) {
          bad.push(wn(w));
        }
      }
      toast(`${n} document${n === 1 ? '' : 's'} emailed${bad.length ? `, ${bad.length} failed: ${bad.join(', ')}` : ''}`);
    },
    'Email payslips'
  );
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  invMail: d => invMailForm(by('invoices', d.id)),
  mailFDrop: d => {
    MF.files.splice(+d.n, 1);
    mailFDraw();
  },
  mailFCert: d => {
    const b = by('bills', d.id);
    if (!b || MF.files.length >= MAILF_MAX) return;
    MF.files.push({ fileUrl: b.fileUrl, fileName: b.fileName || 'Payment certificate', fileType: b.fileType || '' });
    mailFDraw();
  }
});
