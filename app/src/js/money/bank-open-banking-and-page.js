/*
 * money/bank-open-banking-and-page.js
 * The automatic Luminor feed (Enable Banking, server only) and the Bank page.
 */
// ---------- automatic Luminor feed (open banking through Enable Banking, server version only) ----------
let OBS = null,
  OBT = 0,
  OBAUTO = false;
const obSrv = () => !!(window.GTG_SERVER && mode !== 'preview' && !(S && S.cos));
async function obLoad(force) {
  if (!obSrv()) return;
  if (!force && OBS && Date.now() - OBT < 60000) return;
  try {
    OBS = await GTG_SERVER.api('/api/gtg/ob');
    OBT = Date.now();
  } catch (er) {
    OBS = { err: (er && er.message) || 'error' };
    OBT = Date.now();
  }
  if (document.querySelector('.obc')) render();
  if (OBS && OBS.connected && !OBAUTO && (!OBS.lastSync || Date.now() - Date.parse(OBS.lastSync) > 6 * 3600e3)) {
    OBAUTO = true;
    obSync(true);
  }
}
async function obSync(quiet) {
  if (!obSrv()) return;
  if (!quiet) toast('Fetching from Luminor…');
  try {
    const r = await GTG_SERVER.api('/api/gtg/ob/sync', { method: 'POST', json: {} });
    const x = await bkLines(r, 'feed', 'Luminor feed');
    OBS = null;
    obLoad(true);
    if (!quiet || x.n)
      toast(
        x.n
          ? `${pl(x.n, 'new payment', 'new payments')} from Luminor · ${x.mt} matched${x.rev ? ' · ' + x.rev + ' to review' : ''}`
          : 'Nothing new from Luminor'
      );
  } catch (er) {
    if (!quiet) toast((er && er.message) || 'The bank feed failed');
    OBS = null;
    obLoad(true);
  }
}
function obCard() {
  const ed = perm('payslips.manage') || S.role === 'superadmin' || S.role === 'accountant';
  if (!ed) return '';
  const own = S.role === 'superadmin';
  if (!obSrv())
    return `<div class="card obc"><div class="ch"><h2>${ic('coins')}Automatic feed from Luminor</h2><span class="pill">Server version</span></div><p class="note">On app.gtglobaleng.com you can connect the Luminor account once with Smart-ID. New payments then arrive by themselves and are matched like an imported statement. It uses Enable Banking, a licensed open banking provider, with read-only access that you renew every 180 days.</p></div>`;
  if (!OBS) {
    obLoad();
    return `<div class="card obc"><p class="note">Checking the bank connection…</p></div>`;
  }
  if (OBS.err) return `<div class="card obc"><p class="note">The bank connection can't be checked: ${e(OBS.err)}</p></div>`;
  const soon = OBS.validUntil && Date.parse(OBS.validUntil) - Date.now() < 14 * 86400e3;
  if (!OBS.configured)
    return `<div class="card obc"><div class="ch"><h2>${ic('coins')}Automatic feed from Luminor</h2><span class="pill a">Not set up</span></div>
  <ol class="obsteps"><li>Sign up at <a href="https://enablebanking.com" target="_blank" rel="noopener">enablebanking.com</a> with the company email and open the Control Panel.</li><li>Add an application: environment Production, redirect URL <code>${e(location.origin)}/api/gtg/ob/callback</code>. Keep "Generate in the browser" and save the .pem file it downloads.</li><li>${own ? 'Press Set up below, paste the application ID and choose the .pem file.' : 'Ask the owner to finish the set-up here.'}</li><li>Press Connect and confirm with Smart-ID in Luminor.</li></ol>
  <p class="note">Linking your own company accounts is free on Enable Banking. Access is read-only: nobody can make payments through it.</p>${own ? `<div class="acts" style="justify-content:flex-start"><button class="pri" data-a="obSetup">Set up</button></div>` : ''}</div>`;
  if (!OBS.connected)
    return `<div class="card obc"><div class="ch"><h2>${ic('coins')}Automatic feed from Luminor</h2><span class="pill a">${OBS.lastError ? 'Needs reconnecting' : 'Not connected'}</span></div><p class="note">${OBS.lastError ? e(OBS.lastError) + ' ' : ''}Press Connect, then confirm in Luminor with Smart-ID or Mobile-ID. You come back here when it's done.</p>
  <div class="acts" style="justify-content:flex-start">${S.role !== 'accountant' ? `<button class="pri" data-a="obConnect">Connect Luminor</button>` : ''}${own ? `<button data-a="obSetup">Change set-up</button>` : ''}</div></div>`;
  return `<div class="card obc"><div class="ch"><h2>${ic('coins')}Automatic feed from Luminor</h2><span class="pill ${soon ? 'a' : 'g'}">${soon ? 'Renew soon' : 'Connected'}</span></div>
 <p class="note">${OBS.accounts.map(a => `<b>${e(a.iban)}</b>${a.name ? ' · ' + e(a.name) : ''}`).join('<br>')}<br>${OBS.lastSync ? 'Last fetched ' + fd(OBS.lastSync.slice(0, 10)) + ' ' + OBS.lastSync.slice(11, 16) + ' UTC' : 'Not fetched yet'} · access valid until ${fd(String(OBS.validUntil).slice(0, 10))}. New payments are fetched when you open this page.</p>
 ${OBS.lastError ? `<p class="warn r">${e(OBS.lastError)}</p>` : ''}<div class="acts" style="justify-content:flex-start"><button class="pri" data-a="obSync">Fetch now</button>${soon && S.role !== 'accountant' ? `<button data-a="obConnect">Renew with Smart-ID</button>` : ''}${own ? `<button data-a="obOff">Disconnect</button>` : ''}</div></div>`;
}
function obSetup() {
  form(
    'Automatic feed · set-up',
    [
      { k: 'appId', l: 'Enable Banking application ID', req: 1, full: 1 },
      { k: 'pem', t: 'file', accept: '.pem,.key,.txt', l: 'Private key file (.pem) from Enable Banking', full: 1 },
      { k: 'paste', t: 'textarea', l: 'Or paste the private key', full: 1, rows: 3 }
    ],
    { appId: (OBS && OBS.appId) || '' },
    async o => {
      let key = String(o.paste || '').trim();
      if (!key && o.pem && o.pem.text) key = (await o.pem.text()).trim();
      if (!key && !(OBS && OBS.configured)) {
        toast('Choose the .pem file or paste the key');
        return false;
      }
      try {
        OBS = await GTG_SERVER.api('/api/gtg/ob/config', { method: 'POST', json: { appId: o.appId, ...(key ? { key } : {}) } });
        OBT = Date.now();
        toast('Saved. The key stays on the server.');
        render();
      } catch (er) {
        toast((er && er.message) || 'Could not save');
        return false;
      }
    },
    '',
    0,
    'Save'
  );
}
function obLanding() {
  const q = new URLSearchParams(location.hash.split('?')[1] || '');
  const r = q.get('ob');
  history.replaceState(null, '', location.pathname + location.search + '#bank');
  OBS = null;
  setTimeout(
    () =>
      toast(
        r === 'ok'
          ? `Luminor connected · ${pl(+q.get('n') || 0, 'account', 'accounts')}`
          : r === 'no'
            ? 'The connection was cancelled in the bank'
            : 'The connection failed. Try again.'
      ),
    300
  );
}
P.bank = () => {
  const L = [...D.bank].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const f = F.bk || 'review';
  const ed = perm('payslips.manage') || S.role === 'superadmin' || S.role === 'accountant';
  const sh = L.filter(x => (f === 'all' ? true : f === 'review' ? x.status === 'review' : x.status !== 'review'));
  const rev = L.filter(x => x.status === 'review').length;
  const bal = Object.values((by('settings', setKey('bankBal')) || {}).bal || {});
  const m0 = thisMonth;
  const mi = L.filter(x => x.date.startsWith(m0));

  const what = x =>
    x.mid
      ? `<b>${e(x.lbl)}</b><small>${x.auto ? 'Matched automatically' : 'Matched by hand'}</small>`
      : x.cat
        ? `<b>${e(bcatL(x.cat))}</b><small>${x.lbl ? e(x.lbl) + ' · ' : ''}${x.rule ? 'Remembered for this payee' : x.auto ? 'Recognised automatically' : 'Chosen by hand'}${x.receiptUrl ? ' · receipt attached' : ''}</small>`
        : '<span class="pill a">To review</span>';
  const rows = sh.map(
    x =>
      `<tr><td>${fd(x.date)}${x.src === 'cash' ? '<small>Cash</small>' : ''}</td><td><b>${e(x.name || '—')}</b><small>${e((x.text || '').slice(0, 90))}</small></td><td class="num"><b class="${x.amount > 0 ? 'pos' : ''}">${x.amount > 0 ? '+' : '−'}${eur(Math.abs(x.amount))}</b></td><td>${what(x)}</td><td><div class="acts">${ed ? (x.mid || x.status === 'done' ? `<button class="sm" data-a="bkUndo" data-id="${e(x.id)}">Undo</button>` : `<button class="sm pri" data-a="bkCat" data-id="${e(x.id)}">Categorise</button><button class="sm" data-a="bkLink" data-id="${e(x.id)}">Match</button>`) : ''}${x.receiptUrl ? fileBtn(x.receiptUrl, x.receiptName || 'receipt', '', 'Receipt') : ''}</div></td></tr>`
  );
  return (
    head(
      'Bank',
      `Import your Luminor statement and the app marks invoices, payslips, bills and flights as paid. ${rev ? pl(rev, 'payment', 'payments') + ' to review' : 'Nothing to review'}`,
      ed
        ? `<button data-a="bkCash">${ic('plus')}Add cash item</button><button data-a="bkCsv">${ic('down')}Export (CSV)</button><button class="pri" data-a="bkImp">${ic('up')}Import statement</button>`
        : ''
    ) +
    `<div class="grid k4">${kpi(
      'Balance',
      bal.length ? eur(sum(bal, b => b.amount)) : '—',
      bal.length
        ? 'on ' +
            fd(
              bal
                .map(b => b.date)
                .sort()
                .pop()
            )
        : 'from the last statement',
      0,
      'coins'
    )}${kpi(
      'Money in',
      eur(
        sum(
          mi.filter(x => x.amount > 0),
          x => x.amount
        )
      ),
      fm(m0),
      0,
      'down'
    )}${kpi(
      'Money out',
      eur(
        -sum(
          mi.filter(x => x.amount < 0),
          x => x.amount
        )
      ),
      fm(m0),
      0,
      'up'
    )}${kpi('To review', String(rev), rev ? 'choose a category or match' : 'all sorted', rev > 0, 'check')}</div>` +
    obCard() +
    `<div class="tabs" role="tablist">${[
      ['review', 'To review'],
      ['done', 'Sorted'],
      ['all', 'All']
    ]
      .map(
        ([k, l]) =>
          `<button role="tab" aria-selected="${f === k}" class="${f === k ? 'on' : ''}" data-a="bkF" data-f="${k}">${l}</button>`
      )
      .join('')}</div>` +
    (L.length
      ? tbl(
          ['Date', 'Paid to or from', '#Amount', 'What it is', ''],
          rows,
          'stack',
          f === 'review' ? 'Nothing to review. Every payment is matched or has a category.' : 'Nothing here yet'
        )
      : `<div class="card empty-c"><span class="ib">${ic('coins')}</span><h3>No bank statement yet</h3><p class="note">In Luminor internet bank, open Accounts, then Account statement, choose the dates and download it as ISO 20022 XML (camt.053). A CSV export works too. Then import it here.</p>${ed ? `<button class="pri" data-a="bkImp">${ic('up')}Import statement</button>` : ''}</div>`) +
    `<p class="note" style="margin-top:10px">Payments are matched by amount together with the invoice number, the IBAN or the name. Anything unclear waits here for you. When you categorise a payee once, the app remembers it next time.</p>`
  );
};

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  obSetup: () => obSetup(),
  obSync: () => obSync(false),
  obConnect: async () => {
    toast('Opening Luminor…');
    try {
      const r = await GTG_SERVER.api('/api/gtg/ob/connect', { method: 'POST', json: {} });
      location.href = r.url;
    } catch (er) {
      toast((er && er.message) || 'Could not start the connection');
    }
  },
  obOff: async () => {
    try {
      OBS = await GTG_SERVER.api('/api/gtg/ob/disconnect', { method: 'POST', json: {} });
      OBT = Date.now();
      toast('Luminor disconnected');
      render();
    } catch (er) {
      toast((er && er.message) || 'error');
    }
  },
  bkF: d => {
    F.bk = d.f;
    render();
  },
  bkImp: () =>
    form(
      'Import a bank statement',
      [
        {
          k: 'file',
          t: 'file',
          l: 'Statement file: ISO 20022 XML (camt.053) or CSV',
          full: 1,
          req: 1,
          accept: '.xml,.csv,.txt,text/xml,application/xml,text/csv'
        }
      ],
      {},
      async o => {
        if (!o.file) return;
        try {
          const r = await bkImport(o.file);
          toast(
            `${r.n} new payments: ${r.mt} matched, ${r.cat} recognised, ${r.rev} to review${r.dup ? ` · ${r.dup} already imported` : ''}`
          );
          F.bk = r.rev ? 'review' : 'done';
          render();
        } catch (er) {
          toast((er && er.message) || 'Could not read the file');
        }
      },
      '',
      false,
      'Import'
    ),
  bkCat: d => {
    const x = by('bank', d.id);
    form(
      (x.amount > 0 ? 'Money in · ' : 'Money out · ') + eur(Math.abs(x.amount)) + (x.name ? ' · ' + x.name : ''),
      [
        { k: 'cat', t: 'select', l: 'Category', o: BCAT, req: 1, full: 1 },
        { k: 'note', l: 'Note', full: 1 },
        { k: 'receipt', t: 'file', l: 'Receipt or invoice (photo or PDF)', full: 1 },
        {
          k: 'remember',
          t: 'select',
          l: 'Next time',
          o: [
            ['1', 'Use this category for this payee automatically'],
            ['', 'Ask me each time']
          ],
          full: 1
        }
      ],
      { cat: x.cat, note: x.note, remember: '1' },
      async o => {
        let st = {};
        if (o.receipt) {
          toast('Uploading…');
          try {
            const r = await storeFile(o.receipt);
            st = { receiptUrl: r.fileUrl, receiptName: o.receipt.name };
          } catch (er) {
            toast((er && er.message) || 'Upload failed');
            return false;
          }
        }
        put('bank', { ...x, cat: o.cat, note: o.note, status: 'done', auto: 0, rule: 0, ...st });
        if (o.remember && (x.iban || x.name)) {
          const s0 = by('settings', setKey('bankRules')) || { id: setKey('bankRules'), rules: [] };
          const k = { iban: String(x.iban || '').replace(/\s/g, ''), name: x.iban ? '' : nrm(x.name) };
          const rules = (s0.rules || []).filter(r => !(r.iban && r.iban === k.iban) && !(r.name && r.name === k.name));
          rules.push({ ...k, cat: o.cat, label: x.name || '' });
          put('settings', { ...s0, rules });
          const more = D.bank.filter(
            y =>
              y.id !== x.id &&
              y.status === 'review' &&
              ((k.iban && String(y.iban || '').replace(/\s/g, '') === k.iban) || (k.name && nrm(y.name) === k.name))
          );
          more.forEach(y => put('bank', { ...y, cat: o.cat, status: 'done', auto: 1, rule: 1 }));
          if (more.length) toast(`Also sorted ${more.length} other payments from ${x.name || 'this payee'}`);
        }
      }
    );
  },
  bkLink: d => {
    const x = by('bank', d.id);
    const a = Math.abs(x.amount);
    const o =
      x.amount > 0
        ? D.invoices
            .filter(i => i.status !== 'paid' && i.status !== 'draft')
            .map(i => [
              'invoices:' + i.id,
              `Invoice ${i.number} · ${cname(i.clientId)} · ${eur(invCalc(i).total - (+i.paidAmt || 0))}`
            ])
        : [
            ...D.payslips
              .filter(p => p.status !== 'paid')
              .map(p => ['payslips:' + p.id, `${payWord(p)} ${fm(p.period)} · ${wname(p.workerId)} · ${eur(pay(p).net)}`]),
            ...D.advances
              .filter(
                v =>
                  v.status === 'approved' ||
                  (v.status === 'paid' && v.how === 'bank' && !D.bank.some(z => z.mt === 'advances' && z.mid === v.id))
              )
              .map(v => ['advances:' + v.id, `Advance · ${wname(v.workerId)} · ${eur(v.amount)}`]),
            ...D.costs
              .filter(c => c.status !== 'paid')
              .map(c => ['costs:' + c.id, `Bill · ${c.supplier} · ${eur(c.amount + cVat(c).vat)}`]),
            ...D.flights
              .filter(f => !f.paid && +f.cost)
              .map(f => ['flights:' + f.id, `Flight ${f.ref} · ${wname(f.workerId)} · ${eur(f.cost)}`])
          ];
    form(
      'Match ' + eur(a) + (x.name ? ' · ' + x.name : ''),
      [{ k: 'to', t: 'select', l: 'What this payment is for', o, req: 1, full: 1 }],
      {},
      o2 => {
        const [mt, mid] = o2.to.split(':');
        const m = { mt, mid, lbl: (o.find(z => z[0] === o2.to) || [, ''])[1].replace(/ · [^·]*$/, '') };
        bkApply(x, m);
        put('bank', {
          ...x,
          status: 'matched',
          mt,
          mid,
          lbl: m.lbl,
          auto: 0,
          cat:
            mt === 'payslips' || mt === 'advances'
              ? 'salary'
              : mt === 'flights'
                ? 'flights'
                : mt === 'invoices'
                  ? 'income'
                  : x.cat
        });
      }
    );
  },
  bkUndo: d => {
    const x = by('bank', d.id);
    if (x.mid) bkUnapply(x);
    put('bank', { ...x, status: 'review', mt: '', mid: '', lbl: '', cat: '', auto: 0, rule: 0 });
  },
  bkCash: () =>
    form(
      'Add a cash payment',
      [
        { k: 'date', t: 'date', l: 'Date', d: today, req: 1 },
        {
          k: 'dir',
          t: 'select',
          l: 'Direction',
          o: [
            ['out', 'Paid out'],
            ['in', 'Received']
          ]
        },
        { k: 'amt', t: 'number', l: 'Amount €', req: 1 },
        { k: 'name', l: 'Paid to or from' },
        { k: 'text', l: 'What for', full: 1 },
        { k: 'cat', t: 'select', l: 'Category', o: BCAT, full: 1 },
        { k: 'receipt', t: 'file', l: 'Receipt (photo or PDF)', full: 1 }
      ],
      {},
      async o => {
        let st = {};
        if (o.receipt) {
          try {
            const r = await storeFile(o.receipt);
            st = { receiptUrl: r.fileUrl, receiptName: o.receipt.name };
          } catch (er) {
            toast((er && er.message) || 'Upload failed');
            return false;
          }
        }
        const a = Math.abs(+o.amt || 0);
        put('bank', {
          id: uid('bk'),
          src: 'cash',
          date: o.date,
          amount: o.dir === 'in' ? a : -a,
          ccy: 'EUR',
          name: o.name,
          text: o.text,
          cat: o.cat,
          status: o.cat ? 'done' : 'review',
          importedAt: today,
          ...st
        });
      }
    ),
  bkCsv: () =>
    saveText(
      'Bank_' + today + '.csv',
      csv([
        ['Date', 'Amount', 'Currency', 'Paid to or from', 'IBAN', 'Details', 'Matched to', 'Category', 'Note', 'Source'],
        ...[...D.bank]
          .sort((a, b) => (a.date < b.date ? -1 : 1))
          .map(x => [
            x.date,
            n2(x.amount),
            x.ccy || 'EUR',
            x.name || '',
            x.iban || '',
            x.text || '',
            x.lbl || '',
            bcatL(x.cat),
            x.note || '',
            x.src || ''
          ])
      ])
    )
});
