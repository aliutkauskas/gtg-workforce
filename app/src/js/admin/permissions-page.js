/*
 * admin/permissions-page.js
 * The Permissions page.
 */
P.perms = () => {
  const edit = S.role === 'superadmin';
  const m = matrix();
  const cols = ['admin', 'manager', 'accountant', 'client', 'worker'];
  const row = ([k, l, ap]) =>
    `<tr><td><b>${e(l)}</b></td><td class="num"><span class="pill g">Always</span></td>${cols
      .map(r => {
        if (!ap.includes(r) || (r === 'manager' && HRNO.includes(k))) return '<td class="num"><span class="note">—</span></td>';
        const on = (m[k] ?? DEFP[k]).includes(r);
        return `<td class="num"><label class="tg"><input type="checkbox" data-a="permToggle" data-k="${k}" data-r="${r}"${on ? ' checked' : ''}${edit ? '' : ' disabled'} aria-label="${e(l)} for ${e(ROLE[r])}"><span></span></label></td>`;
      })
      .join('')}</tr>`;
  const hd = ['', 'Super admin', 'Admin', 'HR', 'Accountant', 'Client', 'Worker'];
  const T = (t, arr) =>
    `<div class="sec"><h2>${t}</h2><div class="tbl scroll pt"><table><thead><tr>${hd.map((h, i) => `<th${i ? ' class="num"' : ''}>${h}</th>`).join('')}</tr></thead><tbody>${arr.map(row).join('')}</tbody></table></div></div>`;
  const b = BR();
  const brand = edit
    ? `<div class="card sec brandcard"><div class="ch"><div><h2>Branding</h2><p class="note" style="margin:4px 0 0">Your logo, name and main colour, used on the sign-in page and in the menu for everyone.</p></div><button class="pri" data-a="brandEdit">Change branding</button></div><div class="bprev">${brandHTML()}<span class="sw" style="background:${e(/^#[0-9a-f]{6}$/i.test(b.accent || '') ? b.accent : '#2563eb')}"></span></div></div>`
    : '';
  const fe = edit
    ? `<div class="card sec"><div class="ch"><div><h2>Features</h2><p class="note" style="margin:4px 0 0">Switch optional features on or off for everyone.</p></div></div><div class="list"><div><div><div class="t">Clock in / clock out</div><small>Workers clock in and out on their phone, with location if allowed. Each week of clocked days becomes one timesheet. Set each project's site on the map so people can clock in only on site.</small></div><label class="tg"><input type="checkbox" data-a="featToggle" data-k="clock"${feat('clock') ? ' checked' : ''}><span></span></label></div></div></div>`
    : '';
  return (
    head(
      'Permissions',
      edit
        ? 'Switch on what each role can open and do. Changes apply straight away for everyone using the platform.'
        : 'Only the super admin can change permissions.',
      edit ? `<button data-a="permReset">Reset to defaults</button>` : ''
    ) +
    brand +
    fe +
    T(
      'Pages they can open',
      PAGES.filter(p => p[0] !== 'perms' || true)
    ) +
    T('What they can do', ACTS) +
    `<p class="note">A dash means the page does not exist for that role. Clients only ever see their own projects, workers and invoices, and workers only their own records.</p>`
  );
};
let permQ = Promise.resolve();
const savePerms = mx => {
  const doc = { ...(by('settings', 'permissions') || {}), id: 'permissions', matrix: mx, updated: today };
  permQ = permQ.then(() => put('settings', doc));
};

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  permToggle: (d, el) => {
    if (S.role !== 'superadmin') return;
    const mx = JSON.parse(JSON.stringify(matrix()));
    const cur = new Set(mx[d.k] ?? DEFP[d.k]);
    el.checked ? cur.add(d.r) : cur.delete(d.r);
    mx[d.k] = [...cur];
    savePerms(mx);
    toast('Saved');
  },
  permReset: () =>
    confirmBox(
      'Reset all permissions to the defaults?',
      () => {
        savePerms(JSON.parse(JSON.stringify(DEFP)));
        toast('Permissions reset');
      },
      'Reset'
    ),
  featToggle: d => {
    const f = by('settings', 'features') || {};
    put('settings', { ...f, id: 'features', [d.k]: !f[d.k] });
    toast(f[d.k] ? 'Clock in/out switched off' : 'Clock in/out switched on');
  },
  brandEdit: () => {
    const b = BR();
    form(
      'Branding',
      [
        { k: 'name', l: 'Company name in the menu', d: 'GTGlobal' },
        { k: 'tag', l: 'Line under the name', d: 'Workforce · beta' },
        { k: 'accent', t: 'color', l: 'Main colour', d: '#2563eb' },
        { k: 'logo', t: 'file', l: 'Logo (PNG, SVG or JPG, ideally square)', full: 1 }
      ],
      b,
      async o => {
        const f = o.logo;
        delete o.logo;
        let x = {};
        if (f) {
          try {
            const st = await storeFile(f);
            x = { logoUrl: st.fileUrl, logoName: st.fileName };
          } catch (er) {
            toast((er && er.message) || 'Logo upload failed');
          }
        }
        await put('settings', { ...b, ...o, ...x, id: 'brand' });
        toast('Branding saved');
      }
    );
  }
});
