/*
 * admin/companies-page.js
 * The Companies page: one card per company, by country, with its details, and adding, editing and deleting a company.
 */
// ---------- the Companies page ----------
P.companies = () => {
  const L = coAll(),
    cs = [...new Set(L.map(c => coCtry(c.id)))].sort((a, b) => ctryName(a).localeCompare(ctryName(b))),
    ed = ['superadmin', 'admin'].includes(S.role),
    n = (col, id, f) => RAW[col].filter(x => coOf(x) === id && (!f || f(x))).length;
  return (
    head(
      'Companies',
      `${pl(L.length, 'company', 'companies')} in ${pl(cs.length, 'country', 'countries')}`,
      ed ? `<button class="pri" data-a="coForm">${ic('plus')}Add company</button>` : ''
    ) +
    cs
      .map(
        k =>
          `<div class="sec"><h2>${e(k ? ctryName(k) : 'No country set')}</h2><div class="grid c2">${L.filter(
            c => coCtry(c.id) === k
          )
            .map(
              c =>
                `<div class="card"><div style="display:flex;gap:12px;align-items:flex-start"><span class="cotag big">${e(k || '?')}</span><div style="min-width:0"><h2>${e(coName(c.id))}</h2><p class="note" style="margin:4px 0 0">${
                  [c.id === MAIN_CO ? 'Main company' : '', c.code ? 'Code ' + e(c.code) : '', c.vat ? 'VAT ' + e(c.vat) : '']
                    .filter(Boolean)
                    .join(' · ') || 'No company code yet'
                }</p></div></div>
 <dl class="dl" style="margin:14px 0"><dt>People employed</dt><dd>${n('workers', c.id, w => w.status !== 'inactive')}</dd><dt>Active projects</dt><dd>${n('projects', c.id, p => p.status === 'active')}</dd>${perm('invoices.manage') ? `<dt>Unpaid invoices</dt><dd>${n('invoices', c.id, i => i.status === 'sent')}</dd>` : ''}<dt>Bank account</dt><dd>${c.iban ? e(c.iban) : '<span class="pill a">Missing</span>'}</dd></dl>
 <div class="acts">${coMany() ? `<button class="sm${coCur() === c.id ? '' : ' pri'}" data-a="coPick" data-id="${e(c.id)}"${coCur() === c.id ? ' disabled' : ''}>${coCur() === c.id ? 'Working in it now' : 'Work in this company'}</button>` : ''}${ed ? `<button class="sm" data-a="coForm" data-id="${e(c.id)}">Edit</button>` : ''}</div></div>`
            )
            .join('')}</div></div>`
      )
      .join('') +
    `<p class="note sec">Each company has its own people, projects, invoice numbers, payslips, bills and books. Clients are shared, because one client can buy from several of your companies.${S.role === 'superadmin' && window.GTG_SERVER ? ' On the Logins page you can limit an HR manager or accountant to certain companies.' : ''}</p>`
  );
};
function coForm(id) {
  if (id === MAIN_CO) return A.coEdit({ co: MAIN_CO });
  const c = id ? coDoc(id) : {};
  form(
    id ? 'Edit company' : 'Add company',
    [
      { k: 'name', l: 'Company name', req: 1, full: 1 },
      { k: 'country', t: 'select', l: 'Country', o: actryOpts(), blank: 'Choose the country', req: 1 },
      { k: 'code', l: 'Company code' },
      { k: 'vat', l: 'VAT code' },
      { k: 'vatStd', t: 'text', l: 'Standard VAT % (empty = the rate of the country)' },
      { k: 'address', t: 'textarea', l: 'Address', full: 1, rows: 2 },
      { k: 'bank', l: 'Bank' },
      { k: 'iban', l: 'IBAN' },
      { k: 'bic', l: 'BIC / SWIFT' },
      { k: 'email', t: 'email', l: 'Email' },
      { k: 'phone', l: 'Phone' },
      { k: 'web', l: 'Website' },
      { k: 'invPre', l: 'Invoice numbers start with (empty = country code)' },
      { k: 'invNext', l: 'Next invoice number (optional, e.g. 00280)' },
      { k: 'payDay', t: 'number', l: 'Payday: day of the month wages are paid', d: 10 },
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
      { k: 'payNote', t: 'textarea', l: 'Extra payment note (optional)', full: 1, rows: 2 }
    ],
    c,
    async o => {
      const v = String(o.vatStd || '')
        .replace(',', '.')
        .replace('%', '')
        .trim();
      if (v && !(+v >= 0 && +v <= 30)) {
        toast('Check the VAT rate', 'bad');
        return false;
      }
      o.vatStd = v;
      const ok = await put('settings', { ...c, ...o, id: id ? 'co-' + id : uid('co-b') });
      if (ok) toast(id ? 'Company saved' : o.name + ' added');
      return ok;
    },
    id ? `<button type="button" class="no" data-a="coDel" data-id="${e(id)}" style="margin-right:auto">Delete</button>` : '',
    1
  );
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  coPick: d => coPick(d.id),
  coForm: d => coForm(d.id),
  coDel: d => {
    const n = CO_OWN.reduce((a, c) => a + RAW[c].filter(x => x.co === d.id).length, 0);
    if (n) {
      toast(`${coName(d.id)} has ${pl(n, 'record', 'records')}. Move or delete them first.`, 'bad');
      return;
    }
    confirmBox(`Delete ${coName(d.id)}?`, async () => {
      if (await del('settings', 'co-' + d.id)) toast('Company deleted');
    });
  }
});
