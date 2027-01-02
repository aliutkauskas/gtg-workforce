/*
 * logistics/cars-and-housing.js
 * The Logistics page: cars and housing.
 */
// The two menu groups (Operations, Money) open as a list of their own pages.
P.ops = () => grpPage('ops');
P.money = () => grpPage('money');
// ---------- cars and housing ----------
P.cars = () => {
  const rows = D.cars.map(
    c =>
      `<tr><td><b>${e(c.plate)}</b>${coTag(coOf(c))}<small>${e(c.model)} · ${e(c.year)}</small></td><td>${c.workerId ? wlink(c.workerId) : '<span class="pill n">Unassigned</span>'}</td><td>${exp(c.insurance)}</td><td>${exp(c.inspection)}</td><td class="num">${num(c.mileage)} km</td><td class="num">${eur(c.monthly)}</td><td><div class="acts">${perm('cars.edit') ? `<button class="sm" data-a="assignCar" data-id="${e(c.id)}">${c.workerId ? 'Reassign' : 'Assign'}</button><button class="sm" data-a="editCar" data-id="${e(c.id)}">Edit</button>` : ''}</div></td></tr>`
  );
  return (
    head(
      'Cars',
      `${pl(D.cars.length, 'vehicle', 'vehicles')} · ${D.cars.filter(c => c.workerId).length} assigned · ${eur(sum(D.cars, c => c.monthly))} per month`,
      perm('cars.edit') ? `<button class="pri" data-a="editCar">Add car</button>` : ''
    ) + tbl(['Car', 'Assigned to', 'Insurance', 'Inspection', '#Mileage', '#Monthly cost', ''], rows)
  );
};
P.housing = () => {
  const m = perm('housing.edit');
  const cards = D.houses
    .map(h => {
      const cur = D.stays.filter(s => s.houseId === h.id && stayOn(s, today));
      const up = D.stays.filter(s => s.houseId === h.id && s.checkIn > today);
      return `<div class="card hcard"><div style="display:flex;justify-content:space-between;gap:8px"><div><h2>${e(h.name)}${coTag(coOf(h))}</h2><p class="note" style="margin:4px 0 0">${e(h.address)}</p></div><b>${cur.length}/${e(h.beds)} beds</b></div><div class="track" style="margin:12px 0"><i style="width:${Math.min(100, (cur.length / h.beds) * 100)}%"></i></div>
 <div class="list">${cur.map(s => `<div><div><div class="t">${e(wname(s.workerId))}</div><small>In since ${fd(s.checkIn)}${s.checkOut ? ' · out ' + fd(s.checkOut) : ''}</small></div>${m ? `<button class="sm" data-a="checkout" data-id="${e(s.id)}">Check out</button>` : ''}</div>`).join('')}${up.map(s => `<div><div><div class="t">${e(wname(s.workerId))}</div><small>Arrives ${fd(s.checkIn)}</small></div>${pill('upcoming')}</div>`).join('')}${!cur.length && !up.length ? '<div class="note">Empty</div>' : ''}</div>
 <p class="note" style="margin:12px 0 0">Rent ${eur(h.rent)}/month · ${e(h.landlord)}</p>${m ? `<div class="acts" style="margin-top:10px"><button class="sm" data-a="editHouse" data-id="${e(h.id)}">Edit</button><button class="sm pri" data-a="checkin" data-h="${e(h.id)}">Check in worker</button></div>` : ''}</div>`;
    })
    .join('');
  const log = [...D.stays]
    .sort((a, b) => (a.checkIn < b.checkIn ? 1 : -1))
    .map(s => {
      const end = s.checkOut && s.checkOut < today ? s.checkOut : today;
      const n = s.checkIn > today ? 0 : days(s.checkIn, end);
      return `<tr><td>${wlink(s.workerId)}</td><td>${e(by('houses', s.houseId)?.name)}</td><td>${fd(s.checkIn)}</td><td>${s.checkOut ? fd(s.checkOut) : '—'}</td><td class="num">${n}</td><td class="num">${eur(s.deduction)}</td><td>${pill(stayStatus(s))}</td><td><div class="acts">${m ? `<button class="sm" data-a="editStay" data-id="${e(s.id)}">Edit</button>` : ''}</div></td></tr>`;
    });
  return (
    head(
      'Housing',
      `${D.stays.filter(s => stayOn(s, today)).length} of ${sum(D.houses, h => h.beds)} beds in use · rent ${eur(sum(D.houses, h => h.rent))} per month`,
      m ? `<button class="pri" data-a="editHouse">Add property</button>` : ''
    ) +
    `<div class="grid c2">${cards}</div><div class="sec"><h2>Check-in / check-out log</h2>` +
    tbl(['Worker', 'Property', 'Check-in', 'Check-out', '#Nights', '#Deduction/mo', 'Status', ''], log) +
    `</div>`
  );
};

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  assignCar: d => {
    const c = by('cars', d.id);
    form(
      'Assign ' + c.plate,
      [{ k: 'workerId', t: 'select', l: 'Worker', o: wOpts(), blank: 'Unassigned' }],
      { workerId: c.workerId },
      async o => {
        const old = D.cars.filter(x => x.workerId && x.workerId === o.workerId && x.id !== c.id);
        for (const x of old) await put('cars', { ...x, workerId: '' });
        put('cars', { ...c, workerId: o.workerId });
        if (o.workerId && o.workerId !== c.workerId) {
          const sent = autoSend('car', o.workerId, { carId: c.id });
          toast(c.plate + ' assigned to ' + wname(o.workerId) + (sent.length ? ' · handover agreement sent to sign' : ''));
        } else toast(o.workerId ? c.plate + ' assigned to ' + wname(o.workerId) : 'Car unassigned');
      }
    );
  },
  checkin: d => {
    form('Check in worker', FORMS.stay(), { houseId: d.h, workerId: d.w, checkIn: today, deduction: 150 }, o => {
      const occ = D.stays.filter(s => s.houseId === o.houseId && stayOn(s, o.checkIn)).length;
      const h = by('houses', o.houseId);
      if (h && occ >= h.beds) toast('Note: ' + h.name + ' is already full on that date');
      const st = { ...o, id: uid('st') };
      put('stays', st);
      const sent = autoSend('housing', o.workerId, { stay: st });
      if (sent.length) toast('Checked in · accommodation rules sent to sign');
    });
  },
  checkout: d => {
    const s = by('stays', d.id);
    form('Check out ' + wname(s.workerId), [{ k: 'checkOut', t: 'date', l: 'Check-out date', d: today, req: 1 }], {}, o =>
      put('stays', { ...s, checkOut: o.checkOut })
    );
  }
});
