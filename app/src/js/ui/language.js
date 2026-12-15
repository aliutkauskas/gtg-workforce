/*
 * ui/language.js
 * Per-user language. English is written in the code; other languages translate the page as it is drawn, from
 * app/i18n/.
 */
// ---------- language (per user): English is written in the code; other languages translate the page as it is drawn ----------
const LANGS = [
  ['en', 'English'],
  ['lt', 'Lietuvių']
];
const T_ = { lt: /*I18N_LT*/ {} };
T_.de = {
  'Days worked': 'Arbeitstage',
  'Payslip': 'Lohn- und Gehaltsabrechnung',
  'Employee': 'Arbeitnehmer',
  'Personal code {n}': 'Persönlicher Code {0}',
  'Project': 'Projekt',
  'Tax profile': 'Steuerprofil',
  'Employee A1': 'Arbeitnehmer mit A1 (entsandt)',
  'Employee LT': 'Arbeitnehmer Litauen',
  'Employee FIN': 'Arbeitnehmer Finnland',
  'Status': 'Status',
  'Paid {n}': 'Bezahlt am {0}',
  'Not paid yet': 'Noch nicht bezahlt',
  'Paid to': 'Überwiesen auf',
  'Earnings': 'Bezüge',
  'Amount': 'Betrag',
  'Base salary': 'Grundlohn',
  '{n} days': '{0} Tage',
  '{n} h': '{0} Std.',
  '{n}% of {n}': '{0} % von {1}',
  'Overtime': 'Überstunden',
  'Extra pay': 'Zusatzvergütung',
  'Secondment allowance': 'Entsendezulage',
  'Secondment allowance, Lithuania': 'Entsendezulage, Litauen',
  'Secondment allowance, Austria': 'Entsendezulage, Österreich',
  'Secondment allowance, Finland': 'Entsendezulage, Finnland',
  '{n} days × {n}, tax-free': '{0} Tage × {1}, steuerfrei',
  'Total accrued': 'Summe der Bezüge',
  'Gross pay': 'Bruttobezug',
  'Deductions': 'Abzüge',
  'Income tax {n}%': 'Lohnsteuer Litauen (GPM) {0} %',
  'Sodra {n}% (social {n}% + health {n}%)': 'Sodra {0} % (Sozialversicherung {1} % + Krankenversicherung {2} %)',
  'Sodra {n}% (social {n}% + pension accumulation {n}% + health {n}%)':
    'Sodra {0} % (Sozialversicherung {1} % + Pensionsvorsorge {2} % + Krankenversicherung {3} %)',
  'Deducted, paid': 'Abzüge gesamt, abgeführt',
  'Remaining to be paid': 'Auszahlungsbetrag',
  'Net pay': 'Nettobezug',
  'Accommodation': 'Unterkunft',
  'None': 'Keine',
  'Tax-free amount (NPD) applied:': 'Steuerfreibetrag (NPD) angewendet:',
  'Tax-free amount (NPD) applied: {n}.': 'Steuerfreibetrag (NPD) angewendet: {0}.',
  'Applied only when the worker asks for it.': 'Wird nur auf Antrag des Arbeitnehmers angewendet.',
  'Posted worker with an A1 certificate.': 'Entsandter Arbeitnehmer mit A1-Bescheinigung.',
  'Base salary taxed in Lithuania, plus a tax-free secondment allowance for each day abroad.':
    'Grundlohn in Litauen versteuert, zuzüglich steuerfreier Entsendezulage für jeden Tag im Ausland.',
  'Rates are {n} estimates for the accountant to confirm.':
    'Die Sätze für {0} sind Schätzungen und werden vom Steuerberater bestätigt.',
  'Regular hours': 'Normalstunden',
  '{n} h × {n}': '{0} Std. × {1}',
  'Monthly salary': 'Monatsgehalt',
  '{n}% of the month': '{0} % des Monats',
  'Day rate': 'Tagessatz',
  '{n} days × {n}': '{0} Tage × {1}',
  'Monthly salary {n} gross': 'Monatsgehalt {0} brutto',
  '{n} of {n} working days': '{0} von {1} Arbeitstagen',
  'Net pay works out at {n} a day and {n} an hour (8-hour day).':
    'Netto ergibt das {0} pro Tag und {1} pro Stunde (8-Stunden-Tag).',
  'Tax-free amount (NPD): {n} applied.': 'Steuerfreibetrag (NPD): {0} angewendet.',
  'Tax-free amount (NPD): not applied.': 'Steuerfreibetrag (NPD): nicht angewendet.',
  'Works in Lithuania without an A1.': 'Arbeitet in Litauen ohne A1.',
  'Monthly gross salary paid by working days, with Lithuanian income tax and Sodra.':
    'Monatliches Bruttogehalt nach Arbeitstagen, mit litauischer Lohnsteuer und Sodra.',
  'Holiday pay': 'Urlaubsentgelt',
  '{n} days × {n} average daily pay': '{0} Tage × {1} durchschnittlicher Tagesverdienst',
  'Sick pay, days {n}–{n}': 'Krankenentgelt, Tag {0}–{1}',
  '{n} days × {n}% of {n} (no Sodra on it)': '{0} Tage × {1} % von {2} (ohne Sodra)',
  'Employer pays on top:': 'Der Arbeitgeber zahlt zusätzlich:',
  'Remaining to be paid ': 'Auszahlungsbetrag'
};
const MSH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  MLG = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December'
  ];
const LTM = [
  'sausis',
  'vasaris',
  'kovas',
  'balandis',
  'gegužė',
  'birželis',
  'liepa',
  'rugpjūtis',
  'rugsėjis',
  'spalis',
  'lapkritis',
  'gruodis'
];
const langKey = () => 'gtg-lang:' + ((window.GTG_ME && GTG_ME.email) || (S ? S.role + ':' + (S.id || '') : 'guest'));
const curLang = () => {
  try {
    const v = localStorage.getItem(langKey()) || localStorage.getItem('gtg-lang') || 'en';
    return T_[v] || v === 'en' ? v : 'en';
  } catch {
    return 'en';
  }
};
let LANG = curLang();
const I18N_MISS = new Map();
let entSig = '',
  entRx = null;
function i18nRe() {
  const sig =
    (D.workers || []).length +
    '|' +
    (D.clients || []).length +
    '|' +
    (D.projects || []).length +
    '|' +
    (D.houses || []).length +
    '|' +
    (D.cusers || []).length +
    '|' +
    (D.tasks || []).length;
  if (sig !== entSig || !entRx) {
    entSig = sig;
    const N = new Set();
    (D.workers || []).forEach(w => {
      if (w.first && w.last) N.add(w.first + ' ' + w.last);
      if (w.first && w.first.length > 2) N.add(w.first);
    });
    (D.clients || []).forEach(c => {
      c.name && N.add(c.name);
      c.contact && N.add(c.contact);
    });
    (D.projects || []).forEach(p => {
      p.name && N.add(p.name);
      p.site && N.add(p.site);
    });
    (D.houses || []).forEach(h => h.name && N.add(h.name));
    (D.tasks || []).forEach(t => {
      if (t.phase && /\d/.test(t.phase)) N.add(t.phase);
      if (t.from && t.from.length > 2) N.add(t.from);
      if (t.to && t.to.length > 2) N.add(t.to);
    });
    (D.cusers || []).forEach(u => {
      if (u.name) {
        N.add(u.name);
        N.add(u.name.split(' ')[0]);
      }
    });
    (D.clients || []).forEach(c => c.contact && N.add(c.contact.split(' ')[0]));
    ['Rasa', 'Laura', 'Vaida'].forEach(x => N.add(x));
    ['Alan', 'Rasa Vaitkienė', 'Laura Stankevičienė', 'Vaida Jankauskienė', 'GTGlobal Engineering'].forEach(x => N.add(x));
    if (window.GTG_ME && GTG_ME.name) N.add(GTG_ME.name);
    const L = [...N]
      .filter(x => x && x.length > 1)
      .sort((a, b) => b.length - a.length)
      .map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    entRx = new RegExp(
      '(^|[^A-Za-zÀ-ž])(' +
        (L.length ? L.join('|') : '(?!)') +
        ')(?![A-Za-zÀ-ž])|' +
        '(\\d{1,2} (?:' +
        MSH.join('|') +
        ')(?: \\d{4})?|(?:' +
        MLG.join('|') +
        ') \\d{4}|[−-]?€?\\d+(?:[.,:/\\-]\\d+)*)',
      'g'
    );
  }
  return entRx;
}
function locVal(m) {
  if (LANG === 'de') {
    let y = m.match(/^(\d{1,2}) ([A-Z][a-z]{2})(?: (\d{4}))?$/);
    if (y && MSH.includes(y[2]))
      return y[1].padStart(2, '0') + '.' + String(MSH.indexOf(y[2]) + 1).padStart(2, '0') + '.' + (y[3] || '');
    y = m.match(/^([A-Z][a-z]+) (\d{4})$/);
    if (y && MLG.includes(y[1])) return DEM[MLG.indexOf(y[1])] + ' ' + y[2];
    y = m.match(/^([−-]?)€(\d{1,3}(?:,\d{3})*(?:\.\d+)?)$/);
    if (y) return y[1] + y[2].replace(/,/g, '#').replace('.', ',').replace(/#/g, '.') + ' €';
    if (/^\d+\.\d+$/.test(m)) return m.replace('.', ',');
    return m;
  }
  if (LANG !== 'lt') return m;
  let x = m.match(/^(\d{1,2}) ([A-Z][a-z]{2})(?: (\d{4}))?$/);
  if (x && MSH.includes(x[2])) {
    const mo = String(MSH.indexOf(x[2]) + 1).padStart(2, '0'),
      d = x[1].padStart(2, '0');
    return x[3] ? x[3] + '-' + mo + '-' + d : mo + '-' + d;
  }
  x = m.match(/^([A-Z][a-z]+) (\d{4})$/);
  if (x && MLG.includes(x[1])) return x[2] + ' m. ' + LTM[MLG.indexOf(x[1])];
  return m;
}
function tr1(p) {
  const d = T_[LANG];
  if (!d) return p;
  if (d[p] != null) return d[p];
  const vals = [];
  const k = p.replace(i18nRe(), (m, pr, ent) => {
    vals.push(ent != null ? ent : locVal(m));
    return ent != null ? (pr || '') + '{s}' : '{n}';
  });
  if (k !== p && d[k] != null) {
    let i = 0;
    return d[k].replace(/\{(\d)\}|\{[sn]\}/g, (m, ix) => (ix != null ? (vals[+ix] ?? '') : (vals[i++] ?? '')));
  }
  {
    const f = k.match(/^(.+) for (.+)$/);
    if (f && d[f[1]] != null && d[f[2]] != null) return d[f[1]] + ' (' + d[f[2]] + ')';
  }
  if (/[A-Za-z]{2}/.test(k) && k.replace(/\{[sn]\}/g, '').trim()) I18N_MISS.set(k, (I18N_MISS.get(k) || 0) + 1);
  return vals.length && k !== p ? p.replace(i18nRe(), (m, pr, ent) => (ent != null ? (pr || '') + ent : locVal(m))) : p;
}
function i18nT(v) {
  if (LANG === 'en' || !v || !/[A-Za-z]/.test(v)) return v;
  const lead = v.match(/^\s*/)[0],
    core = v.trim(),
    trail = core ? v.slice(lead.length + core.length) : '';
  if (!core) return v;
  const d = T_[LANG];
  if (d && d[core] != null) return lead + d[core] + trail;
  const pre = core.startsWith('· ') ? '· ' : '',
    suf = core.endsWith(' ·') ? ' ·' : '';
  const mid = core.slice(pre.length, core.length - suf.length);
  if (pre || suf) {
    const t = i18nT(mid);
    return lead + pre + t + suf + trail;
  }
  if (core.includes(' · ')) {
    const ps = core.split(' · ');
    return lead + ps.map(tr1).join(' · ') + trail;
  }
  const r = tr1(core);
  if (
    (r === core || I18N_MISS.has(core.replace(i18nRe(), (m, pr, ent) => (ent != null ? (pr || '') + '{s}' : '{n}')))) &&
    /[.!?:;]\s+\S/.test(core)
  ) {
    const ss = core.replace(/([.!?:;])\s+(?=\S)/g, '$1\u0001').split('\u0001');
    if (ss.length > 1) {
      I18N_MISS.delete(core.replace(i18nRe(), (m, pr, ent) => (ent != null ? (pr || '') + '{s}' : '{n}')));
      return lead + ss.map(tr1).join(' ') + trail;
    }
  }
  return lead + r + trail;
}
const I18N_DONE = new WeakMap(),
  I18N_ATTR = ['placeholder', 'aria-label', 'title', 'data-l'];
const i18nSkip = n => {
  const p = n.parentNode;
  if (!p || p.nodeType !== 1) return true;
  const t = p.nodeName;
  return (
    t === 'SCRIPT' || t === 'STYLE' || t === 'TEXTAREA' || !!(p.closest && p.closest('[data-noi18n],.ivd .ilines td.d,.av,.ini'))
  );
};
function i18nText(n) {
  if (i18nSkip(n)) return;
  const v = n.nodeValue;
  if (I18N_DONE.get(n) === v) return;
  const t = i18nT(v);
  I18N_DONE.set(n, t);
  if (t !== v) n.nodeValue = t;
}
function i18nAttrs(el) {
  if (!el.getAttribute) return;
  let m = I18N_DONE.get(el);
  I18N_ATTR.forEach(a => {
    const v = el.getAttribute(a);
    if (!v) return;
    if (m && m[a] === v) return;
    const t = i18nT(v);
    if (!m) {
      m = {};
      I18N_DONE.set(el, m);
    }
    m[a] = t;
    if (t !== v) el.setAttribute(a, t);
  });
}
function i18nWalk(root) {
  if (LANG === 'en' || !root) return;
  if (root.nodeType === 3) {
    i18nText(root);
    return;
  }
  if (root.nodeType !== 1) return;
  i18nAttrs(root);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode())) i18nText(n);
  root.querySelectorAll('[placeholder],[aria-label],[title],[data-l]').forEach(i18nAttrs);
}
new MutationObserver(ms => {
  if (LANG === 'en') return;
  for (const m of ms) {
    if (m.type === 'childList') m.addedNodes.forEach(i18nWalk);
    else if (m.type === 'characterData') i18nText(m.target);
    else if (m.type === 'attributes') i18nAttrs(m.target);
  }
}).observe(document.documentElement, {
  childList: true,
  subtree: true,
  characterData: true,
  attributes: true,
  attributeFilter: I18N_ATTR
});
function setLang(v) {
  if (!LANGS.some(x => x[0] === v)) return;
  try {
    localStorage.setItem(langKey(), v);
    localStorage.setItem('gtg-lang', v);
  } catch {}
  LANG = v;
  document.documentElement.lang = v;
  if (S && window.GTG_SERVER) GTG_SERVER.api('/api/gtg/me/lang', { method: 'POST', json: { lang: v } }).catch(() => {});
  close();
  render();
}
const langSel = (cls = '') =>
  `<select class="langsel ${cls}" id="langsel${cls ? '-' + cls : ''}" aria-label="Language" data-noi18n>${LANGS.map(([k, l]) => `<option value="${k}"${k === LANG ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
document.addEventListener('change', ev => {
  if (ev.target.classList && ev.target.classList.contains('langsel')) setLang(ev.target.value);
});
