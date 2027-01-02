/*
 * budgets/variations-orders-claims.js
 * Variations, purchase orders, claims and retention inside a project budget.
 */
// variations and extra works
const VST = { quoted: ['Quoted', 'b'], approved: ['Approved', 'g'], rejected: ['Rejected', 'n'] };
const hoTodo = () => {
  if (S.role !== 'client' || isSite()) return '';
  const L = D.projects.filter(p => okP(p.id) && ((p.hoSentOn && !p.handover) || (p.finSentOn && !p.finalSign)));
  return L.map(p => {
    const fin = !!p.handover;
    return `<div class="card todo"><div class="ch"><h2>${ic('alert')} ${fin ? 'Final sign-off waiting' : 'Handover waiting for you'}</h2><button class="sm pri" data-a="hoGo" data-id="${e(p.id)}">Open</button></div><p class="note" style="margin:6px 0 0">${e(p.name)} · ${fin ? 'the defects period is complete and all snags are closed' : 'please check the handover pack and accept it'}</p></div>`;
  }).join('');
};
const cvTodo = () => {
  if (S.role !== 'client' || isSite() || !perm('cvar')) return '';
  const w = D.variations.filter(v => okP(v.projectId) && v.sentOn && v.status === 'quoted');
  return w.length
    ? `<div class="card todo"><div class="ch"><h2>${ic('alert')} ${w.length} variation${w.length > 1 ? 's' : ''} to approve</h2><button class="sm pri" data-a="go" data-p="cvar">Review and sign</button></div><div class="list">${w.map(v => `<div><div><div class="t">V${e(String(v.no))} · ${e(v.title)}</div><small>${e(by('projects', v.projectId)?.name || '')} · sent ${fd(v.sentOn)}</small></div><b>${eur(varVal(v))}</b></div>`).join('')}</div></div>`
    : '';
};
const varsOf = pid => D.variations.filter(v => v.projectId === pid).sort((a, b) => (+a.no || 0) - (+b.no || 0));
const varInv = v => D.invoices.find(i => i.varId === v.id);
const varVal = v => (v.billing === 'hourly' ? (+v.hours || 0) * (+v.rate || 0) : +v.value || 0);
const seeVal = () => S.role !== 'client' && perm('see.billrates');
function pValue(p) {
  const cv = +p.contractValue || 0;
  const ap = sum(
    varsOf(p.id).filter(v => v.status === 'approved'),
    varVal
  );
  const g = progOf(p.id);
  const sf = secFin(p);
  const pc = Math.max(0, Math.min(100, sf && sf.T.val ? (sf.T.earned / sf.T.val) * 100 : g.act || 0));
  const earned = (cv * pc) / 100;
  const cl = claimsOf(p.id)
    .filter(i => i.status !== 'draft')
    .pop();
  const claimed = cl ? sum(cl.lines || [], l => ((+l.value || 0) * (+l.pct || 0)) / 100) : 0;
  return {
    cv,
    ap,
    tot: cv + ap,
    earned,
    claimed,
    toClaim: Math.max(0, earned - claimed),
    left: Math.max(0, cv - earned),
    pct: pc
  };
}
function pValCard(p) {
  if (!seeVal()) return '';
  const v = pValue(p);
  const ed = perm('budget.edit');
  if (!v.cv)
    return `<div class="card pgv0"><div><b>Contract value not set</b><small>Add what the client pays for this project to see how much is earned and claimed.</small></div>${ed ? `<button class="pri" data-a="pvSet" data-id="${e(p.id)}">Add contract value</button>` : ''}</div>`;
  const cp = v.cv ? Math.min(100, (v.claimed / v.cv) * 100) : 0;
  return `<div class="card pgv"><dl><div><dt>Contract value</dt><dd>${eur(v.cv)}</dd>${v.ap ? `<small>+ ${eur(v.ap)} approved variations</small>` : ed ? `<small><button class="link" data-a="pvSet" data-id="${e(p.id)}">Change</button></small>` : ''}</div><div><dt>Earned so far</dt><dd>${eur(v.earned)}</dd><small>${Math.round(v.pct)}% of the value</small></div><div><dt>Claimed</dt><dd>${eur(v.claimed)}</dd><small>${v.toClaim >= 1 ? eur(v.toClaim) + ' ready to claim' : 'Up to date'}</small></div><div><dt>Still to earn</dt><dd>${eur(v.left)}</dd><small>${Math.round(100 - v.pct)}% of the work left</small></div></dl><div class="track" title="Earned ${Math.round(v.pct)}% · claimed ${Math.round(cp)}%"><i style="width:${v.pct}%"></i>${v.claimed ? `<s style="left:${cp}%" title="Claimed"></s>` : ''}</div></div>`;
}
function varBlock(p) {
  const L = varsOf(p.id);
  const ed = perm('budget.edit'),
    fin = perm('invoices.manage');
  const ap = L.filter(v => v.status === 'approved');
  const cv = +p.contractValue || 0;
  const row = v => {
    const iv = varInv(v);
    const val = varVal(v);
    const st = VST[v.status] || VST.quoted;
    const mg = val - (+v.cost || 0);
    return `<tr><td><button class="link" data-a="vOpen" data-id="${e(v.id)}"><b>V${e(String(v.no || ''))} · ${e(v.title)}</b></button><small>${fd(v.date)}${v.ref ? ' · client ref. ' + e(v.ref) : ''}${v.sectionId ? ' · section: ' + e(secsOf(p).find(x => x.id === v.sectionId)?.name || '') : ''}</small></td><td>${v.billing === 'hourly' ? `Hourly<small>${num(+v.hours || 0)} h × ${eur(+v.rate || 0)}</small>` : 'Fixed price'}</td><td class="num"><b>${eur(val)}</b></td><td class="num">${v.cost ? eur(+v.cost) : '—'}</td><td class="num"><b class="${mg < 0 ? 'neg' : ''}">${v.cost ? eur(mg) : '—'}</b></td><td>${vrPill(v)}${v.clientSign ? `<small>${v.clientSign.ok ? 'Signed' : 'Declined'} by ${e(v.clientSign.name)}, ${fd(String(v.clientSign.at || '').slice(0, 10))}</small>${v.clientNote ? `<small>“${e(v.clientNote)}”</small>` : ''}` : v.sentOn && v.status === 'quoted' ? `<small>sent ${fd(v.sentOn)}</small>` : ''}${iv ? `<small>${iv.status === 'draft' ? 'Invoice draft' : 'Invoiced'} ${e(iv.number)}</small>` : ''}</td><td><div class="acts">${ed && v.status === 'quoted' && !v.sentOn ? `<button class="sm pri" data-a="varSend" data-id="${e(v.id)}">Send to client</button>` : ''}${ed && v.status === 'quoted' ? `<button class="sm" data-a="varSt" data-id="${e(v.id)}" data-s="approved" title="Signed on paper or by email">Approved</button><button class="sm" data-a="varSt" data-id="${e(v.id)}" data-s="rejected">Rejected</button>` : ''}${ed && v.status === 'approved' && !v.sectionId ? `<button class="sm" data-a="varSec" data-id="${e(v.id)}">Add as section</button>` : ''}${fin && v.status === 'approved' && !iv ? `<button class="sm" data-a="varInvoice" data-id="${e(v.id)}">Invoice</button>` : ''}${ed ? `<button class="sm" data-a="varEdit" data-id="${e(v.id)}">Edit</button>` : ''}</div></td></tr>`;
  };
  const apv = sum(ap, varVal),
    qv = sum(
      L.filter(v => v.status === 'quoted'),
      varVal
    ),
    inv = sum(
      L.filter(v => varInv(v) && varInv(v).status !== 'draft'),
      varVal
    );
  return `<div class="sec"><div class="phh"><h2>Variations and extra works</h2><span class="note">${cv ? `Contract ${eur(cv)} + approved ${eur(apv)} = <b>${eur(cv + apv)}</b>` : `${L.length} recorded`}</span>${ed ? `<button class="sm pri" data-a="varEdit" data-p="${e(p.id)}" style="margin-left:auto">${ic('plus')}Add variation</button>` : ''}</div>
 ${L.length ? `<div class="grid k3 vk">${kpi('Approved', eur(apv), `${ap.length} variation${ap.length === 1 ? '' : 's'}`, 0, 'check')}${kpi('Waiting for the client', eur(qv), `${L.filter(v => v.status === 'quoted').length} quoted`, 0, 'clock')}${kpi('Invoiced', eur(inv), 'sent to the client', 0, 'receipt')}</div>` + tbl(['Variation', 'Charged', '#Value', '#Est. cost', '#Margin', 'Status', ''], L.map(row), 'stack') : `<div class="card"><p class="note">Record extra work the client asks for: quote it, mark it approved, then add it as a section to track spend, or invoice it. Hourly extras use the client hourly rate.</p></div>`}</div>`;
}
function varForm(cur, pid) {
  const p = by('projects', cur ? cur.projectId : pid);
  const no = cur ? cur.no : Math.max(0, ...varsOf(p.id).map(v => +v.no || 0)) + 1;
  form(
    cur ? `Edit variation V${cur.no}` : 'Add variation',
    [
      { k: 'title', l: 'What is the extra work?', req: 1, full: 1 },
      { k: 'desc', t: 'textarea', l: 'Description for the client (what is included)', full: 1 },
      { k: 'ref', l: 'Client instruction or reference' },
      { k: 'date', t: 'date', l: 'Date raised', d: today },
      {
        k: 'billing',
        t: 'select',
        l: 'How is it charged?',
        o: [
          ['fixed', 'Fixed price'],
          ['hourly', 'By the hour']
        ]
      },
      { k: 'value', t: 'number', l: 'Quoted value € (fixed price)' },
      { k: 'hours', t: 'number', l: 'Hours (by the hour)' },
      { k: 'rate', t: 'number', l: 'Client rate €/h (by the hour)', d: +p.rate || '' },
      { k: 'cost', t: 'number', l: 'Our estimated cost €' },
      ...(cur && cur.clientSign
        ? []
        : [{ k: 'status', t: 'select', l: 'Status', o: Object.entries(VST).map(([k, v]) => [k, v[0]]) }]),
      { k: 'note', l: 'Internal notes (the client never sees these)', full: 1 }
    ],
    cur || { billing: 'fixed', status: 'quoted', rate: +p.rate || '' },
    o => {
      if (cur && cur.clientSign) o.status = cur.status;
      put('variations', {
        ...(cur || {}),
        ...o,
        projectId: p.id,
        no,
        id: cur ? cur.id : uid('vr'),
        approvedOn: o.status === 'approved' ? cur?.approvedOn || today : ''
      });
      toast(cur ? 'Variation saved' : `V${no} added`);
    },
    cur && !cur.clientSign ? delBtn('variations', cur.id) : ''
  );
}
// purchase orders (committed costs)
const POST = {
  ordered: ['Ordered', 'b'],
  delivered: ['Delivered', 'a'],
  invoiced: ['Bill received', 'g'],
  cancelled: ['Cancelled', 'n']
};
function poBlock(p) {
  const L = D.pos.filter(o => o.projectId === p.id).sort((a, b) => ((a.date || '') < (b.date || '') ? 1 : -1));
  const cm = perm('costs.manage');
  const open = L.filter(poOpen);
  const row = o => {
    const st = POST[o.status] || POST.ordered;
    return `<tr><td><b>${e(o.no || '')} · ${e(o.supplier)}</b><small>${e(o.desc || '')}</small></td><td>${e(secsOf(p).find(x => x.id === o.sectionId)?.name || 'Site overhead')}</td><td>${fd(o.date)}${o.due ? `<small>delivery ${fd(o.due)}</small>` : ''}</td><td class="num"><b>${eur(+o.value || 0)}</b></td><td><span class="pill ${st[1]}">${st[0]}</span></td><td><div class="acts">${cm && o.status === 'ordered' ? `<button class="sm" data-a="poSt" data-id="${e(o.id)}" data-s="delivered">Delivered</button>` : ''}${cm && poOpen(o) ? `<button class="sm pri" data-a="poBill" data-id="${e(o.id)}">Bill received</button>` : ''}${cm ? `<button class="sm" data-a="poEdit" data-id="${e(o.id)}">Edit</button>` : ''}</div></td></tr>`;
  };
  return `<div class="sec"><div class="phh"><h2>Committed costs</h2><span class="note">${open.length ? `${eur(sum(open, o => +o.value || 0))} ordered and not billed yet, on ${open.length} order${open.length === 1 ? '' : 's'}` : 'Purchase orders not billed yet count as committed spend'}</span>${cm ? `<button class="sm pri" data-a="poEdit" data-p="${e(p.id)}" style="margin-left:auto">${ic('plus')}Add order</button>` : ''}</div>
 ${L.length ? tbl(['Order', 'Section', 'Ordered', '#Value', 'Status', ''], L.map(row), 'stack') : `<div class="card"><p class="note">Add purchase orders for materials and services when you place them. Until the bill arrives they count as committed spend on the section and in the forecast.</p></div>`}</div>`;
}
function poForm(cur, pid) {
  const p = by('projects', cur ? cur.projectId : pid);
  const n = D.pos.filter(o => o.projectId === p.id).length + 1;
  form(
    cur ? 'Edit order ' + (cur.no || '') : 'Add purchase order',
    [
      { k: 'supplier', l: 'Supplier', req: 1 },
      { k: 'no', l: 'Order number', d: 'PO-' + String(n).padStart(3, '0') },
      { k: 'desc', l: 'What was ordered', full: 1 },
      { k: 'sectionId', t: 'select', l: 'Section', o: secsOf(p).map(x => [x.id, x.name]), blank: 'Site overhead (no section)' },
      { k: 'value', t: 'number', l: 'Order value € (without VAT)', req: 1 },
      { k: 'date', t: 'date', l: 'Ordered on', d: today },
      { k: 'due', t: 'date', l: 'Expected delivery' },
      {
        k: 'status',
        t: 'select',
        l: 'Status',
        o: Object.entries(POST)
          .filter(([k]) => k !== 'invoiced' || cur)
          .map(([k, v]) => [k, v[0]])
      }
    ],
    cur || { status: 'ordered' },
    o => {
      put('pos', { ...(cur || {}), ...o, projectId: p.id, id: cur ? cur.id : uid('po') });
      toast(cur ? 'Order saved' : 'Order added');
    },
    cur ? delBtn('pos', cur.id) : ''
  );
}
// claims, certificates, payments and retention
function claimPay(p) {
  const L = claimsOf(p.id).filter(i => i.status !== 'draft');
  const rows = L.map(i => {
    const c = invCalc(i);
    const cert = i.certified != null && i.certified !== '' ? +i.certified : c.sub;
    const ret = r2((cert * (+i.retention || 0)) / 100);
    const vr = +i.vatRate || 0;
    const dueAmt = r2((cert - ret) * (1 + vr / 100));
    const paid = i.paidAmt != null && i.paidAmt !== '' ? +i.paidAmt : i.status === 'paid' ? dueAmt : 0;
    const out = r2(dueAmt - paid);
    return { i, c, cert, ret, dueAmt, paid, out, od: out > 0.5 && i.due && i.due < today };
  });
  const held = sum(rows, x => x.ret),
    rel = +p.retPaid || 0;
  const half = r2(held / 2);
  const R_ = [
    ['first half', 'retDue1', half, rel >= half - 0.5],
    ['second half', 'retDue2', r2(held - half), rel >= held - 0.5]
  ].map(([l, k, amt, ok]) => ({ l, d: p[k] || '', amt, ok, od: !ok && p[k] && p[k] < today }));
  return { rows, held, rel, bal: r2(held - rel), rels: R_ };
}
function claimBlock(p) {
  const cx = claimPay(p);
  const fin = perm('invoices.manage');
  if (!cx.rows.length && !cx.held) return '';
  const row = x =>
    `<tr><td><b>Claim ${e(String(x.i.claimNo || ''))}</b><small>${e(x.i.number)} · ${fd(x.i.issued)}</small></td><td class="num">${eur(x.c.sub)}</td><td class="num">${eur(x.cert)}${x.i.certOn ? `<small>${fd(x.i.certOn)}</small>` : ''}</td><td class="num">${eur(x.ret)}</td><td class="num">${eur(x.dueAmt)}<small>due ${fd(x.i.due)}</small></td><td class="num">${eur(x.paid)}${x.i.paidOn ? `<small>${fd(x.i.paidOn)}</small>` : ''}</td><td class="num"><b class="${x.od ? 'neg' : ''}">${x.out > 0.5 ? eur(x.out) : '—'}</b></td><td>${x.out <= 0.5 ? '<span class="pill g">Paid</span>' : x.od ? '<span class="pill r">Overdue</span>' : x.paid > 0 ? '<span class="pill a">Part paid</span>' : '<span class="pill b">Waiting</span>'}</td><td><div class="acts">${fin ? `<button class="sm" data-a="clPay" data-id="${e(x.i.id)}">Record</button>` : ''}</div></td></tr>`;
  const T = cx.rows;
  const tot = `<tr class="tot"><td><b>All claims</b></td><td class="num">${eur(sum(T, x => x.c.sub))}</td><td class="num">${eur(sum(T, x => x.cert))}</td><td class="num">${eur(cx.held)}</td><td class="num">${eur(sum(T, x => x.dueAmt))}</td><td class="num">${eur(sum(T, x => x.paid))}</td><td class="num"><b>${eur(sum(T, x => Math.max(0, x.out)))}</b></td><td></td><td></td></tr>`;
  const relCard = `<div class="card rtc"><div><small>Retention held by the client</small><b>${eur(cx.bal)}</b><small>${eur(cx.held)} held${cx.rel ? `, ${eur(cx.rel)} paid back` : ''}</small></div>${cx.rels.map(x => `<div><small>Release, ${x.l}</small><b>${eur(x.amt)}</b><small>${x.ok ? '<span class="pill g">Paid back</span>' : x.d ? (x.od ? `<span class="pill r">Due ${fd(x.d)}</span>` : `due ${fd(x.d)}`) : 'date not set'}</small></div>`).join('')}${fin ? `<button class="sm" data-a="retEdit" data-id="${e(p.id)}">Retention dates</button>` : ''}</div>`;
  return (
    `<div class="sec"><div class="phh"><h2>Claims, payments and retention</h2><span class="note">Claimed, certified by the client, paid, and the retention they hold back</span></div>${relCard}` +
    tbl(
      ['Claim', '#This claim', '#Certified', '#Retention', '#Due incl. VAT', '#Paid', '#Outstanding', 'Status', ''],
      [...T.map(row), tot],
      'stack'
    ) +
    `</div>`
  );
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  varEdit: d => varForm(d.id ? by('variations', d.id) : null, d.p),
  varSt: async d => {
    const v = by('variations', d.id);
    if (!v) return;
    await put('variations', { ...v, status: d.s, approvedOn: d.s === 'approved' ? today : '' });
    toast(`V${v.no} ${d.s === 'approved' ? 'approved' : 'marked as rejected'}`);
  },
  varSec: async d => {
    const v = by('variations', d.id);
    const p = by('projects', v.projectId);
    if (!v || !p) return;
    const sid = uid('sc');
    const val = varVal(v);
    await put('projects', {
      ...p,
      sections: [
        ...secsOf(p),
        {
          id: sid,
          name: `Variation ${v.no}: ${v.title}`,
          value: val,
          budget: +v.cost || 0,
          hours: v.billing === 'hourly' ? +v.hours || 0 : 0,
          phase: '',
          done: 0
        }
      ]
    });
    await put('variations', { ...v, sectionId: sid });
    toast(`V${v.no} added as a section`);
  },
  varInvoice: d => {
    const v = by('variations', d.id);
    const p = by('projects', v.projectId);
    if (!v || !p) return;
    IE = invNewDraft({ clientId: p.clientId, projectId: p.id, period: thisMonth, kind: 'items' });
    IE.varId = v.id;
    IE.lines =
      v.billing === 'hourly'
        ? [{ desc: `Variation V${v.no}: ${v.title}`, qty: +v.hours || 0, unit: 'h', price: +v.rate || 0 }]
        : [
            {
              desc: `Variation V${v.no}: ${v.title}${v.ref ? ' (ref. ' + v.ref + ')' : ''}`,
              qty: 1,
              unit: '',
              price: +v.value || 0
            }
          ];
    ieRender();
  },
  poEdit: d => poForm(d.id ? by('pos', d.id) : null, d.p),
  poSt: async d => {
    const o = by('pos', d.id);
    if (!o) return;
    await put('pos', { ...o, status: d.s });
    toast(`${o.no || 'Order'} marked as delivered`);
  },
  poBill: d => {
    const o = by('pos', d.id);
    if (!o) return;
    form(
      `Bill for ${o.no || 'order'} · ${o.supplier}`,
      [
        { k: 'amount', t: 'number', l: 'Bill amount € (without VAT)', req: 1 },
        { k: 'ref', l: 'Bill number' },
        { k: 'date', t: 'date', l: 'Bill date', d: today },
        { k: 'due', t: 'date', l: 'Due', d: addDays(today, 30) },
        {
          k: 'vatRate',
          t: 'select',
          l: 'VAT',
          o: [
            ['21', '21%'],
            ['9', '9%'],
            ['5', '5%'],
            ['0', '0%'],
            ['rc', 'Reverse charge']
          ]
        }
      ],
      { amount: +o.value || 0, vatRate: '21' },
      async f => {
        const id = uid('c');
        await put('costs', {
          id,
          category: 'Materials',
          supplier: o.supplier,
          ref: f.ref || o.no || '',
          date: f.date,
          due: f.due,
          amount: +f.amount || 0,
          vatRate: f.vatRate,
          status: 'unpaid',
          projectId: o.projectId,
          sectionId: o.sectionId || '',
          poId: o.id
        });
        await put('pos', { ...o, status: 'invoiced', costId: id });
        toast('Bill added, the order is no longer committed');
      }
    );
  },
  clPay: d => {
    const i = by('invoices', d.id);
    if (!i) return;
    const c = invCalc(i);
    form(
      `Claim ${i.claimNo || ''} · ${i.number}`,
      [
        { k: 'certified', t: 'number', l: `Certified by the client € (claimed ${eur(c.sub)}, before retention)` },
        { k: 'certOn', t: 'date', l: 'Certified on' },
        { k: 'paidAmt', t: 'number', l: 'Paid to us so far € (incl. VAT)' },
        { k: 'paidOn', t: 'date', l: 'Last payment on' }
      ],
      {
        certified: i.certified ?? c.sub,
        certOn: i.certOn || '',
        paidAmt: i.paidAmt ?? (i.status === 'paid' ? '' : ''),
        paidOn: i.paidOn || ''
      },
      async o => {
        const cert = +o.certified || 0;
        const dueAmt = r2((cert - (cert * (+i.retention || 0)) / 100) * (1 + (+i.vatRate || 0) / 100));
        const paid = +o.paidAmt || 0;
        const full = paid >= dueAmt - 0.5;
        await put('invoices', {
          ...i,
          certified: cert,
          certOn: o.certOn,
          paidAmt: paid,
          paidOn: o.paidOn || (paid ? today : ''),
          status: full ? 'paid' : i.status === 'paid' ? 'sent' : i.status,
          history: [
            ...(i.history || []),
            { at: new Date().toISOString(), by: whoName(), what: `Recorded certificate ${eur(cert)} and payments ${eur(paid)}` }
          ]
        });
        toast(full ? 'Claim marked as paid' : 'Saved');
      }
    );
  },
  retEdit: d => {
    const p = by('projects', d.id);
    form(
      'Retention · ' + p.name,
      [
        { k: 'retDue1', t: 'date', l: 'First half due back (usually at completion)' },
        { k: 'retDue2', t: 'date', l: 'Second half due back (end of the defects period)' },
        { k: 'retPaid', t: 'number', l: 'Retention paid back to us so far €' }
      ],
      p,
      o => {
        put('projects', { ...p, ...o });
        toast('Retention saved');
      }
    );
  }
});
