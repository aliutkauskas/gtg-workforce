/*
 * core/lookups.js
 * Small look-ups on the data: where a worker stays, which car, next flight, invoice and document status, the
 * rate for a worker on a project.
 */
// ---------- derived ----------
const stayOn = (st, d) => st.checkIn <= d && (!st.checkOut || st.checkOut >= d);
const curStay = wid => D.stays.find(s => s.workerId === wid && stayOn(s, today));
const nextStay = wid =>
  D.stays.filter(s => s.workerId === wid && s.checkIn > today).sort((a, b) => (a.checkIn < b.checkIn ? -1 : 1))[0];
const carOf = wid => D.cars.find(c => c.workerId === wid);
const nextFlight = wid =>
  D.flights.filter(f => f.workerId === wid && f.date >= today).sort((a, b) => (a.date < b.date ? -1 : 1))[0];
// A credit note is never overdue: it is money we give back, not money we wait for.
const invSt = i => (i.status === 'sent' && i.due < today && !i.creditOf ? 'overdue' : i.status);
const docSt = d => (d.expires && d.expires < today ? 'expired' : d.status);
const stayStatus = s => (s.checkIn > today ? 'upcoming' : s.checkOut && s.checkOut < today ? 'ended' : 'current');
function rateOf(wid, pid) {
  const r = D.rates.find(x => x.workerId === wid && x.projectId === pid);
  const p = by('projects', pid),
    w = by('workers', wid);
  const bill = +r?.bill || +p?.rate || 0;
  const t = payT(w);
  const payDay = t === 'daily' ? +r?.payDay || +w?.dayRate || 0 : 0;
  const pay = t === 'daily' ? payDay / 8 : t === 'monthly' ? (+w?.salary || 0) / 168 : +r?.pay || +w?.wage || 0;
  return { r, bill, billOt: bill, pay, payDay, payOt: pay };
}
