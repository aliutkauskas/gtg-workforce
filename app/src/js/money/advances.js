/*
 * money/advances.js
 * Money advances: a worker asks, someone approves, the office pays it, the worker gets a message, and the amount comes
 * off the next payslip by itself. Worker: "My advances". Office: Money > Advances.
 * Collection: advances { workerId, amount, asked, reason, needBy, status, created, decidedBy, decidedOn, answer, no, how,
 * paidOn, paidBy, mailed }. Who may do what is checked again on the server (advRefusal in pb_hooks/gtg_lib.js), and the
 * messages are sent from there (pb_hooks/gtg_advance.js).
 * How much came back is never stored: it is the sum of the payslip deductions that carry the advance's id (advId).
 */
const ADV_ACC = '2435';
const ADVS = {
  requested: ['Waiting for approval', 'a'],
  approved: ['Approved, not paid yet', 'b'],
  paid: ['Paid', 'g'],
  declined: ['Declined', 'r'],
  cancelled: ['Cancelled', 'n']
};
const advBack = a =>
  r2(
    sum(D.payslips, p =>
      sum(
        (p.deds || []).filter(l => l.advId === a.id),
        l => +l.amount || 0
      )
    )
  );
const advLeft = a => (a.status === 'paid' ? Math.max(0, r2((+a.amount || 0) - advBack(a))) : 0);
const advPill = a =>
  a.status === 'paid' && !advLeft(a)
    ? '<span class="pill g">Paid back</span>'
    : `<span class="pill ${(ADVS[a.status] || ADVS.requested)[1]}">${(ADVS[a.status] || ADVS.requested)[0]}</span>`;
const advHow = a => (a.how === 'cash' ? 'in cash' : 'by bank transfer');
const advSort = L => [...L].sort((a, b) => ((a.paidOn || a.created || '') < (b.paidOn || b.created || '') ? 1 : -1));
// The part of a payslip's deductions that pays an advance back (the books need it apart from fines and the like).
const advInPay = p =>
  r2(
    sum(
      (p.deds || []).filter(l => l.advId),
      l => +l.amount || 0
    )
  );
const advLine = (a, amt) => ({ desc: 'Advance paid ' + fd(a.paidOn), amount: amt, advId: a.id });
// Puts the worker's open advances on a payslip. Never more than the pay itself: what is left waits for the next one.
// An advance belongs to the month it was paid in, or a later one.
function advOnPayslip(p) {
  const end = p.period + '-31';
  D.advances
    .filter(a => a.workerId === p.workerId && a.paidOn && a.paidOn <= end && advLeft(a) > 0)
    .sort((a, b) => (a.paidOn < b.paidOn ? -1 : 1))
    .forEach(a => {
      const has = sum(
        (p.deds || []).filter(l => l.advId === a.id),
        l => +l.amount || 0
      );
      const amt = r2(Math.min(has ? 0 : advLeft(a), Math.max(0, pay(p).net)));
      if (amt > 0) p.deds = [...(p.deds || []), advLine(a, amt)];
    });
  return p;
}
// A payslip that was made before the advance was paid and can still take it.
const advSlip = a =>
  D.payslips
    .filter(
      p =>
        p.workerId === a.workerId &&
        p.status !== 'paid' &&
        p.period >= String(a.paidOn || '').slice(0, 7) &&
        !(p.deds || []).some(l => l.advId === a.id) &&
        !closeDoc(p.period, coOf(p)).closedAt &&
        pay(p).net > 0
    )
    .sort((x, y) => (x.period < y.period ? -1 : 1))[0];
const advTodo = () =>
  S.role === 'worker' || S.role === 'client'
    ? []
    : D.advances.filter(
        a => (a.status === 'requested' && perm('advances.approve')) || (a.status === 'approved' && perm('advances.pay'))
      );
const advNo = date => {
  const p = 'AV-' + String(date || today).slice(0, 4) + '-';
  const n = Math.max(0, ...D.advances.filter(a => String(a.no || '').startsWith(p)).map(a => +String(a.no).slice(p.length) || 0));
  return p + String(n + 1).padStart(3, '0');
};
const advOk = v => {
  if (v > 0 && v <= 100000) return true;
  toast('Type an amount above zero');
  return false;
};

P.advances = () => (S.role === 'worker' ? advMine() : advOffice());

function advOffice() {
  const ap = perm('advances.approve'),
    pm = perm('advances.pay');
  const L = advSort(D.advances);
  const wait = L.filter(a => a.status === 'requested'),
    topay = L.filter(a => a.status === 'approved');
  const order = a => (a.status === 'requested' ? 0 : a.status === 'approved' ? 1 : 2);
  const rows = [...L]
    .sort((a, b) => order(a) - order(b))
    .map(a => {
      const left = advLeft(a),
        slip = a.status === 'paid' && left ? advSlip(a) : null;
      const info =
        a.status === 'paid'
          ? `${fd(a.paidOn)} ${advHow(a)}`
          : a.status === 'requested'
            ? ''
            : a.decidedBy
              ? `by ${e(a.decidedBy)} ${fd(a.decidedOn)}`
              : '';
      const acts =
        a.status === 'requested' && ap
          ? `<button class="sm pri" data-a="advYes" data-id="${e(a.id)}">Approve</button><button class="sm no" data-a="advNo" data-id="${e(a.id)}">Decline</button>`
          : a.status === 'approved'
            ? (pm ? `<button class="sm pri" data-a="advPay" data-id="${e(a.id)}">Mark paid</button>` : '') +
              (ap ? `<button class="sm" data-a="advNo" data-id="${e(a.id)}">Cancel</button>` : '')
            : a.status === 'paid'
              ? (slip && perm('payslips.manage')
                  ? `<button class="sm" data-a="advTake" data-id="${e(a.id)}" data-p="${e(slip.id)}" title="${fm(slip.period)}">Take off payslip</button>`
                  : '') +
                `<button class="sm" data-a="advView" data-id="${e(a.id)}">Receipt</button>` +
                (pm && !advBack(a) ? `<button class="sm" data-a="advUndo" data-id="${e(a.id)}">Undo</button>` : '')
              : '';
      return `<tr><td>${wlink(a.workerId)}<small>${fd(a.created)}${a.needBy ? ' · needed by ' + fd(a.needBy) : ''}</small></td><td>${e(a.reason || '—')}${a.answer ? `<small>${e(a.answer)}</small>` : ''}</td><td class="num"><b>${eur(a.amount)}</b>${a.asked && +a.asked !== +a.amount ? `<small>asked for ${eur(a.asked)}</small>` : ''}</td><td>${advPill(a)}${info ? `<small>${info}</small>` : ''}${left ? `<small>${eur(left)} still to come off pay</small>` : ''}${a.status === 'paid' && a.mailed ? '<small>Email sent to the worker</small>' : ''}</td><td><div class="acts">${acts}</div></td></tr>`;
    });
  return (
    head(
      'Advances',
      `${pl(wait.length, 'request', 'requests')} waiting · ${eur(sum(topay, a => +a.amount))} to pay · ${eur(sum(L, advLeft))} still to come off pay`,
      ap ? `<button class="pri" data-a="advNew">${ic('plus')}Add an advance</button>` : ''
    ) +
    tbl(['Worker', 'What for', '#Amount', 'Status', ''], rows, 'stack', 'No advances yet') +
    `<p class="note sec">The worker asks, you approve, and once it is marked paid the worker gets a message. The amount comes off the next payslip by itself and is booked in the accounts.</p>`
  );
}

function advMine() {
  const w = by('workers', S.id);
  if (!w) return head('My advances', '');
  const L = advSort(D.advances.filter(a => a.workerId === w.id));
  const left = sum(L, advLeft);
  return (
    head(
      'My advances',
      left ? `${eur(left)} will come off your next pay` : 'Ask for part of your pay early',
      `<button class="pri" data-a="advAsk">${ic('plus')}Ask for an advance</button>`
    ) +
    tbl(
      ['Asked on', '#Amount', 'Status', '#Still to come off pay', ''],
      L.map(
        a =>
          `<tr><td>${fd(a.created)}${a.reason ? `<small>${e(a.reason)}</small>` : ''}</td><td class="num"><b>${eur(a.amount)}</b>${a.asked && +a.asked !== +a.amount ? `<small>asked for ${eur(a.asked)}</small>` : ''}</td><td>${advPill(a)}${a.status === 'paid' ? `<small>${fd(a.paidOn)} ${advHow(a)}</small>` : ''}${a.answer ? `<small>${e(a.answer)}</small>` : ''}</td><td class="num">${a.status === 'paid' ? eur(advLeft(a)) : '—'}</td><td><div class="acts">${a.status === 'requested' ? `<button class="sm" data-a="advCancel" data-id="${e(a.id)}">Cancel</button>` : a.status === 'paid' ? `<button class="sm" data-a="advView" data-id="${e(a.id)}">Receipt</button>` : ''}</div></td></tr>`
      ),
      'stack',
      'No advances yet'
    )
  );
}

function advDoc(a) {
  const w = by('workers', a.workerId) || {},
    co = COMP(coOf(w));
  const row = (l, v, cl = '') => `<tr class="${cl}"><td>${l}</td><td class="am">${v}</td></tr>`;
  return `<article class="ivd"><header class="ih"><div class="ifrom"><img class="ilogo" src="${logoSrc()}" alt=""><div><b>${e(co.name || 'GTGlobal Engineering')}</b><span>Advance receipt</span>${co.code || co.address ? `<small class="ico">${[co.code && 'Company code ' + e(co.code), co.address && e(co.address)].filter(Boolean).join(' · ')}</small>` : ''}</div></div><div class="it"><h1>Advance</h1><div class="no">${e(a.no || '')}</div><div class="sub">${fd(a.paidOn)}</div></div></header><div class="rule"></div>
 <section class="parties"><div><h4>Paid to</h4><b>${e(wn(w))}</b><p>${e(w.position || '')}</p></div><div><dl class="meta"><dt>Paid</dt><dd>${fd(a.paidOn)} ${advHow(a)}</dd>${a.how !== 'cash' && w.iban ? `<dt>To account</dt><dd>${e(w.iban)}</dd>` : ''}${a.decidedBy ? `<dt>Approved by</dt><dd>${e(a.decidedBy)}</dd>` : ''}</dl></div></section>
 <div class="tot"><table><tbody>${row('Advance paid', eur(a.amount))}${row('Already taken off pay', '− ' + eur(advBack(a)))}${row('Still to come off pay', eur(advLeft(a)), 'due')}</tbody></table></div>
 <p class="nt">This is part of your pay, paid early. It comes off your next payslip.</p></article>`;
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  advAsk: () => {
    if (D.advances.some(a => a.workerId === S.id && a.status === 'requested')) {
      toast('Your last request is still waiting for an answer');
      return;
    }
    form(
      'Ask for an advance',
      [
        { k: 'amount', t: 'number', l: 'How much €', req: 1, hint: 'It comes off your next pay' },
        { k: 'needBy', t: 'date', l: 'When do you need it (optional)' },
        { k: 'reason', t: 'textarea', l: 'What for (optional)', full: 1 }
      ],
      {},
      async o => {
        const amount = r2(+o.amount || 0);
        if (!advOk(amount)) return false;
        if (
          await put('advances', {
            id: uid('av'),
            workerId: S.id,
            amount,
            asked: amount,
            needBy: o.needBy || '',
            reason: o.reason || '',
            status: 'requested',
            created: today
          })
        )
          toast('Sent to the office');
      },
      '',
      false,
      'Send'
    );
  },
  advCancel: d => {
    const a = by('advances', d.id);
    if (a && a.status === 'requested') put('advances', { ...a, status: 'cancelled' });
  },
  // The office adds one for a worker who asked by phone. Whoever may add it may also approve it.
  advNew: () =>
    form(
      'Add an advance',
      [
        { k: 'workerId', t: 'select', l: 'Worker', o: wOpts(), req: 1 },
        { k: 'amount', t: 'number', l: 'Amount €', req: 1 },
        { k: 'reason', l: 'What for (optional)', full: 1 }
      ],
      {},
      async o => {
        const amount = r2(+o.amount || 0);
        if (!advOk(amount)) return false;
        if (
          await put('advances', {
            id: uid('av'),
            workerId: o.workerId,
            amount,
            asked: amount,
            reason: o.reason || '',
            status: 'approved',
            created: today,
            decidedBy: whoName(),
            decidedOn: today
          })
        )
          toast('Approved. Now it can be paid.');
      },
      '',
      false,
      'Approve'
    ),
  advYes: d => {
    const a = by('advances', d.id);
    if (!a) return;
    const last = D.payslips.filter(p => p.workerId === a.workerId).sort((x, y) => (x.period < y.period ? 1 : -1))[0];
    const open = sum(
      D.advances.filter(x => x.workerId === a.workerId),
      advLeft
    );
    form(
      `Approve the advance · ${wname(a.workerId)}`,
      [
        {
          k: 'amount',
          t: 'number',
          l: 'Amount €',
          req: 1,
          hint: [last ? `Last pay ${eur(pay(last).net)}` : '', open ? `Still owes ${eur(open)} from before` : '']
            .filter(Boolean)
            .join(' · ')
        },
        { k: 'answer', l: 'Message to the worker (optional)', full: 1 }
      ],
      { amount: a.amount },
      async o => {
        const amount = r2(+o.amount || 0);
        if (!advOk(amount)) return false;
        if (
          await put('advances', {
            ...a,
            amount,
            answer: o.answer || '',
            status: 'approved',
            decidedBy: whoName(),
            decidedOn: today
          })
        )
          toast('Approved. Now it can be paid.');
      },
      '',
      false,
      'Approve'
    );
  },
  advNo: d => {
    const a = by('advances', d.id);
    if (!a) return;
    form(
      `Decline the advance · ${wname(a.workerId)}`,
      [{ k: 'answer', l: 'Reason, the worker sees it (optional)', full: 1 }],
      {},
      async o => {
        if (await put('advances', { ...a, answer: o.answer || '', status: 'declined', decidedBy: whoName(), decidedOn: today }))
          toast('Declined. The worker can see it now.');
      },
      '',
      false,
      'Decline'
    );
  },
  advPay: d => {
    const a = by('advances', d.id);
    if (!a) return;
    const w = by('workers', a.workerId) || {};
    const cash = S.role !== 'manager'; // HR has no cash book
    form(
      `Mark paid · ${wname(a.workerId)} · ${eur(a.amount)}`,
      [
        {
          k: 'how',
          t: 'seg',
          l: 'How was it paid?',
          o: [
            ['bank', 'Bank transfer', w.iban || 'No account number on the worker yet'],
            ...(cash ? [['cash', 'Cash', 'Adds a cash out slip to the cash book']] : [])
          ],
          req: 1,
          d: 'bank'
        },
        { k: 'paidOn', t: 'date', l: 'Paid on', d: today, req: 1 }
      ],
      {},
      async o => {
        if (o.paidOn > today) {
          toast('The date can’t be in the future');
          return false;
        }
        if (closeDoc(o.paidOn.slice(0, 7), coOfW(a.workerId)).closedAt) {
          toast(fm(o.paidOn.slice(0, 7)) + ' is closed');
          return false;
        }
        const no = a.no || advNo(o.paidOn);
        if (o.how === 'cash') {
          if (+a.amount > cashBal(o.paidOn) + 0.004) {
            toast(`Only ${eur(cashBal(o.paidOn))} in the cash box on ${fd(o.paidOn)}. Add the cash in first.`);
            return false;
          }
        }
        if (!(await put('advances', { ...a, no, how: o.how, paidOn: o.paidOn, status: 'paid', paidBy: whoName() }))) return;
        if (o.how === 'cash') {
          const kio = cashNo('out', o.paidOn);
          await put('journal', {
            id: 'je-' + a.id,
            kind: 'cash',
            dir: 'out',
            no: kio,
            date: o.paidOn,
            amount: +a.amount,
            acc: ADV_ACC,
            who: wname(a.workerId),
            what: 'Advance ' + no,
            memo: `${kio} · ${wname(a.workerId)} · Advance ${no}`,
            lines: cashLines('out', ADV_ACC, +a.amount),
            advId: a.id,
            by: whoName(),
            at: new Date().toISOString()
          });
        }
        toast('Marked paid. The worker can see it now.');
      },
      '',
      false,
      'Mark paid'
    );
  },
  advUndo: d => {
    const a = by('advances', d.id);
    if (!a) return;
    const bk = D.bank.find(x => x.mt === 'advances' && x.mid === a.id);
    if (bk) {
      toast(`This one is matched to the bank payment of ${fd(bk.date)}. Undo that on the Bank page first.`);
      return;
    }
    if (closeDoc(String(a.paidOn || '').slice(0, 7), coOfW(a.workerId)).closedAt) {
      toast(fm(a.paidOn.slice(0, 7)) + ' is closed');
      return;
    }
    confirmBox(
      'Undo the payment? The advance goes back to approved, not paid.',
      async () => {
        const slip = D.journal.find(j => j.advId === a.id);
        if ((await put('advances', { ...a, status: 'approved', how: '', paidOn: '', paidBy: '' })) && slip)
          await del('journal', slip.id);
      },
      'Undo'
    );
  },
  // The payslip of the month was made before the advance was paid: take it off now.
  advTake: async d => {
    const a = by('advances', d.id),
      p = by('payslips', d.p);
    if (!a || !p) return;
    const n = advOnPayslip({ ...p, deds: [...(p.deds || [])] });
    if (advInPay(n) === advInPay(p)) return;
    n.history = [
      ...(p.history || []),
      { at: new Date().toISOString(), by: whoName(), what: `Changed deductions (net ${eur(pay(p).net)} → ${eur(pay(n).net)})` }
    ];
    if (await put('payslips', n)) toast(`Taken off the ${fm(p.period)} payslip`);
  },
  advView: d => {
    const a = by('advances', d.id);
    if (a)
      modal(
        `<div class="ivwrap">${advDoc(a)}</div><div class="ivbar noprint">${advPill(a)}<span class="sp"></span><button data-a="invPrint">${ic('print')}Print or PDF</button><button class="pri" data-a="close">Close</button></div>`,
        'inv'
      );
  }
});
