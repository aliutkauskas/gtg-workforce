/*
 * documents/templates-and-requests.js
 * Document templates (car and housing rules), sending a document request, and saving a flight with its ticket.
 */
// ---------- document requests & e-sign ----------
const TPL_BODY_CAR = `VEHICLE HANDOVER AGREEMENT

Date: {date}
Company: GTG Global Engineering ("the Company")
Employee: {worker}, {position}

1. The Company hands over the vehicle {car}, registration plate {plate}, for work use on the project {project}.
2. The employee confirms the vehicle was received clean, with no new damage, with documents, keys and a fuel card.
3. The vehicle may only be used for work trips and travel between accommodation and site. Private use needs written permission.
4. The employee must follow traffic rules. Fines received while the vehicle is in their use are paid by the employee.
5. Any accident or damage must be reported to HR the same day, with photos.
6. Damage caused by gross negligence or by driving under the influence may be deducted from salary, as Lithuanian labour law allows.
7. The vehicle must be returned on request or when employment ends, in the same condition apart from normal wear.`;
const TPL_BODY_HOUSE = `ACCOMMODATION RULES

Date: {date}
Employee: {worker}
Address: {address}

1. The accommodation is provided by the Company for the time of the assignment. The monthly deduction from salary is {deduction}.
2. Keep the rooms clean. Shared areas are cleaned on a weekly rota.
3. No smoking inside. No guests staying overnight without permission from HR.
4. Quiet hours are 22:00 to 07:00.
5. Report any damage or repairs needed to HR straight away.
6. On check-out the room is inspected. Damage beyond normal wear may be deducted from salary.
7. Keys must be returned on the check-out date.`;
const fillBody = (t, ctx) => String(t || '').replace(/\{(\w+)\}/g, (m, k) => (ctx[k] != null ? String(ctx[k]) : m));
const reqSt = q => (q.status === 'open' && q.due && q.due < today ? 'overdue' : q.status);
Object.assign(CLS, { open: 'b', submitted: 'a', signed: 'g' });
Object.assign(LBL, { open: 'Waiting for worker', submitted: 'To review', signed: 'Signed' });
function sendRequest(t, wid, extra = {}) {
  const w = by('workers', wid);
  if (!t || !w) return null;
  const car = extra.carId ? by('cars', extra.carId) : carOf(wid);
  const st = extra.stay || curStay(wid);
  const h = st ? by('houses', st.houseId) : null;
  const ctx = {
    date: fd(today),
    worker: wn(w),
    position: w.position,
    project: pname(w.projectId),
    car: car ? car.model : '',
    plate: car ? car.plate : '',
    address: h ? h.address : '',
    deduction: st ? eur(st.deduction) + ' per month' : ''
  };
  const q = {
    id: uid('rq'),
    workerId: wid,
    templateId: t.id,
    name: t.name,
    kind: t.kind,
    docType: t.docType || 'Other',
    needsExpiry: !!t.needsExpiry,
    note: extra.note || t.desc || '',
    due: extra.due || addDays(today, 7),
    status: 'open',
    created: today,
    body: t.kind === 'sign' ? fillBody(t.body, ctx) : '',
    carId: extra.carId || ''
  };
  put('requests', q);
  return q;
}
const autoSend = (trigger, wid, extra) =>
  D.templates
    .filter(t => t.trigger === trigger)
    .map(t => sendRequest(t, wid, extra))
    .filter(Boolean);
const tktOk = f => {
  const u = String(f.ticketUrl || '');
  return u.startsWith('/_blob/') || u.startsWith('data:');
};
const tkt = (f, big) => {
  if (!f.ticketUrl) return f.ticketName ? `<span class="note">${e(f.ticketName)} (sample, no file)</span>` : '';
  if (!tktOk(f)) return '';
  return `<button class="sm${big ? ' pri' : ''}" data-a="viewTicket" data-id="${e(f.id)}">${ic('file')}${big ? 'Open e-ticket' : 'Ticket'}</button>`;
};
let dlNS;
const getDl = async () => {
  if (dlNS !== undefined) return dlNS;
  try {
    dlNS = window.claude && typeof claude.use === 'function' ? await claude.use('downloads') : null;
  } catch {
    dlNS = null;
  }
  return dlNS;
};
async function saveFlight(cur, o) {
  const file = o.ticket;
  delete o.ticket;
  const ret = !cur && o._ret && RD.ret ? RD.ret : null;
  delete o._ret;
  let t = {};
  if (file) {
    toast('Uploading e-ticket…');
    try {
      const st = await storeOnce(file);
      t = { ticketUrl: st.fileUrl, ticketName: st.fileName, ticketType: st.fileType, ticketAt: today };
    } catch (er) {
      toast((er && er.message) || 'Ticket upload failed');
    }
  }
  rdDone();
  await put('flights', { ...(cur || { paid: false }), ...o, ...t, id: cur ? cur.id : uid('f') });
  if (ret)
    await put('flights', {
      paid: false,
      ...o,
      ...t,
      id: uid('f'),
      date: ret.date,
      time: ret.time || '',
      from: ret.from || o.to,
      to: ret.to || o.from,
      cost: 0
    });
  if (ret) toast('Both flights are booked' + (t.ticketUrl ? '. ' + wname(o.workerId) + ' can open the e-ticket now.' : ''));
  else if (t.ticketUrl) toast('E-ticket saved. ' + wname((cur || o).workerId) + ' can open it now.');
}
const fileView = q => {
  const u = String(q.fileUrl || '');
  if (!u) return q.fileName ? `<p class="note">${e(q.fileName)} (sample record, no file attached)</p>` : '';
  const ok = u.startsWith('/_blob/') || u.startsWith('data:');
  if (!ok) return '';
  return (q.fileType || '').startsWith('image/')
    ? `<img class="prev" src="${e(u)}" alt="${e(q.name)}">`
    : `<p><a href="${e(u)}" target="_blank" rel="noopener">${ic('file')} Open ${e(q.fileName || 'file')}</a></p>`;
};
