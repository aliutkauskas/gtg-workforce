/*
 * ui/modal-and-forms.js
 * The dialog layer, the month list, and form(): the one form builder most pages use.
 */
// ---------- modal & forms ----------
const layer = $('#layer');
function close() {
  layer.innerHTML = '';
}
function mSel(attrs, v, blank) {
  const n = new Date(),
    L = [];
  for (let i = 3; i >= -36; i--) {
    const d = new Date(n.getFullYear(), n.getMonth() + i, 1);
    L.push(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'));
  }
  v = String(v || '').slice(0, 7);
  if (/^\d{4}-\d{2}$/.test(v) && !L.includes(v)) {
    L.push(v);
    L.sort().reverse();
  }
  return `<select ${attrs}>${opt(
    L.map(m => [m, fm(m)]),
    v,
    blank
  )}</select>`;
}
function modal(html, wide) {
  layer.innerHTML = `<div class="ov" data-a="ovClose"><div class="modal${wide ? ' wide' + (typeof wide === 'string' ? ' m-' + wide : '') : ''}" role="dialog" aria-modal="true">${html}</div></div>`;
  let f = layer.querySelector('input,select,textarea,button');
  // choice cards: start on the one that is chosen
  if (f && f.type === 'radio') f = layer.querySelector(`input[name="${f.name}"]:checked`) || f;
  f && f.focus();
}
// Project form: the Finnish and Austrian site details show only for a site in that country (or when already filled in).
const SITE_ONLY = { mainContractor: ['FI', 'AT'], mcCode: ['FI'], siteNo: ['FI', 'AT'], atUid: ['AT'], buak: ['AT'] };
function siteToggle() {
  const c = $('#fld-country');
  if (!c || !$('#fld-atUid')) return;
  Object.entries(SITE_ONLY).forEach(([k, on]) => {
    const i = $('#fld-' + k);
    if (i) i.closest('label').hidden = !on.includes(c.value) && !i.value;
  });
}
document.addEventListener('change', ev => {
  if (ev.target.id === 'fld-country') siteToggle();
});
let onSave = null,
  lastForm = null;
function form(title, fields, vals, save, extra = '', wide, btn = 'Save') {
  onSave = save;
  vals = vals || {};
  lastForm = [title, fields, vals, save, extra, wide, btn];
  const fh = fields
    .map(f => {
      const v = vals[f.k] ?? f.d ?? '';
      const id = 'fld-' + f.k;
      let inp;
      if (f.t === 'h') return `<h3 class="fh">${e(f.l)}</h3>`;
      // A block the section draws itself (it keeps its own state, so it comes back as it was when a save fails).
      if (f.t === 'box') return f.html();
      // Big choice buttons (one of a few), for a choice that changes the rest of the form.
      if (f.t === 'seg')
        return `<fieldset class="full seg" id="${id}"><legend>${e(f.l)}</legend>${f.o
          .map(
            ([ov, ol, sub]) =>
              `<label class="segc"><input type="radio" name="${f.k}" value="${e(ov)}"${String(v) === String(ov) ? ' checked' : ''}${f.req ? ' required' : ''}><span><b>${e(ol)}</b>${sub ? `<small>${e(sub)}</small>` : ''}</span></label>`
          )
          .join('')}</fieldset>`;
      // A VAT rate saved earlier stays in the list, also when it is not a rate of this company's country.
      if (f.k === 'vatRate' && v && !f.o.some(x => String(x[0]) === String(v))) f.o = [[String(v), v + '%'], ...f.o];
      if (f.t === 'select') inp = `<select id="${id}" name="${f.k}"${f.req ? ' required' : ''}>${opt(f.o, v, f.blank)}</select>`;
      else if (f.t === 'checks') {
        const sel = Array.isArray(v) ? v : [];
        return `<fieldset class="full checks" id="${id}"><legend>${e(f.l)}</legend>${f.o.map(([ov, ol]) => `<label class="chk"><input type="checkbox" name="${f.k}" value="${e(ov)}"${sel.includes(ov) ? ' checked' : ''}> ${e(ol)}</label>`).join('') || '<p class="note">Nothing to choose yet.</p>'}${f.hint ? `<small class="note">${e(f.hint)}</small>` : ''}</fieldset>`;
      } else if (f.t === 'files') inp = `<input id="${id}" name="${f.k}" type="file" accept="image/*" multiple>`;
      else if (f.t === 'file') {
        const rd = f.read && readOn(f.read);
        inp = `<input id="${id}" name="${f.k}" type="file" accept="${f.accept || 'image/*,application/pdf'}"${f.req ? ' required' : ''}${rd ? ` data-read="${f.read}"` : ''}>${vals.ticketName && f.k === 'ticket' ? `<small class="note">Current: ${e(vals.ticketName)} · choose a file to replace it</small>` : ''}${vals.fileName && f.k === 'file' ? `<small class="note">Current: ${e(vals.fileName)} · choose a file to replace it</small>` : ''}${rd ? `<small class="note fhint">Choose the file first and the form fills itself in.</small>` : ''}`;
        return `<label class="${f.full ? 'full' : ''}" for="${id}">${e(f.l)}${inp}</label>${rd ? `<div class="rdst" id="rd-${f.k}" role="status"></div>` : ''}`;
      } else if (f.t === 'textarea')
        inp = `<textarea id="${id}" name="${f.k}" rows="${f.rows || 3}"${f.ph ? ` placeholder="${e(f.ph)}"` : ''}>${e(v)}</textarea>`;
      else if (f.t === 'month')
        inp = mSel(`id="${id}" name="${f.k}"${f.req ? ' required' : ''}`, v, f.req ? undefined : 'No month');
      else
        inp = `<input id="${id}" name="${f.k}" type="${f.t || 'text'}"${f.t === 'number' ? ' step="any"' : f.t === 'date' ? ' min="1900-01-01" max="2199-12-31"' : ''} value="${e(v)}"${f.req ? ' required' : ''}>`;
      return `<label class="${f.full ? 'full' : ''}" for="${id}">${e(f.l)}${inp}${f.hint ? `<small class="note fhint">${e(f.hint)}</small>` : ''}</label>`;
    })
    .join('');
  modal(
    `<h2>${e(title)}</h2><form id="mf">${fh}<div class="foot">${extra}<button type="button" data-a="close">Cancel</button><button class="pri" type="submit">${e(btn)}</button></div></form>`,
    wide
  );
  setTimeout(() => {
    payToggle();
    secToggle();
  }, 0);
  secFold();
  profToggle();
  siteToggle();
  fxFormSync();
  const fm_ = $('#mf');
  fm_.dataset.types = JSON.stringify(
    Object.fromEntries(fields.filter(f => f.t !== 'h' && f.t !== 'box').map(f => [f.k, f.t || 'text']))
  );
}
document.addEventListener('submit', ev => {
  if (ev.target.id !== 'mf') return;
  ev.preventDefault();
  const f = ev.target;
  const T = JSON.parse(f.dataset.types);
  const o = {};
  Object.entries(T).forEach(([k, t]) => {
    if (t === 'checks' || t === 'files') o[k] = [];
  });
  new FormData(f).forEach((v, k) => {
    if (v instanceof File) {
      if (v.size) {
        if (T[k] === 'files') o[k].push(v);
        else o[k] = v;
      }
      return;
    }
    if (T[k] === 'checks') {
      o[k].push(String(v));
      return;
    }
    o[k] = T[k] === 'number' ? (v === '' ? 0 : +v) : String(v).trim();
  });
  const s = onSave,
    lf = lastForm;
  close();
  SUB = lf ? { lf, o, at: Date.now(), ok: 0 } : null;
  const r = s && s(o);
  if (r && typeof r.then === 'function') {
    const tm = setTimeout(() => {
      if (!document.querySelector('.toast,.modal')) toast('Saving…', 'busy');
    }, 450);
    const dn = () => {
      clearTimeout(tm);
      busyOff();
    };
    r.then(dn, dn);
  }
  Promise.resolve(r).then(x => {
    if (x === false && lf) reForm();
  });
});
function confirmBox(text, yes, label = 'Delete') {
  modal(
    `<h2>${e(text)}</h2><div class="foot" style="display:flex;justify-content:flex-end;gap:8px;margin-top:18px"><button data-a="close">Cancel</button><button class="pri" data-a="confirmYes">${e(label)}</button></div>`
  );
  onSave = yes;
}
