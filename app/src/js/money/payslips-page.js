/*
 * money/payslips-page.js
 * The Payslips page.
 */
// A payslip that is marked paid may be deleted by the owner, an admin or the accountant, not by our own manager (Alan, 15 Dec).
// The server has the same rule (DELETE /api/gtg/doc/payslips/...).
function payDelOk(p) {
  return perm('payslips.manage') && !(p.status === 'paid' && S.role === 'manager');
}
P.payslips = () => {
  const r = S.role;
  let L = r === 'worker' ? D.payslips.filter(p => p.workerId === S.id) : D.payslips.filter(p => p.period === F.period);
  L = [...L].sort((a, b) =>
    a.period < b.period ? 1 : a.period > b.period ? -1 : wname(a.workerId).localeCompare(wname(b.workerId))
  );
  const fin = r !== 'worker',
    pm = perm('payslips.manage');
  const rows = L.map(p => {
    const c = pay(p),
      iv = c.prof === 'sub';
    return `<tr>${fin ? `<td>${wlink(p.workerId)}${coTag(coOf(p))}${iv ? `<small>Invoice ${e(docNoOf(p))}</small>` : ''}</td>` : `<td>${fm(p.period)}${iv ? `<small>Invoice ${e(docNoOf(p))}</small>` : ''}</td>`}<td class="num">${c.lt ? `${num(c.lt.days)} days` : iv ? `${num(pHrs(p))} h` : `${num(Math.round(((+p.hours || 0) / DAYH) * 100) / 100)} days`}</td><td class="num">${eur(c.gross)}</td><td class="num">${iv ? (c.gpm ? eur(c.gpm) + `<small>Income tax withheld ${Math.round(c.wh * 100)}%</small>` : c.vat ? eur(c.vat) + '<small>VAT</small>' : '—<small>Self-employed invoice</small>') : eur(c.tax) + `<small>${e(profName(c.prof, c.ctry))}</small>`}</td><td class="num">${c.ded ? eur(c.ded) : '—'}<small>${c.ded ? ((p.deds || []).length ? 'housing and other' : 'housing') : ''}</small></td><td class="num"><b>${eur(c.net)}</b></td><td>${pill(p.status)}${p.paidOn ? `<small class="nw">${fd(p.paidOn)}</small>` : ''}</td><td><div class="acts">${pm && p.status !== 'paid' ? `<button class="sm ok" data-a="payPaid" data-id="${e(p.id)}">Mark paid</button>` : ''}${pm ? `<button class="sm" data-a="payEdit" data-id="${e(p.id)}">Edit</button>` : ''}<button class="sm" data-a="viewPay" data-id="${e(p.id)}">View</button>${payDelOk(p) ? `<button class="sm btx" data-a="payDel" data-id="${e(p.id)}" title="Delete" aria-label="Delete">${ic('trash')}</button>` : ''}</div></td></tr>`;
  });
  const per = [...new Set([thisMonth, prevMonth, ...D.payslips.map(p => p.period)])].sort().reverse();
  const meSub = r === 'worker' && isSub(by('workers', S.id));
  return (
    head(
      r === 'worker' ? (meSub ? 'My invoices' : 'My payslips') : 'Payslips and invoices',
      fin
        ? `${fm(F.period)} · gross ${eur(sum(L, p => pay(p).gross))} · net ${eur(sum(L, p => pay(p).net))} · ${L.filter(p => p.status !== 'paid').length} unpaid`
        : meSub
          ? 'The invoices we make for your work each month'
          : 'Your monthly pay statements',
      fin
        ? `<select data-f="period" id="f-per">${opt(
            per.map(p => [p, fm(p)]),
            F.period
          )}</select>${pm && L.length ? `<button data-a="payMailAll">${ic('mail')}Email them all</button>` : ''}${pm ? '<button class="pri" data-a="genPay">Generate from approved timesheets</button>' : ''}`
        : perm('advances')
          ? `<button data-a="go" data-p="advances">${ic('euro')}Ask for an advance</button>`
          : ''
    ) +
    tbl(
      [
        fin ? 'Worker' : 'Month',
        fin ? '#Worked' : meSub ? '#Hours' : '#Days',
        '#Gross',
        '#Tax, social or VAT',
        '#Deductions',
        '#To pay',
        'Status',
        ''
      ],
      rows,
      'stack scroll',
      fin ? 'Nothing for this month yet. Generate payslips and invoices from approved timesheets.' : 'Nothing yet'
    ) +
    (!fin
      ? ''
      : `<p class="note">Each worker gets the document for their type. Posted (A1): a payslip with base salary plus a tax-free daily allowance. Employee: a payslip for the days worked, with the tax and contributions of their country. Self-employed: a self-billing invoice for approved hours × their full rate.<br>Rates are 2026 estimates; the accountant should confirm them before real payroll.</p>`)
  );
};

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  genPay: () =>
    form('Generate payslips', [{ k: 'period', t: 'month', l: 'Month', d: F.period, req: 1 }], {}, async o => {
      if (closeDoc(o.period, coCur()).closedAt) {
        toast(`${fm(o.period)} is closed, so its payslips and invoices stay as they are`, 'bad');
        return false;
      }
      const ex = new Set(D.payslips.filter(p => p.period === o.period).map(p => p.workerId));
      const [y, m] = o.period.split('-');
      const first = o.period + '-01',
        last = o.period + '-' + pad(new Date(+y, +m, 0).getDate());
      const out = [],
        wait = [],
        dates = [],
        zero = [],
        noset = [],
        unchk = {};
      // Basic country payroll: the official exchange rates of the month, asked once per country before the payslips are made.
      const FX = {};
      for (const c of new Set(
        ownWs()
          .filter(w => profOf(w) === 'std')
          .map(w => w.workC || '')
      )) {
        const R = cpRule(c);
        FX[c] = cpSet(R) ? await cpFx(R, o.period) : null;
      }
      const shut = new Set();
      ownWs().forEach(w0 => {
        if (ex.has(w0.id)) return;
        if (closeDoc(o.period, coOf(w0)).closedAt) {
          shut.add(coOf(w0));
          return;
        }
        let w = w0;
        const t = payT(w),
          pf = profOf(w);
        const mine = D.hours.filter(h => h.workerId === w.id && h.date.startsWith(o.period));
        const hs = mine.filter(h => h.status === 'approved');
        // Pay follows the approved timesheet. Nothing approved in the month and no paid leave: no payslip (Alan, 15 Dec).
        const lvP = pf === 'lt' || pf === 'a1' ? lvWd(w, o.period, 'holiday') + sickWd(w, o.period) : 0;
        if (!hs.length && !lvP) {
          if (mine.some(h => h.status === 'pending')) wait.push(w);
          return;
        }
        // Approved days outside the employment dates: the days count (they were approved), and the dates get flagged to be corrected.
        if (hs.length) {
          const ds = hs.map(h => h.date).sort(),
            d0 = ds[0],
            d1 = ds[ds.length - 1];
          const sBad = w.start && w.start > d0,
            eBad = w.end && w.end < d1;
          if (sBad || eBad) {
            dates.push([w, sBad ? 'start' : 'end', sBad ? w.start : w.end]);
            w = { ...w, start: sBad ? d0 : w.start, end: eBad ? d1 : w.end };
          }
        }
        const hz = profOf(w) === 'sub' ? hs.map(h => (h.ot ? { ...h, ot: 0 } : h)) : hs;
        const ot = sum(hz, h => h.ot);
        const st = D.stays.find(s => s.workerId === w.id && s.checkIn <= last && (!s.checkOut || s.checkOut >= first));
        const x = {
          id: 'ps-' + o.period + '-' + w.id,
          workerId: w.id,
          period: o.period,
          hours: sum(hz, h => h.hours) - ot,
          ot,
          wage: w.wage,
          payType: t,
          deduction: st ? +st.deduction || 0 : 0,
          profile: profOf(w),
          status: 'unpaid',
          paidOn: ''
        };
        if (t === 'daily') {
          x.days = r2(sum(hz, h => (h.hours - h.ot) / 8));
          x.regPay = r2(sum(hz, h => ((h.hours - h.ot) / 8) * rateOf(w.id, h.projectId).payDay));
        } else if (t === 'monthly') {
          const sh = Math.min(1, sum(hz, h => h.hours) / workHrs(o.period));
          x.regPay = r2((+w.salary || 0) * sh);
          if (sh < 1) x.share = r2(sh);
        } else x.regPay = r2(sum(hz, h => (h.hours - h.ot) * rateOf(w.id, h.projectId).pay));
        x.otPay = r2(sum(hz, h => h.ot * rateOf(w.id, h.projectId).payOt));
        if (profOf(w) === 'a1') {
          x.a1Base = a1Base(w, o.period);
          x.otPay = r2(ot * a1OtRate(w, o.period, x.a1Base));
          x.dnDays = hs.length ? postDays(w, o.period) : 0;
          x.dnRate = dnRateOf(w);
          if (t !== 'monthly') {
            const sh = Math.min(1, x.hours / workHrs(o.period));
            if (sh < 1) x.share = r2(sh);
          }
        }
        if (profOf(w) === 'lt' || profOf(w) === 'a1') {
          x.hDays = lvWd(w, o.period, 'holiday');
          x.sDays = sickWd(w, o.period);
          if (x.hDays || x.sDays) x.vdu = vduDay(w, o.period, profOf(w) === 'lt' ? +w.salary || 0 : a1Base(w, o.period));
        }
        if (profOf(w) === 'lt') {
          x.payType = 'monthly';
          x.ltSalary = +w.salary || 0;
          x.wdTotal = wdOf(o.period);
          x.wDays = r2(sum(hs, h => h.hours) / DAYH);
          x.hours = x.wDays * DAYH;
          x.ot = 0;
          x.otPay = 0;
          x.regPay = r2(x.ltSalary * (x.wdTotal ? x.wDays / x.wdTotal : 0));
          delete x.share;
          if (!x.wDays && !x.hDays && !x.sDays) return;
        }
        if (pf === 'std') {
          const R = cpRule(w.workC);
          if (!cpSet(R) || !FX[w.workC]) {
            noset.push([w0, cpSet(R) ? 'fx' : 'set']);
            const di = dates.findIndex(q => q[0].id === w0.id);
            if (di >= 0) dates.splice(di, 1);
            return;
          }
          x.ctry = w.workC;
          x.rule = R;
          x.fx = FX[w.workC].rate;
          if (+w.taxPct > 0) x.taxPct = +w.taxPct;
          if (!R.ok || R.y < cpYear(o.period)) (unchk[w.workC] = unchk[w.workC] || []).push(w0);
        }
        if (profOf(w) === 'sub') {
          const st = subTax(w, by('projects', w.projectId));
          x.selfReg = w.selfReg || '';
          x.whRate = st.wh;
          x.gCode = st.code;
          x.vatMode = w.selfReg === 'none' ? '' : w.vatMode || '';
          if (w.selfReg !== 'none') {
            x.docNo = sinvNo(o.period, out.filter(y => y.profile === 'sub' && y.selfReg !== 'none').length);
            x.issued = today;
          }
        }
        if (pf !== 'a1' && hs.length && !(pay(x).gross > 0)) {
          zero.push(w0);
          const di = dates.findIndex(q => q[0].id === w0.id);
          if (di >= 0) dates.splice(di, 1);
          return;
        }
        out.push(advOnPayslip(x));
      });
      F.period = o.period;
      if (shut.size)
        setTimeout(
          () => toast(`${fm(o.period)} is closed for ${[...shut].map(coName).join(', ')}, so no payslips were made there`, 'bad'),
          400
        );
      await putMany('payslips', out);
      const ns = out.filter(y => y.profile === 'sub').length;
      const np = out.length - ns;
      const head_ = out.length
        ? [np ? pl(np, 'payslip', 'payslips') : '', ns ? pl(ns, 'self-employed invoice', 'self-employed invoices') : '']
            .filter(Boolean)
            .join(' and ') + ' created.'
        : wait.length || zero.length || noset.length
          ? 'No payslips created.'
          : 'Nothing new: no approved timesheets for this month, or the payslips already exist.';
      if (!wait.length && !dates.length && !zero.length && !noset.length && !Object.keys(unchk).length) {
        toast(head_);
        return;
      }
      // Something needs a look before paying: keep it on screen until it is read.
      const li = (w, t) => `<li><b>${e(wn(w))}</b><span>${t}</span></li>`;
      modal(
        `<h2>Payslips · ${fm(o.period)}</h2><p class="note" style="margin-top:6px">${e(head_)}</p><h3 class="fh" style="margin-top:16px">${dates.length || Object.keys(unchk).length ? 'Check before paying' : 'Not included'}</h3><ul class="chkl">${Object.entries(
          unchk
        )
          .map(
            ([c, ws]) =>
              `<li><b>${e(ctryName(c))}</b><span>${cpRule(c).ok ? `The figures are for ${cpRule(c).y}. Update them for ${cpYear(o.period)} on the Country payroll page.` : 'The payroll figures are not confirmed yet. Check them on the Country payroll page before paying.'} ${pl(ws.length, 'payslip', 'payslips')}.</span></li>`
          )
          .join('')}${noset
          .map(([w, y]) =>
            li(
              w,
              y === 'fx'
                ? 'Not created: no exchange rate came back. Type one on the Country payroll page and generate again.'
                : `Not created: payroll in ${e(ctryName(w.workC))} is not set up. Open Country payroll and add it.`
            )
          )
          .join(
            ''
          )}${zero.map(w => li(w, profOf(w) === 'lt' || payT(w) === 'monthly' ? 'Not created: no monthly salary is set on the profile. Set the salary and generate again.' : 'Not created: no pay rate is set for this person. Set the rate and generate again.')).join('')}${dates.map(([w, k, d]) => li(w, k === 'start' ? `The start date on the profile (${fd(d)}) is after days that were approved. The approved days were used. Correct the start date.` : `The end date on the profile (${fd(d)}) is before days that were approved. The approved days were used. Correct the end date.`)).join('')}${wait.map(w => li(w, 'Not included: the timesheet is still waiting for approval.')).join('')}</ul><div class="foot" style="display:flex;justify-content:flex-end;margin-top:18px"><button class="pri" data-a="close">Close</button></div>`
      );
    }),
  payPaid: d => {
    const p = by('payslips', d.id);
    put('payslips', {
      ...p,
      status: 'paid',
      paidOn: today,
      history: [...(p.history || []), { at: new Date().toISOString(), by: whoName(), what: 'Marked as paid' }]
    });
  },
  payDel: d => {
    const p = by('payslips', d.id);
    if (!p || !perm('payslips.manage')) return;
    const w = by('workers', p.workerId) || {};
    const iv = isInvP(p);
    if (!payDelOk(p)) {
      toast('This one is marked as paid. Only the owner, an admin or the accountant can delete it.', 'bad');
      return;
    }
    if (closeDoc(p.period, coOf(p)).closedAt) {
      toast(`${fm(p.period)} is closed, so its payslips and invoices stay as they are`);
      return;
    }
    const bk = (D.bank || []).find(x => x.mt === 'payslips' && x.mid === p.id);
    if (bk) {
      toast(`This one is matched to the bank payment of ${fd(bk.date)}. Undo that on the Bank page first.`);
      return;
    }
    confirmBox(
      `Delete the ${fm(p.period)} ${iv ? 'invoice ' + docNoOf(p) : 'payslip'} for ${wn(w)}?` +
        (p.status === 'paid' ? ' It is marked as paid.' : '') +
        (p.emailedAt ? ' It was already emailed.' : '') +
        (iv ? ' Its number will not be used again.' : '') +
        ' You can make it again with Generate.',
      async () => {
        PE = null;
        await del('payslips', p.id);
        if (!window.GTG_SERVER)
          audit('delete', p.workerId, `Deleted the ${p.period} ${iv ? 'invoice ' + docNoOf(p) : 'payslip'}`);
        toast(iv ? 'Invoice deleted' : 'Payslip deleted');
      }
    );
  },
  payMailAll: () => payMailAll()
});
