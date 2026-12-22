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
function invMailForm(i) {
  const c = by('clients', i.clientId) || {};
  const co = COMP();
  const t = invCalcN(i);
  const to = c.billingEmail || c.email || '';
  const txt = `Hello${c.contact ? ' ' + c.contact.split(' ')[0] : ''},\n\nPlease find attached invoice ${i.number} for ${cMoney(t.total, i.cur)}, due on ${fd(i.due)}.${co.iban ? `\n\nPayment to ${co.name || 'GTGlobal Engineering'}, IBAN ${co.iban}${co.bic ? ', BIC ' + co.bic : ''}, reference ${i.number}.` : ''}\n\nKind regards,\n${whoName()}\n${co.name || 'GTGlobal Engineering'}`;
  form(
    'Email invoice ' + i.number,
    [
      { k: 'to', t: 'email', l: 'To', req: 1, full: 1 },
      { k: 'cc', l: 'Copy to (optional, separate with commas)', full: 1 },
      { k: 'subject', l: 'Subject', req: 1, full: 1 },
      { k: 'text', t: 'textarea', rows: 9, l: 'Message', full: 1 }
    ],
    { to, subject: `Invoice ${i.number} from ${co.name || 'GTGlobal Engineering'}`, text: txt },
    async o => {
      try {
        const r = await mailDoc({
          to: o.to,
          cc: o.cc,
          subject: o.subject,
          title: 'Invoice ' + i.number,
          text: o.text,
          fileName: 'Invoice_' + i.number + '.html',
          fileHtml: invFile(i)
        });
        const h = [
          ...(i.history || []),
          {
            at: new Date().toISOString(),
            by: whoName(),
            what: `Emailed to ${o.to}${o.cc ? ', copy ' + o.cc : ''}${r.beta ? ' (beta, not really sent)' : ''}`
          }
        ];
        await put('invoices', { ...i, history: h, status: i.status === 'draft' ? 'sent' : i.status, emailedAt: today });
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
  const co = COMP();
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
      const co = COMP();
      for (const p of ok) {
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
  invMail: d => invMailForm(by('invoices', d.id))
});
