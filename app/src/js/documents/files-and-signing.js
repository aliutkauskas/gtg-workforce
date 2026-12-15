/*
 * documents/files-and-signing.js
 * Uploading files (photos are shrunk first), the upload box, signing on screen, and the request forms.
 */
let assetsNS;
const getAssets = async () => {
  if (assetsNS !== undefined) return assetsNS;
  try {
    assetsNS = window.claude && typeof claude.use === 'function' ? await claude.use('assets') : null;
  } catch {
    assetsNS = null;
  }
  return assetsNS;
};
function shrink(file, max, q) {
  return new Promise(res => {
    if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') return res(file);
    const img = new Image();
    const u = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(u);
      c.toBlob(
        b => res(b ? new File([b], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file),
        'image/jpeg',
        q
      );
    };
    img.onerror = () => res(file);
    img.src = u;
  });
}
const toDataURL = b =>
  new Promise(r => {
    const fr = new FileReader();
    fr.onload = () => r(fr.result);
    fr.readAsDataURL(b);
  });
async function storeFile(file) {
  const a = await getAssets();
  if (a) {
    const f = await shrink(file, 2000, 0.85);
    const r = await a.upload(f);
    return { fileUrl: r.url || '/_blob/' + r.id, fileId: r.id, fileName: file.name, fileType: f.type || file.type };
  }
  const f = await shrink(file, 1200, 0.7);
  if (f.size > 190000) throw new Error('This file is too big to save here. Use a photo or a PDF under 190 KB.');
  return { fileUrl: await toDataURL(f), fileName: file.name, fileType: f.type };
}
function uploadBox(q) {
  modal(`<h2>${e(q.name)}</h2><p class="note" style="margin:4px 0 0">${e(q.note || 'Upload a clear photo or scan.')}${q.due ? ` · due ${fd(q.due)}` : ''}</p>${q.status === 'rejected' && q.rejectNote ? `<div class="banner" style="margin:12px 0 0">Sent back: ${e(q.rejectNote)}</div>` : ''}
 <form id="uf" data-id="${e(q.id)}"><label class="drop" for="uf-file">${ic('file')}<b>Choose a photo or PDF</b><small id="uf-name">Phone camera works too</small><input id="uf-file" name="file" type="file" accept="image/*,application/pdf" required></label>${q.needsExpiry ? `<label>Valid until<input type="date" min="1900-01-01" max="2199-12-31" name="expires" required></label>` : ''}<div class="foot"><button type="button" data-a="close">Cancel</button><button class="pri" type="submit" id="uf-go">${ic('up')}Upload</button></div></form>`);
}
function signBox(q) {
  if (q.esign && q.esign.token && q.esign.status !== 'failed') {
    const me = (q.esign.signers || []).find(x => x.id === 'w-' + q.workerId) || {};
    modal(
      `<div class="ch"><h2>${e(q.name)}</h2>${pill(reqSt(q))}</div>${q.fileUrl ? `<div style="margin:10px 0">${fileView(q)}</div>` : ''}<div class="esp"><b>${ic('shield')}Sign with Smart-ID, Mobile-ID or ID card</b><small>Dokobit has emailed a signing link to ${e(me.email || 'your email')}. Open it on your phone or computer and sign there. The signed contract then appears in your documents by itself.</small></div><div class="foot"><button class="pri" data-a="close">OK</button></div>`,
      1
    );
    return;
  }
  modal(
    `<div class="ch"><h2>${e(q.name)}</h2>${pill(reqSt(q))}</div>${q.fileUrl || q.fileName ? `<div style="margin:10px 0">${fileView(q)}</div>` : ''}<div class="paper">${e(q.body)}</div>
 <form id="sf" data-id="${e(q.id)}"><label>Full name<input name="name" required value="${e(wname(q.workerId))}"></label><div><div class="ch"><b style="font-size:13px">Signature</b><button type="button" class="sm" data-a="sigClear">Clear</button></div><canvas id="sig" width="560" height="170" aria-label="Draw your signature"></canvas></div>
 <label class="chk"><input type="checkbox" name="agree" required> I have read this document and agree to it</label><div class="foot"><button type="button" data-a="close">Cancel</button><button class="pri" type="submit">${ic('check')}Sign document</button></div></form>`,
    1
  );
  const c = $('#sig'),
    x = c.getContext('2d');
  x.lineWidth = 2.4;
  x.lineCap = 'round';
  x.strokeStyle = '#11131a';
  let dn = false,
    drew = false;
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
    drew = true;
    c.dataset.drew = '1';
  });
  c.addEventListener('pointerup', () => (dn = false));
}
function viewReq(q) {
  const w = by('workers', q.workerId);
  const rev = perm('docs.review');
  const st = reqSt(q);
  modal(
    `<div class="ch"><div><h2>${e(q.name)}</h2><p class="note" style="margin:4px 0 0">${e(wn(w))} · sent ${fd(q.created)}${q.due ? ' · due ' + fd(q.due) : ''}</p></div>${pill(st)}</div>
 ${q.kind === 'sign' ? `${esPanel(q)}${q.fileUrl || q.fileName ? `<div style="margin:10px 0">${fileView(q)}</div>` : ''}<div class="paper">${e(q.body)}${q.signedAt ? `\n\nSigned by ${e(q.signedName)} on ${fd(q.signedAt)}` : ''}</div>${String(q.signature || '').startsWith('data:image/') ? `<img class="sigimg" src="${e(q.signature)}" alt="Signature">` : ''}` : `<div style="margin-top:14px">${fileView(q) || '<p class="note">Nothing uploaded yet.</p>'}${q.expires ? `<p>Valid until <b>${fd(q.expires)}</b></p>` : ''}</div>`}
 ${q.rejectNote && q.status === 'rejected' ? `<div class="banner">Sent back: ${e(q.rejectNote)}</div>` : ''}
 <div class="foot" style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:16px">${rev && q.status !== 'approved' && q.status !== 'signed' ? `<button class="no" data-a="reqCancel" data-id="${e(q.id)}" style="margin-right:auto">Cancel request</button>` : ''}<button data-a="close">Close</button>${rev && q.status === 'submitted' ? `<button class="no" data-a="reqReject" data-id="${e(q.id)}">Send back</button><button class="ok" data-a="reqApprove" data-id="${e(q.id)}">Approve</button>` : ''}</div>`,
    1
  );
}
document.addEventListener('change', ev => {
  if (ev.target.id === 'uf-file') {
    const f = ev.target.files[0];
    $('#uf-name').textContent = f ? f.name + ' · ' + Math.round(f.size / 1024) + ' KB' : '';
  }
});
document.addEventListener('submit', async ev => {
  const f = ev.target;
  if (f.id === 'uf') {
    ev.preventDefault();
    const q = by('requests', f.dataset.id);
    const file = f.file.files[0];
    if (!q || !file) return;
    const b = $('#uf-go');
    b.disabled = true;
    b.textContent = 'Uploading…';
    try {
      const st = await storeFile(file);
      await put('requests', {
        ...q,
        ...st,
        expires: f.expires ? f.expires.value : '',
        status: 'submitted',
        submitted: today,
        rejectNote: ''
      });
      close();
      toast('Uploaded. HR will check it.');
    } catch (er) {
      b.disabled = false;
      b.textContent = 'Upload';
      toast((er && er.message) || 'Upload failed');
    }
  }
  if (f.id === 'sf') {
    ev.preventDefault();
    const q = by('requests', f.dataset.id);
    const c = $('#sig');
    if (!c.dataset.drew) {
      toast('Please draw your signature');
      return;
    }
    const sig = c.toDataURL('image/png');
    const name = f.name.value.trim();
    close();
    await put('requests', { ...q, status: 'signed', signedName: name, signedAt: today, signature: sig });
    await put('docs', {
      id: uid('d'),
      workerId: q.workerId,
      title: q.name,
      type: 'Signed agreement',
      expires: '',
      status: 'approved',
      uploaded: today,
      requestId: q.id
    });
    toast(q.isContract ? 'Contract signed. A copy is saved in your documents.' : 'Signed. A copy is saved in your documents.');
  }
});
function tplForm(t) {
  form(
    t ? 'Edit template' : 'New document template',
    [
      { k: 'name', l: 'Name', req: 1, full: 1 },
      {
        k: 'kind',
        t: 'select',
        l: 'What the worker does',
        o: [
          ['upload', 'Uploads a file'],
          ['sign', 'Reads and signs']
        ]
      },
      {
        k: 'docType',
        t: 'select',
        l: 'Document type',
        o: [
          'ID document',
          'Residence permit',
          'Visa / work permit',
          'Certificate',
          'Medical',
          'Driving licence',
          'Contract',
          'Signed agreement',
          'Other'
        ].map(x => [x, x])
      },
      {
        k: 'needsExpiry',
        t: 'select',
        l: 'Ask for expiry date',
        o: [
          ['', 'No'],
          ['1', 'Yes']
        ]
      },
      {
        k: 'trigger',
        t: 'select',
        l: 'Send automatically',
        o: [
          ['', 'Never, only when HR sends it'],
          ['onboard', 'When a new worker is registered'],
          ['car', 'When a car is assigned'],
          ['housing', 'When a worker checks in to housing']
        ]
      },
      { k: 'desc', l: 'Instructions for the worker', full: 1 },
      {
        k: 'body',
        t: 'textarea',
        l: 'Text to sign (for signing documents). You can use {worker} {position} {project} {car} {plate} {address} {deduction} {date}',
        full: 1,
        rows: 9
      }
    ],
    t,
    o => put('templates', { ...(t || {}), ...o, needsExpiry: !!o.needsExpiry, id: t ? t.id : uid('tpl') }),
    t ? delBtn('templates', t.id) : ''
  );
}
function requestForm(wid) {
  const tl = D.templates.map(t => [t.id, t.name + (t.kind === 'sign' ? ' · sign' : ' · upload')]);
  form(
    'Request a document',
    [
      { k: 'workerId', t: 'select', l: 'Worker', o: wOpts(), req: 1 },
      { k: 'templateId', t: 'select', l: 'Document', o: tl, req: 1 },
      { k: 'due', t: 'date', l: 'Due by', d: addDays(today, 7) },
      { k: 'note', l: 'Message to the worker (optional)', full: 1 }
    ],
    { workerId: wid },
    o => {
      const t = by('templates', o.templateId);
      const q = sendRequest(t, o.workerId, { due: o.due, note: o.note });
      if (q) toast(`${t.name} requested from ${wname(o.workerId)}`);
    }
  );
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  reqView: d => viewReq(by('requests', d.id)),
  reqUpload: d => uploadBox(by('requests', d.id)),
  reqSign: d => signBox(by('requests', d.id)),
  sigClear: () => {
    const c = $('#sig');
    c.getContext('2d').clearRect(0, 0, c.width, c.height);
    delete c.dataset.drew;
  },
  reqApprove: async d => {
    const q = by('requests', d.id);
    close();
    await put('requests', { ...q, status: 'approved', reviewed: today });
    await put('docs', {
      id: uid('d'),
      workerId: q.workerId,
      title: q.name,
      type: q.docType,
      expires: q.expires || '',
      status: 'approved',
      uploaded: q.submitted || today,
      requestId: q.id
    });
    toast('Approved and saved to ' + wname(q.workerId) + "'s documents");
  },
  reqReject: d => {
    const q = by('requests', d.id);
    form('Send back to ' + wname(q.workerId), [{ k: 'note', l: 'What needs fixing', full: 1, req: 1 }], {}, o =>
      put('requests', { ...q, status: 'rejected', rejectNote: o.note })
    );
  },
  reqCancel: d => {
    const id = d.id;
    confirmBox('Cancel this request?', () => del('requests', id), 'Cancel request');
  }
});
