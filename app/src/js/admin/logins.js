/*
 * admin/logins.js
 * Logins (server only): list, add, edit, invite.
 */
// ---------- logins (server only) ----------
let LG = null,
  LGerr = '';
const RLBL = {
  superadmin: 'Super admin',
  admin: 'Admin',
  manager: 'HR manager',
  accountant: 'Accountant',
  client: 'Client',
  worker: 'Worker'
};
const genPw = () => {
  const c = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const a = new Uint32Array(12);
  crypto.getRandomValues(a);
  return Array.from(a, x => c[x % c.length]).join('');
};
async function lgLoad() {
  try {
    LG = await GTG_SERVER.api('/api/gtg/users');
    LGerr = '';
  } catch (x) {
    LGerr = x.message || 'Could not load logins';
  }
  schedule();
}
const lgLink = u =>
  u.role === 'worker'
    ? by('workers', u.workerId)
      ? wn(by('workers', u.workerId))
      : '—'
    : u.role === 'client'
      ? (by('cusers', u.cuserId)?.name || '—') + ' · ' + cname(u.clientId)
      : 'Company';
P.logins = () => {
  if (!window.GTG_SERVER)
    return (
      head('Logins', '') +
      '<div class="card"><p class="note">Logins are managed on your own server. In this beta, use the demo accounts.</p></div>'
    );
  if (!LG && !LGerr) {
    lgLoad();
    return head('Logins', '') + '<div class="card"><p class="note">Loading…</p></div>';
  }
  if (LGerr) return head('Logins', '') + `<div class="card"><p class="warn">${e(LGerr)}</p></div>`;
  const f = F.lr || '';
  const L = LG.filter(u => !f || u.role === f).sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email));
  const noLogin = D.workers.filter(w => w.email && w.status !== 'left' && !LG.some(u => u.workerId === w.id));
  return (
    head(
      'Logins',
      `${pl(LG.length, 'person', 'people')} can sign in`,
      `<select data-f="lr" id="f-lr" aria-label="Role"><option value="">All roles</option>${opt(Object.entries(RLBL), f)}</select>${noLogin.length ? `<button data-a="lgBulk">Create logins for ${pl(noLogin.length, 'worker', 'workers')}</button>` : ''}<button class="pri" data-a="lgEdit">Add login</button>`
    ) +
    `<div class="card">` +
    tbl(
      ['Person', 'Role', 'Linked to', 'Status', ''],
      L.map(
        u =>
          `<tr><td><b>${e(u.name || '—')}</b><small>${e(u.email)}</small></td><td>${e((u.role === 'worker' && by('workers', u.workerId)?.position) || RLBL[u.role] || u.role)}${u.role === 'worker' && by('workers', u.workerId)?.position ? '<small>Worker login</small>' : ''}</td><td>${e(lgLink(u))}</td><td>${u.disabled ? '<span class="pill n">Disabled</span>' : '<span class="pill g">Active</span>'}</td><td><button class="sm" data-a="lgEdit" data-id="${e(u.id)}">Edit</button></td></tr>`
      )
    ) +
    `</div><p class="note">People sign in with their email and password. If someone forgets their password, open their login and set a new one.</p>`
  );
};
function lgForm(u) {
  const isNew = !u;
  const sa = S.role === 'superadmin';
  form(
    isNew ? 'Add login' : 'Edit login',
    [
      { k: 'name', l: 'Name', req: 1 },
      { k: 'email', t: 'email', l: 'Email', req: 1 },
      { k: 'role', t: 'select', l: 'Role', o: Object.entries(RLBL).filter(([k]) => sa || k !== 'superadmin'), req: 1 },
      { k: 'workerId', t: 'select', l: 'Worker (for worker logins)', o: D.workers.map(w => [w.id, wn(w)]), blank: '—' },
      {
        k: 'cuserId',
        t: 'select',
        l: 'Client user (for client logins)',
        o: D.cusers.map(x => [x.id, x.name + ' · ' + cname(x.clientId)]),
        blank: '—'
      },
      ...(isNew
        ? [
            {
              k: 'welcome',
              t: 'select',
              l: 'How they get their password',
              o: [
                ['1', 'Email them a link to choose it'],
                ['', "I'll give them a password myself"]
              ]
            },
            { k: 'password', l: 'Password (only if you give it yourself)' }
          ]
        : [{ k: 'password', l: 'New password (leave empty to keep)' }]),
      {
        k: 'disabled',
        t: 'select',
        l: 'Status',
        o: [
          ['', 'Active'],
          ['1', 'Disabled: cannot sign in']
        ]
      }
    ],
    u ? { ...u, disabled: u.disabled ? '1' : '' } : { role: 'worker', welcome: '1' },
    async o => {
      if (isNew && !o.welcome && !o.password) o.password = genPw();
      try {
        const r = await GTG_SERVER.api('/api/gtg/users', {
          method: 'POST',
          json: { ...o, welcome: !!o.welcome, id: u ? u.id : '', disabled: !!o.disabled }
        });
        lgLoad();
        if (!isNew) toast('Login saved');
        else if (r.mailed) toast('Login created. Welcome email sent to ' + o.email);
        else
          modal(
            `<h2>Login created</h2>${o.welcome ? `<div class="banner" style="margin:12px 0">The welcome email could not be sent: ${e(r.mailError || 'no reason given')}</div><p class="note">Open the login and press “Email a set-password link” to try again, or set a password for them yourself.</p>` : `<p class="note" style="margin:6px 0 12px">Give them these details. The password is not shown again.</p><dl class="pwbox"><dt>Email</dt><dd data-noi18n>${e(o.email)}</dd><dt>Password</dt><dd data-noi18n><code>${e(o.password)}</code></dd></dl>`}<div class="foot"><button class="pri" data-a="close">Done</button></div>`
          );
      } catch (x) {
        toast(x.message || 'Could not save', 'bad');
        return false;
      }
    },
    u
      ? `<button type="button" class="no" data-a="lgDel" data-id="${e(u.id)}" style="margin-right:auto">Delete</button><button type="button" data-a="lgInvite" data-id="${e(u.id)}">Email a set-password link</button>`
      : ''
  );
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  lgInvite: async d => {
    try {
      await GTG_SERVER.api('/api/gtg/users/' + encodeURIComponent(d.id) + '/invite', { method: 'POST' });
      close();
      toast('Set-password email sent');
    } catch (x) {
      toast(x.message, 'bad');
    }
  },
  lgEdit: d => lgForm(d.id ? LG.find(x => x.id === d.id) : null),
  lgDel: d => {
    const u = LG.find(x => x.id === d.id);
    confirmBox('Delete the login for ' + (u.name || u.email) + '?', async () => {
      try {
        await GTG_SERVER.api('/api/gtg/users/' + encodeURIComponent(d.id), { method: 'DELETE' });
        toast('Login deleted');
        lgLoad();
      } catch (x) {
        toast(x.message, 'bad');
      }
    });
  },
  lgBulk: () => {
    const ws = D.workers.filter(w => w.email && w.status !== 'left' && !LG.some(u => u.workerId === w.id));
    confirmBox(
      `Create logins for ${pl(ws.length, 'worker', 'workers')}? Each gets a welcome email with a link to choose their password, and you also get a list of starting passwords as a backup.`,
      async () => {
        const out = [];
        for (const w of ws) {
          const pw = genPw();
          try {
            const r = await GTG_SERVER.api('/api/gtg/users', {
              method: 'POST',
              json: { name: wn(w), email: w.email, role: 'worker', workerId: w.id, password: pw, welcome: true }
            });
            out.push([wn(w), w.email, pw, r.mailed ? 'welcome email sent' : 'email not sent']);
          } catch (x) {
            out.push([wn(w), w.email, 'NOT CREATED: ' + x.message]);
          }
        }
        await lgLoad();
        modal(
          `<h2>New worker logins</h2><p class="note" style="margin:6px 0 10px">Copy this now. The passwords are not shown again.</p><textarea id="csvtxt" rows="10" readonly style="width:100%;font-family:monospace">${e('Name;Email;Password;Email\n' + out.map(r => r.join(';')).join('\n'))}</textarea><div class="foot"><button data-a="close">Done</button></div>`
        );
      },
      'Create logins'
    );
  },
  pwChange: () =>
    form(
      'Change my password',
      [
        { k: 'old', t: 'password', l: 'Current password', req: 1, full: 1 },
        { k: 'password', t: 'password', l: 'New password (10+ characters)', req: 1, full: 1 },
        { k: 'again', t: 'password', l: 'New password again', req: 1, full: 1 }
      ],
      {},
      async o => {
        if (o.password !== o.again) {
          toast("The new passwords don't match", 'bad');
          return false;
        }
        try {
          await GTG_SERVER.api('/api/gtg/password', { method: 'POST', json: { old: o.old, password: o.password } });
          toast('Password changed');
        } catch (x) {
          toast(x.message, 'bad');
          return false;
        }
      }
    )
});
