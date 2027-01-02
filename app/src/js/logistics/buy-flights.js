/*
 * logistics/buy-flights.js
 * Find and buy flights: a search over many airlines, cheapest first, then buying for a worker with the details from their
 * profile. The server (pb_hooks/gtg_fly.js) talks to the booking service; the page never sees its key.
 */
let FLS = null, // what the server said: { mode: on|sample|off, max, buy, hint, setup }
  FLT = 0;
const FL = { q: null, res: null, err: '', busy: '', o: null, bags: [], pick: [], f: {}, run: 0, note: '' };
async function flLoad(force) {
  if (!window.GTG_SERVER || S.cos || !perm('flights.edit')) return;
  if (!force && FLT && Date.now() - FLT < 300000) return;
  FLT = Date.now();
  const was = JSON.stringify(FLS);
  try {
    FLS = await GTG_SERVER.api('/api/gtg/fly');
  } catch (er) {
    FLS = null;
  }
  if (JSON.stringify(FLS) !== was && !$('.modal')) render();
}
const flReady = () => {
  flLoad();
  return !!FLS && FLS.mode !== 'off' && perm('flights.edit');
};
// The airports people fly from most. Any other one works too, by its 3-letter code.
const FLAP =
  'VNO Vilnius|KUN Kaunas|PLQ Palanga|RIX Riga|TLL Tallinn|HEL Helsinki|TMP Tampere|TKU Turku|OUL Oulu|VAA Vaasa|KUO Kuopio|RVN Rovaniemi|ARN Stockholm Arlanda|GOT Gothenburg|MMX Malmo|LLA Lulea|CPH Copenhagen|BLL Billund|AAL Aalborg|OSL Oslo|BGO Bergen|TRD Trondheim|SVG Stavanger|KEF Reykjavik|WAW Warsaw Chopin|WMI Warsaw Modlin|KRK Krakow|GDN Gdansk|WRO Wroclaw|POZ Poznan|KTW Katowice|RZE Rzeszow|LUZ Lublin|BER Berlin|HAM Hamburg|FRA Frankfurt|HHN Frankfurt Hahn|MUC Munich|DUS Dusseldorf|DTM Dortmund|CGN Cologne|STR Stuttgart|LEJ Leipzig|HAJ Hanover|BRE Bremen|NUE Nuremberg|VIE Vienna|GRZ Graz|LNZ Linz|SZG Salzburg|INN Innsbruck|ZRH Zurich|GVA Geneva|BSL Basel|AMS Amsterdam|EIN Eindhoven|RTM Rotterdam|BRU Brussels|CRL Brussels Charleroi|CDG Paris Charles de Gaulle|ORY Paris Orly|BVA Paris Beauvais|LYS Lyon|NCE Nice|MRS Marseille|LON London, all airports|LHR London Heathrow|LGW London Gatwick|STN London Stansted|LTN London Luton|MAN Manchester|BHX Birmingham|EDI Edinburgh|GLA Glasgow|DUB Dublin|ORK Cork|MAD Madrid|BCN Barcelona|AGP Malaga|ALC Alicante|LIS Lisbon|OPO Porto|FCO Rome Fiumicino|CIA Rome Ciampino|MXP Milan Malpensa|BGY Milan Bergamo|VCE Venice|BLQ Bologna|PRG Prague|BTS Bratislava|BUD Budapest|OTP Bucharest|CLJ Cluj|IAS Iasi|SOF Sofia|VAR Varna|BEG Belgrade|ZAG Zagreb|LJU Ljubljana|ATH Athens|SKG Thessaloniki|LCA Larnaca|IST Istanbul|SAW Istanbul Sabiha|AYT Antalya|TBS Tbilisi|KUT Kutaisi|EVN Yerevan|RMO Chisinau|TAS Tashkent|SKD Samarkand|DXB Dubai|DOH Doha|DEL Delhi|BOM Mumbai|MNL Manila|CEB Cebu|BKK Bangkok|SIN Singapore'
    .split('|')
    .map(x => [x.slice(0, 3), x.slice(4)]);
const apName = c => (FLAP.find(a => a[0] === c) || [])[1] || c;
const apText = c => (c ? (apName(c) === c ? c : `${apName(c)} (${c})`) : '');
// What was typed → an airport code: "Vilnius (VNO)", "vno" or "Vilnius".
function apCode(t) {
  t = String(t || '').trim();
  const m = /\(([A-Za-z]{3})\)\s*$/.exec(t) || /^([A-Za-z]{3})$/.exec(t);
  if (m) return m[1].toUpperCase();
  const n = nrm(t),
    a = n && (FLAP.find(x => nrm(x[1]) === n) || FLAP.find(x => nrm(x[1]).startsWith(n)));
  return a ? a[0] : '';
}
// Never paid here: these open the airline's own site with the route and date (no names go along).
const flLinks = q => {
  const g = `Flights from ${q.from} to ${q.to} on ${q.date}${q.back ? ' through ' + q.back : ' one way'}`;
  return [
    [
      'Ryanair',
      `https://www.ryanair.com/gb/en/trip/flights/select?adults=1&teens=0&children=0&infants=0&dateOut=${q.date}&dateIn=${q.back || ''}&isReturn=${!!q.back}&originIata=${q.from}&destinationIata=${q.to}`
    ],
    ['Wizz Air', `https://wizzair.com/en-gb/booking/select-flight/${q.from}/${q.to}/${q.date}/${q.back || 'null'}/1/0/0/null`],
    ['Google Flights', 'https://www.google.com/travel/flights?q=' + encodeURIComponent(g)]
  ];
};
function flFind(v) {
  const w = by('workers', v.w);
  FL.q = {
    w: v.w || '',
    from: apCode(v.from),
    to: apCode(v.to),
    date: v.date || addDays(today, 7),
    back: '',
    direct: false,
    near: false,
    p: v.p || (w && w.projectId) || ''
  };
  Object.assign(FL, { res: null, err: '', busy: '', o: null, note: '' });
  flDraw();
}
const flHM = t => String(t || '').slice(11, 16);
const flFee = r =>
  !r ? 'ask the airline' : !r.ok ? 'not allowed' : r.fee === null ? 'allowed' : r.fee ? 'fee ' + eur(r.fee) : 'free';
const flLeg = s =>
  `<div class="flleg"><b>${flHM(s.dep)} – ${flHM(s.arr)}${s.arr.slice(0, 10) > s.dep.slice(0, 10) ? '<sup>+1</sup>' : ''}</b><span>${e(s.from.code)} → ${e(s.to.code)}</span><small>${fd(s.dep.slice(0, 10))} · ${s.via.length ? 'via ' + s.via.map(e).join(', ') : 'direct'}</small></div>`;
const flBag = o => (o.bag ? (o.bag > 1 ? o.bag + ' checked bags' : '1 checked bag') : 'Hand luggage only');
const flSample = () =>
  FLS && FLS.mode === 'sample'
    ? '<p class="flnote">These are made-up flights, so you can try the page. Real ones appear once the Duffel key is set.</p>'
    : '';
function flCards() {
  if (FL.busy === 'search')
    return '<div class="flwait" role="status"><span class="spin"></span>Asking the airlines. This can take half a minute.</div>';
  if (FL.err) return `<p class="warn r" role="alert">${e(FL.err)}</p>`;
  if (!FL.res) return '';
  const q = FL.res.q,
    L = FL.res.offers;
  return `${flSample()}<div class="ch"><h3>${L.length ? pl(L.length, 'flight', 'flights') + ', cheapest first' : 'No flights found on this day'}</h3></div>
 ${L.slice(0, FL.all ? 99 : 12)
   .map(
     (o, i) =>
       `<div class="flo${i ? '' : ' best'}"><div class="flw">${i ? '' : '<span class="flb">Cheapest</span>'}<strong>${e(o.air)}</strong>${o.slices.map(flLeg).join('')}</div><div class="flp"><b>${eur(o.eur)}</b><small>${flBag(o)}</small><button type="button" class="${i ? '' : 'pri'}" data-a="flPick" data-id="${e(o.id)}">Choose</button></div></div>`
   )
   .join('')}${L.length > 12 && !FL.all ? `<button type="button" data-a="flAll">Show all ${L.length}</button>` : ''}
 <div class="flx"><b>Compare before you buy</b><p class="note">Ryanair and Wizz Air are not in this list. If they are cheaper, buy there and add the ticket here.</p><div class="acts">${flLinks(
   q
 )
   .map(([n, u]) => `<a class="btn" href="${e(u)}" target="_blank" rel="noopener noreferrer">${n}</a>`)
   .join('')}<button type="button" data-a="flOwn">Add a ticket</button></div></div>`;
}
function flDraw(keep) {
  const top = keep && $('.modal') ? $('.modal').scrollTop : 0;
  if (FL.o) flBuyView();
  else {
    const q = FL.q;
    modal(
      `<h2>Find a flight</h2><form id="flf" class="flf">
 <label class="full">Worker<select name="w">${opt(wOpts(), q.w, 'Choose')}</select></label>
 <label>From<input name="from" list="fl-ap" value="${e(apText(q.from))}" placeholder="City or code" autocomplete="off" required></label>
 <label>To<input name="to" list="fl-ap" value="${e(apText(q.to))}" placeholder="City or code" autocomplete="off" required></label>
 <label>Date<input name="date" type="date" min="${today}" value="${e(q.date)}" required></label>
 <label>Return (optional)<input name="back" type="date" min="${today}" value="${e(q.back)}"></label>
 <label class="chk"><input type="checkbox" name="direct"${q.direct ? ' checked' : ''}> Direct flights only</label>
 <label class="chk"><input type="checkbox" name="near"${q.near ? ' checked' : ''}> Also check the day before and after</label>
 <datalist id="fl-ap">${FLAP.map(([c, n]) => `<option value="${e(n)} (${c})">`).join('')}</datalist>
 <button class="pri full" type="submit"${FL.busy ? ' disabled' : ''}>${ic('search')}Search</button></form><div id="flr" class="flr">${flCards()}</div><div class="foot"><button data-a="close">Close</button></div>`,
      1
    );
  }
  if (keep && $('.modal')) $('.modal').scrollTop = top;
}
async function flSearch() {
  const F = new FormData($('#flf')),
    q = FL.q,
    say = t => {
      FL.err = t;
      FL.res = null;
      $('#flr').innerHTML = flCards();
      i18nWalk($('#flr'));
    };
  ['w', 'date', 'back'].forEach(k => (q[k] = String(F.get(k) || '')));
  q.from = apCode(F.get('from'));
  q.to = apCode(F.get('to'));
  q.direct = !!F.get('direct');
  q.near = !!F.get('near');
  const w = by('workers', q.w);
  if (w) q.p = q.p || w.projectId || '';
  if (!q.from || !q.to) return say('Choose both airports from the list, or type their 3-letter codes.');
  if (q.from === q.to) return say('Choose two different airports.');
  if (q.back && q.back < q.date) return say('The return date is before the flight out.');
  const run = ++FL.run,
    ds = [q.date, ...(q.near ? [addDays(q.date, -1), addDays(q.date, 1)] : [])].filter(
      d => d >= today && (!q.back || d <= q.back)
    );
  Object.assign(FL, { busy: 'search', err: '', res: null, all: false });
  flDraw(1);
  const R = await Promise.all(
    ds.map(date =>
      GTG_SERVER.api('/api/gtg/fly/search', {
        method: 'POST',
        json: { from: q.from, to: q.to, date, back: q.back, direct: q.direct }
      }).catch(er => ({ err: (er && er.message) || 'Could not search. Try again.' }))
    )
  );
  if (run !== FL.run) return;
  FL.busy = '';
  const ok = R.filter(r => r && r.offers);
  if (!ok.length) FL.err = R[0].err;
  else FL.res = { q: { ...q }, offers: ok.flatMap(r => r.offers).sort((a, b) => a.eur - b.eur) };
  if (!$('#flf')) return; // the window was closed while waiting
  flDraw(1);
  if (FL.res) $('#flr').scrollIntoView({ block: 'nearest' });
}
// Airlines print names in plain Latin letters (the server does the same before it buys).
const flLatin = t =>
  String(t || '')
    .replace(
      /[łŁøØđĐßæÆœŒıþÞ]/g,
      c =>
        ({
          ł: 'l',
          Ł: 'L',
          ø: 'o',
          Ø: 'O',
          đ: 'd',
          Đ: 'D',
          ß: 'ss',
          æ: 'ae',
          Æ: 'AE',
          œ: 'oe',
          Œ: 'OE',
          ı: 'i',
          þ: 'th',
          Þ: 'TH'
        })[c]
    )
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
const flTotal = () => FL.o.eur + FL.bags.filter(b => FL.pick.includes(b.id)).reduce((n, b) => n + b.eur, 0);
// What the airline needs from the profile, and what is missing there.
function flNeeds(w) {
  const L = [];
  if (!w) return L;
  if (!w.dob) L.push('date of birth');
  if (!w.email) L.push('email');
  if (!/^(\+|00)\s*\d[\d\s()-]{7,}$/.test(String(w.phone || '').trim())) L.push('phone with country code');
  if (FL.o.pass && !w.passportNo) L.push('passport number');
  if (FL.o.pass && (!w.passportExpiry || w.passportExpiry < FL.o.slices.at(-1).arr.slice(0, 10)))
    L.push('passport that is valid on the day');
  return L;
}
let flCty = null,
  flCtyL = ''; // every country, by its two-letter code, in the language of the page
function flCountries() {
  if (flCty && flCtyL === LANG) return flCty;
  flCtyL = LANG;
  const N = new Intl.DisplayNames([LANG === 'lt' ? 'lt' : 'en'], { type: 'region' }),
    EN = new Intl.DisplayNames(['en'], { type: 'region' }),
    A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  flCty = A.flatMap(a => A.map(b => a + b))
    .map(c => [c, N.of(c), EN.of(c)])
    .filter(
      ([c, n]) =>
        n !== c && !/^(EU|EZ|UN|QO|ZZ|XA|XB|UK|SU|DD|YU|AN|CS|TP|ZR|BU|FX|NT|HV|DY|RH|VD|YD|NH|AC|CP|DG|EA|IC|TA|CQ)$/.test(c)
    )
    .sort((a, b) => a[1].localeCompare(b[1]));
  return flCty;
}
function flBuyView() {
  const o = FL.o,
    f = FL.f,
    w = by('workers', f.w),
    miss = flNeeds(w),
    can = FLS && FLS.buy,
    tot = flTotal(),
    over = tot > ((FLS && FLS.max) || 0);
  modal(
    `<h2>${e(o.air)} · ${e(o.slices[0].from.code)} → ${e(o.slices[0].to.code)}</h2>${flSample()}${FL.note ? `<p class="warn r" role="alert">${e(FL.note)}</p>` : ''}
 <div class="flsum">${o.slices.map(flLeg).join('')}</div>
 <dl class="dl"><dt>Luggage</dt><dd>${flBag(o)}</dd><dt>Changing the date</dt><dd>${flFee(o.change)}</dd><dt>Refund if cancelled</dt><dd>${flFee(o.refund)}</dd></dl>
 <form id="flb" class="flf">
 ${FL.bags.length ? `<fieldset class="full checks"><legend>Add a checked bag</legend>${FL.bags.map(b => `<label class="chk"><input type="checkbox" name="bag" value="${e(b.id)}"${FL.pick.includes(b.id) ? ' checked' : ''}> ${b.kg ? b.kg + ' kg · ' : ''}${e(b.route)} · ${eur(b.eur)}</label>`).join('')}</fieldset>` : ''}
 <label class="full">Worker<select name="w" required>${opt(wOpts(), f.w, 'Choose')}</select></label>
 ${w ? `<p class="full note flwho">Name on the ticket: <b data-noi18n>${e(flLatin(wn(w)))}</b>. It must match the passport.</p>` : ''}
 ${miss.length ? `<p class="full warn r">Missing in the profile: ${miss.map(e).join(', ')}. <button type="button" class="link" data-a="editWorker" data-id="${e(w.id)}">Open the profile</button></p>` : ''}
 <label>In the passport<select name="sex" required>${opt(
   [
     ['m', 'Male'],
     ['f', 'Female']
   ],
   f.sex,
   'Choose'
 )}</select></label>
 ${o.pass ? `<label>Passport given by<select name="passC" required data-noi18n>${opt(flCountries(), f.passC, i18nT('Choose the country'))}</select></label>` : ''}
 <label>Paid by<select name="billTo">${opt(
   [
     ['company', 'Company'],
     ['client', 'Rebill to client'],
     ['worker', 'Worker pays']
   ],
   f.billTo
 )}</select></label>
 <label>Charge to project<select name="projectId">${opt(pOpts(), f.projectId, "The worker's project")}</select></label>
 </form>
 ${can ? (over ? `<p class="warn r">This is over the limit of ${eur(FLS.max)} per ticket.</p>` : '') : '<p class="note">You can look at prices. Buying is for the people the owner allows.</p>'}
 <div class="foot"><button data-a="flBack">Back to the list</button><span style="flex:1"></span><b class="fltot">${eur(tot)}</b>${can ? `<button class="pri" data-a="flBuy"${FL.busy || miss.length || over ? ' disabled' : ''}>${FL.busy === 'buy' ? 'Buying…' : FLS.mode === 'on' ? 'Buy the ticket' : 'Try buying'}</button>` : ''}</div>`,
    1
  );
}
const flRead = () => {
  const F = $('#flb');
  if (!F) return;
  const d = new FormData(F);
  ['w', 'sex', 'passC', 'billTo', 'projectId'].forEach(k => {
    if (d.has(k)) FL.f[k] = String(d.get(k) || '');
  });
  FL.pick = d.getAll('bag').map(String);
};
// Known already from the profile: male or female (asked once), and the passport's country from the nationality.
const flGuess = w => {
  const n = nrm((w && w.nat) || '');
  return {
    sex: (w && w.sex) || '',
    passC: (n && (flCountries().find(([c, l, en]) => nrm(l) === n || nrm(en) === n || c.toLowerCase() === n) || [])[0]) || ''
  };
};
document.addEventListener('submit', ev => {
  if (ev.target.id === 'flf') {
    ev.preventDefault();
    flSearch();
  }
  if (ev.target.id === 'flb') ev.preventDefault();
});
document.addEventListener('change', ev => {
  if (!ev.target.closest('#flb')) return;
  const was = FL.f.w;
  flRead();
  if (FL.f.w !== was) Object.assign(FL.f, flGuess(by('workers', FL.f.w)));
  flDraw(1);
});
// The owner's card on the Flights page while real tickets can't be bought yet.
const flSetCard = () =>
  FLS && FLS.setup
    ? FLS.mode === 'on'
      ? `<div class="card candl"><div class="ch"><h2>Buying flights is on</h2><button class="sm" data-a="flSetup">Set-up</button></div><p class="note">Up to ${eur(FLS.max)} per ticket. Tickets are paid from your Duffel account.</p></div>`
      : `<div class="card candl"><div class="ch"><h2>Buy flights here</h2><button class="sm${FLS.mode === 'off' ? ' pri' : ''}" data-a="flSetup">Set-up</button></div><p class="note">Compare many airlines and buy with the details from the worker's profile. It needs a Duffel account.${FLS.mode === 'sample' ? ' Until then this test site shows made-up flights.' : ''}</p></div>`
    : '';
function flSetup() {
  form(
    'Buying flights · set-up',
    [
      {
        k: 'key',
        t: 'password',
        l: 'Duffel access token',
        full: 1,
        hint:
          FLS && FLS.hint
            ? 'Saved: ' + FLS.hint + '. Leave empty to keep it.'
            : 'Create it at duffel.com, under Developers, Access tokens. It is saved on the server only.'
      },
      { k: 'max', t: 'number', l: 'Most a ticket may cost, €', req: 1, full: 1 }
    ],
    { max: FLS ? FLS.max : 500 },
    async o => {
      try {
        FLS = await GTG_SERVER.api('/api/gtg/fly/config', { method: 'POST', json: { key: o.key || '', max: o.max } });
        toast('Saved');
        render();
      } catch (er) {
        toast((er && er.message) || 'Could not save', 'bad');
        return false;
      }
    },
    FLS && FLS.hint ? '<button type="button" class="no" data-a="flOff" style="margin-right:auto">Switch off</button>' : ''
  );
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  flFind: d => flFind({ w: d.w || '' }),
  flAll: () => {
    FL.all = true;
    flDraw(1);
  },
  flBack: () => {
    flRead();
    FL.q.w = FL.f.w;
    FL.o = null;
    flDraw();
  },
  flOwn: () => {
    const q = FL.res ? FL.res.q : FL.q;
    form(
      'Add a ticket',
      FORMS.flight(),
      { workerId: q.w, date: q.date, from: apText(q.from), to: apText(q.to), projectId: '' },
      o => saveFlight(null, o)
    );
  },
  flPick: async d => {
    const o = FL.res && FL.res.offers.find(x => x.id === d.id);
    if (!o || FL.busy) return;
    const w = by('workers', FL.q.w);
    FL.busy = 'offer';
    toast('Checking the price…');
    try {
      const r = await GTG_SERVER.api('/api/gtg/fly/offer', { method: 'POST', json: { id: o.id } });
      Object.assign(FL, {
        o: r.o,
        bags: r.bags,
        pick: [],
        note: r.o.eur > o.eur + 0.05 ? 'The price went up while you were looking.' : ''
      });
      FL.f = { w: FL.q.w, billTo: 'company', projectId: FL.q.p && by('projects', FL.q.p) ? FL.q.p : '', ...flGuess(w) };
    } catch (er) {
      toast((er && er.message) || 'Search again.', 'bad');
    }
    FL.busy = '';
    if ($('#flf') || FL.o) flDraw();
  },
  flBuy: async () => {
    const F = $('#flb');
    if (FL.busy || !F || !F.reportValidity()) return;
    flRead();
    const f = FL.f,
      w = by('workers', f.w);
    if (perm('workers.edit') && w && w.sex !== f.sex) put('workers', { ...w, sex: f.sex }); // asked only once
    FL.busy = 'buy';
    FL.note = '';
    flDraw(1);
    try {
      const r = await GTG_SERVER.api('/api/gtg/fly/buy', {
        method: 'POST',
        json: {
          offer: FL.o.id,
          bags: FL.pick,
          seen: Math.round(flTotal() * 100) / 100,
          workerId: f.w,
          sex: f.sex,
          passC: f.passC,
          billTo: f.billTo,
          projectId: f.projectId
        }
      });
      FL.busy = '';
      if (r.changed) {
        Object.assign(FL, {
          o: r.o,
          bags: r.bags,
          pick: FL.pick.filter(x => r.bags.some(b => b.id === x)),
          note: 'The price changed. Check it and press again.'
        });
        return flDraw();
      }
      FL.o = null;
      modal(
        `<h2>${r.demo ? 'Test ticket saved' : 'Ticket bought'}</h2><p class="note" style="margin:8px 0">Booking reference <b>${e(r.ref)}</b>. ${r.demo ? 'Nothing was really bought.' : 'The airline emails the ticket to the worker.'}</p><p class="note">The worker sees the flight in the app, and the cost is saved with it.</p>${r.part ? '<p class="warn r">Part of this booking could not be saved in the list. Check it and add the missing flight.</p>' : ''}<div class="foot"><button class="pri" data-a="close">Done</button></div>`
      );
    } catch (er) {
      FL.busy = '';
      FL.note = (er && er.message) || 'Something went wrong. Look in the list of flights before you try again.';
      flDraw();
    }
  },
  flSetup: () => flSetup(),
  flOff: () =>
    confirmBox(
      'Switch off buying flights? The key is deleted from the server.',
      async () => {
        try {
          FLS = await GTG_SERVER.api('/api/gtg/fly/config', { method: 'POST', json: { clear: true } });
          toast('Buying flights is off');
          render();
        } catch (er) {
          toast((er && er.message) || 'Could not save', 'bad');
        }
      },
      'Switch off'
    )
});
