/*
 * accounting/exports-vat-month-close.js
 * CSV exports (payroll, sales, purchases), VAT of a month, and closing a month.
 */
// ---------- accounting: exports, bills, reminders, month-end, VAT ----------
const n2 = v => (Math.round((+v || 0) * 100) / 100).toFixed(2).replace('.', ',');
const csv = rows =>
  '﻿' +
  rows
    .map(r =>
      r
        .map(v => {
          const s = String(v ?? '');
          return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
        })
        .join(';')
    )
    .join('\r\n');
// A document page as a PDF, made by the server. A page the server can't turn into one (very large, or with parts it does
// not allow) is saved as a web page, as in the beta.
async function docPdf(name, html) {
  if (!window.GTG_SERVER) return null;
  try {
    toast('Making the PDF…', 'busy');
    return {
      name: name.replace(/\.html$/, '.pdf'),
      data: await GTG_SERVER.api('/api/gtg/pdf', { method: 'POST', json: { html }, blob: 1 })
    };
  } catch (x) {
    if (/can't be made into a PDF/.test(x.message)) return null;
    toast(x.message, 'bad');
    return { failed: 1 };
  } finally {
    busyOff();
  }
}
async function saveText(name, text, type = 'text/csv') {
  const pdf = type === 'text/html' ? await docPdf(name, text) : null;
  if (pdf && pdf.failed) return;
  if (pdf) name = pdf.name;
  if (S && S.role !== 'worker' && S.role !== 'client' && !/^(my_data_|personal_data_)/.test(name)) audit('export', '', name);
  const dl = await getDl();
  if (dl) {
    try {
      await dl.save({ filename: name, data: pdf ? pdf.data : new Blob([text], { type: type + ';charset=utf-8' }) });
      toast('Saved ' + name);
      S && perm('close') && markClose('export');
      return;
    } catch (er) {
      toast('Download cancelled or not allowed');
      return;
    }
  }
  modal(
    `<h2>${e(name)}</h2><p class="note" style="margin:4px 0 10px">${type === 'text/csv' ? "Downloads aren't available here. Copy the text and paste it into Excel or a .csv file." : "Downloads aren't available here. Copy the text and save it as a file."}</p><textarea id="csvtxt" rows="12" style="width:100%;font:12px ui-monospace,monospace">${e(text.replace(/^﻿/, ''))}</textarea><div class="foot"><button data-a="close">Close</button><button class="pri" data-a="copyTxt" data-t="csvtxt">Copy</button></div>`,
    1
  );
}
const VATR = co => vatList(co || coDef(), '0% / not VAT registered', 'Reverse charge (0%, self-assessed)');
const cVat = c => {
  const r = String(c.vatRate ?? vatStd(coOf(c)));
  const net = +c.amount || 0;
  return r === 'rc'
    ? { rc: true, rate: 0, net, vat: 0, self: (net * vatStd(coOf(c))) / 100 }
    : { rc: false, rate: +r, net, vat: (net * +r) / 100, self: 0 };
};
const invMonth = i => (i.issued || '').slice(0, 7);
function expPayroll(m) {
  const L = D.payslips.filter(p => p.period === m);
  return csv([
    [
      'Period',
      'Worker',
      'Personal code',
      'Tax profile',
      'Hours',
      'Gross',
      'Taxed in LT',
      'Daily allowance',
      'Employee taxes',
      'Deduction',
      'Net',
      'Employer contributions',
      'IBAN'
    ],
    ...L.map(p => {
      const w = by('workers', p.workerId) || {};
      const c = pay(p);
      return [
        m,
        wn(w),
        w.personalCode || '',
        profName(c.prof, c.ctry),
        n2(pHrs(p)),
        n2(c.gross),
        c.prof === 'std' ? '' : n2(c.taxable),
        n2(c.allow),
        n2(c.tax),
        n2(c.ded),
        n2(c.net),
        n2(c.emp),
        w.iban || ''
      ];
    })
  ]);
}
function expSales(m) {
  const L = D.invoices.filter(i => invMonth(i) === m && i.status !== 'draft');
  return csv([
    ['Invoice no.', 'Issued', 'Due', 'Client', 'Company code', 'VAT code', 'Net', 'VAT %', 'VAT', 'Total', 'Status'],
    ...L.map(i => {
      const c = by('clients', i.clientId) || {};
      const n = invNet(i);
      return [
        i.number,
        i.issued,
        i.due,
        c.name || '',
        c.code || '',
        c.vat || '',
        n2(n),
        i.vatRate,
        n2((n * i.vatRate) / 100),
        n2(n * (1 + i.vatRate / 100)),
        invSt(i)
      ];
    })
  ]);
}
function expPurch(m) {
  const L = D.costs.filter(c => (c.date || '').startsWith(m));
  return csv([
    [
      'Date',
      'Supplier',
      'Invoice / ref',
      'Category',
      'Project',
      'Net',
      'VAT %',
      'VAT',
      'Reverse charge VAT',
      'Status',
      'Bill attached'
    ],
    ...L.map(c => {
      const v = cVat(c);
      return [
        c.date,
        c.supplier,
        c.ref,
        c.category,
        c.projectId ? pname(c.projectId) : '',
        n2(v.net),
        v.rc ? 'RC' : v.rate,
        n2(v.vat),
        n2(v.self),
        c.status,
        c.receiptUrl ? 'yes' : 'no'
      ];
    })
  ]);
}
function vatOf(m) {
  const inv = D.invoices.filter(i => invMonth(i) === m && i.status !== 'draft');
  const co = D.costs.filter(c => (c.date || '').startsWith(m)).map(cVat);
  const sNet = sum(inv, i => invNet(i)),
    sVat = sum(inv, i => (invNet(i) * i.vatRate) / 100);
  const pNet = sum(
      co.filter(x => !x.rc),
      x => x.net
    ),
    pVat = sum(co, x => x.vat);
  const rcNet = sum(
      co.filter(x => x.rc),
      x => x.net
    ),
    rcVat = sum(co, x => x.self);
  return { sNet, sVat, pNet, pVat, rcNet, rcVat, pay: sVat + rcVat - pVat - rcVat, n: inv.length, c: co.length };
}
// co: the company whose month it is; the picked one when not given.
const closeDoc = (m, co) => by('settings', setKey('close-' + m, co)) || {};
function markClose(k, m) {
  m = m || F.cm || prevMonth;
  const d = closeDoc(m);
  put('settings', { ...d, id: setKey('close-' + m), done: { ...(d.done || {}), [k]: today } });
}
