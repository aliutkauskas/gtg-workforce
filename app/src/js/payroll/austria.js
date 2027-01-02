/*
 * payroll/austria.js
 * Austria: KV minimum wage, ZKO3 data, German pay papers (LSD-BG), BUAK.
 */
// ---------- Austria: KV minimum wage, ZKO3 data, German pay papers (LSD-BG), BUAK ----------
// Wage table: Metallgewerbe Arbeiter, monthly minimums from 1 Jan 2026 (wko.at). Hourly = monthly / divisor. Special payments: 14 a year.
const KVDEF = {
  kv: 'Eisen- und Metallverarbeitendes Gewerbe (Metallgewerbe), Arbeiter',
  from: '2026-01-01',
  div: 167,
  sz: 14,
  buakF: 11.85,
  groups: [
    ['T', 'Lohngruppe Techniker', 4160.28],
    ['1', 'Lohngruppe 1 (Spitzenfacharbeiter)', 3808.83],
    ['2', 'Lohngruppe 2 (Qualifizierter Facharbeiter)', 3397.52],
    ['3', 'Lohngruppe 3 (Facharbeiter)', 2948.85],
    ['4', 'Lohngruppe 4 (Besonders qualifizierter Arbeitnehmer)', 2759.39],
    ['5', 'Lohngruppe 5 (Qualifizierter Arbeitnehmer)', 2627.28],
    ['6', 'Lohngruppe 6 (Arbeitnehmer mit Zweckausbildung)', 2571.94],
    ['7', 'Lohngruppe 7 (Arbeitnehmer ohne Zweckausbildung)', 2571.94]
  ]
};
const KV = () => {
  const s = by('settings', 'kvat') || {};
  return { ...KVDEF, ...s, groups: s.groups && s.groups.length ? s.groups : KVDEF.groups };
};
const isAT = p => !!p && p.country === 'AT';
function kvOf(w) {
  const k = KV();
  const g = k.groups.find(x => x[0] === String((w && w.kvGroup) || ''));
  if (!g) return null;
  return { g, k, h: r2(g[2] / k.div), hSz: r2((g[2] * k.sz) / 12 / k.div) };
}
// gross pay per hour as agreed with the worker (before tax)
const paidHr = w =>
  w.payType === 'monthly' ? r2((+w.salary || 0) / KV().div) : w.payType === 'daily' ? r2((+w.dayRate || 0) / 8) : +w.wage || 0;
const atHours = (w, pid, m) =>
  D.hours
    .filter(h => h.workerId === w.id && h.projectId === pid && String(h.date).startsWith(m) && h.status !== 'rejected')
    .sort((a, b) => (a.date < b.date ? -1 : 1));
function atRow(w, p, m) {
  const H = atHours(w, p.id, m);
  const hrs = sum(H, h => +h.hours || 0);
  const days = new Set(H.map(h => h.date)).size;
  const kv = kvOf(w);
  const ph = paidHr(w);
  const otH = sum(H, h => +h.ot || 0);
  const short = kv ? r2(Math.max(0, kv.hSz - ph) * (hrs + 0.5 * otH)) : 0;
  const buak = p.buak && kv ? r2((days * kv.h * 1.2 * kv.k.buakF) / 5) : 0;
  return { w, H, hrs, days, kv, ph, short, buak, st: !kv ? 'nokv' : ph + 0.005 < kv.hSz ? 'short' : 'ok' };
}
const atWorkers = (p, m) => {
  const hw = new Set(D.hours.filter(h => h.projectId === p.id && String(h.date).startsWith(m)).map(h => h.workerId));
  return D.workers.filter(w => (w.projectId === p.id && w.status !== 'inactive') || hw.has(w.id));
};
function atModal(pid) {
  const p = by('projects', pid);
  if (!p) return;
  const m = F.atm || thisMonth;
  const R = atWorkers(p, m).map(w => atRow(w, p, m));
  const k = KV();
  const ed = perm('workers.edit');
  const per = [
    ...new Set([thisMonth, prevMonth, ...D.hours.filter(h => h.projectId === p.id).map(h => String(h.date).slice(0, 7))])
  ]
    .sort()
    .reverse();
  const stP = r =>
    r.st === 'nokv'
      ? '<span class="pill a">No wage group</span>'
      : r.st === 'short'
        ? `<span class="pill r">Short ${eur(r.short)}</span>`
        : '<span class="pill g">At or above</span>';
  const rows = R.map(
    r =>
      `<tr><td><b>${e(wn(r.w))}</b><small>${r.kv ? e(r.kv.g[1]) : 'Set the wage group on the profile'}</small></td><td class="num">${num(r.hrs)} h<small>${r.days} days</small></td><td class="num">${eur(r.ph)}</td><td class="num">${r.kv ? eur(r.kv.hSz) : '—'}<small>${r.kv ? eur(r.kv.h) + ' + 13th and 14th' : ''}</small></td>${p.buak ? `<td class="num">${r.kv ? eur(r.buak) : '—'}</td>` : ''}<td>${stP(r)}</td><td><div class="acts"><button class="sm" data-a="atZko" data-id="${e(r.w.id)}" data-p="${e(p.id)}">ZKO3 data</button><button class="sm" data-a="atTime" data-id="${e(r.w.id)}" data-p="${e(p.id)}">Time record</button>${D.payslips.some(x => x.workerId === r.w.id && x.period === m) ? `<button class="sm" data-a="atPay" data-id="${e(r.w.id)}" data-p="${e(p.id)}">Payslip (DE)</button>` : ''}</div></td></tr>`
  ).join('');
  const sh = R.filter(r => r.st === 'short'),
    nk = R.filter(r => r.st === 'nokv');
  modal(
    `<h2>Austria · ${e(p.name)}</h2><div class="filters"><select id="at-m" data-id="${e(p.id)}" aria-label="Month">${opt(
      per.map(x => [x, fm(x)]),
      m
    )}</select>${ed ? `<button class="sm" data-a="atKv">Wage table</button>` : ''}<a class="btn sm" href="https://www.bmf.gv.at/themen/betrugsbekaempfung/zentrale-koordinationsstelle.html" target="_blank" rel="noopener">File ZKO3 at the BMF</a></div>
 <p class="note">Posted workers must get at least the Austrian collective agreement (KV) wage for their group, plus the 13th and 14th month pay spread over the year. Compared here with the gross hourly pay agreed with each worker. Wage table: ${e(k.kv)}, from ${fd(k.from)}.</p>
 ${sh.length || nk.length ? `<p class="warn ${sh.length ? 'r' : 'a'}">${sh.length ? `${sh.length === 1 ? e(wn(sh[0].w)) + ' is' : sh.length + ' workers are'} paid below the Austrian minimum this month. Top up ${eur(sum(sh, r => r.short))} in total.` : ''}${nk.length ? ` ${nk.length === 1 ? e(wn(nk[0].w)) + ' has' : nk.length + ' workers have'} no wage group yet.` : ''}</p>` : ''}
 ${tbl(['Worker', '#Hours', '#Paid per hour', '#KV minimum per hour', ...(p.buak ? ['#BUAK holiday surcharge'] : []), 'Check', ''], R.length ? [rows] : [], 'stack', 'Nobody on this project yet.')}
 ${p.buak ? `<p class="note">BUAK is on for this project: holiday surcharge per working day = KV hourly wage × 1.2 × ${num(k.buakF)} ÷ 5. Total for ${fm(m)}: <b>${eur(sum(R, r => r.buak))}</b>, reported and paid to BUAK.</p>` : ''}
 <p class="note">Keep these on site in German for the whole posting: employment contract, payslips and proof of payment, time records and the wage group (LSD-BG). The ZKO3 notice must be filed before work starts.</p>
 <div class="foot" style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:14px"><button data-a="atAll" data-id="${e(p.id)}">${ic('down')}Download all papers (German)</button><button class="pri" data-a="close">Close</button></div>`,
    'wide'
  );
}
// German documents
const deD = d => (d ? String(d).slice(8, 10) + '.' + String(d).slice(5, 7) + '.' + String(d).slice(0, 4) : '');
const deE = v =>
  (Math.round((+v || 0) * 100) / 100).toLocaleString('de-AT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
const DEM = [
  'Jänner',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember'
];
const deM = m => DEM[+String(m).slice(5, 7) - 1] + ' ' + String(m).slice(0, 4);
const DEW = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const DEN = {
  Lithuania: 'Litauen',
  Latvia: 'Lettland',
  Estonia: 'Estland',
  Poland: 'Polen',
  Ukraine: 'Ukraine',
  India: 'Indien',
  Philippines: 'Philippinen',
  Uzbekistan: 'Usbekistan',
  Belarus: 'Belarus',
  Moldova: 'Moldau',
  Romania: 'Rumänien',
  Georgia: 'Georgien',
  Kazakhstan: 'Kasachstan',
  Turkey: 'Türkei',
  Nepal: 'Nepal'
};
const deHead = (t, sub, cid) => {
  const co = COMP(cid);
  return `<header class="ih"><div class="ifrom"><img class="ilogo" src="${logoSrc()}" alt=""><div><b>${e(co.name || 'GTGlobal Engineering')}</b><span>${e(t)}</span>${co.code || co.address ? `<small class="ico">${[co.code && 'Unternehmenscode ' + e(co.code), co.vat && 'UID ' + e(co.vat), co.address && e(co.address)].filter(Boolean).join(' · ')}</small>` : ''}</div></div><div class="it"><h1>${e(sub)}</h1></div></header><div class="rule"></div>`;
};
const dl2 = L =>
  `<dl class="meta de">${L.filter(x => x[1] !== undefined && x[1] !== null)
    .map(([a, b]) => `<dt>${e(a)}</dt><dd>${b === '' ? '<span class="miss">fehlt</span>' : e(b)}</dd>`)
    .join('')}</dl>`;
function zkoDoc(w, p) {
  const co = COMP(coOf(w));
  const c = by('clients', p.clientId) || {};
  const kv = kvOf(w);
  const H = D.hours.filter(h => h.workerId === w.id && h.projectId === p.id).sort((a, b) => (a.date < b.date ? -1 : 1));
  const st = (w.start && p.start && w.start > p.start ? w.start : p.start) || '';
  const sh = H[0] ? `${H[0].start || '07:00'}–${H[0].end || '15:30'}` : '';
  return `<article class="ivd de" data-noi18n lang="de">${deHead('Daten für die Entsendemeldung ZKO3', wn(w), coOf(w))}
 <section class="dsec"><h4>1. Arbeitgeber</h4>${dl2([
   ['Name', co.legal || co.name || ''],
   ['Anschrift', co.address || ''],
   ['UID-Nummer', co.vat || ''],
   ['Unternehmenscode', co.code || ''],
   ['Telefon', co.phone || ''],
   ['E-Mail', co.email || '']
 ])}</section>
 <section class="dsec"><h4>2. Auftraggeber in Österreich</h4>${dl2([
   ['Name', p.mainContractor || c.name || ''],
   ['Anschrift', c.address || ''],
   ['UID-Nummer', p.atUid || c.vat || '']
 ])}</section>
 <section class="dsec"><h4>3. Arbeitnehmer</h4>${dl2([
   ['Name', wn(w)],
   ['Geburtsdatum', deD(w.dob)],
   ['Staatsangehörigkeit', DEN[w.nat] || w.nat || ''],
   ['Sozialversicherungsnummer im Heimatstaat', w.personalCode || w.sodraNo || ''],
   ['Österreichische SV-Nummer', w.atSv || undefined],
   ['Wohnadresse', w.homeAddress || ''],
   ['A1-Bescheinigung', w.a1No ? w.a1No + (w.a1Expiry ? ', gültig bis ' + deD(w.a1Expiry) : '') : ''],
   ['Tätigkeit', w.position || '']
 ])}</section>
 <section class="dsec"><h4>4. Entsendung</h4>${dl2([
   ['Beginn der Tätigkeit', deD(st)],
   ['Voraussichtliches Ende', deD(p.end)],
   ['Arbeitsort (Baustelle)', p.site || ''],
   ['Normalarbeitszeit', '40 Stunden pro Woche, Montag bis Freitag' + (sh ? ', ' + sh : '')],
   ['Kollektivvertrag', kv ? kv.k.kv : ''],
   ['Einstufung', kv ? kv.g[1] : ''],
   ['Mindestlohn laut KV', kv ? deE(kv.h) + ' pro Stunde' : ''],
   ['Vereinbartes Bruttoentgelt', deE(paidHr(w)) + ' pro Stunde'],
   ['Lohnunterlagen bereitgehalten', 'am Arbeitsort, in deutscher Sprache']
 ])}</section>
 <footer class="if"><span>Diese Daten werden vor Arbeitsbeginn elektronisch an die Zentrale Koordinationsstelle (ZKO) des BMF gemeldet. Felder mit „fehlt" bitte vorher ergänzen.</span></footer></article>`;
}
function timeDoc(w, p, m) {
  const H = atHours(w, p.id, m);
  const kv = kvOf(w);
  const brk = h => {
    const [a, b] = [h.start, h.end].map(x => {
      const [hh, mm] = String(x || '0:0').split(':');
      return +hh * 60 + (+mm || 0);
    });
    return h.start && h.end ? Math.max(0, b - a - Math.round((+h.hours || 0) * 60)) : 0;
  };
  return `<article class="ivd de" data-noi18n lang="de">${deHead('Arbeitszeitaufzeichnung', deM(m), coOf(w))}
 <section class="parties"><div><h4>Arbeitnehmer</h4><b>${e(wn(w))}</b><p>${e(w.position || '')}</p></div><div><h4>Arbeitsort</h4><b>${e(p.name)}</b><p>${e(p.site || '')}</p></div><div><dl class="meta"><dt>Einstufung</dt><dd>${kv ? e(kv.g[1]) : '—'}</dd></dl></div></section>
 <div class="tw"><table><thead><tr><th>Datum</th><th>Beginn</th><th>Ende</th><th class="am">Pause (Min.)</th><th class="am">Stunden</th><th class="am">davon Überstunden</th></tr></thead><tbody>${H.map(h => `<tr><td>${DEW[new Date(h.date + 'T00:00:00Z').getUTCDay()]}, ${deD(h.date)}</td><td>${e(h.start || '')}</td><td>${e(h.end || '')}</td><td class="am">${brk(h)}</td><td class="am">${num(+h.hours || 0).replace('.', ',')}</td><td class="am">${h.ot ? num(+h.ot).replace('.', ',') : ''}</td></tr>`).join('') || '<tr><td colspan="6">Keine Stunden in diesem Monat.</td></tr>'}
 <tr class="st"><td colspan="4">Summe</td><td class="am">${num(sum(H, h => +h.hours || 0)).replace('.', ',')}</td><td class="am">${num(sum(H, h => +h.ot || 0)).replace('.', ',')}</td></tr></tbody></table></div>
 <div class="sigs"><div>Arbeitnehmer</div><div>Arbeitgeber</div></div></article>`;
}
// payslip in German: the English document run through a small German dictionary
function deHtml(html) {
  const box = document.createElement('div');
  box.innerHTML = html;
  const L0 = LANG,
    miss = new Set(I18N_MISS.keys());
  LANG = 'de';
  try {
    const tw = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = tw.nextNode())) {
      const v = n.nodeValue;
      n.nodeValue = /[A-Za-z]/.test(v)
        ? i18nT(v)
        : v.replace(
            /([−-]?)€(\d{1,3}(?:,\d{3})*(?:\.\d+)?)/g,
            (m, a, b) => a + b.replace(/,/g, '#').replace('.', ',').replace(/#/g, '.') + ' €'
          );
    }
  } finally {
    LANG = L0;
    [...I18N_MISS.keys()].forEach(k => {
      if (!miss.has(k)) I18N_MISS.delete(k);
    });
  }
  const a = box.querySelector('article');
  if (a) {
    a.setAttribute('data-noi18n', '');
    a.setAttribute('lang', 'de');
  }
  return box.innerHTML;
}
function payDocDe(p) {
  const w = by('workers', p.workerId) || {};
  const kv = kvOf(w);
  const k = KV();
  const ein = kv
    ? `<p class="nt" data-noi18n>Kollektivvertrag: ${e(k.kv)} · Einstufung: ${e(kv.g[1])} · KV-Mindestlohn ${deE(kv.h)} pro Stunde, mit anteiligen Sonderzahlungen ${deE(kv.hSz)}.</p>`
    : '';
  return deHtml(payDoc(p, false)).replace(/<footer class="if">/, ein + '<footer class="if">');
}
const atFile = (title, body) => docFile(title, body).replace('<html lang="en">', '<html lang="de">');
function atPack(p, m) {
  const L = atWorkers(p, m);
  return L.map(w => {
    const ps = D.payslips.find(x => x.workerId === w.id && x.period === m);
    return zkoDoc(w, p) + timeDoc(w, p, m) + (ps ? payDocDe(ps) : '');
  }).join('<div class="pgbr"></div>');
}
function kvForm() {
  const k = KV();
  form(
    'Austrian wage table (KV)',
    [
      { k: 'kv', l: 'Collective agreement', full: 1 },
      { k: 'from', t: 'date', l: 'Valid from' },
      { k: 'div', t: 'number', l: 'Hours divisor (monthly to hourly)' },
      { k: 'sz', t: 'number', l: 'Salaries a year (with 13th and 14th)' },
      { k: 'buakF', t: 'number', l: 'BUAK holiday factor' },
      { k: 'groups', t: 'textarea', l: 'Wage groups, one per line: code; name; monthly minimum', full: 1, rows: 9 }
    ],
    { kv: k.kv, from: k.from, div: k.div, sz: k.sz, buakF: k.buakF, groups: k.groups.map(g => g.join('; ')).join('\n') },
    o => {
      const G = String(o.groups || '')
        .split('\n')
        .map(l => l.split(';').map(x => x.trim()))
        .filter(x => x.length >= 3 && x[0] && +String(x[2]).replace(',', '.') > 0)
        .map(x => [x[0], x[1], +String(x[2]).replace(',', '.')]);
      if (!G.length) {
        toast('Add at least one wage group');
        return false;
      }
      put('settings', {
        ...(by('settings', 'kvat') || {}),
        id: 'kvat',
        kv: o.kv,
        from: o.from,
        div: +o.div || 167,
        sz: +o.sz || 14,
        buakF: +o.buakF || 11.85,
        groups: G
      });
      toast('Wage table saved');
    }
  );
}
let AT_DOC = null;
function atPs(p) {
  const w = by('workers', p.workerId);
  const pr = w && by('projects', w.projectId);
  if (!isAT(pr) || (p.profile || profOf(w)) === 'sub') return null;
  const kv = kvOf(w);
  if (!kv) return { nokv: 1 };
  const hrs = (+p.hours || 0) + 1.5 * (+p.ot || 0);
  const g = pay(p).gross;
  return { kv, short: r2(Math.max(0, kv.hSz * hrs - g)) };
}
const atShortPill = p => {
  const a = atPs(p);
  return !a
    ? ''
    : a.nokv
      ? '<span class="pill a">No Austrian wage group</span>'
      : a.short > 0.005
        ? `<span class="pill r">${eur(a.short)} below the Austrian minimum</span>`
        : '';
};
function atView(title, file, body, pid) {
  AT_DOC = { file, title, body, pid };
  modal(
    `<div class="ivwrap">${body}</div><div class="ivbar noprint"><span class="sp"></span><button data-a="atBack">Back</button><button data-a="atDl">${ic('down')}Download</button><button data-a="invPrint">${ic('print')}Print or PDF</button><button class="pri" data-a="close">Close</button></div>`,
    'inv'
  );
}
addEventListener('change', ev => {
  if (ev.target.id === 'at-m') {
    F.atm = ev.target.value;
    atModal(ev.target.dataset.id);
  }
});

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  atOpen: d => atModal(d.id),
  atKv: () => kvForm(),
  atBack: () => {
    const a = AT_DOC;
    a && atModal(a.pid);
  },
  atDl: () => {
    const a = AT_DOC;
    a && saveText(a.file, atFile(a.title, a.body), 'text/html');
  },
  atZko: d => {
    const w = by('workers', d.id),
      p = by('projects', d.p);
    atView('ZKO3 ' + wn(w), 'ZKO3_' + wn(w).replace(/[^\w-]+/g, '_') + '.html', zkoDoc(w, p), p.id);
  },
  atTime: d => {
    const w = by('workers', d.id),
      p = by('projects', d.p),
      m = F.atm || thisMonth;
    atView(
      'Arbeitszeit ' + wn(w) + ' ' + m,
      'Arbeitszeit_' + wn(w).replace(/[^\w-]+/g, '_') + '_' + m + '.html',
      timeDoc(w, p, m),
      p.id
    );
  },
  atPay: d => {
    const w = by('workers', d.id),
      p = by('projects', d.p),
      m = F.atm || thisMonth;
    const ps = D.payslips.find(x => x.workerId === w.id && x.period === m);
    ps &&
      atView(
        'Lohnzettel ' + wn(w) + ' ' + m,
        'Lohnzettel_' + wn(w).replace(/[^\w-]+/g, '_') + '_' + m + '.html',
        payDocDe(ps),
        p.id
      );
  },
  atAll: d => {
    const p = by('projects', d.id),
      m = F.atm || thisMonth;
    saveText(
      'Lohnunterlagen_' +
        String(p.name)
          .replace(/[^\w-]+/g, '_')
          .slice(0, 40) +
        '_' +
        m +
        '.html',
      atFile('Lohnunterlagen ' + p.name + ' ' + m, atPack(p, m)),
      'text/html'
    );
  }
});
