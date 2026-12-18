/*
 * logistics/workwear.js
 * Workwear: each worker's sizes (jacket, T-shirt, trousers, boots), what was handed out to whom, and what workers asked
 * for. Office: handed-out log, requests, sizes of everyone and a count per size for ordering. Worker: "My workwear".
 * Collections: wsizes (one record per worker, id "sz-<workerId>"), workwear (one record per hand-out or request).
 */
// ---------- sizes and items ----------
const WW_TOP = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL'];
const WW_SZ = {
  jacket: ['Jacket', WW_TOP],
  tshirt: ['T-shirt', WW_TOP],
  trousers: ['Trousers', [...WW_TOP, ...['44', '46', '48', '50', '52', '54', '56', '58', '60', '62', '64']]],
  boots: ['Boots (EU)', Array.from({ length: 15 }, (_, i) => String(36 + i))]
};
const WW_ITEMS = [
  ['jacket', 'Jacket'],
  ['tshirt', 'T-shirt'],
  ['trousers', 'Work trousers'],
  ['boots', 'Safety boots'],
  ['hoodie', 'Hoodie / fleece'],
  ['hivis', 'Hi-vis vest'],
  ['gloves', 'Gloves'],
  ['helmet', 'Helmet'],
  ['glasses', 'Safety glasses'],
  ['other', 'Other']
];
// Which size an item takes from the worker's sizes card.
const WW_FROM = { jacket: 'jacket', hoodie: 'jacket', hivis: 'jacket', tshirt: 'tshirt', trousers: 'trousers', boots: 'boots' };
const WWS = {
  requested: ['Asked for', 'a'],
  given: ['Handed out', 'g'],
  returned: ['Returned', 'n'],
  cancelled: ['Cancelled', 'n']
};
const wwSt = r => `<span class="pill ${(WWS[r.status] || WWS.given)[1]}">${(WWS[r.status] || WWS.given)[0]}</span>`;
const wwItem = r => (r.item === 'other' ? r.itemName || 'Other' : (WW_ITEMS.find(x => x[0] === r.item) || [, r.item || '—'])[1]);
const wwSizes = wid => by('wsizes', 'sz-' + wid) || null;
const wwSizeFor = (wid, item) => (wwSizes(wid) || {})[WW_FROM[item]] || '';
const wwSizeFields = () =>
  Object.entries(WW_SZ).map(([k, [l, o]]) => ({ k, t: 'select', l, o: o.map(x => [x, x]), blank: 'Not set' }));
const wwSizeLine = s =>
  s && Object.keys(WW_SZ).some(k => s[k])
    ? Object.entries(WW_SZ)
        .map(([k, [l]]) => `${e(l)} <b>${e(s[k] || '—')}</b>`)
        .join(' · ')
    : '<span class="note">No sizes yet</span>';
const wwYear = r => String(r.givenOn || r.created || '').slice(0, 4) === today.slice(0, 4);

P.workwear = () => (S.role === 'worker' ? wwMine() : wwOffice());

function wwOffice() {
  const m = perm('workwear.edit');
  const tab = F.wwt || 'log';
  const asks = D.workwear.filter(r => r.status === 'requested').sort((a, b) => (a.created < b.created ? -1 : 1));
  const out = D.workwear.filter(r => r.status === 'given');
  const tabs = `<div class="tabs" role="tablist">${[
    ['log', 'Handed out'],
    ['sizes', 'Sizes']
  ]
    .map(
      ([k, l]) =>
        `<button role="tab" aria-selected="${tab === k}" class="${tab === k ? 'on' : ''}" data-a="wwTab" data-t="${k}">${l}</button>`
    )
    .join('')}</div>`;
  const top = head(
    'Workwear',
    `${pl(out.length, 'item', 'items')} with workers · ${pl(asks.length, 'request', 'requests')} waiting · ${eur(
      sum(
        D.workwear.filter(r => r.status !== 'cancelled' && r.status !== 'requested' && wwYear(r)),
        r => (+r.qty || 1) * (+r.cost || 0)
      )
    )} this year`,
    m ? `<button class="pri" data-a="wwGive">${ic('plus')}Hand out</button>` : ''
  );
  if (tab === 'sizes') return top + tabs + wwSizesTab(m);
  let L = D.workwear.filter(r => r.status !== 'requested');
  if (F.q) {
    const q = F.q.toLowerCase();
    L = L.filter(r => (wwItem(r) + ' ' + (r.size || '') + ' ' + wname(r.workerId)).toLowerCase().includes(q));
  }
  L.sort((a, b) => ((a.givenOn || a.created || '') < (b.givenOn || b.created || '') ? 1 : -1));
  const askCard = asks.length
    ? `<div class="card sec"><div class="ch"><h2>${ic('bell')} Asked for by workers</h2></div>` +
      tbl(
        ['Worker', 'Item', 'Size', '#Qty', 'Asked on', 'Note', ''],
        asks.map(
          r =>
            `<tr><td>${wlink(r.workerId)}</td><td>${e(wwItem(r))}</td><td><b>${e(r.size || '—')}</b></td><td class="num">${e(r.qty || 1)}</td><td>${fd(r.created)}</td><td>${e(r.note || '')}</td><td><div class="acts">${m ? `<button class="sm pri" data-a="wwGive" data-id="${e(r.id)}">Hand out</button><button class="sm" data-a="wwDecline" data-id="${e(r.id)}">Decline</button>` : ''}</div></td></tr>`
        )
      ) +
      `</div>`
    : '';
  return (
    top +
    tabs +
    askCard +
    `<div class="bar" style="margin:12px 0"><input type="search" placeholder="Search item, size or person" data-f="q" id="f-q" value="${e(F.q)}"></div>` +
    tbl(
      ['Worker', 'Item', 'Size', '#Qty', 'Handed out', '#Cost', 'Status', ''],
      L.map(
        r =>
          `<tr><td>${wlink(r.workerId)}</td><td><b>${e(wwItem(r))}</b>${r.note ? `<small>${e(r.note)}</small>` : ''}</td><td>${e(r.size || '—')}</td><td class="num">${e(r.qty || 1)}</td><td>${r.givenOn ? fd(r.givenOn) : '—'}${r.givenBy ? `<small>by ${e(r.givenBy)}</small>` : ''}</td><td class="num">${r.cost ? eur((+r.qty || 1) * +r.cost) : '—'}</td><td>${wwSt(r)}${r.returnedOn ? `<small>${fd(r.returnedOn)}</small>` : ''}</td><td><div class="acts">${m ? (r.status === 'given' ? `<button class="sm" data-a="wwBack" data-id="${e(r.id)}">Returned</button>` : '') + `<button class="sm" data-a="wwEdit" data-id="${e(r.id)}">Edit</button>` : ''}</div></td></tr>`
      ),
      'stack',
      'Nothing handed out yet'
    )
  );
}

function wwSizesTab(m) {
  const W = D.workers.filter(w => w.status !== 'inactive').sort((a, b) => wn(a).localeCompare(wn(b)));
  const miss = W.filter(w => !wwSizes(w.id)).length;
  // How many of each size, for ordering.
  const count = Object.entries(WW_SZ)
    .map(([k, [l, o]]) => {
      const c = {};
      W.forEach(w => {
        const v = (wwSizes(w.id) || {})[k];
        if (v) c[v] = (c[v] || 0) + 1;
      });
      const parts = o.filter(x => c[x]).map(x => `${e(x)} <b>×${c[x]}</b>`);
      return `<div><div><div class="t">${e(l)}</div><small>${parts.length ? parts.join(' · ') : 'No sizes yet'}</small></div></div>`;
    })
    .join('');
  return (
    `<div class="card sec"><div class="ch"><h2>Sizes to order</h2><small class="note">Active workers${miss ? ` · ${miss} without sizes` : ''}</small></div><div class="list">${count}</div></div>` +
    tbl(
      ['Worker', ...Object.values(WW_SZ).map(x => x[0]), 'Updated', ''],
      W.map(w => {
        const s = wwSizes(w.id);
        return `<tr><td>${wlink(w.id)}${!s && w.sizes ? `<small>Before: ${e(w.sizes)}</small>` : ''}</td>${Object.keys(WW_SZ)
          .map(k => `<td>${s && s[k] ? `<b>${e(s[k])}</b>` : '<span class="note">—</span>'}</td>`)
          .join(
            ''
          )}<td>${s && s.updated ? fd(s.updated) + (s.by ? `<small>by ${e(s.by)}</small>` : '') : '—'}</td><td><div class="acts">${m ? `<button class="sm" data-a="wwSizes" data-w="${e(w.id)}">Edit</button>` : ''}</div></td></tr>`;
      }),
      'stack',
      'No workers yet'
    )
  );
}

function wwMine() {
  const w = by('workers', S.id);
  if (!w) return head('My workwear', '');
  const s = wwSizes(w.id);
  const L = D.workwear
    .filter(r => r.workerId === w.id)
    .sort((a, b) => ((a.givenOn || a.created || '') < (b.givenOn || b.created || '') ? 1 : -1));
  return (
    head(
      'My workwear',
      'Your sizes and the workwear you were given',
      `<button class="pri" data-a="wwAsk">${ic('plus')}Ask for workwear</button>`
    ) +
    `<div class="card sec"><div class="ch"><h2>My sizes</h2><button class="sm" data-a="wwSizes" data-w="${e(w.id)}">${s ? 'Change my sizes' : 'Choose my sizes'}</button></div>${
      s
        ? `<dl class="dl">${Object.entries(WW_SZ)
            .map(([k, [l]]) => `<dt>${e(l)}</dt><dd>${e(s[k] || '—')}</dd>`)
            .join('')}</dl>`
        : '<p class="note">Choose your sizes so the office orders the right workwear for you.</p>'
    }</div>` +
    `<div class="sec"><h2>What I asked for and was given</h2>` +
    tbl(
      ['Item', 'Size', '#Qty', 'Date', 'Status', ''],
      L.map(
        r =>
          `<tr><td><b>${e(wwItem(r))}</b>${r.note ? `<small>${e(r.note)}</small>` : ''}</td><td>${e(r.size || '—')}</td><td class="num">${e(r.qty || 1)}</td><td>${fd(r.givenOn || r.created)}</td><td>${wwSt(r)}</td><td><div class="acts">${r.status === 'requested' ? `<button class="sm" data-a="wwCancel" data-id="${e(r.id)}">Cancel</button>` : ''}</div></td></tr>`
      ),
      'stack',
      'No workwear yet'
    ) +
    `</div>`
  );
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  wwTab: d => {
    F.wwt = d.t;
    render();
  },
  wwSizes: d => {
    const wid = d.w;
    const cur = wwSizes(wid);
    form(S.role === 'worker' ? 'My sizes' : 'Sizes · ' + wname(wid), wwSizeFields(), cur || {}, o =>
      put('wsizes', {
        ...(cur || {}),
        ...o,
        id: 'sz-' + wid,
        workerId: wid,
        updated: today,
        by: S.role === 'worker' ? 'worker' : whoName()
      })
    );
  },
  wwAsk: () => {
    const wid = S.id;
    form(
      'Ask for workwear',
      [
        { k: 'item', t: 'select', l: 'Item', o: WW_ITEMS, req: 1 },
        { k: 'itemName', l: 'If other, what', hint: 'Only for “Other”' },
        { k: 'size', l: 'Size', hint: 'Leave empty to use the size on your sizes card' },
        { k: 'qty', t: 'number', l: 'How many', d: 1 },
        { k: 'note', t: 'textarea', l: 'Note', full: 1, ph: 'For example: old jacket is torn' }
      ],
      {},
      o => {
        const qty = Math.max(1, Math.min(20, Math.round(+o.qty || 1)));
        put('workwear', {
          id: uid('ww'),
          workerId: wid,
          item: o.item,
          itemName: o.item === 'other' ? o.itemName || '' : '',
          size: o.size || wwSizeFor(wid, o.item),
          qty,
          note: o.note || '',
          status: 'requested',
          created: today
        });
        toast('Sent to the office');
      }
    );
  },
  wwCancel: d => {
    const r = by('workwear', d.id);
    if (r && r.status === 'requested') put('workwear', { ...r, status: 'cancelled' });
  },
  wwDecline: d => {
    const r = by('workwear', d.id);
    if (r) put('workwear', { ...r, status: 'cancelled', givenBy: whoName() });
  },
  // Hand out: new, or from a worker's request (d.id).
  wwGive: d => {
    const req = d.id ? by('workwear', d.id) : null;
    const fields = [
      { k: 'workerId', t: 'select', l: 'Give to', o: wOpts(), req: 1 },
      { k: 'item', t: 'select', l: 'Item', o: WW_ITEMS, req: 1 },
      { k: 'itemName', l: 'If other, what' },
      { k: 'size', l: 'Size', hint: 'Leave empty to use the size on the worker’s sizes card' },
      { k: 'qty', t: 'number', l: 'How many', d: 1 },
      { k: 'givenOn', t: 'date', l: 'Date', d: today, req: 1 },
      { k: 'cost', t: 'number', l: 'Cost each €' },
      { k: 'note', t: 'textarea', l: 'Note', full: 1 }
    ];
    form(req ? 'Hand out · ' + wname(req.workerId) : 'Hand out workwear', fields, req || {}, o => {
      const qty = Math.max(1, Math.round(+o.qty || 1));
      put('workwear', {
        ...(req || {}),
        ...o,
        id: req ? req.id : uid('ww'),
        itemName: o.item === 'other' ? o.itemName || '' : '',
        size: o.size || wwSizeFor(o.workerId, o.item),
        qty,
        status: 'given',
        givenBy: whoName(),
        created: (req && req.created) || today
      });
      toast(wwItem(o) + ' handed out to ' + wname(o.workerId));
    });
  },
  wwEdit: d => {
    const r = by('workwear', d.id);
    form(
      'Edit · ' + wwItem(r),
      [
        { k: 'item', t: 'select', l: 'Item', o: WW_ITEMS, req: 1 },
        { k: 'itemName', l: 'If other, what' },
        { k: 'size', l: 'Size' },
        { k: 'qty', t: 'number', l: 'How many' },
        { k: 'givenOn', t: 'date', l: 'Handed out' },
        { k: 'cost', t: 'number', l: 'Cost each €' },
        { k: 'status', t: 'select', l: 'Status', o: Object.entries(WWS).map(([k, v]) => [k, v[0]]) },
        { k: 'returnedOn', t: 'date', l: 'Returned on' },
        { k: 'note', t: 'textarea', l: 'Note', full: 1 }
      ],
      r,
      o => put('workwear', { ...r, ...o }),
      delBtn('workwear', r.id)
    );
  },
  wwBack: d => {
    const r = by('workwear', d.id);
    put('workwear', { ...r, status: 'returned', returnedOn: today });
    toast(wwItem(r) + ' returned');
  }
});
