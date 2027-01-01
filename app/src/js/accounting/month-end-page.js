/*
 * accounting/month-end-page.js
 * The Month-end page, payment reminders, and saving a supplier bill.
 */
const REM = [3, 10, 20]; // days after the due date; the automatic reminders use the same (pb_hooks/gtg_chase.js)
const remDue = i => {
  if (invSt(i) !== 'overdue') return false;
  const od = days(i.due, today);
  const sent = (i.reminders || []).length;
  return REM.filter(x => od >= x).length > sent;
};
P.close = () => {
  const m = F.cm || prevMonth;
  const d = closeDoc(m);
  const dn = d.done || {};
  const pm = perm('payslips.manage'),
    im = perm('invoices.manage');
  const hrs = D.hours.filter(h => h.date.startsWith(m));
  const pend = hrs.filter(h => h.status !== 'approved');
  const empW = [...new Set(hrs.filter(h => h.status === 'approved').map(h => h.workerId))];
  const ps = D.payslips.filter(p => p.period === m);
  const noPs = empW.filter(w => !ps.some(p => p.workerId === w));
  const cl = [...new Set(hrs.filter(h => h.status === 'approved').map(h => cOfP(h.projectId)))];
  const inv = D.invoices.filter(i => i.period === m);
  const noInv = cl.filter(c => !inv.some(i => i.clientId === c));
  const drafts = inv.filter(i => i.status === 'draft');
  const co = D.costs.filter(c => (c.date || '').startsWith(m));
  const noBill = co.filter(c => !c.receiptUrl);
  const rem = D.invoices.filter(remDue);
  const lt = coIsLT(); // GPM and Sodra only in Lithuania
  const items = [
    [
      'hours',
      'All timesheets approved',
      pend.length
        ? `${pl(pend.length, 'day', 'days')} still waiting or rejected`
        : hrs.length
          ? `${mixT(hrs)} approved`
          : 'No timesheets in the platform for this month',
      !pend.length,
      'hours'
    ],
    [
      'payslips',
      'Payslips generated',
      noPs.length
        ? `Missing for ${noPs.map(wname).slice(0, 4).join(', ')}${noPs.length > 4 ? '…' : ''}`
        : `${pl(ps.length, 'payslip', 'payslips')}`,
      !noPs.length && ps.length > 0,
      'payslips'
    ],
    ...(pm
      ? [
          (() => {
            const T = payTests().filter(x => !x.ok),
              A = payAudit(m).filter(x => x.lvl === 'r');
            return [
              'checks',
              'Payroll checks pass',
              T.length
                ? `${T.length} reference cases fail`
                : A.length
                  ? `${pl(A.length, 'payslip needs', 'payslips need')} fixing`
                  : 'No problems found',
              !T.length && !A.length && ps.length > 0,
              ''
            ];
          })()
        ]
      : []),
    [
      'paid',
      'Payslips paid',
      `${ps.filter(p => p.status !== 'paid').length} unpaid`,
      ps.length > 0 && ps.every(p => p.status === 'paid'),
      'payslips'
    ],
    [
      'invoices',
      'Client invoices created',
      noInv.length ? `Missing for ${noInv.map(cname).join(', ')}` : `${pl(inv.length, 'invoice', 'invoices')}`,
      !noInv.length && inv.length > 0,
      'invoices'
    ],
    [
      'sent',
      'Invoices sent to clients',
      drafts.length ? `${drafts.length} still draft` : 'none left in draft',
      inv.length > 0 && !drafts.length,
      'invoices'
    ],
    [
      'bills',
      'Supplier bills entered with a photo',
      noBill.length ? `${noBill.length} of ${co.length} without the bill attached` : `${pl(co.length, 'bill', 'bills')}`,
      co.length > 0 && !noBill.length,
      'costs'
    ],
    [
      'reminders',
      'Overdue reminders sent',
      rem.length ? `${pl(rem.length, 'reminder', 'reminders')} due now` : 'nothing due',
      !rem.length,
      'invoices'
    ],
    lt && [
      'taxes',
      'GPM and Sodra filed and paid',
      (() => {
        const k = TAXK.filter(([x]) => !dn[x]);
        return k.length ? `${k.length} of 4 still to do, due by ${fd(taxPack(m).samDue)}` : 'All four done';
      })(),
      TAXK.every(([x]) => dn[x]) || !taxPack(m).L.length,
      ''
    ],
    [
      'export',
      'Exported to the accountant',
      dn.export ? `Done ${fd(dn.export)}` : 'Download the three files below',
      !!dn.export,
      ''
    ]
  ].filter(Boolean);
  const ok = items.filter(x => x[3]).length;
  const v = vatOf(m);
  const ms = [];
  let x = thisMonth;
  for (let i = 0; i < 12; i++) {
    ms.push(x);
    const [y, mo] = x.split('-').map(Number);
    x = mo === 1 ? y - 1 + '-12' : y + '-' + String(mo - 1).padStart(2, '0');
  }
  return (
    head(
      'Month-end',
      `Close ${fm(m)} step by step, then send the files to the accountant`,
      `<select data-f="cm" id="f-cm">${opt(
        ms.map(z => [z, fm(z)]),
        m
      )}</select>`
    ) +
    `<div class="grid c2"><div class="card"><div class="ch"><h2>Checklist</h2><span class="pill ${ok === items.length ? 'g' : 'a'}">${ok} of ${items.length} done</span></div><div class="track" style="margin:12px 0 4px"><i style="width:${(ok / items.length) * 100}%"></i></div><div class="list checklist">${items.map(([k, l, s, done, go]) => `<div><div class="li"><span class="ib ${done ? 'g' : 'a'}">${ic(done ? 'check' : 'clock')}</span><div><div class="t">${l}</div><small>${e(s)}</small></div></div>${!done && go ? `<button class="sm" data-a="go" data-p="${go}">Open</button>` : ''}</div>`).join('')}</div>
 ${d.closedAt ? `<p class="note" style="margin-top:12px">${'Closed ' + fd(d.closedAt) + ' by ' + e(d.closedBy || '')}. Its payslips stay as they are.</p>${S.role !== 'manager' ? `<button data-a="reopenMonth" data-m="${m}">Reopen ${fm(m)}</button>` : ''}` : ok === items.length ? `<p class="note" style="margin-top:12px"></p><button class="pri" data-a="closeMonth" data-m="${m}">Close ${fm(m)}</button>` : ''}</div>
 ${lt ? taxCard(m) : ''}${pm ? payCheckCard(m) : ''}<div class="card"><h2>VAT summary · ${fm(m)}</h2><p class="note" style="margin:4px 0 12px">By invoice date. Reverse charge is added to both sides, so it nets to zero.</p>
 <table class="vt"><tbody><tr><td>Sales, ${v.n} invoices (net)</td><td class="num">${eur(v.sNet)}</td></tr><tr><td>Output VAT</td><td class="num">${eur(v.sVat)}</td></tr><tr><td>Purchases with VAT (net)</td><td class="num">${eur(v.pNet)}</td></tr><tr><td>Input VAT</td><td class="num">− ${eur(v.pVat)}</td></tr><tr><td>Reverse charge purchases (subcontractors)</td><td class="num">${eur(v.rcNet)}</td></tr><tr><td>Reverse charge VAT ${vatStd(coDef())}%: output and input</td><td class="num">+ ${eur(v.rcVat)} / − ${eur(v.rcVat)}</td></tr><tr class="tot"><td><b>VAT to pay</b></td><td class="num"><b>${eur(v.pay)}</b></td></tr></tbody></table>
 <p class="note" style="margin-top:10px">Estimate for the accountant to check before filing.</p></div></div>
 <div class="card sec"><h2>Export for the accountant</h2><p class="note" style="margin:4px 0 14px">CSV files with semicolons, which open straight in Excel and import into Rivilė and most accounting programs.</p><div class="acts">
 <button data-a="exp" data-k="payroll" data-m="${m}">${ic('wallet')}Payroll ${fm(m)}</button><button data-a="exp" data-k="sales" data-m="${m}">${ic('receipt')}Sales invoices</button><button data-a="exp" data-k="purch" data-m="${m}">${ic('coins')}Supplier bills</button></div></div>`
  );
};
function remindBox(i) {
  const c = by('clients', i.clientId) || {};
  const to = c.billingEmail || c.email || '';
  const n = invCalcN(i).total;
  const od = days(i.due, today);
  const subj = `Payment reminder: invoice ${i.number}`;
  const body = `Hello,\n\nThis is a friendly reminder that invoice ${i.number} for ${cMoney(n, i.cur)} was due on ${fd(i.due)} (${od} days ago).\n\nIf you have already paid, thank you, and please ignore this message. Otherwise, could you let us know when we can expect payment?\n\nKind regards,\nGTGlobal Engineering`;
  modal(
    `<h2>Reminder · ${e(i.number)}</h2><p class="note" style="margin:4px 0 12px">${e(cname(i.clientId))} · ${od} days overdue · ${pl((i.reminders || []).length, 'reminder', 'reminders')} sent so far</p><label>To<input id="rm-to" value="${e(to)}"></label><label>Subject<input id="rm-s" value="${e(subj)}"></label><label>Message<textarea id="rm-b" rows="9">${e(body)}</textarea></label>
 <div class="foot"><button data-a="close">Cancel</button><button data-a="copyTxt" data-t="rm-b">Copy text</button><a class="btn" id="rm-mail" target="_blank" rel="noopener" href="mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(body)}">Open in email</a><button class="pri" data-a="remSent" data-id="${e(i.id)}">Mark as sent</button></div>`,
    1
  );
}
function billView(c) {
  const u = String(c.receiptUrl || '');
  if (!/^(\/_blob\/|data:)/.test(u)) return;
  modal(
    `<h2>${e(c.supplier)} · ${e(c.ref || '')}</h2><p class="note" style="margin:4px 0 12px">${fd(c.date)} · ${eur(c.amount)}${c.projectId ? ' · ' + e(pname(c.projectId)) : ''}</p>${filePrev(u, c.receiptName || 'bill', c.receiptType, 'Bill')}<div class="foot"><button data-a="close">Close</button></div>`,
    1
  );
}
async function saveCost(cur, o) {
  const f = o.receipt;
  delete o.receipt;
  let x = {};
  if (f) {
    toast('Uploading the bill…');
    try {
      const st = await storeOnce(f);
      rdDone();
      x = { receiptUrl: st.fileUrl, receiptName: st.fileName, receiptType: st.fileType };
    } catch (er) {
      toast((er && er.message) || 'Upload failed');
    }
  }
  await put('costs', { ...(cur || {}), ...o, ...fxCost(o), ...x, id: cur ? cur.id : uid('c') });
  toast(cur ? 'Saved' : 'Bill added' + (o.projectId ? ' to ' + pname(o.projectId) : ''));
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  exp: d => {
    const m = d.m;
    saveText(
      { payroll: 'payroll_', sales: 'sales_invoices_', purch: 'supplier_bills_' }[d.k] + m + '.csv',
      { payroll: expPayroll, sales: expSales, purch: expPurch }[d.k](m)
    );
  },
  closeMonth: d => {
    const c = closeDoc(d.m);
    put('settings', { ...c, id: setKey('close-' + d.m), closedAt: today, closedBy: whoName() });
    toast(fm(d.m) + ' closed');
  },
  // A closed month keeps its payslips as they are. Reopening lets them be corrected; the month is then closed again.
  reopenMonth: d => {
    const c = closeDoc(d.m);
    if (!c.closedAt || S.role === 'manager') return;
    confirmBox(
      `Reopen ${fm(d.m)}? Its payslips can be changed again until you close the month again.`,
      async () => {
        await put('settings', {
          ...c,
          id: setKey('close-' + d.m),
          closedAt: '',
          closedBy: '',
          reopenedAt: today,
          reopenedBy: whoName()
        });
        if (!window.GTG_SERVER) audit('change', '', 'Reopened ' + d.m);
        toast(fm(d.m) + ' reopened');
      },
      'Reopen'
    );
  },
  remSent: d => {
    const i = by('invoices', d.id);
    close();
    put('invoices', { ...i, reminders: [...(i.reminders || []), today] });
    toast('Reminder logged for ' + i.number);
  }
});
