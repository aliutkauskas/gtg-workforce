/*
 * money/supplier-bills-page.js
 * The Supplier bills page.
 */
P.costs = () => {
  const L = [...D.costs].sort((a, b) => (a.date < b.date ? 1 : -1));
  const cm = perm('costs.manage');
  const rows = L.map(
    c =>
      `<tr><td class="nw">${fd(c.date)}</td><td>${e(c.category)}</td><td><b>${e(c.supplier)}</b>${coTag(coOf(c))}<small>${e(c.ref)}${c.projectId ? ' · ' + e(pname(c.projectId)) : ''}${c.sectionId && secName(c) ? ' · ' + e(secName(c)) : ''}</small></td><td class="num">${eur(c.amount)}${isFx(c.fxCur) && +c.fxNet ? `<small>${cMoney(c.fxNet, c.fxCur)}</small>` : ''}<small>${cVat(c).rc ? 'reverse charge' : 'VAT ' + eur(cVat(c).vat)}</small></td><td class="nw">${fd(c.due)}</td><td>${pill(c.status === 'unpaid' && c.due < today ? 'overdue' : c.status)}${!c.receiptUrl && cm ? '<small class="nobill">No photo of the bill</small>' : ''}${cm && c.check ? `<span class="chkf">${ic('alert')}${e(c.check.note || 'Check this bill')}</span>` : ''}</td><td><div class="acts">${c.receiptUrl ? `<button class="sm" data-a="viewBill" data-id="${e(c.id)}">${ic('file')}Bill</button>` : ''}${cm && c.status === 'unpaid' ? `<button class="sm ok" data-a="costPaid" data-id="${e(c.id)}">Mark paid</button>` : ''}${cm && c.check ? `<button class="sm" data-a="costChkOk" data-id="${e(c.id)}">${ic('check')}Checked</button>` : ''}${cm ? `<button class="sm" data-a="editCost" data-id="${e(c.id)}">Edit</button>` : ''}</div></td></tr>`
  );
  const un = L.filter(c => c.status === 'unpaid');
  return (
    head(
      'Supplier bills',
      `${isHR() ? 'Housing, cars, flights and worker costs' : 'Housing, cars, flights, subcontractors and other'} · ${eur(sum(un, c => c.amount))} unpaid · ${L.filter(c => !c.receiptUrl).length} without a photo of the bill`,
      cm ? `<button class="pri" data-a="editCost">${ic('plus')}Add a bill by hand</button>` : ''
    ) +
    billsCard() +
    tbl(['Date', 'Category', 'Supplier', '#Net', 'Due', 'Status', ''], rows)
  );
};

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  editCost: d => {
    const cur = d.id ? by('costs', d.id) : null;
    form(
      cur ? 'Edit supplier bill' : 'Add supplier bill',
      FORMS.cost(),
      cur
        ? fxCostVals({ vatRate: String(vatStd(coOf(cur))), ...cur, co: coOf(cur) })
        : {
            projectId: d.p || '',
            sectionId: d.s || '',
            category: d.s ? 'Materials' : d.p ? 'Other' : 'Housing',
            vatRate: String(vatStd(coDef())),
            date: today,
            status: 'unpaid'
          },
      o => {
        if (!cur && by('projects', o.projectId)) o.co = coOfP(o.projectId); // a new bill follows its project
        return saveCost(cur, o);
      },
      cur ? delBtn('costs', cur.id) : ''
    );
  },
  viewBill: d => billView(by('costs', d.id)),
  costPaid: d => {
    const c = by('costs', d.id);
    put('costs', { ...c, status: 'paid' });
  }
});
