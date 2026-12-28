/*
 * site/diary.js
 * Site diary.
 */
// ---------- site diary ----------
const WX = ['Sunny', 'Cloudy', 'Rain', 'Snow', 'Wind', 'Frost', 'Fog'];
const diaryProjects = () => D.projects.filter(p => p.status !== 'planned' && (S.role !== 'client' || okP(p.id)));
P.diary = () => {
  const m = perm('diary.edit');
  const ps = diaryProjects();
  const pid = ps.some(p => p.id === F.project) ? F.project : '';
  const L = D.diary
    .filter(d => ps.some(p => p.id === d.projectId) && (!pid || d.projectId === pid))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const miss = ps.filter(p => p.status === 'active' && !D.diary.some(d => d.projectId === p.id && d.date === today));
  return (
    head(
      'Site diary',
      `Daily record per site: people on site, weather, work done, delays and photos`,
      `<select data-f="project" id="f-proj">${opt(
        ps.map(p => [p.id, p.name]),
        pid,
        'All sites'
      )}</select>` +
        (m ? `<button class="pri" data-a="diaryNew" data-p="${e(pid)}">${ic('book')}Write today's entry</button>` : '')
    ) +
    (m && miss.length
      ? `<div class="banner info"><span>No diary entry yet today:</span> <b data-noi18n>${miss.map(p => e(p.name)).join(', ')}</b></div>`
      : '') +
    (L.length
      ? `<div class="diary">${L.slice(0, 40)
          .map(d => {
            const p = by('projects', d.projectId);
            return `<article class="card dentry"><div class="ch"><div><h3>${fd(d.date)} · ${e(p?.name || '')}</h3><small class="note">${e(p?.site || '')} · by ${e(d.author || '')}</small></div><div class="pills">${d.weather ? `<span class="pill n">${e(d.weather)}${d.temp !== '' && d.temp != null ? ' · ' + e(d.temp) + '°C' : ''}</span>` : ''}<span class="pill b">${num(+d.headcount || 0)} on site</span>${d.delays ? '<span class="pill a">Delay</span>' : ''}${d.incident ? '<span class="pill r">Incident</span>' : ''}</div></div>
  <dl class="dl dd"><dt>Work done</dt><dd>${e(d.work || '—')}</dd>${d.delays ? `<dt>Delays</dt><dd>${e(d.delays)}</dd>` : ''}${d.incident ? `<dt>Safety</dt><dd>${e(d.incident)}</dd>` : ''}${d.deliveries ? `<dt>Deliveries / plant</dt><dd>${e(d.deliveries)}</dd>` : ''}</dl>
  ${
    (d.photos || []).length
      ? `<div class="photos">${d.photos
          .filter(x => /^(\/_blob\/|data:image)/.test(x.url || ''))
          .map(
            x =>
              `<button type="button" class="phb" data-a="snPhoto" data-u="${e(x.url)}" aria-label="Open photo"><img src="${e(x.url)}" alt="Site photo" loading="lazy"></button>`
          )
          .join('')}</div>`
      : ''
  }
  ${m ? `<div class="acts" style="margin-top:10px"><button class="sm" data-a="diaryEdit" data-id="${e(d.id)}">Edit</button></div>` : ''}</article>`;
          })
          .join('')}</div>`
      : `<div class="card"><p class="note">No diary entries yet.</p></div>`)
  );
};
function diaryForm(cur, pid) {
  const ps = diaryProjects();
  const p0 = cur ? cur.projectId : pid || ps[0]?.id;
  const onSite = (p, d) =>
    new Set(D.hours.filter(h => h.projectId === p && h.date === d && h.status !== 'rejected').map(h => h.workerId)).size ||
    D.workers.filter(w => w.projectId === p && w.status === 'active').length;
  form(
    cur ? 'Edit diary entry' : 'Site diary entry',
    [
      { k: 'projectId', t: 'select', l: 'Site', o: ps.map(p => [p.id, p.name + ' · ' + (p.site || '')]), req: 1, full: 1 },
      { k: 'date', t: 'date', l: 'Date', req: 1 },
      { k: 'headcount', t: 'number', l: 'People on site' },
      { k: 'weather', t: 'select', l: 'Weather', o: WX.map(x => [x, x]), blank: 'Choose' },
      { k: 'temp', t: 'number', l: 'Temperature °C' },
      { k: 'work', t: 'textarea', l: 'Work done today', full: 1, rows: 3 },
      { k: 'delays', t: 'textarea', l: 'Delays or problems (leave empty if none)', full: 1, rows: 2 },
      { k: 'incident', t: 'textarea', l: 'Safety: incidents or near misses (leave empty if none)', full: 1, rows: 2 },
      { k: 'deliveries', l: 'Deliveries, plant and visitors', full: 1 },
      { k: 'photos', t: 'files', l: 'Photos (up to 4)', full: 1 }
    ],
    cur || { projectId: p0, date: today, headcount: p0 ? onSite(p0, today) : '' },
    async o => {
      const files = (o.photos || []).slice(0, 4);
      delete o.photos;
      const ph = [...((cur && cur.photos) || [])];
      if (files.length) {
        toast('Uploading photos…');
        for (const f of files) {
          try {
            const st = await storeFile(f);
            ph.push({ url: st.fileUrl, name: st.fileName });
          } catch (er) {
            toast((er && er.message) || 'Photo upload failed');
          }
        }
      }
      await put('diary', {
        ...(cur || {}),
        ...o,
        photos: ph.slice(-8),
        id: cur ? cur.id : 'dy-' + o.date.replace(/-/g, '') + '-' + o.projectId,
        author: cur ? cur.author : whoName(),
        updated: today
      });
      toast('Diary saved');
    },
    cur ? delBtn('diary', cur.id) : '',
    1
  );
}

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  diaryNew: d => diaryForm(null, d.p),
  diaryEdit: d => diaryForm(by('diary', d.id))
});
