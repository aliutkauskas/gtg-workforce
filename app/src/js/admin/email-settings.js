/*
 * admin/email-settings.js
 * Email settings (server only, super admin).
 */
// ---------- email settings (server only, super admin) ----------
let MS = null,
  MSerr = '';
async function msLoad() {
  try {
    MS = await GTG_SERVER.api('/api/gtg/mail');
    MSerr = '';
  } catch (x) {
    MSerr = x.message || 'Could not load';
  }
  schedule();
}
P.email = () => {
  if (!window.GTG_SERVER || S.role !== 'superadmin')
    return (
      head('Email', '') + '<div class="card"><p class="note">Email is set up on your own server by the super admin.</p></div>'
    );
  if (!MS && !MSerr) {
    msLoad();
    return head('Email', '') + '<div class="card"><p class="note">Loading…</p></div>';
  }
  if (MSerr) return head('Email', '') + `<div class="card"><p class="warn">${e(MSerr)}</p></div>`;
  const st = MS.enabled ? '<span class="pill g">Sending</span>' : '<span class="pill a">Not set up</span>';
  return (
    head(
      'Email',
      `Welcome emails, password links, timesheet, expiry and tax reminders ${st}`,
      `<button data-a="msTest"${MS.enabled ? '' : ' disabled'}>Send me a test email</button><button class="pri" data-a="msEdit">Mail settings</button>`
    ) +
    `<div class="msg2"><div class="card"><div class="ch"><h2>Mail server</h2></div><dl class="dl"><dt>Sender</dt><dd>${e(MS.senderName)} &lt;${e(MS.senderAddress)}&gt;</dd><dt>Server</dt><dd>${e(MS.host)}:${e(MS.port)} · ${MS.tls ? 'SSL' : 'STARTTLS'}</dd><dt>Login</dt><dd>${e(MS.username || '—')}</dd><dt>Password</dt><dd>${MS.hasPassword ? 'Saved (hidden)' : 'Not set'}</dd><dt>App link in emails</dt><dd>${e(MS.appURL)}</dd></dl></div>
 <div class="card"><div class="ch"><h2>Timesheet reminders</h2><label class="tg"><input type="checkbox" data-a="msRem"${MS.reminders ? ' checked' : ''}><span></span> ${MS.reminders ? 'On' : 'Off'}</label></div><p class="note">Every day at 08:00 (Vilnius time), each subcontractor who hasn't submitted last week's hours (Monday to Sunday) gets an email, until the week is submitted. People on an employment contract are reminded about last month's timesheet, on the first 10 days of the month.</p><div class="acts" style="margin:10px 0"><button class="sm" data-a="msRun"${MS.enabled ? '' : ' disabled'}>Send reminders now</button></div>
 <div class="list">${
   (MS.log || [])
     .slice(0, 10)
     .map(
       l =>
         `<div><div><div class="t">${fd(String(l.date || '').slice(0, 10))} · week ${e(l.week)} · ${l.trigger === 'manual' ? 'sent by hand' : 'daily run'}</div><small>${l.sent.length ? `Reminded ${l.sent.length}: ${e(l.sent.join(', '))}` : 'Everyone had submitted'}${l.failed && l.failed.length ? ` · <b class="warn">${l.failed.length} failed</b>` : ''}</small></div></div>`
     )
     .join('') || '<p class="note">No reminders sent yet.</p>'
 }</div></div>
 <div class="card"><div class="ch"><h2>Expiry reminders</h2><label class="tg"><input type="checkbox" data-a="msExp"${MS.expiry !== false ? ' checked' : ''}><span></span> ${MS.expiry !== false ? 'On' : 'Off'}</label></div><p class="note">At 08:00 (Vilnius time), HR and admins get one email listing passports, visas, Valtti cards, A1 certificates, safety cards and other worker documents, car insurance and inspections that expire in 30, 14, 7 or 1 days, or today. Workers also get a note about their own papers 30 and 7 days ahead.</p><div class="acts" style="margin:10px 0"><button class="sm" data-a="msExpRun"${MS.enabled ? '' : ' disabled'}>Send the list now</button></div>
 <div class="list">${
   (MS.expLog || [])
     .slice(0, 10)
     .map(
       l =>
         `<div><div><div class="t">${fd(String(l.date || '').slice(0, 10))} · ${l.trigger === 'manual' ? 'sent by hand' : 'daily run'}</div><small>${l.items ? `${l.items} item${l.items > 1 ? 's' : ''} · emailed ${e(l.sent.join(', ') || 'nobody')}` : 'Nothing expiring on a reminder day'}${l.failed && l.failed.length ? ` · <b class="warn">${l.failed.length} failed</b>` : ''}</small></div></div>`
     )
     .join('') || '<p class="note">No expiry emails sent yet.</p>'
 }</div></div>
 <div class="card"><div class="ch"><h2>GPM and Sodra reminders</h2><label class="tg"><input type="checkbox" data-a="msTax"${MS.tax !== false ? ' checked' : ''}><span></span> ${MS.tax !== false ? 'On' : 'Off'}</label></div><p class="note">On the 10th and the 14th at 08:00 (Vilnius time), the super admin and the accountant get a list of the payroll tax steps due on the 15th that are not marked done on the Month-end page yet.</p><div class="acts" style="margin:10px 0"><button class="sm" data-a="msTaxRun"${MS.enabled ? '' : ' disabled'}>Send the list now</button></div>
 <div class="list">${
   (MS.taxLog || [])
     .slice(0, 10)
     .map(
       l =>
         `<div><div><div class="t">${fd(String(l.date || '').slice(0, 10))} · ${l.trigger === 'manual' ? 'sent by hand' : 'monthly run'}</div><small>${l.items ? `${l.items} open step${l.items > 1 ? 's' : ''} · emailed ${e(l.sent.join(', ') || 'nobody')}` : 'Everything was marked done'}${l.failed && l.failed.length ? ` · <b class="warn">${l.failed.length} failed</b>` : ''}</small></div></div>`
     )
     .join('') || '<p class="note">No tax reminders sent yet.</p>'
 }</div></div></div>`
  );
};
function msForm() {
  form(
    'Mail settings',
    [
      { t: 'h', l: 'Hostinger mailbox' },
      { k: 'senderAddress', t: 'email', l: 'Send from (email address)', req: 1 },
      { k: 'senderName', l: 'Sender name', req: 1 },
      { k: 'username', l: 'Mailbox login (usually the same address)', req: 1 },
      {
        k: 'password',
        t: 'password',
        l: MS.hasPassword ? 'Mailbox password (leave empty to keep the saved one)' : 'Mailbox password'
      },
      { k: 'host', l: 'Mail server', req: 1 },
      { k: 'port', t: 'number', l: 'Port', req: 1 },
      {
        k: 'tls',
        t: 'select',
        l: 'Security',
        o: [
          ['1', 'SSL (port 465)'],
          ['', 'STARTTLS (port 587)']
        ]
      },
      { k: 'appURL', l: 'App link used in emails', req: 1 },
      {
        k: 'enabled',
        t: 'select',
        l: 'Sending',
        o: [
          ['1', 'On'],
          ['', 'Off']
        ]
      }
    ],
    { ...MS, tls: MS.tls ? '1' : '', enabled: MS.enabled || !MS.hasPassword ? '1' : '', password: '' },
    async o => {
      try {
        const r = await GTG_SERVER.api('/api/gtg/mail', { method: 'POST', json: { ...o, tls: !!o.tls, enabled: !!o.enabled } });
        toast(
          r.enabled
            ? 'Saved. Send yourself a test email to check it.'
            : 'Saved. Sending is off until a password is saved and Sending is on.'
        );
        msLoad();
      } catch (x) {
        toast(x.message, 'bad');
      }
    }
  );
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  msEdit: () => msForm(),
  msTest: async () => {
    try {
      const r = await GTG_SERVER.api('/api/gtg/mail/test', { method: 'POST' });
      toast('Test email sent to ' + r.to);
    } catch (x) {
      toast(x.message, 'bad');
    }
  },
  msRun: () =>
    confirmBox(
      'Email every worker whose timesheet is missing now?',
      async () => {
        try {
          const r = await GTG_SERVER.api('/api/gtg/reminders/run', { method: 'POST' });
          toast(r.sent.length ? `Reminded ${r.sent.length} worker${r.sent.length > 1 ? 's' : ''}` : 'Everyone has submitted');
          msLoad();
        } catch (x) {
          toast(x.message, 'bad');
        }
      },
      'Send reminders'
    ),
  msExp: async () => {
    try {
      await GTG_SERVER.api('/api/gtg/mail', { method: 'POST', json: { expiry: MS.expiry === false } });
      toast(MS.expiry === false ? 'Expiry reminders on' : 'Expiry reminders off');
      msLoad();
    } catch (x) {
      toast(x.message, 'bad');
    }
  },
  msExpRun: () =>
    confirmBox(
      'Email HR and admins the list of everything that expires in the next 30 days now?',
      async () => {
        try {
          const r = await GTG_SERVER.api('/api/gtg/expiry/run', { method: 'POST' });
          toast(
            r.items
              ? `${r.items} item${r.items > 1 ? 's' : ''} sent to ${pl(r.sent.length, 'person', 'people')}`
              : 'Nothing expires in the next 30 days'
          );
          msLoad();
        } catch (x) {
          toast(x.message, 'bad');
        }
      },
      'Send the list'
    ),
  msTax: async () => {
    try {
      await GTG_SERVER.api('/api/gtg/mail', { method: 'POST', json: { tax: MS.tax === false } });
      toast(MS.tax === false ? 'Tax reminders on' : 'Tax reminders off');
      msLoad();
    } catch (x) {
      toast(x.message, 'bad');
    }
  },
  msTaxRun: () =>
    confirmBox(
      'Email the super admin and the accountant the open GPM and Sodra steps now?',
      async () => {
        try {
          const r = await GTG_SERVER.api('/api/gtg/tax/run', { method: 'POST' });
          toast(r.items ? `${r.items} open steps · emailed ${r.sent.length}` : 'Nothing open: no email sent');
          msLoad();
        } catch (x) {
          toast(x.message, 'bad');
        }
      },
      'Send now'
    ),
  msRem: async () => {
    try {
      await GTG_SERVER.api('/api/gtg/mail', { method: 'POST', json: { reminders: !MS.reminders } });
      toast(MS.reminders ? 'Reminders off' : 'Reminders on');
      msLoad();
    } catch (x) {
      toast(x.message, 'bad');
    }
  }
});
