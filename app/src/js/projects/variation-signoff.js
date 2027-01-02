/*
 * projects/variation-signoff.js
 * Variations: the client's sign-off.
 */
// ---------- variations: client sign-off ----------
const varClientSigners = p => D.cusers.filter(u => u.clientId === p.clientId && u.role !== 'site');
function vDoc(v, forFile) {
  const p = by('projects', v.projectId) || {};
  const c = by('clients', p.clientId) || {};
  const co = COMP(coOf(p));
  const nm = co.name || (BR().name && BR().name + ' Engineering') || 'GTGlobal Engineering';
  const ln = (...a) => a.filter(Boolean).map(e).join('<br>');
  const cv = +p.contractValue || 0;
  const prev = sum(
    varsOf(p.id).filter(x => x.status === 'approved' && x.id !== v.id && (+x.no || 0) < (+v.no || 0)),
    varVal
  );
  const val = varVal(v);
  const cs = v.clientSign;
  const meta = [
    ['Raised', fd(v.date)],
    ['Your reference', v.ref],
    ['Sent for approval', v.sentOn ? fd(v.sentOn) : '']
  ].filter(m => m[1] && m[1] !== '—');
  const tr = (l, x, cl = '') => `<tr class="${cl}"><td>${l}</td><td class="am">${x}</td></tr>`;
  return `<article class="ivd"><header class="ih"><div class="ifrom"><img class="ilogo" src="${logoSrc(forFile)}" alt=""><div><b>${e(nm)}</b><span>${e(co.tagline || 'Electrical engineering and workforce')}</span></div></div><div class="it"><h1>Variation</h1><div class="no">V${e(String(v.no || ''))}</div><div class="sub">${v.status === 'approved' ? 'Approved' : v.status === 'rejected' ? 'Declined' : 'For your approval'}</div></div></header><div class="rule"></div>
 <section class="parties"><div><h4>From</h4><b>${e(nm)}</b><p>${ln(co.address)}${co.code ? `<br>Company code ${e(co.code)}` : ''}</p></div><div><h4>Client</h4><b>${e(c.name || '')}</b><p>${ln(c.address)}${c.code ? `<br>Company code ${e(c.code)}` : ''}</p></div><div><dl class="meta">${meta.map(([a, b]) => `<dt>${a}</dt><dd>${e(b)}</dd>`).join('')}</dl></div></section>
 <div class="proj"><span><b>${e(p.name || '')}</b>${p.site ? ` · ${e(p.site)}` : ''}</span>${c.contractNo ? `<span>Contract ${e(c.contractNo)}</span>` : ''}</div>
 <div class="tw"><table><thead><tr><th>Extra work</th><th class="am">Quantity</th><th class="am">Price</th><th class="am">Amount</th></tr></thead><tbody><tr><td>${e(v.title)}${v.desc ? `<small>${e(v.desc).replace(/\n/g, '<br>')}</small>` : ''}</td><td class="am">${v.billing === 'hourly' ? num(+v.hours || 0) + ' h' : '1'}</td><td class="am">${v.billing === 'hourly' ? eur(+v.rate || 0) + '/h' : eur(val)}</td><td class="am">${eur(val)}</td></tr></tbody></table></div>
 <div class="tot"><table><tbody>${cv ? tr('Original contract value', eur(cv)) + (prev ? tr('Variations approved before this one', eur(prev)) : '') : ''}${tr('This variation, excl. VAT', eur(val), 'sb')}${cv ? tr('Contract value after this variation', eur(cv + prev + val), 'due') : ''}</tbody></table></div>
 <section class="pay"><div class="bank"><h4>${cs ? (cs.ok ? 'Approved and signed for the client' : 'Declined by the client') : 'Approval'}</h4>${cs ? `<dl class="meta"><dt>Name</dt><dd>${e(cs.name)}</dd><dt>Date</dt><dd>${fd(String(cs.at || '').slice(0, 10))} ${e(String(cs.at || '').slice(11, 16))} UTC</dd>${cs.value != null ? `<dt>Value signed</dt><dd>${eur(+cs.value || 0)}</dd>` : ''}</dl>${String(cs.sig || '').startsWith('data:image/png') ? `<img class="vsig" src="${e(cs.sig)}" alt="Signature">` : ''}${v.clientNote ? `<p>“${e(v.clientNote)}”</p>` : ''}` : v.status === 'approved' ? `<p>Approved on ${fd(v.approvedOn)}.</p>` : `<p>Approve and sign this online in the GTG client portal, or sign a printed copy here.</p><div class="qsign"><p>Name</p><p>Signature</p><p>Date</p></div>`}</div>
 <div class="terms"><p>The work is added to the contract on the same terms. It is invoiced with the next claim${v.billing === 'hourly' ? ', by the hours worked' : ''}.</p></div></section>
 <footer class="if"><span>${e(nm)}</span><span>${[co.email, co.phone, co.web].filter(Boolean).map(e).join(' · ')}</span></footer></article>`;
}
function vView(v) {
  if (typeof v === 'string') v = by('variations', v);
  if (!v) return;
  const cli = S.role === 'client';
  const can = cli && !isSite() && v.status === 'quoted' && v.sentOn;
  modal(
    `<div class="ivwrap">${vDoc(v)}</div>${
      can
        ? `<form id="cvf" class="cvf noprint" data-id="${e(v.id)}"><h3>Your answer</h3><label>Your full name<input name="who" required value="${e(CU()?.name || '')}" autocomplete="name"></label><div><div class="ch"><b style="font-size:13px">Signature</b><button type="button" class="sm" data-a="sigClear">Clear</button></div><canvas id="sig" width="560" height="170" aria-label="Draw your signature"></canvas></div>
 <label class="chk"><input type="checkbox" name="agree"> I approve this extra work for ${eur(varVal(v))} excl. VAT, added to the contract</label><label>Comment for the team (needed if you say no)<textarea name="note" rows="2"></textarea></label>
 <div class="foot"><button type="button" data-a="close">Not now</button><button type="button" class="no" data-a="cvNo" data-id="${e(v.id)}">Say no</button><button class="pri" type="submit">${ic('check')}Approve and sign</button></div></form>`
        : `<div class="ivbar noprint">${cli ? '' : vrPill(v)}<span class="sp"></span><button data-a="vDl" data-id="${e(v.id)}">${ic('down')}Download</button><button data-a="invPrint">${ic('print')}Print or PDF</button><button class="pri" data-a="close">Close</button></div>`
    }`,
    'inv'
  );
  if (can) sigInit($('#sig'));
}
function sigInit(c) {
  if (!c) return;
  const x = c.getContext('2d');
  x.lineWidth = 2.4;
  x.lineCap = 'round';
  x.strokeStyle = '#11131a';
  let dn = false;
  const pt = ev => {
    const r = c.getBoundingClientRect();
    return [((ev.clientX - r.left) * c.width) / r.width, ((ev.clientY - r.top) * c.height) / r.height];
  };
  c.addEventListener('pointerdown', ev => {
    dn = true;
    c.setPointerCapture(ev.pointerId);
    const [a, b] = pt(ev);
    x.beginPath();
    x.moveTo(a, b);
  });
  c.addEventListener('pointermove', ev => {
    if (!dn) return;
    const [a, b] = pt(ev);
    x.lineTo(a, b);
    x.stroke();
    c.dataset.drew = '1';
  });
  c.addEventListener('pointerup', () => (dn = false));
}
const vrPill = v => {
  const st = v.status === 'quoted' && v.sentOn ? ['With the client', 'a'] : VST[v.status] || VST.quoted;
  return `<span class="pill ${st[1]}">${st[0]}</span>`;
};
async function cvAnswer(v, ok, who, sig, note) {
  if (window.GTG_SERVER) {
    try {
      await GTG_SERVER.api('/api/gtg/var/sign/' + encodeURIComponent(v.id), {
        method: 'POST',
        json: { ok, name: who, sig, note }
      });
    } catch (x) {
      toast(x.message || 'Could not save your answer');
      return false;
    }
  } else
    await put('variations', {
      ...v,
      status: ok ? 'approved' : 'rejected',
      approvedOn: ok ? today : '',
      clientSign: { ok, name: who, cuserId: S.u || '', at: new Date().toISOString(), sig: ok ? sig : '', value: varVal(v) },
      clientNote: note || ''
    });
  close();
  toast(ok ? `V${v.no} approved and signed. Thank you.` : `V${v.no}: the team can see your answer.`);
  return true;
}
document.addEventListener('submit', async ev => {
  if (ev.target.id !== 'cvf') return;
  ev.preventDefault();
  const f = ev.target;
  const v = by('variations', f.dataset.id);
  if (!v) return;
  const who = f.elements.who.value.trim(),
    note = f.elements.note.value.trim();
  const c = $('#sig');
  if (who.length < 3) {
    toast('Type your full name');
    return;
  }
  if (!c.dataset.drew) {
    toast('Please draw your signature');
    return;
  }
  if (!f.elements.agree.checked) {
    toast('Tick the box to approve');
    return;
  }
  await cvAnswer(v, true, who, c.toDataURL('image/png'), note);
});
P.cvar = () => {
  const L = D.variations
    .filter(v => okP(v.projectId) && v.sentOn)
    .sort((a, b) =>
      (a.status === 'quoted') === (b.status === 'quoted')
        ? String(b.sentOn).localeCompare(String(a.sentOn))
        : a.status === 'quoted'
          ? -1
          : 1
    );
  const wait = L.filter(v => v.status === 'quoted');
  const row = v => {
    const p = by('projects', v.projectId);
    const cs = v.clientSign;
    const st = v.status === 'quoted' ? ['Waiting for you', 'a'] : VST[v.status] || VST.quoted;
    return `<tr><td><b>V${e(String(v.no || ''))} · ${e(v.title)}</b><small>${e(p?.name || '')}${v.ref ? ' · your ref. ' + e(v.ref) : ''}</small></td><td>${fd(v.sentOn)}</td><td class="num"><b>${eur(varVal(v))}</b><small>${v.billing === 'hourly' ? `${num(+v.hours || 0)} h × ${eur(+v.rate || 0)}` : 'fixed price'}</small></td><td><span class="pill ${st[1]}">${st[0]}</span>${cs ? `<small>${cs.ok ? 'Signed' : 'Declined'} by ${e(cs.name)}, ${fd(String(cs.at || '').slice(0, 10))}</small>` : ''}</td><td><div class="acts">${v.status === 'quoted' ? `<button class="sm pri" data-a="cvOpen" data-id="${e(v.id)}">Review and sign</button>` : `<button class="sm" data-a="cvOpen" data-id="${e(v.id)}">Open</button>`}</div></td></tr>`;
  };
  return (
    head(
      'Variations',
      'Extra work outside the contract. Check the price and approve it with your signature, or say no, before the work starts.'
    ) +
    (wait.length
      ? `<div class="card todo"><div class="ch"><h2>${ic('alert')} ${wait.length} variation${wait.length > 1 ? 's' : ''} waiting for your approval</h2><span class="note">${eur(sum(wait, varVal))} excl. VAT</span></div></div>`
      : '') +
    (L.length
      ? `<div class="sec">` + tbl(['Variation', 'Sent', '#Value', 'Status', ''], L.map(row), 'stack') + `</div>`
      : `<div class="sec"><div class="card empty"><p class="note">Nothing here yet. When we price extra work for you, it appears here to approve and sign.</p></div></div>`)
  );
};

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  cvOpen: d => vView(d.id),
  vOpen: d => vView(d.id),
  vDl: d => {
    const v = by('variations', d.id);
    saveText(
      'Variation_V' +
        v.no +
        '_' +
        String(by('projects', v.projectId)?.name || '')
          .replace(/[^\w-]+/g, '_')
          .slice(0, 40) +
        '.html',
      docFile('Variation V' + v.no, vDoc(v, 1)),
      'text/html'
    );
  },
  cvNo: async d => {
    const f = $('#cvf');
    const v = by('variations', d.id);
    if (!f || !v) return;
    const who = f.elements.who.value.trim(),
      note = f.elements.note.value.trim();
    if (who.length < 3) {
      toast('Type your full name');
      return;
    }
    if (!note) {
      toast('Add a comment so the team knows why');
      f.elements.note.focus();
      return;
    }
    await cvAnswer(v, false, who, '', note);
  },
  varSend: async d => {
    const v = by('variations', d.id);
    const p = by('projects', v.projectId);
    const sg = varClientSigners(p);
    if (!sg.length) {
      toast(`${cname(p.clientId)} has no commercial login yet. Add one on the Logins page first.`);
      return;
    }
    if (window.GTG_SERVER) {
      try {
        const r = await GTG_SERVER.api('/api/gtg/var/send/' + encodeURIComponent(v.id), { method: 'POST', json: {} });
        toast(
          r.mailed && r.mailed.length
            ? `Sent. ${r.mailed.length} email${r.mailed.length > 1 ? 's' : ''} went to the client.`
            : `Marked as sent. The client sees it when they sign in${r.note ? ' (' + r.note + ')' : ''}.`
        );
      } catch (x) {
        toast(x.message || 'Could not send');
      }
      return;
    }
    await put('variations', { ...v, sentOn: today, sentBy: whoName() });
    toast(`V${v.no} sent to ${sg.map(u => u.name).join(', ')} (in the beta no email goes out)`);
  }
});
