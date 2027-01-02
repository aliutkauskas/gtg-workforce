/*
 * money/payment-reminders.js
 * Automatic payment reminders to clients: the window with the on/off switch, who is next and what was sent.
 * The server plans and sends them (pb_hooks/gtg_chase.js). This page draws the invoices it attaches.
 */
let CH = null; // the last answer of the server: { on, mail, test, list, log, need }
let CHK = ''; // the invoices and company details CH was asked for
let CHB = 0; // busy
const chaseOn = () => !!window.GTG_SERVER && ['superadmin', 'admin', 'accountant'].includes(S?.role) && perm('invoices.manage');
// Asks again only when an unpaid invoice, a client or the company details changed. Runs after every drawing of the page.
function chaseSync(force) {
  if (!chaseOn()) {
    CH = null;
    CHK = '';
    return;
  }
  const U = RAW.invoices.filter(i => i.status === 'sent');
  const k = JSON.stringify([S.role, U.map(i => [i, by('clients', i.clientId)]), coAll()]);
  if (S.cos || CHB || (!force && k === CHK)) return; // reminders run for all companies together
  CHK = k;
  CHB = 1;
  return chaseGet().finally(() => {
    CHB = 0;
  });
}
async function chaseGet() {
  try {
    const was = CH && CH.on;
    CH = await GTG_SERVER.api('/api/gtg/chase');
    for (const id of CH.need) {
      const i = by('invoices', id);
      if (i) await GTG_SERVER.api('/api/gtg/chase/paper', { method: 'POST', json: { id, html: invFile(i) } });
    }
    if ($('#chase')) chaseDraw();
    else if (was !== CH.on) schedule();
  } catch {
    // Not reachable now: the next change of an invoice or the next start of the app asks again.
    if ($('#chase')) $('#chase').innerHTML = '<p class="warn">Could not load. Close this window and try again.</p>';
  }
}
const CHWHY = {
  off: 'You stopped reminders for this client',
  credit: 'Has a credit note',
  done: 'All 3 reminders sent. Time to call them.',
  email: 'No email address for this client',
  zero: 'Nothing left to pay'
};
function chaseRow(x) {
  const btn =
    x.why === 'email'
      ? `<button class="sm" data-a="editClient" data-id="${e(x.clientId)}">Add email</button>`
      : x.why === 'off' || (!x.why && CH.on)
        ? `<button class="sm" data-a="chaseStop" data-id="${e(x.clientId)}">${x.why ? 'Start again' : 'Stop reminders'}</button>`
        : '';
  const next = x.why
    ? CHWHY[x.why]
    : CH.on
      ? `Reminder ${x.n} of 3 ${x.ready ? 'goes out next working morning' : 'on ' + fd(x.on) + ' if not paid'}`
      : x.n > 1
        ? pl(x.n - 1, 'reminder', 'reminders') + ' sent so far'
        : '';
  return `<div><div><div class="t">${e(x.client)} · ${e(x.number)} · ${e(x.amount)}</div><small>${pl(x.late, 'day', 'days')} late</small>${next ? `<small>${next}</small>` : ''}</div>${btn}</div>`;
}
function chaseDraw() {
  const b = $('#chase');
  if (!b || !CH) return;
  const late = CH.list.filter(x => x.late > 0),
    now = late.filter(x => x.ready);
  b.innerHTML = `<label class="tg chsw"><input type="checkbox" id="chase-on" data-a="chaseTurn"${CH.on ? ' checked' : ''}><span></span> ${CH.on ? 'Automatic reminders are on' : 'Automatic reminders are off'}</label>
 <p class="note">When a client is late, they get an email 3, 10 and 20 days after the due date, with the invoice as PDF. Emails go out on working days at 8:00 Vilnius time. They stop as soon as you mark the invoice paid.</p>
 ${CH.test ? '<p class="warn">This is the test site, so no emails go out from here.</p>' : !CH.mail ? '<p class="warn">Email is not set up yet. The super admin does it on the Email page.</p>' : ''}
 <h3>Late invoices</h3>
 <div class="list">${late.map(chaseRow).join('') || '<p class="note">Nobody is late. Nothing to send.</p>'}</div>
 ${CH.on && CH.mail && now.length ? `<div class="acts"><button data-a="chaseRun">${ic('mail')}Send the ${now.length} due now</button></div>` : ''}
 ${
   CH.log.length
     ? `<h3>Sent before</h3><div class="list">${CH.log
         .map(
           l =>
             `<div><div><div class="t">${fd(l.date)}</div>${l.sent.map(s => `<small>${e(s)}</small>`).join('')}${l.failed.map(s => `<small class="warn">Not sent: ${e(s)}</small>`).join('')}${l.wait.length ? `<small>Goes out next time: ${e(l.wait.join(', '))}</small>` : ''}${l.sent.length + l.failed.length + l.wait.length ? '' : '<small>Nothing to send</small>'}</div></div>`
         )
         .join('')}</div>`
     : ''
 }`;
  i18nWalk(b);
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  chase: () => {
    modal(
      `<h2>Payment reminders</h2>${window.GTG_SERVER ? '<div id="chase"><p class="note">Loading…</p></div>' : '<p class="note">Automatic reminders are sent by your server, so they are not part of the beta.</p>'}<div class="foot"><button data-a="close">Close</button></div>`,
      1
    );
    if (!window.GTG_SERVER) return;
    if (CH) chaseDraw();
    chaseSync(1);
  },
  chaseTurn: async () => {
    const on = !CH.on,
      now = CH.list.filter(x => x.ready && x.late > 0).length;
    try {
      CH = await GTG_SERVER.api('/api/gtg/chase', { method: 'POST', json: { on } });
      chaseDraw();
      toast(
        on
          ? now
            ? `On. ${pl(now, 'invoice', 'invoices')} will be chased next working morning.`
            : 'Automatic reminders are on'
          : 'Automatic reminders are off'
      );
      await chaseSync(1);
      schedule();
    } catch (x) {
      chaseDraw();
      toast(x.message, 'bad');
    }
  },
  chaseStop: async d => {
    const c = by('clients', d.id);
    if (!c) return;
    await put('clients', { ...c, noChase: c.noChase === '1' ? '' : '1' });
    await chaseSync(1);
  },
  chaseRun: () =>
    confirmBox(
      'Email these clients now? Check first that everything they paid is marked as paid.',
      async () => {
        try {
          const r = await GTG_SERVER.api('/api/gtg/chase/run', { method: 'POST' });
          toast(
            r.failed.length
              ? `${r.failed.length} not sent. See Payment reminders.`
              : `${pl(r.sent.length, 'client', 'clients')} reminded`,
            r.failed.length ? 'bad' : ''
          );
        } catch (x) {
          toast(x.message, 'bad');
        }
        A.chase();
      },
      'Send reminders'
    )
});
