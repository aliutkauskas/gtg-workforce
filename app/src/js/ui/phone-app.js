/*
 * ui/phone-app.js
 * GTG on the phone: how to put it on the home screen, phone reminders on/off, the card on the worker's home page
 * and the number on the app icon. The reminders themselves are sent by the server (pb_hooks/gtg_push.js) and shown
 * by the service worker (web/sw.js); window.GTG_PUSH (web/shim.js) connects the page to both. In the beta (no
 * server) only the install steps are shown.
 */
const isPhone = () => matchMedia('(max-width: 900px)').matches || /iphone|ipad|ipod|android/i.test(navigator.userAgent);
const onIOS = () => (window.GTG_PUSH ? GTG_PUSH.ios() : /iphone|ipad|ipod/i.test(navigator.userAgent));
const asApp = () =>
  window.GTG_PUSH ? GTG_PUSH.installed() : matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
function remindList() {
  const L =
    S.role === 'worker'
      ? [
          'A new task or snag for you',
          'Your timesheet is due (Friday for weekly, the last working day for monthly)',
          'You are still clocked in after 11 hours',
          'Your hours were sent back',
          'A flight is booked or changed',
          'Your passport, permit or other document expires soon',
          'Your pay is sent'
        ]
      : ['manager', 'admin', 'superadmin'].includes(S.role)
        ? [
            'A worker reports a problem on site',
            'Each weekday morning: hours waiting for approval and documents expiring this week'
          ]
        : [];
  if (['superadmin', 'admin', 'accountant'].includes(S.role))
    L.push(
      'Someone else adds a bill or invoice to sort',
      'Each weekday morning: client invoices overdue or due this week, and bills to sort'
    );
  return L.length ? `<ul class="papl">${L.map(x => `<li>${ic('check')}<span>${e(x)}</span></li>`).join('')}</ul>` : '';
}
function installSteps() {
  const ios = onIOS(),
    android = /android/i.test(navigator.userAgent);
  const st = (n, t) => `<li><b>${n}</b><span>${t}</span></li>`;
  const iphone = `<div class="pas"><h3>iPhone</h3><ol>${st(1, 'Open this page in Safari.')}${st(2, 'Tap Share (the square with the arrow).')}${st(3, 'Tap “Add to Home Screen”, then “Add”.')}${st(4, 'Open GTG from the home screen and turn reminders on here.')}</ol></div>`;
  const andr = `<div class="pas"><h3>Android</h3><ol>${st(1, 'Open this page in Chrome.')}${st(2, 'Tap “Install” when it is offered, or the ⋮ menu, then “Install app”.')}${st(3, 'Open GTG from the home screen.')}</ol></div>`;
  const pc = `<div class="pas"><h3>Computer</h3><ol>${st(1, 'Chrome or Edge: the install icon at the right of the address bar.')}${st(2, 'Safari on a Mac: File, then “Add to Dock”.')}</ol></div>`;
  return ios ? iphone + andr : android ? andr + iphone : iphone + andr + pc;
}
function appPanel() {
  const srv = !!window.GTG_PUSH;
  modal(
    `<div class="pap"><div class="paph"><img src="${window.GTG_AUTH ? '/icons/icon-192.png' : ''}" alt="" class="papi"${window.GTG_AUTH ? '' : ' hidden'}><div><h2>GTG on your phone</h2><p class="note">It opens like an app, keeps working without signal and can remind you.</p></div></div>
 <div class="pasec"><div class="pah">${ic('phone')}<h3>On your home screen</h3><span class="pill ${asApp() ? 'g' : 'n'}" id="pains">${asApp() ? 'Done' : 'Not yet'}</span></div>${asApp() ? '<p class="note">You are using the app.</p>' : `${srv && GTG_PUSH.canInstall() ? `<p><button class="pri" data-a="appInstall">${ic('phone')}Install GTG</button></p>` : ''}<div class="pasteps">${installSteps()}</div>`}</div>
 <div class="pasec"><div class="pah">${ic('bell')}<h3>${isPhone() ? 'Reminders on this phone' : 'Reminders on this device'}</h3><span class="pill n" id="pastate">${srv ? 'Checking…' : 'Server only'}</span></div><div id="pabody">${srv ? '' : '<p class="note">Reminders work on app.gtglobaleng.com, not in this preview.</p>'}</div>${remindList()}</div>
 <div class="pasec"><div class="pah">${ic('cloud')}<h3>No signal on site?</h3></div><p class="note">Clock in and out, your hours and the Done ticks on My work are kept on the phone and sent by themselves when the signal is back.</p></div>
 <div class="foot" style="display:flex;justify-content:flex-end;margin-top:14px"><button data-a="close">Close</button></div></div>`
  );
  appPanelState();
}
async function appPanelState() {
  const b = document.getElementById('pabody'),
    p = document.getElementById('pastate');
  if (!b || !p || !window.GTG_PUSH) return;
  const s = await GTG_PUSH.state();
  localStorage.setItem('gtg-push', s);
  const pill = {
    on: ['On', 'g'],
    off: ['Off', 'n'],
    denied: ['Blocked', 'r'],
    install: ['Home screen first', 'a'],
    unsupported: ['Not available', 'n']
  }[s];
  p.textContent = pill[0];
  p.className = 'pill ' + pill[1];
  b.innerHTML = {
    on: `<p class="note">${isPhone() ? 'This phone gets a notice when:' : 'This device gets a notice when:'}</p><div class="acts"><button class="sm" data-a="appTest">${ic('bell')}Send me a test</button><button class="sm" data-a="appPushOff">Turn off</button></div>`,
    off: `<p><button class="pri" data-a="appPushOn">${ic('bell')}Turn on reminders</button></p><p class="note">Your phone asks once whether GTG may send notifications. Tap “Allow”.</p>`,
    denied: `<p class="note">Notifications for GTG are blocked here.</p><p class="note">${onIOS() ? 'Open Settings, then Notifications, then GTG, and switch on “Allow Notifications”.' : 'Tap the lock or settings icon next to the address, allow notifications, then come back here.'}</p>`,
    install: `<p class="note">On iPhone, reminders work in the app on the home screen (iOS 16.4 or newer). Add GTG to your home screen with the steps above, open it from there and turn reminders on.</p>`,
    unsupported: `<p class="note">This browser can't show reminders. On iPhone use Safari, on Android use Chrome.</p>`
  }[s];
}
// Worker home: one card until the app is on the home screen with reminders on (or the worker says not now).
function appCard() {
  if (!window.GTG_AUTH || localStorage.getItem('gtg-appcard') === 'no') return '';
  const app = asApp(),
    on = localStorage.getItem('gtg-push') === 'on';
  if ((app && on) || (!app && !isPhone())) return '';
  return `<div class="card appc"><div class="li"><img src="/icons/icon-192.png" alt="" class="papi sm"><div><h2>${app ? 'Turn on reminders' : 'Get the GTG app'}</h2><p class="note" style="margin:2px 0 0">${app ? 'New tasks, timesheet due, flights and expiring documents, straight to your phone.' : 'On your home screen, with reminders, and it works without signal.'}</p></div></div><div class="acts"><button class="sm pri" data-a="appOpen">${app ? 'Turn on' : 'Set it up'}</button><button class="sm" data-a="appCardNo">Not now</button></div></div>`;
}
// The number on the app icon: the same to-dos as the counts in the menu.
let lastBadge = -1;
function appBadge(cnt) {
  if (!('setAppBadge' in navigator)) return;
  const n = Object.entries(cnt)
    .filter(([k]) => !['ops', 'money'].includes(k))
    .reduce((a, [, v]) => a + (+v || 0), 0);
  if (n === lastBadge) return;
  lastBadge = n;
  (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {});
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  appOpen: () => appPanel(),
  appCardNo: () => {
    localStorage.setItem('gtg-appcard', 'no');
    render();
  },
  appInstall: async () => {
    if (await GTG_PUSH.install()) toast('GTG is being added to your home screen');
    appPanel();
  },
  appPushOn: async () => {
    try {
      await GTG_PUSH.on();
      toast('Reminders are on');
    } catch (x) {
      toast(x.message || 'Reminders could not be turned on');
    }
    await appPanelState();
    render();
  },
  appPushOff: async () => {
    await GTG_PUSH.off();
    toast('Reminders are off on this device');
    await appPanelState();
  },
  appTest: async () => {
    try {
      const r = await GTG_PUSH.test();
      toast(
        r.sent ? 'Test sent. It should arrive in a few seconds.' : 'No device took the test. Turn reminders off and on again.'
      );
    } catch (x) {
      toast(x.message || 'The test could not be sent');
    }
  }
});
