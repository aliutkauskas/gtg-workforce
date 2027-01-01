/*
 * money/invoices-page.js
 * The Client invoices page.
 */
P.invoices = () => {
  const r = S.role;
  let L = r === 'client' ? D.invoices.filter(i => i.clientId === S.id && i.status !== 'draft') : D.invoices;
  const fin = perm('invoices.manage');
  if (r !== 'client' && F.status) L = L.filter(i => invSt(i) === F.status);
  L = [...L].sort((a, b) =>
    (a.issued || '') < (b.issued || '') ? 1 : (a.issued || '') > (b.issued || '') ? -1 : a.number < b.number ? 1 : -1
  );
  const ktxt = i => {
    if (i.creditOf) return 'Credit note for ' + e((crOf(i) || {}).number);
    const k = invKind(i);
    return k === 'claim'
      ? `Progress claim ${e(i.claimNo || '')} · ${e(pname(i.projectId))}`
      : k === 'items'
        ? i.projectId
          ? e(pname(i.projectId))
          : 'Free lines'
        : 'Hours · ' + fm(i.period);
  };
  const rows = L.map(i => {
    // The office sees euros with the invoice amount under it; a client sees the invoice as it was sent.
    const cl = r === 'client',
      x = cl ? invCalcN(i) : invCalc(i),
      m = v => cMoney(v, cl ? i.cur : ''),
      own = !cl && invFx(i) ? `<small>${cMoney(invCalcN(i).total, i.cur)}</small>` : '',
      st = invSt(i);
    const ed = (i.history || []).filter(h => /^Changed/.test(h.what || '')).length;
    return `<tr><td><button class="link nw" data-a="viewInv" data-id="${e(i.id)}">${e(i.number)}</button>${coTag(coOf(i))}<small>${ktxt(i)}${ed && r !== 'client' ? ` · edited${ed > 1 ? ' ' + ed + '×' : ''}` : ''}</small>${fin && i.check ? `<button class="chkf" data-a="viewInv" data-id="${e(i.id)}">${ic('alert')}Check: lines ${cMoney(i.check.sum, i.cur)}, invoice ${cMoney(i.check.printed, i.cur)}</button>` : fin && invOldRead(i) ? `<button class="chkf" data-a="viewInv" data-id="${e(i.id)}">${ic('alert')}Check: only 1 line taken from the file</button>` : ''}</td>${r !== 'client' ? `<td>${e(cname(i.clientId))}</td>` : ''}<td class="num">${m(x.net)}</td><td class="num"><b>${m(x.total)}</b>${own}${i.rc ? '<small>reverse charge</small>' : ''}</td><td class="nw">${fd(i.issued)}<small>due ${fd(i.due)}</small></td><td>${pill(st)}${(i.reminders || []).length ? `<small>${i.reminders.length} reminder${i.reminders.length > 1 ? 's' : ''}, last ${fd(i.reminders[i.reminders.length - 1])}</small>` : ''}</td><td><div class="acts">${fin && i.status === 'draft' ? `<button class="sm no" data-a="invDrop" data-id="${e(i.id)}">Delete</button><button class="sm" data-a="invSet" data-id="${e(i.id)}" data-s="sent">Mark sent</button>` : ''}${fin && st === 'overdue' ? `<button class="sm${remDue(i) ? ' pri' : ''}" data-a="remind" data-id="${e(i.id)}">Remind</button>` : ''}${fin && ['sent'].includes(i.status) ? `<button class="sm ok" data-a="invSet" data-id="${e(i.id)}" data-s="paid">${i.creditOf ? 'Mark refunded' : 'Mark paid'}</button>` : ''}${fin ? `<button class="sm" data-a="invEdit" data-id="${e(i.id)}">Edit</button>` : ''}<button class="sm" data-a="viewInv" data-id="${e(i.id)}">View</button></div></td></tr>`;
  });
  const all = r === 'client' ? D.invoices.filter(i => i.clientId === S.id && i.status !== 'draft') : D.invoices;
  const open = all.filter(i => ['sent', 'overdue'].includes(invSt(i)));
  return (
    head(
      r === 'client' ? 'Invoices' : 'Client invoices',
      `${pl(all.length, 'invoice', 'invoices')} · ${eur(sum(open, i => invCalc(i).total))} outstanding incl. VAT`,
      fin
        ? `${S.cos ? '' : `<button data-a="chase">${ic('bell')}Payment reminders${CH && CH.on ? ' <span class="pill g">On</span>' : ''}</button>`}<button data-a="coEdit">${ic('building')}Company details</button>${certOn() ? `<button data-a="certNew">${ic('receipt')}Invoice from certificate</button>` : ''}<button class="pri" data-a="invNew">${ic('plus')}New invoice</button>`
        : ''
    ) +
    (r !== 'client'
      ? `<div class="tabs" role="tablist">${[
          ['', 'All'],
          ['draft', 'Drafts'],
          ['sent', 'Sent'],
          ['overdue', 'Overdue'],
          ['paid', 'Paid']
        ]
          .map(
            ([k, l]) =>
              `<button role="tab" aria-selected="${(F.status || '') === k}" class="${(F.status || '') === k ? 'on' : ''}" data-a="invTab" data-s="${k}">${l}${k ? ` <span class="cnt">${all.filter(i => invSt(i) === k).length || ''}</span>` : ''}</button>`
          )
          .join('')}</div>`
      : '') +
    tbl(
      ['Invoice', ...(r !== 'client' ? ['Client'] : []), '#Net', '#Total incl. VAT', 'Issued', 'Status', ''],
      rows,
      'stack',
      F.status ? 'No invoices with this status' : 'No invoices yet. Create one with New invoice.'
    )
  );
};

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  invTab: d => {
    F.status = d.s;
    render();
  },
  invNew: () => {
    const pr = D.projects.filter(p => p.status !== 'done');
    form(
      'New invoice',
      [
        {
          k: 'kind',
          t: 'seg',
          l: 'How do you charge?',
          o: ['items', 'hours', 'claim'].map(k => [k, ...INVK[k]]),
          req: 1,
          d: 'items'
        },
        {
          k: 'projectId',
          t: 'select',
          l: 'Project (optional)',
          o: pr.map(p => [p.id, p.name + ' · ' + cname(p.clientId)]),
          blank: 'None: I will pick or type the client and the lines myself',
          full: 1
        },
        { k: 'period', t: 'month', l: 'Month', d: thisMonth }
      ],
      {},
      o => {
        const p = by('projects', o.projectId);
        o.clientId = p ? p.clientId : D.clients.length ? '' : '__new';
        if (p && o.kind === 'hours' && !hoursLines(o.clientId, o.period, o.projectId).length) {
          toast('No approved hours on that project in ' + fm(o.period), 'bad');
          return false;
        }
        const dup =
          p &&
          o.kind === 'hours' &&
          D.invoices.find(
            i => coOf(i) === coOf(p) && i.clientId === o.clientId && i.period === o.period && invKind(i) === 'hours'
          );
        NC = {};
        IE = invNewDraft(o);
        ieRender();
        if (dup) toast('Note: ' + dup.number + ' already bills hours for this client and month');
      }
    );
  },
  viewInv: d => viewInvoice(by('invoices', d.id)),
  // Only a draft can be deleted. A sent invoice is corrected with a credit note.
  invDrop: d => {
    const i = by('invoices', d.id);
    if (!i || i.status !== 'draft' || !perm('invoices.manage')) return;
    const later =
      invKind(i) === 'claim' && claimsOf(i.projectId).find(x => x.id !== i.id && (+x.claimNo || 0) > (+i.claimNo || 0));
    confirmBox(
      `Delete draft ${i.number}?` +
        (later ? ` Then open ${later.number} and check its "Less previous claims" amount.` : ' This cannot be undone.'),
      async () => {
        await del('invoices', i.id);
        toast('Draft deleted');
      }
    );
  },
  invSet: d => {
    const i = by('invoices', d.id);
    put('invoices', {
      ...i,
      status: d.s,
      ...(d.s === 'paid' ? { paidOn: today } : {}),
      history: [
        ...(i.history || []),
        { at: new Date().toISOString(), by: whoName(), what: { sent: 'Marked as sent', paid: 'Marked as paid' }[d.s] || d.s }
      ]
    });
  },
  remind: d => remindBox(by('invoices', d.id)),
  coEdit: d => {
    const cur = (d && d.co) || coDef();
    if (cur !== MAIN_CO) {
      coForm(cur);
      return;
    }
    const c = COMP(MAIN_CO);
    form(
      'Company details on invoices',
      [
        { k: 'name', l: 'Company name', d: 'GTGlobal Engineering', req: 1 },
        { k: 'tagline', l: 'Line under the name', d: 'Electrical engineering and workforce' },
        { k: 'country', t: 'select', l: 'Country', o: actryOpts(), d: 'LT', req: 1 },
        { k: 'address', t: 'textarea', l: 'Address', full: 1, rows: 2 },
        { k: 'code', l: 'Company code' },
        { k: 'vat', l: 'VAT code' },
        { k: 'bank', l: 'Bank' },
        { k: 'iban', l: 'IBAN' },
        { k: 'bic', l: 'BIC / SWIFT' },
        { k: 'email', t: 'email', l: 'Email', d: 'info@gtglobaleng.com' },
        { k: 'phone', l: 'Phone' },
        { k: 'web', l: 'Website', d: 'gtglobaleng.com' },
        { k: 'retention', t: 'number', l: 'Default retention on progress claims, %', d: 5 },
        {
          k: 'invLook',
          t: 'select',
          l: 'How invoices look',
          o: [
            ['classic', 'Classic, like our Excel invoices'],
            ['modern', 'Modern, with the blue band']
          ],
          d: 'classic'
        },
        { k: 'invNext', l: 'Next invoice number (optional, e.g. 00280)' },
        { k: 'payDay', t: 'number', l: 'Payday: day of the month wages are paid', d: 10 },
        {
          k: 'a1Gross',
          t: 'number',
          l: 'A1 workers: base salary taxed in Lithuania, full month € (at least 1.65 × minimum wage)',
          d: 1930
        },
        { k: 'dnRate', t: 'number', l: 'A1 workers: secondment allowance €/day (Finland 69)', d: 69 },
        { k: 'sodraCode', l: 'Sodra employer (draudėjo) code' },
        { k: 'sodraEmp', t: 'number', l: 'Sodra employer rate %, open-ended contracts', d: 1.77 },
        { k: 'sodraEmpFixed', t: 'number', l: 'Sodra employer rate %, fixed-term contracts', d: 2.49 },
        { k: 'payNote', t: 'textarea', l: 'Extra payment note (optional)', full: 1, rows: 2 }
      ],
      c,
      async o => {
        await put('settings', { ...c, ...o, id: 'company' });
        toast('Company details saved');
      },
      '',
      1
    );
  }
});
