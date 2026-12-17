/*
 * money/pay-runs.js
 * Paying workers (Alan, 16 Dec): unpaid payslips and self-billing invoices of a month become a pay run. The owner or an admin
 * approves it, the app makes the bulk payment file for Wamo (Name, Recipient Type, IBAN, Currency, Amount, Reference), Alan
 * uploads it in Wamo and confirms with 2FA, and the payslips are marked paid from the statement or with one button.
 * The server keeps the rules (pb_hooks/gtg_lib.js payRunCheck): only the owner or an admin approves, and an approved run
 * can no longer be changed.
 */
const PR_LBL = {
  draft: 'Waiting for approval',
  approved: 'Approved',
  sent: 'File downloaded',
  paid: 'Paid',
  cancelled: 'Cancelled'
};
const PR_CLS = { draft: 'a', approved: 'b', sent: 'b', paid: 'g', cancelled: 'n' };
const prPill = s => `<span class="pill ${PR_CLS[s] || 'n'}">${e(PR_LBL[s] || s)}</span>`;
// Who may prepare (owner, admin, accountant) and who may approve (owner, admin). Our own manager (HR) sees no pay runs.
const prCan = () => perm('payslips.manage') && S.role !== 'manager';
const prApprover = () => S.role === 'superadmin' || S.role === 'admin';
const ibanN = v =>
  String(v || '')
    .replace(/\s/g, '')
    .toUpperCase();
function ibanValid(v) {
  const s = ibanN(v);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(s)) return false;
  const r = s.slice(4) + s.slice(0, 4);
  let m = 0;
  for (const ch of r) for (const d of ch >= 'A' ? String(ch.charCodeAt(0) - 55) : ch) m = (m * 10 + +d) % 97;
  return m === 1;
}
// Bank files take plain Latin letters: Žemaitis becomes Zemaitis, and nothing that a spreadsheet would read as a formula.
const latin = v =>
  String(v || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9 /\-?:().,'+&]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s=+\-@]+/, '')
    .trim();
// The reference the worker sees on their own bank statement.
const prRef = p => latin(isInvP(p) ? 'Invoice ' + docNoOf(p) : 'Salary ' + fm(p.period)).slice(0, 140);
const prType = w => (w.selfReg === 'co' ? 'COMPANY' : 'PERSON');
const prOpen = r => r.status === 'approved' || r.status === 'sent';
// Someone who can edit a worker could put their own bank account on the profile just before a pay run is made, and the
// approver would only see a name and an IBAN. So a bank account changed in the last 31 days is flagged on the run
// (the change log is visible to the owner and admins, who are the ones approving).
const prIbanNews = wid => {
  const since = new Date(Date.now() - 31 * 864e5).toISOString();
  const c = (D.audit || [])
    .filter(a => a.workerId === wid && a.act === 'change' && /\biban\b/.test(a.what || '') && String(a.at || '') >= since)
    .sort((a, b) => String(b.at).localeCompare(String(a.at)))[0];
  return c
    ? `Bank account changed ${fd(String(c.at).slice(0, 10))} by ${c.byName || 'someone'}. Check it with the worker before approving.`
    : '';
};
const prRuns = per =>
  (D.payruns || [])
    .filter(r => !per || r.period === per)
    .sort((a, b) => ((a.createdAt || a.id) < (b.createdAt || b.id) ? 1 : -1));
// Payslips that are already in a run that is waiting, approved or sent (a cancelled run frees them again).
const prBusy = skip => {
  const m = {};
  (D.payruns || []).forEach(r => {
    if (r.id !== skip && (r.status === 'draft' || prOpen(r))) (r.items || []).forEach(x => (m[x.pid] = r));
  });
  return m;
};
// Who can be paid this month, and why the others can't.
function prCandidates(per) {
  const busy = prBusy();
  return D.payslips
    .filter(p => p.period === per && p.status !== 'paid')
    .map(p => {
      const w = by('workers', p.workerId) || {};
      const amt = r2(pay(p).net);
      const why = busy[p.id]
        ? 'Already in a pay run'
        : !w.iban
          ? 'No bank account (IBAN) on the profile'
          : !ibanValid(w.iban)
            ? 'The IBAN on the profile is not valid'
            : !(amt > 0)
              ? 'Nothing to pay'
              : '';
      return { p, w, amt, why };
    })
    .sort((a, b) => wn(a.w).localeCompare(wn(b.w)));
}
// The list of pay runs under the payslips table.
function prSection() {
  if (!prCan()) return '';
  const L = prRuns(F.period);
  const busy = prBusy();
  const left = D.payslips.filter(p => p.period === F.period && p.status !== 'paid' && !busy[p.id]).length;
  const rows = L.map(r => {
    const paid = (r.items || []).filter(x => by('payslips', x.pid)?.status === 'paid').length;
    const st = r.status === 'sent' && paid === r.count ? 'paid' : r.status;
    return `<tr><td><b>${e(fm(r.period))}</b><small>Made by ${e(r.createdBy || '—')}${r.createdAt ? ' · ' + fd(r.createdAt.slice(0, 10)) : ''}${r.approvedBy ? ` · approved by ${e(r.approvedBy)}` : ''}</small></td><td class="num">${num(r.count)}</td><td class="num"><b>${eur(r.total)}</b></td><td>${prPill(st)}${prOpen(r) && paid ? `<small class="nw">${paid} of ${r.count} paid</small>` : ''}</td><td><div class="acts"><button class="sm" data-a="prView" data-id="${e(r.id)}">View</button>${r.status === 'draft' && prApprover() ? `<button class="sm ok" data-a="prApprove" data-id="${e(r.id)}">Approve</button>` : ''}${prOpen(r) ? `<button class="sm" data-a="prFile" data-id="${e(r.id)}">${ic('down')}Wamo file</button>` : ''}</div></td></tr>`;
  });
  return `<div class="card" style="margin-top:18px"><div class="ch"><h3>Pay workers</h3>${left ? `<button class="pri" data-a="prNew">${ic('plus')}New pay run</button>` : ''}</div><p class="note" style="margin:0 0 10px">Make a pay run from the unpaid payslips and invoices of ${e(fm(F.period))}. The owner or an admin approves it, then download the Wamo file, upload it in Wamo under Payments, Bulk, and confirm with 2FA. Import the Wamo statement on the Bank page, or press Mark paid, and the payslips are marked paid.</p>${tbl(['Pay run', '#Payments', '#Total', 'Status', ''], rows, 'stack', left ? 'No pay runs for this month yet.' : 'Nothing left to pay for this month.')}</div>`;
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  prNew: () => {
    if (!prCan()) return;
    const C = prCandidates(F.period);
    const ok = C.filter(c => !c.why),
      no = C.filter(c => c.why);
    if (!ok.length) {
      toast(
        no.length
          ? 'Nobody can be paid yet: ' + no[0].why.toLowerCase() + ' (' + wn(no[0].w) + ').'
          : 'Nothing left to pay for this month.',
        'bad'
      );
      return;
    }
    const row = c =>
      `<tr><td><label class="chk" style="margin:0"><input type="checkbox" name="pr" value="${e(c.p.id)}"${c.why ? ' disabled' : ' checked'}> <span><b>${e(wn(c.w))}</b><small>${e(payWord(c.p))}${isInvP(c.p) ? ' ' + e(docNoOf(c.p)) : ''}</small></span></label></td><td>${c.why ? `<span class="warn r">${e(c.why)}</span>` : `<span class="nw">${e(ibanN(c.w.iban))}</span>`}</td><td class="num"><b>${eur(c.amt)}</b></td></tr>`;
    modal(
      `<h2>New pay run · ${e(fm(F.period))}</h2><p class="note" style="margin:4px 0 12px">Untick anyone you don't want to pay in this run. Amounts are the "To pay" of each payslip or invoice.</p><div class="scroll" style="max-height:52vh;overflow:auto">${tbl(['Worker', 'Bank account', '#To pay'], [...ok, ...no].map(row), '')}</div><p class="note" id="pr-sum" style="margin-top:10px"></p><div class="foot" style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px"><button data-a="close">Cancel</button><button${prApprover() ? '' : ' class="pri"'} data-a="prMake">${prApprover() ? 'Save for later' : 'Send for approval'}</button>${prApprover() ? '<button class="pri" data-a="prMake" data-ok="1">Approve and continue</button>' : ''}</div>`,
      1
    );
    const upd = () => {
      const ids = [...layer.querySelectorAll('input[name=pr]:checked')].map(x => x.value);
      const t = sum(
        ok.filter(c => ids.includes(c.p.id)),
        c => c.amt
      );
      const el = $('#pr-sum');
      if (el) el.textContent = `${ids.length} payments · ${eur(t)}`;
    };
    layer.querySelector('.modal').addEventListener('change', upd);
    upd();
  },
  prMake: async d => {
    const ids = [...layer.querySelectorAll('input[name=pr]:checked')].map(x => x.value);
    const C = prCandidates(F.period).filter(c => !c.why && ids.includes(c.p.id));
    if (!C.length) {
      toast('Tick at least one person to pay', 'bad');
      return;
    }
    const items = C.map(c => ({
      pid: c.p.id,
      workerId: c.p.workerId,
      name: latin(wn(c.w)).slice(0, 70),
      type: prType(c.w),
      iban: ibanN(c.w.iban),
      amount: c.amt,
      ref: prRef(c.p)
    }));
    const r = {
      id: 'pr-' + F.period + '-' + Date.now().toString(36),
      period: F.period,
      status: d.ok && prApprover() ? 'approved' : 'draft',
      items,
      count: items.length,
      total: r2(sum(items, x => x.amount)),
      currency: 'EUR',
      createdBy: whoName(),
      createdAt: new Date().toISOString(),
      history: [{ at: new Date().toISOString(), by: whoName(), what: d.ok && prApprover() ? 'Made and approved' : 'Made' }]
    };
    if (r.status === 'approved') Object.assign(r, { approvedBy: whoName(), approvedAt: r.createdAt });
    try {
      await put('payruns', r);
    } catch (er) {
      toast(er.message || 'Could not save the pay run', 'bad');
      return;
    }
    close();
    toast(
      r.status === 'approved'
        ? `Pay run approved: ${r.count} payments, ${eur(r.total)}`
        : 'Pay run saved. The owner or an admin approves it.'
    );
    if (r.status === 'approved') A.prView({ id: r.id });
  },
  prView: d => {
    const r = by('payruns', d.id);
    if (!r) return;
    const rows = (r.items || []).map(x => {
      const p = by('payslips', x.pid);
      const now = p ? r2(pay(p).net) : null;
      const w = p ? by('workers', p.workerId) || {} : {};
      const warn = !p
        ? 'This payslip was deleted'
        : now !== null && Math.abs(now - x.amount) > 0.005
          ? `The payslip now says ${eur(now)}`
          : r.status === 'draft' && ibanN(w.iban) !== x.iban
            ? 'The IBAN on the profile changed'
            : r.status === 'draft'
              ? prIbanNews(x.workerId)
              : '';
      return `<tr><td><b>${e(x.name)}</b><small>${e(x.ref)}</small></td><td><span class="nw">${e(x.iban)}</span><small>${e(x.type === 'COMPANY' ? 'Company' : 'Person')}</small></td><td class="num"><b>${eur(x.amount)}</b>${warn ? `<small class="warn r">${e(warn)}</small>` : ''}</td><td>${p ? pill(p.status) : '—'}</td></tr>`;
    });
    const st = r.status;
    const can = prCan();
    const btn = [
      st === 'draft' && prApprover()
        ? `<button class="pri" data-a="prApprove" data-id="${e(r.id)}">Approve ${eur(r.total)}</button>`
        : '',
      prOpen(r) && can ? `<button class="pri" data-a="prFile" data-id="${e(r.id)}">${ic('down')}Download Wamo file</button>` : '',
      st === 'sent' && can ? `<button class="ok" data-a="prPaid" data-id="${e(r.id)}">Mark all paid</button>` : '',
      (st === 'draft' || prOpen(r)) && can ? `<button data-a="prCancel" data-id="${e(r.id)}">Cancel run</button>` : '',
      st === 'draft' && can
        ? `<button class="btx" data-a="prDel" data-id="${e(r.id)}" title="Delete" aria-label="Delete">${ic('trash')}</button>`
        : ''
    ].join('');
    modal(
      `<h2>Pay run · ${e(fm(r.period))}</h2><p class="note" style="margin:4px 0 12px">${prPill(st)} ${num(r.count)} payments · <b>${eur(r.total)}</b> · made by ${e(r.createdBy || '—')}${r.approvedBy ? ', approved by ' + e(r.approvedBy) + (r.approvedAt ? ' ' + fd(r.approvedAt.slice(0, 10)) : '') : st === 'draft' ? ', waiting for the owner or an admin to approve' : ''}</p>${prOpen(r) ? `<ol class="note" style="margin:0 0 12px 18px;padding:0"><li>Download the Wamo file.</li><li>In Wamo: Payments, Bulk payments, upload the file, check the list and confirm with 2FA.</li><li>Back here: import the Wamo statement on the Bank page, or press Mark all paid.</li></ol>` : ''}<div class="scroll" style="max-height:50vh;overflow:auto">${tbl(['Paid to', 'Bank account', '#Amount', 'Payslip'], rows, '')}</div>${histBox(r.history)}<div class="foot" style="display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;margin-top:14px"><button data-a="close">Close</button>${btn}</div>`,
      1
    );
  },
  prApprove: d => {
    const r = by('payruns', d.id);
    if (!r || r.status !== 'draft' || !prApprover()) return;
    confirmBox(
      `Approve paying ${r.count} ${r.count === 1 ? 'person' : 'people'} ${eur(r.total)} for ${fm(r.period)}? After this the list can't be changed.`,
      async () => {
        try {
          await put('payruns', {
            ...r,
            status: 'approved',
            approvedBy: whoName(),
            approvedAt: new Date().toISOString(),
            history: [...(r.history || []), { at: new Date().toISOString(), by: whoName(), what: 'Approved' }]
          });
        } catch (er) {
          toast(er.message || 'Could not approve', 'bad');
          return;
        }
        toast('Approved. Download the Wamo file next.');
        A.prView({ id: r.id });
      },
      'Approve'
    );
  },
  // Wamo's EUR bulk template, saved as CSV: Name, Recipient Type, IBAN, Currency, Amount, Reference.
  prFile: async d => {
    const r = by('payruns', d.id);
    if (!r || !prOpen(r) || !prCan()) return;
    const q = v => {
      const s = String(v ?? '');
      return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const text = [
      ['Name', 'Recipient Type', 'IBAN', 'Currency', 'Amount', 'Reference'],
      ...(r.items || []).map(x => [x.name, x.type, x.iban, 'EUR', (+x.amount).toFixed(2), x.ref])
    ]
      .map(row => row.map(q).join(','))
      .join('\r\n');
    await saveText(`wamo_pay_run_${r.period}.csv`, text + '\r\n');
    if (r.status === 'approved')
      await put('payruns', {
        ...r,
        status: 'sent',
        sentAt: new Date().toISOString(),
        history: [...(r.history || []), { at: new Date().toISOString(), by: whoName(), what: 'Wamo file downloaded' }]
      })
        .then(() => layer.querySelector('.modal') && A.prView({ id: r.id }))
        .catch(() => {});
  },
  prPaid: d => {
    const r = by('payruns', d.id);
    if (!r || r.status !== 'sent' || !prCan()) return;
    confirmBox(
      `Has Wamo sent all ${r.count} payments (${eur(r.total)})? Every payslip in this run is marked paid today.`,
      async () => {
        const at = new Date().toISOString();
        const ps = (r.items || [])
          .map(x => by('payslips', x.pid))
          .filter(p => p && p.status !== 'paid')
          .map(p => ({
            ...p,
            status: 'paid',
            paidOn: today,
            history: [...(p.history || []), { at, by: whoName(), what: 'Paid through Wamo (pay run of ' + fm(r.period) + ')' }]
          }));
        try {
          if (ps.length) await putMany('payslips', ps);
          await put('payruns', {
            ...r,
            status: 'paid',
            paidOn: today,
            history: [...(r.history || []), { at, by: whoName(), what: 'Marked all paid' }]
          });
        } catch (er) {
          toast(er.message || 'Could not mark them paid', 'bad');
          return;
        }
        toast(`${ps.length} marked paid`);
      },
      'Mark all paid'
    );
  },
  prCancel: d => {
    const r = by('payruns', d.id);
    if (!r || !prCan()) return;
    confirmBox(
      r.status === 'draft'
        ? 'Cancel this pay run? Its payslips can go into a new one.'
        : `Cancel this pay run? Only do this if Wamo did not send the payments. Its payslips can go into a new run.`,
      async () => {
        try {
          await put('payruns', {
            ...r,
            status: 'cancelled',
            history: [...(r.history || []), { at: new Date().toISOString(), by: whoName(), what: 'Cancelled' }]
          });
        } catch (er) {
          toast(er.message || 'Could not cancel', 'bad');
          return;
        }
        toast('Pay run cancelled');
      },
      'Cancel run'
    );
  },
  prDel: d => {
    const r = by('payruns', d.id);
    if (!r || r.status !== 'draft' || !prCan()) return;
    confirmBox('Delete this pay run? It was not approved yet.', async () => {
      await del('payruns', r.id);
      toast('Pay run deleted');
    });
  }
});
