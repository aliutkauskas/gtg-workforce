/*
 * progress/report-export.js
 * The site progress report of one project: a printable page (Print or PDF) and an Excel file (.xlsx).
 * Clients get the same report without crew names, tasks and site problems.
 */
// ---------- a small Excel (.xlsx) writer: a stored ZIP with plain sheet XML ----------
const CRC_T = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
const crc32 = b => {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC_T[(c ^ b[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
// files: [[name, text]] → Uint8Array of a ZIP with every file stored (no compression)
function zipStore(files) {
  const enc = new TextEncoder();
  const parts = [],
    cen = [];
  let off = 0;
  const u16 = (v, a, i) => ((a[i] = v & 255), (a[i + 1] = (v >>> 8) & 255));
  const u32 = (v, a, i) => (u16(v & 0xffff, a, i), u16(v >>> 16, a, i + 2));
  files.forEach(([name, text]) => {
    const nb = enc.encode(name),
      db = enc.encode(text),
      crc = crc32(db);
    const h = new Uint8Array(30 + nb.length);
    u32(0x04034b50, h, 0);
    u16(20, h, 4);
    u16(0x0800, h, 6);
    u32(crc, h, 14);
    u32(db.length, h, 18);
    u32(db.length, h, 22);
    u16(nb.length, h, 26);
    h.set(nb, 30);
    const c = new Uint8Array(46 + nb.length);
    u32(0x02014b50, c, 0);
    u16(20, c, 4);
    u16(20, c, 6);
    u16(0x0800, c, 8);
    u32(crc, c, 16);
    u32(db.length, c, 20);
    u32(db.length, c, 24);
    u16(nb.length, c, 28);
    u32(off, c, 42);
    c.set(nb, 46);
    parts.push(h, db);
    cen.push(c);
    off += h.length + db.length;
  });
  const cl = cen.reduce((s, c) => s + c.length, 0);
  const end = new Uint8Array(22);
  u32(0x06054b50, end, 0);
  u16(files.length, end, 8);
  u16(files.length, end, 10);
  u32(cl, end, 12);
  u32(off, end, 16);
  const out = new Uint8Array(off + cl + 22);
  let p = 0;
  [...parts, ...cen, end].forEach(a => (out.set(a, p), (p += a.length)));
  return out;
}
const xEsc = s =>
  String(s ?? '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
const xCol = i => (i >= 26 ? xCol(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));
// A cell is a value, or {v, s} with style s: 1 bold, 2 whole percent (0.42 shows 42%), 3 title, 4 date.
function xSheet(rows, widths) {
  const cell = (x, r, c) => {
    const o = x && typeof x === 'object' ? x : { v: x };
    const ref = xCol(c) + (r + 1),
      st = o.s ? ` s="${o.s}"` : '';
    if (o.v === '' || o.v == null) return o.s ? `<c r="${ref}"${st}/>` : '';
    if (o.s === 4 && /^\d{4}-\d{2}-\d{2}$/.test(o.v)) {
      const n = (Date.UTC(+o.v.slice(0, 4), +o.v.slice(5, 7) - 1, +o.v.slice(8, 10)) - Date.UTC(1899, 11, 30)) / 864e5;
      return `<c r="${ref}"${st}><v>${n}</v></c>`;
    }
    if (typeof o.v === 'number' && isFinite(o.v)) return `<c r="${ref}"${st}><v>${o.v}</v></c>`;
    return `<c r="${ref}"${st} t="inlineStr"><is><t xml:space="preserve">${xEsc(o.v)}</t></is></c>`;
  };
  const cols =
    widths && widths.length
      ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`
      : '';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"/></sheetViews>${cols}<sheetData>${rows
    .map((row, r) => `<row r="${r + 1}">${(row || []).map((x, c) => cell(x, r, c)).join('')}</row>`)
    .join('')}</sheetData></worksheet>`;
}
// sheets: [[name, rows, widths]] → Uint8Array of an .xlsx file
function xlsxFile(sheets) {
  const nm = sheets.map(([n], i) =>
    xEsc(
      String(n)
        .replace(/[\[\]\*\?\/\\:]/g, ' ')
        .slice(0, 31) || 'Sheet' + (i + 1)
    )
  );
  const ct = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
  const wb = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${nm.map((n, i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`;
  const wbr = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
  const sty = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy-mm-dd"/></numFmts><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="9" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  return zipStore([
    ['[Content_Types].xml', ct],
    ['_rels/.rels', rels],
    ['xl/workbook.xml', wb],
    ['xl/_rels/workbook.xml.rels', wbr],
    ['xl/styles.xml', sty],
    ...sheets.map(([, rows, w], i) => [`xl/worksheets/sheet${i + 1}.xml`, xSheet(rows, w)])
  ]);
}
async function saveBin(name, bytes, type) {
  if (S && S.role !== 'worker' && S.role !== 'client') audit('export', '', name);
  const dl = await getDl();
  if (!dl) return toast("Downloads aren't available here. Open the app in your browser to save the file.");
  try {
    await dl.save({ filename: name, data: new Blob([bytes], { type }) });
    toast('Saved ' + name);
  } catch {
    toast('Download cancelled or not allowed');
  }
}

// ---------- what the report holds (the same numbers as the Progress page) ----------
function prgRep(pid) {
  const g = progOf(pid);
  const p = g.p;
  const staff = S.role !== 'client' && S.role !== 'worker';
  const W = stW(p);
  const n = g.T.length;
  const cSt = t =>
    cPct(t, g.S_) >= 100 ? 'Done' : isLate(t, g.S_) ? 'Overdue' : cPct(t, g.S_) > 0 ? 'In progress' : 'Not started';
  const ws = wkStart(today);
  return {
    g,
    p,
    staff,
    n,
    status: n ? varPill(g.var).replace(/<[^>]+>/g, '') : '',
    week: g.feed.filter(l => !l.undo && (l.d || '') >= ws).length,
    late: g.T.filter(t => isLate(t, g.S_)).length,
    stages: g.S_.map(s => {
      const d = g.T.filter(t => isDone(t, s)).length;
      return { s, w: W[s] || 0, d, pct: n ? (d / n) * 100 : 0 };
    }),
    phases: g.ph.map(([ph, L]) => ({ ph, ...phStat(L, g.S_), st: phPill(phStat(L, g.S_)).replace(/<[^>]+>/g, '') })),
    circuits: g.T.map(t => ({
      t,
      name: cTxt(t),
      phase: t.phase || 'General',
      panel: isPanel(t),
      done: g.S_.map(s => (isDone(t, s) ? t.done[s].d || today : '')),
      pct: cPct(t, g.S_),
      st: cSt(t),
      who: staff ? cWho(t).map(wname).join(', ') : ''
    })),
    jobs: staff
      ? jobsOf(pid).map(j => {
          const x = jobPrg(j);
          return {
            name: j.name || '',
            stage: j.stage || '',
            crew: (j.crew || []).map(wname).join(', '),
            end: j.end || '',
            d: x.d,
            n: x.n
          };
        })
      : [],
    snags: D.snags.filter(x => x.projectId === pid),
    issues: staff ? D.issues.filter(x => x.projectId === pid && x.status !== 'done') : [],
    diary: D.diary
      .filter(d => d.projectId === pid)
      .sort((a, b) => (a.date < b.date ? 1 : -1))
      .slice(0, 7),
    feed: g.feed.filter(l => !l.undo).slice(0, 20)
  };
}
const prgFile = (p, ext) => 'Progress_' + String(p.name || 'project').replace(/[^\w-]+/g, '_') + '_' + today + '.' + ext;

// ---------- the printable report ----------
const PRR_CSS = `.prr{background:#fff;color:#1b2230;font:13px/1.45 Inter,system-ui,sans-serif;padding:28px 30px;border-radius:12px;max-width:1000px;margin:0 auto}
.prr h1{font:800 22px/1.2 Manrope,Inter,sans-serif;margin:0}.prr h2{font:700 14px/1.3 Inter,sans-serif;margin:22px 0 8px;padding-bottom:4px;border-bottom:2px solid #f28c28;color:#1b2230}
.prr .prh{display:flex;justify-content:space-between;gap:16px;align-items:flex-start;border-bottom:1px solid #e3e7ee;padding-bottom:14px}.prr .prh img{height:38px;margin-bottom:6px}.prr .prh small,.prr .mut{color:#667085}
.prr .prm{text-align:right;font-size:12px}.prr .kp{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-top:16px}.prr .kp div{border:1px solid #e3e7ee;border-radius:10px;padding:10px 12px}
.prr .kp b{display:block;font:800 22px/1.1 Manrope,Inter,sans-serif}.prr .kp small{color:#667085;font-size:11px}.prr .bar{position:relative;height:10px;background:#eef1f5;border-radius:6px;margin:12px 0 4px}
.prr .bar i{position:absolute;inset:0 auto 0 0;background:#f28c28;border-radius:6px}.prr .bar s{position:absolute;top:-3px;bottom:-3px;width:2px;background:#1b2230}
.prr table{width:100%;border-collapse:collapse;font-size:12px}.prr th{text-align:left;font-weight:700;color:#475467;background:#f6f7f9;padding:6px 8px;border-bottom:1px solid #e3e7ee}
.prr td{padding:5px 8px;border-bottom:1px solid #eef1f5;vertical-align:top}.prr td.prn,.prr th.prn{text-align:right;white-space:nowrap}.prr tr{break-inside:avoid}
.prr .ok{color:#12804a;font-weight:600}.prr .bad{color:#c0362c;font-weight:600}.prr .tick{color:#12804a;white-space:nowrap}
.prr .prcir td,.prr .prcir th{white-space:nowrap}.prr .prcir td:last-child{white-space:normal}.prr .prph td{background:#fff7ef;font-weight:700;color:#9a4d00}
.prr .ft{margin-top:22px;font-size:11px;color:#667085;border-top:1px solid #e3e7ee;padding-top:8px}
@media(max-width:640px){.prr{padding:18px 12px}.prr .kp{grid-template-columns:1fr 1fr}.prr .prh{flex-direction:column}.prr .prm{text-align:left}.prr .tw{overflow-x:auto}}
@media print{.prr{padding:0;border-radius:0;max-width:none;-webkit-print-color-adjust:exact;print-color-adjust:exact}.prr table{font-size:10.5px}.prr td,.prr th{padding:4px 5px}.prr h2{break-after:avoid}}`;
document.head.insertAdjacentHTML('beforeend', '<style>' + PRR_CSS + '</style>');
function prgDoc(pid) {
  const r = prgRep(pid),
    { g, p } = r;
  const b = BR();
  const pc = v => Math.round(v) + '%';
  const stCls = s => (s === 'Done' || s === 'Ahead of plan' ? 'ok' : s === 'Overdue' || s === 'Behind plan' ? 'bad' : '');
  const t = (h, rows, num = []) =>
    `<div class="tw"><table><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="prn"' : ''}>${x}</th>`).join('')}</tr></thead><tbody>${rows
      .map(row => `<tr>${row.map((x, i) => `<td${num.includes(i) ? ' class="prn"' : ''}>${x}</td>`).join('')}</tr>`)
      .join('')}</tbody></table></div>`;
  const sg = r.snags;
  const sgOpen = sg.filter(x => x.status === 'open').length,
    sgFix = sg.filter(x => x.status === 'fixed').length,
    sgClosed = sg.filter(x => x.status === 'closed').length;
  return `<div class="prr"><div class="prh"><div><img src="${e(logoSrc())}" alt=""><h1>Site progress report</h1><div><b>${e(p.name)}</b></div><small>${[
    cname(p.clientId),
    p.site,
    p.start ? fd(p.start) + (p.end ? ' – ' + fd(p.end) : '') : ''
  ]
    .filter(Boolean)
    .map(e)
    .join(
      ' · '
    )}</small></div><div class="prm"><b>${e(b.name || 'GTGlobal Engineering')}</b><br>Report date ${fd(today)}<br><span class="mut">Exported by ${e(whoName())}</span></div></div>
<div class="kp"><div><small>Work done</small><b>${pc(g.act)}</b><small>${e(r.status)}</small></div><div><small>Planned by today</small><b>${pc(g.plan)}</b><small>${Math.round(g.var) === 0 ? 'on plan' : Math.abs(Math.round(g.var)) + (g.var > 0 ? ' points ahead' : ' points behind')}</small></div><div><small>Circuits finished</small><b>${g.done} <span class="mut" style="font-size:14px">/ ${r.n}</span></b><small>${r.week} stage ticks this week</small></div><div><small>Overdue circuits</small><b class="${r.late ? 'bad' : ''}">${r.late}</b><small>Last update ${g.last ? fd(g.last) : '—'}</small></div></div>
<div class="bar"><i style="width:${Math.min(100, g.act)}%"></i><s style="left:${Math.min(100, g.plan)}%"></s></div><small class="mut">Orange bar: work done · dark line: planned by today</small>
<h2>Stages</h2>${t(
    ['Stage', 'Weight', 'Circuits done', 'Done'],
    r.stages.map(s => [e(s.s), pc(s.w), `${s.d} / ${r.n}`, pc(s.pct)]),
    [1, 2, 3]
  )}
${
  r.phases.length > 1 || (r.phases[0] && r.phases[0].ph !== 'General')
    ? `<h2>Phases</h2>${t(
        ['Phase', 'Circuits done', 'Dates', 'Work done', 'Planned', 'Status'],
        r.phases.map(x => [
          `<b>${e(x.ph)}</b>`,
          `${x.done} / ${x.n}`,
          x.start ? fd(x.start) + ' – ' + fd(x.end) : '—',
          pc(x.act),
          pc(x.plan),
          `<span class="${stCls(x.st)}">${e(x.st)}</span>`
        ]),
        [1, 3, 4]
      )}`
    : ''
}
<h2>Circuits</h2>${
    r.n
      ? `<div class="tw"><table class="prcir"><thead><tr><th>Circuit</th>${g.S_.map(x => `<th>${e(x)}</th>`).join('')}<th class="prn">Done</th><th>Finish by</th><th>Status</th>${r.staff ? '<th>Next crew</th>' : ''}</tr></thead><tbody>${r.phases
          .map(
            ph =>
              (r.phases.length > 1 || ph.ph !== 'General'
                ? `<tr class="prph"><td colspan="${g.S_.length + 4 + (r.staff ? 1 : 0)}">${e(ph.ph)}</td></tr>`
                : '') +
              r.circuits
                .filter(c => c.phase === ph.ph)
                .map(
                  c =>
                    `<tr><td><b>${e(c.name)}</b>${c.panel ? ' <small class="mut">Panel</small>' : ''}</td>${c.done.map(d => `<td>${d ? `<span class="tick">✓ ${fd(d).slice(0, 6)}</span>` : '<span class="mut">–</span>'}</td>`).join('')}<td class="prn">${pc(c.pct)}</td><td>${c.t.end ? fd(c.t.end).slice(0, 6) : '—'}</td><td><span class="${stCls(c.st)}">${c.st}</span></td>${r.staff ? `<td>${e(c.who)}</td>` : ''}</tr>`
                )
                .join('')
          )
          .join('')}</tbody></table></div>`
      : '<p class="mut">No circuits yet.</p>'
  }
${
  r.jobs.length
    ? `<h2>Crew tasks</h2>${t(
        ['Task', 'Stage', 'Crew', 'Finish by', 'Done'],
        r.jobs.map(j => [`<b>${e(j.name)}</b>`, e(j.stage), e(j.crew || '—'), j.end ? fd(j.end) : '—', `${j.d} / ${j.n}`]),
        [4]
      )}`
    : ''
}
<h2>Snags</h2>${
    sg.length
      ? `<p>${sgOpen} to fix · ${sgFix} fixed, waiting for a check · ${sgClosed} closed</p>${
          sgOpen + sgFix
            ? t(
                ['No.', 'Snag', 'Where', 'Status', 'Raised'],
                sg
                  .filter(x => x.status !== 'closed')
                  .sort((a, b) => (+a.no || 0) - (+b.no || 0))
                  .map(x => [
                    e(String(x.no || '')),
                    e(x.title || ''),
                    e(x.location || ''),
                    e((SNST[x.status] || SNST.open)[0]),
                    fd(x.raisedOn)
                  ])
              )
            : ''
        }`
      : '<p class="mut">No snags.</p>'
  }
${
  r.staff
    ? `<h2>Open site problems</h2>${
        r.issues.length
          ? t(
              ['Problem', 'Reported', 'By'],
              r.issues.map(x => [e(x.title || x.note || ''), fd(x.raisedOn), e(x.raisedBy || '')])
            )
          : '<p class="mut">None open.</p>'
      }`
    : ''
}
<h2>Site diary</h2>${
    r.diary.length
      ? t(
          ['Date', 'On site', 'Work done', 'Delays'],
          r.diary.map(d => [
            fd(d.date),
            num(+d.headcount || 0),
            e(d.work || ''),
            d.delays ? `<span class="bad">${e(d.delays)}</span>` : ''
          ])
        )
      : '<p class="mut">No diary entries yet.</p>'
  }
${
  r.feed.length
    ? `<h2>Latest ticks</h2>${t(
        ['Date', 'Circuit', 'Stage', ...(r.staff ? ['By'] : [])],
        r.feed.map(l => [fd(l.d), e(cTxt(l.t)), e(l.s || ''), ...(r.staff ? [e(l.by || '')] : [])])
      )}`
    : ''
}
<div class="ft">${e(b.name || 'GTGlobal Engineering')} · ${e(p.name)} · progress on ${fd(today)}. Work done counts each finished stage by its weight.</div></div>`;
}

// ---------- the Excel file ----------
function prgXlsx(pid) {
  const r = prgRep(pid),
    { g, p } = r;
  const B = v => ({ v, s: 1 }),
    P = v => ({ v: Math.round(v * 10) / 1000, s: 2 }),
    Dt = v => ({ v: v || '', s: 4 });
  const sum_ = [
    [{ v: 'Site progress report', s: 3 }],
    [B('Project'), p.name || ''],
    [B('Client'), cname(p.clientId)],
    [B('Site'), p.site || ''],
    [B('Project dates'), Dt(p.start), Dt(p.end)],
    [B('Report date'), Dt(today)],
    [B('Exported by'), whoName()],
    [],
    [B('Work done'), P(g.act)],
    [B('Planned by today'), P(g.plan)],
    [B('Status'), r.status],
    [B('Circuits finished'), g.done, 'of', r.n],
    [B('Overdue circuits'), r.late],
    [B('Stage ticks this week'), r.week],
    [B('Last update'), Dt(g.last)],
    [B('Snags to fix'), r.snags.filter(x => x.status === 'open').length],
    [B('Snags fixed, to check'), r.snags.filter(x => x.status === 'fixed').length],
    [B('Snags closed'), r.snags.filter(x => x.status === 'closed').length],
    [],
    [B('Stage'), B('Weight'), B('Circuits done'), B('Of'), B('Done')],
    ...r.stages.map(s => [s.s, P(s.w), s.d, r.n, P(s.pct)]),
    [],
    [B('Phase'), B('Circuits done'), B('Of'), B('Start'), B('End'), B('Work done'), B('Planned'), B('Status')],
    ...r.phases.map(x => [x.ph, x.done, x.n, Dt(x.start), Dt(x.end), P(x.act), P(x.plan), x.st])
  ];
  const cir = [
    [
      B('Circuit'),
      B('Phase'),
      B('Panel'),
      ...g.S_.map(s => B(s + ' done')),
      B('Done'),
      B('Start'),
      B('Finish by'),
      B('Status'),
      ...(r.staff ? [B('Next crew')] : [])
    ],
    ...r.circuits.map(c => [
      c.name,
      c.phase,
      c.panel ? 'Yes' : '',
      ...c.done.map(Dt),
      P(c.pct),
      Dt(c.t.start),
      Dt(c.t.end),
      c.st,
      ...(r.staff ? [c.who] : [])
    ])
  ];
  const sheets = [
    ['Summary', sum_, [26, 30, 14, 12, 12, 12, 12, 16]],
    ['Circuits', cir, [34, 16, 8, ...g.S_.map(() => 14), 9, 12, 12, 13, 28]]
  ];
  if (r.jobs.length)
    sheets.push([
      'Crew tasks',
      [
        [B('Task'), B('Stage'), B('Crew'), B('Finish by'), B('Done'), B('Of')],
        ...r.jobs.map(j => [j.name, j.stage, j.crew, Dt(j.end), j.d, j.n])
      ],
      [34, 16, 40, 12, 8, 8]
    ]);
  if (r.snags.length)
    sheets.push([
      'Snags',
      [
        [B('No.'), B('Snag'), B('Where'), B('Status'), B('Raised'), B('Fix by'), B('Fixed')],
        ...r.snags
          .slice()
          .sort((a, b) => (+a.no || 0) - (+b.no || 0))
          .map(x => [
            +x.no || '',
            x.title || '',
            x.location || '',
            (SNST[x.status] || SNST.open)[0],
            Dt(x.raisedOn),
            Dt(x.due),
            Dt(x.fixedOn)
          ])
      ],
      [6, 36, 24, 16, 12, 12, 12]
    ]);
  if (r.diary.length)
    sheets.push([
      'Site diary',
      [
        [B('Date'), B('On site'), B('Weather'), B('Work done'), B('Delays')],
        ...r.diary.map(d => [Dt(d.date), +d.headcount || 0, d.weather || '', d.work || '', d.delays || ''])
      ],
      [12, 9, 14, 60, 40]
    ]);
  if (r.feed.length)
    sheets.push([
      'Latest ticks',
      [
        [B('Date'), B('Circuit'), B('Stage'), ...(r.staff ? [B('By')] : [])],
        ...r.feed.map(l => [Dt(l.d), cTxt(l.t), l.s || '', ...(r.staff ? [l.by || ''] : [])])
      ],
      [12, 34, 16, 22]
    ]);
  return xlsxFile(sheets);
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  prgRep: d => {
    const p = by('projects', d.p);
    if (!p) return;
    modal(
      `<div class="ivwrap">${prgDoc(p.id)}</div><div class="ivbar noprint"><span class="note">${e(p.name)} · ${fd(today)}</span><span class="sp"></span><button data-a="prgXlsx" data-p="${e(p.id)}">${ic('down')}Excel</button><button data-a="invPrint">${ic('print')}Print or PDF</button><button class="pri" data-a="close">Close</button></div>`,
      'inv'
    );
  },
  prgXlsx: d => {
    const p = by('projects', d.p);
    if (!p) return;
    saveBin(prgFile(p, 'xlsx'), prgXlsx(p.id), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  }
});
