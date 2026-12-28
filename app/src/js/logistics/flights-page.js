/*
 * logistics/flights-page.js
 * The Flights page.
 */
P.flights = () => {
  if (S.role === 'worker') {
    const mine = D.flights.filter(f => f.workerId === S.id);
    const L = [
      ...mine.filter(f => f.date >= today).sort((a, b) => (a.date < b.date ? -1 : 1)),
      ...mine.filter(f => f.date < today).sort((a, b) => (a.date < b.date ? 1 : -1))
    ];
    return (
      head('My flights', 'Your booked flights and e-tickets') +
      (L.length
        ? `<div class="grid c2">${L.map(f => `<div class="card fcard"><div class="ch"><div class="li"><span class="ib b">${ic('plane')}</span><div><h3>${e(f.from)} → ${e(f.to)}</h3><small class="note">${fd(f.date)}${f.time ? ' · ' + e(f.time) : ''}</small></div></div>${pill(f.date >= today ? 'booked' : 'flown')}</div><dl class="dl" style="margin:12px 0"><dt>Airline</dt><dd>${e(f.airline || '—')}</dd><dt>Booking reference</dt><dd><b>${e(f.ref || '—')}</b></dd>${f.ticketNo ? `<dt>Ticket number</dt><dd>${e(f.ticketNo)}</dd>` : ''}${f.arr ? `<dt>Arrives</dt><dd>${fd(f.arr.slice(0, 10))} · ${e(f.arr.slice(11))}${f.via ? ' · via ' + e(f.via) : ''}</dd>` : ''}${f.bags ? `<dt>Luggage</dt><dd>${e(f.bags)}</dd>` : ''}${f.note ? `<dt>Note from HR</dt><dd>${e(f.note)}</dd>` : ''}</dl>${tkt(f, 1) || `<p class="note">${f.order ? 'The airline sends the ticket and check-in details to your email. You can check in on its site with the booking reference.' : 'The e-ticket will appear here when HR uploads it.'}</p>`}</div>`).join('')}</div>`
        : '<div class="card"><p class="note">No flights booked for you yet.</p></div>')
    );
  }
  const L = [...D.flights].sort((a, b) => (a.date < b.date ? 1 : -1));
  const m = perm('flights.edit');
  const rows = L.map(
    f =>
      `<tr><td>${fd(f.date)}${f.time ? ' <span class="note">' + e(f.time) + '</span>' : ''}${f.date >= today ? '<small class="warn a">Upcoming</small>' : ''}</td><td>${wlink(f.workerId)}</td><td>${e(f.from)} → ${e(f.to)}<small>${e(f.airline)} · ${e(f.ref)}${f.demo ? ' · test, not a real ticket' : ''}</small></td><td class="num">${f.cost ? eur(f.cost) : '<span class="note">in return fare</span>'}</td><td>${f.billTo === 'client' ? 'Rebill client' : f.billTo === 'worker' ? 'Worker pays' : 'Company'}</td><td>${f.cost ? pill(f.paid ? 'paid' : 'unpaid') : ''}</td><td>${tkt(f) || (m ? `<button class="sm" data-a="ticketUp" data-id="${e(f.id)}">${ic('up')}Upload</button>` : '<span class="note">—</span>')}</td><td><div class="acts">${m && f.billUrl && billsOn() ? `<button class="sm" data-a="flBill" data-id="${e(f.id)}">${ic('file')}Invoice</button>` : ''}${m && f.cost && !f.paid ? `<button class="sm ok" data-a="flightPaid" data-id="${e(f.id)}">Mark paid</button>` : ''}${m ? `<button class="sm" data-a="editFlight" data-id="${e(f.id)}">Edit</button>` : ''}</div></td></tr>`
  );
  return (
    head(
      'Flights',
      `${D.flights.filter(f => f.date >= today).length} upcoming · ${eur(sum(D.flights, f => f.cost))} total booked`,
      m
        ? `${flReady() ? `<button data-a="editFlight">Add a ticket</button><button class="pri" data-a="flFind">${ic('search')}Find a flight</button>` : '<button class="pri" data-a="editFlight">Book flight</button>'}`
        : ''
    ) +
    flSetCard() +
    tbl(['Date', 'Worker', 'Route', '#Cost', 'Paid by', 'Payment', 'E-ticket', ''], rows)
  );
};

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  editFlight: d => {
    const cur = d.id ? by('flights', d.id) : null;
    form(
      cur ? 'Edit flight' : 'Book flight',
      FORMS.flight(),
      cur || { workerId: d.w },
      o => saveFlight(cur, o),
      delBtn('flights', d.id)
    );
  },
  flightPaid: d => {
    const f = by('flights', d.id);
    put('flights', { ...f, paid: true });
  },
  ticketUp: d => {
    const f = by('flights', d.id);
    form(
      'Upload e-ticket · ' + wname(f.workerId),
      [
        { k: 'ticket', t: 'file', l: 'E-ticket, PDF or photo', req: 1, full: 1 },
        { k: 'note', l: 'Note for the worker (optional)', full: 1 }
      ],
      { note: f.note },
      o => saveFlight(f, o)
    );
  },
  viewTicket: d => {
    const f = by('flights', d.id);
    if (!f || !tktOk(f)) return;
    const img = (f.ticketType || '').startsWith('image/');
    modal(
      `<h2>E-ticket · ${e(f.from)} → ${e(f.to)}</h2><p class="note" style="margin:4px 0 12px">${fd(f.date)} · ${e(f.airline || '')} · booking ${e(f.ref || '')}${f.note ? ' · ' + e(f.note) : ''}</p>${filePrev(f.ticketUrl, f.ticketName || 'e-ticket_' + (f.ref || f.id), img ? 'image/' : f.ticketType, 'E-ticket')}<div class="foot"><button data-a="close">Close</button></div>`,
      1
    );
  },
  dlTicket: async d => {
    const f = by('flights', d.id);
    const x = await getDl();
    if (!x || !f) return;
    try {
      const blob = await (await fetch(f.ticketUrl)).blob();
      await x.save({ filename: f.ticketName || 'e-ticket_' + (f.ref || f.id), data: blob });
      toast('Saved');
    } catch (er) {
      toast('Download cancelled or not allowed');
    }
  }
});
