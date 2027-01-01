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
      : (u.cos || []).length
        ? u.cos.map(coName).join(', ')
        : coMany()
          ? 'All companies'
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
      ['Person', 'Role', 'Linked to', 'Status', 'Two-step', ''],
      L.map(
        u =>
          `<tr><td><b>${e(u.name || '—')}</b><small>${e(u.email)}</small></td><td>${e((u.role === 'worker' && by('workers', u.workerId)?.position) || RLBL[u.role] || u.role)}${u.role === 'worker' && by('workers', u.workerId)?.position ? '<small>Worker login</small>' : ''}</td><td>${e(lgLink(u))}</td><td>${u.disabled ? '<span class="pill n">Disabled</span>' : '<span class="pill g">Active</span>'}${u.readOnly ? ' <span class="pill b">Read only</span>' : ''}</td><td>${mfaPill(u.mfa)}</td><td><button class="sm" data-a="lgEdit" data-id="${e(u.id)}">Edit</button></td></tr>`
      )
    ) +
    `</div><p class="note">People sign in with their email and password. Office logins (super admin, admin, HR manager, accountant) also type a code from an authenticator app such as Microsoft Authenticator; they set it up at their first sign-in. If someone forgets their password, open their login and set a new one. If someone loses their phone and backup codes, open their login and press “Reset two-step sign-in”.</p>`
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
        k: 'readOnly',
        t: 'select',
        l: 'Accountant access (accountant logins only)',
        o: [
          ['', 'Full: can book and change'],
          ['1', 'Read only: can look and download, changes nothing']
        ]
      },
      ...(coMany()
        ? [
            {
              k: 'cos',
              t: 'checks',
              l: 'Companies (HR manager and accountant logins only)',
              o: coOpts(),
              hint: 'None ticked: all companies. Ticked: this person sees and changes only these.'
            }
          ]
        : []),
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
    u ? { ...u, disabled: u.disabled ? '1' : '', readOnly: u.readOnly ? '1' : '' } : { role: 'worker', welcome: '1' },
    async o => {
      if (isNew && !o.welcome && !o.password) o.password = genPw();
      try {
        const r = await GTG_SERVER.api('/api/gtg/users', {
          method: 'POST',
          json: {
            ...o,
            welcome: !!o.welcome,
            id: u ? u.id : '',
            disabled: !!o.disabled,
            ...(o.cos ? { cos: ['manager', 'accountant'].includes(o.role) ? o.cos : [] } : {}),
            readOnly: o.role === 'accountant' && !!o.readOnly
          }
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
      ? `<button type="button" class="no" data-a="lgDel" data-id="${e(u.id)}" style="margin-right:auto">Delete</button>${u.mfa && u.mfa.on && u.id !== myLoginId() && (sa || (u.role !== 'superadmin' && u.role !== 'admin')) ? `<button type="button" data-a="lgMfaReset" data-id="${e(u.id)}">Reset two-step sign-in</button>` : ''}<button type="button" data-a="lgInvite" data-id="${e(u.id)}">Email a set-password link</button>`
      : ''
  );
}

// ---------- two-step sign-in (server: pb_hooks/gtg_2fa.js) ----------
const mfaPill = m =>
  !m
    ? '—'
    : m.on
      ? `<span class="pill g">On</span>${m.backupLeft < 3 ? `<small>${pl(m.backupLeft, 'backup code', 'backup codes')} left</small>` : ''}`
      : m.required || m.wanted
        ? '<span class="pill a">At next sign-in</span>'
        : '<span class="note">Optional</span>';
const myLoginId = () => (LG || []).find(u => u.email === (window.GTG_ME || {}).email)?.id || '';
async function secMenu() {
  let m = null;
  try {
    m = await GTG_SERVER.api('/api/gtg/2fa');
  } catch (x) {
    toast(x.message || 'Could not load', 'bad');
    return;
  }
  const st = m.on
    ? `<p class="mfaon">${ic('shield')}<span><b>Two-step sign-in is on.</b> After your password you type the code from your authenticator app.<small>${pl(m.backupLeft, 'backup code', 'backup codes')} left.</small></span></p>`
    : `<p class="mfaon off">${ic('shield')}<span><b>Two-step sign-in is off.</b> Turn it on so a stolen password alone can't open your login.</span></p>`;
  modal(
    `<h2>Sign-in and security</h2>${st}<div class="secacts">` +
      `<button data-a="pwChange">${ic('key')}Change password</button>` +
      (m.on
        ? `<button data-a="mfaBackup">${ic('file')}New backup codes</button><button data-a="mfaAgain">${ic('shield')}Move to a new phone</button>${m.required ? '' : `<button class="no" data-a="mfaOff">Turn two-step sign-in off</button>`}`
        : `<button class="pri" data-a="mfaOn">${ic('shield')}Turn on two-step sign-in</button>`) +
      `</div><p class="note">${m.required ? 'Two-step sign-in is required for office logins because they see personal and financial data.' : 'Works with Microsoft Authenticator, Google Authenticator, Apple Passwords and other authenticator apps.'}</p><div class="foot"><button data-a="close">Close</button></div>`
  );
}
function mfaPwForm(title, text, on) {
  form(
    title,
    [{ k: 'password', t: 'password', l: 'Your password', req: 1, full: 1, hint: text }],
    {},
    async o => {
      try {
        await GTG_SERVER.api('/api/gtg/2fa/again', { method: 'POST', json: { password: o.password, on } });
      } catch (x) {
        toast(x.message, 'bad');
        return false;
      }
      if (window.GTG_AUTH) GTG_AUTH.signOut();
    },
    '',
    false,
    'Continue and sign out'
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
  lgMfaReset: d => {
    const u = LG.find(x => x.id === d.id);
    confirmBox(
      `Reset two-step sign-in for ${u.name || u.email}? They are signed out now and set up the authenticator app again at their next sign-in. Do this only when you are sure it is really them asking (for example they lost their phone).`,
      async () => {
        try {
          await GTG_SERVER.api('/api/gtg/users/' + encodeURIComponent(d.id) + '/2fa-reset', { method: 'POST' });
          toast('Two-step sign-in reset');
          lgLoad();
        } catch (x) {
          toast(x.message, 'bad');
        }
      },
      'Reset'
    );
  },
  secMenu: () => secMenu(),
  mfaOn: () =>
    mfaPwForm(
      'Turn on two-step sign-in',
      'You are signed out, and at your next sign-in you scan a QR code with your authenticator app.',
      true
    ),
  mfaOff: () => mfaPwForm('Turn two-step sign-in off', 'You are signed out, and then sign in with your password only.', false),
  mfaAgain: () =>
    mfaPwForm(
      'Move to a new phone',
      'Your old phone and backup codes stop working. You are signed out, and at your next sign-in you scan a new QR code with the app on your new phone.',
      true
    ),
  mfaBackup: () =>
    form(
      'New backup codes',
      [{ k: 'otp', l: 'Code from your authenticator app', req: 1, full: 1, hint: 'Your old backup codes stop working.' }],
      {},
      async o => {
        let r;
        try {
          r = await GTG_SERVER.api('/api/gtg/2fa/backup', { method: 'POST', json: { otp: o.otp } });
        } catch (x) {
          toast(x.message, 'bad');
          return false;
        }
        if (window.GTG_MFA) await GTG_MFA.backupBox(r.backup);
      },
      '',
      false,
      'Make new codes'
    ),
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
