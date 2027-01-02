/*
 * ui/record-forms.js
 * The field lists of the simple records (worker, project, client, car, house, stay, flight, document, cost) and
 * their editor.
 */
const FORMS = {
  worker: () => [
    ...coField('Company that employs them'),
    { t: 'h', l: 'Worker type and country' },
    {
      k: 'wType',
      t: 'seg',
      l: 'Worker type',
      o: [
        ['emp', 'Employee', 'On our own payroll'],
        ['posted', 'Posted worker (A1)', 'Posted abroad with an A1 certificate, plus a daily allowance'],
        ['sub', 'Self-employed or subcontractor', 'Sends us an invoice: no payroll taxes']
      ],
      req: 1
    },
    {
      k: 'workC',
      t: 'select',
      l: 'Country they are posted to',
      o: actryOpts(),
      blank: 'Choose the country',
      req: 1,
      full: 1
    },
    {
      k: 'taxProfile',
      t: 'select',
      l: 'How they are taxed',
      o: Object.entries(TAXL),
      req: 1,
      full: 1
    },
    { t: 'h', l: 'Personal details' },
    { k: 'first', l: 'First name', req: 1 },
    { k: 'last', l: 'Last name', req: 1 },
    { k: 'dob', t: 'date', l: 'Date of birth' },
    { k: 'nat', l: 'Nationality' },
    { k: 'personalCode', l: 'Personal code / ID number' },
    { k: 'phone', l: 'Phone' },
    { k: 'email', t: 'email', l: 'Email (worker login)' },
    { t: 'h', l: 'Work and pay' },
    { k: 'position', l: 'Position', req: 1 },
    { k: 'projectId', t: 'select', l: 'Project', o: pOpts(), blank: 'Not assigned' },
    { k: 'resCountry', t: 'select', l: 'Country of tax residence', o: CTRY, blank: 'From the home address', full: 1 },
    { k: 'finTaxRate', t: 'number', l: 'Finnish tax card rate % (Employee FIN only)' },
    { k: 'taxPct', t: 'number', l: 'Income tax rate % from their tax card (empty = from the country’s rates)' },
    { k: 'a1Gross', t: 'number', l: 'A1: base salary for tax, full month € (empty = company default)' },
    { k: 'dnRate', t: 'number', l: 'A1: secondment allowance €/day (empty = company default)' },
    {
      k: 'npd',
      t: 'select',
      l: 'Tax-free amount (NPD), for Lithuanian income tax',
      o: [
        ['', 'No'],
        ['1', 'Yes, the worker asked for it']
      ]
    },
    { k: 'profCode', l: 'Occupation code for Sodra (4 digits)' },
    {
      k: 'pension3',
      t: 'select',
      l: 'Pension accumulation (II pillar), +3% Sodra',
      o: [
        ['', 'No'],
        ['1', 'Yes, 3% from gross pay']
      ]
    },
    {
      k: 'contractType',
      t: 'select',
      l: 'Contract',
      o: ['Employment contract', 'Fixed-term contract', 'Temporary agency work', 'Posted worker'].map(x => [x, x]),
      blank: 'Choose'
    },
    { k: 'start', t: 'date', l: 'Start date', d: today },
    { k: 'end', t: 'date', l: 'Last working day (when leaving)' },
    {
      k: 'payType',
      t: 'select',
      l: 'Paid by',
      o: [
        ['hourly', 'The hour (hourly rate)'],
        ['daily', 'The day (day rate)'],
        ['monthly', 'The month (fixed salary)']
      ],
      req: 1,
      d: 'hourly'
    },
    { k: 'wage', t: 'number', l: 'Hourly rate €/h (subcontractor: full amount; A1: not used, pay is salary + allowance)' },
    { k: 'dayRate', t: 'number', l: 'Day rate €/day gross' },
    { k: 'salary', t: 'number', l: 'Monthly salary €/month gross' },
    {
      k: 'status',
      t: 'select',
      l: 'Status',
      o: [
        ['active', 'Active'],
        ['inactive', 'Inactive']
      ]
    },
    { t: 'h', l: 'Bank' },
    { k: 'iban', l: 'Bank account (IBAN)' },
    { k: 'bank', l: 'Bank name' },
    { k: 'bic', l: 'Bank SWIFT / BIC' },
    { t: 'h', l: 'Work in Austria' },
    { k: 'kvGroup', t: 'select', l: 'Austrian wage group (KV)', o: KV().groups.map(g => [g[0], g[1]]), blank: 'Not set' },
    { k: 'atSv', l: 'Austrian social insurance number, if any' },
    { t: 'h', l: 'Work in Finland' },
    { k: 'fiTaxNo', l: 'Finnish tax number (veronumero, 12 digits)' },
    { k: 'fiHetu', l: 'Finnish personal ID (henkilötunnus), if any' },
    { k: 'valttiNo', l: 'Valtti card number' },
    { k: 'valttiExpiry', t: 'date', l: 'Valtti card valid until' },
    { t: 'h', l: 'Sodra and A1' },
    { k: 'sodraNo', l: 'Sodra insurance number (if no Lithuanian personal code)' },
    { k: 'a1No', l: 'A1 certificate number' },
    { k: 'a1Expiry', t: 'date', l: 'A1 certificate valid until' },
    { t: 'h', l: 'Self-employed or subcontractor (printed on their monthly invoice)' },
    { k: 'ivNo', l: 'Business certificate or registration no.' },
    { k: 'vatNo', l: 'VAT number (if VAT registered)' },
    {
      k: 'vatMode',
      t: 'select',
      l: 'VAT on their invoice',
      o: [
        ['', 'Not VAT registered: no VAT'],
        ['rc', 'EU VAT payer outside Lithuania: reverse charge 0%'],
        ['lt', 'Lithuanian VAT payer: 21% VAT']
      ],
      full: 1
    },
    {
      k: 'selfReg',
      t: 'select',
      l: 'How they are registered (decides the tax codes)',
      o: Object.entries(SREG),
      blank: 'Choose',
      full: 1
    },
    { k: 'foreignTaxNo', l: 'Tax number in their country of residence' },
    { t: 'h', l: 'Passport and right to work' },
    { k: 'passportNo', l: 'Passport number' },
    { k: 'passportExpiry', t: 'date', l: 'Passport valid until' },
    {
      k: 'permitType',
      t: 'select',
      l: 'Right to work',
      o: ['EU / EEA citizen', 'Temporary residence permit (TRP)', 'National D visa', 'Work permit', 'Other'].map(x => [x, x]),
      blank: 'Choose'
    },
    { k: 'permitNo', l: 'Permit / visa number' },
    { k: 'permitExpiry', t: 'date', l: 'Permit / visa valid until' },
    { t: 'h', l: 'Addresses and emergency contact' },
    { k: 'homeAddress', l: 'Home address (home country)', full: 1 },
    { k: 'ltAddress', l: 'Address while working', full: 1 },
    { k: 'emergencyName', l: 'Emergency contact name' },
    { k: 'emergencyPhone', l: 'Emergency contact phone' },
    { t: 'h', l: 'Skills and kit' },
    { k: 'licence', l: 'Driving licence categories' },
    { k: 'skills', l: 'Certificates / skills' },
    { k: 'sizes', l: 'Clothing / boot size' },
    { k: 'notes', t: 'textarea', l: 'Notes', full: 1 }
  ],
  project: () => [
    ...coField('Company that does the work'),
    { k: 'name', l: 'Project name', req: 1, full: 1 },
    { k: 'clientId', t: 'select', l: 'Client', o: D.clients.map(c => [c.id, c.name]), req: 1 },
    { k: 'site', l: 'Site / address' },
    ...(perm('see.billrates')
      ? [{ k: 'rate', t: 'number', l: 'Client rate €/h (subcontracting: optional, only for extra hourly work)' }]
      : []),
    ...(seeVal() && perm('budget.edit')
      ? [{ k: 'contractValue', t: 'number', l: 'Contract value € without VAT (subcontracting projects)' }]
      : []),
    { k: 'start', t: 'date', l: 'Start' },
    { k: 'end', t: 'date', l: 'End' },
    {
      k: 'status',
      t: 'select',
      l: 'Status',
      o: [
        ['active', 'Active'],
        ['planned', 'Planned'],
        ['finished', 'Finished']
      ]
    },
    {
      k: 'type',
      t: 'select',
      l: 'Type of work',
      o: [
        ['recruitment', 'Recruitment'],
        ['subcontracting', 'Subcontracting']
      ],
      blank: 'Same as the client'
    },
    {
      k: 'country',
      t: 'select',
      l: 'Country of the site',
      o: [...SITE_CTRY.map(c => [c, ctryName(c)]), ['other', 'Other']],
      blank: 'Lithuania'
    },
    { k: 'mainContractor', l: 'Main contractor' },
    { k: 'mcCode', l: 'Main contractor business ID' },
    { k: 'siteNo', l: 'Site number or worksite ID' },
    { k: 'atUid', l: 'Client UID number (ATU…)' },
    { k: 'buak', t: 'select', l: 'BUAK holiday surcharge (construction work)', o: [['on', 'On']], blank: 'Off' }
  ],
  client: () => [
    { t: 'h', l: 'Type of work' },
    {
      k: 'type',
      t: 'select',
      l: 'What we do for this client',
      o: [
        ['recruitment', 'Recruitment: we supply workers, the client runs the work'],
        ['subcontracting', 'Subcontracting: we deliver the work with our own team']
      ],
      req: 1,
      full: 1
    },
    { t: 'h', l: 'Company' },
    { k: 'name', l: 'Company name', req: 1, full: 1 },
    { k: 'code', l: 'Company code' },
    { k: 'vat', l: 'VAT code' },
    { k: 'address', l: 'Registered address', full: 1 },
    { k: 'siteAddress', l: 'Main work site address', full: 1 },
    { t: 'h', l: 'People' },
    { k: 'contact', l: 'Main contact person' },
    { k: 'contactRole', l: 'Their role' },
    { k: 'email', t: 'email', l: 'Email (client login)' },
    { k: 'phone', l: 'Phone' },
    { k: 'approver', l: 'Who approves timesheets' },
    { k: 'approverEmail', t: 'email', l: 'Approver email' },
    { t: 'h', l: 'Billing and contract' },
    { k: 'billingEmail', t: 'email', l: 'Invoices go to (email)' },
    { k: 'terms', t: 'number', l: 'Payment terms, days', d: 30 },
    {
      k: 'noChase',
      t: 'select',
      l: 'Automatic payment reminders',
      o: [
        ['', 'Send them when an invoice is late'],
        ['1', 'Never send them to this client']
      ]
    },
    { k: 'contractNo', l: 'Framework contract no.' },
    { k: 'contractStart', t: 'date', l: 'Contract start' },
    { k: 'contractEnd', t: 'date', l: 'Contract end' },
    { k: 'iban', l: 'Client bank account (IBAN)' },
    { k: 'notes', t: 'textarea', l: 'Notes', full: 1 }
  ],
  car: () => [
    ...coField(),
    { k: 'plate', l: 'Plate', req: 1 },
    { k: 'model', l: 'Make & model', req: 1 },
    { k: 'year', t: 'number', l: 'Year' },
    { k: 'workerId', t: 'select', l: 'Assigned to', o: wOpts(), blank: 'Unassigned' },
    { k: 'insurance', t: 'date', l: 'Insurance valid until' },
    { k: 'inspection', t: 'date', l: 'Technical inspection until' },
    { k: 'mileage', t: 'number', l: 'Mileage, km' },
    { k: 'monthly', t: 'number', l: 'Monthly cost €' }
  ],
  house: () => [
    ...coField(),
    { k: 'name', l: 'Name', req: 1 },
    { k: 'address', l: 'Address', req: 1, full: 1 },
    {
      k: 'country',
      t: 'select',
      l: 'Country (counts towards the 183-day clock)',
      o: SITE_CTRY.map(c => [c, ctryName(c)]),
      blank: 'Read it from the address'
    },
    { k: 'beds', t: 'number', l: 'Beds', req: 1 },
    { k: 'rent', t: 'number', l: 'Monthly rent €' },
    { k: 'landlord', l: 'Landlord', full: 1 }
  ],
  stay: () => [
    { k: 'workerId', t: 'select', l: 'Worker', o: wOpts(), req: 1 },
    { k: 'houseId', t: 'select', l: 'Property', o: D.houses.map(h => [h.id, h.name]), req: 1 },
    { k: 'checkIn', t: 'date', l: 'Check-in', d: today, req: 1 },
    { k: 'checkOut', t: 'date', l: 'Check-out (leave empty if open)' },
    { k: 'deduction', t: 'number', l: 'Monthly deduction from pay €', d: 0 }
  ],
  flight: () => [
    { k: 'ticket', t: 'file', l: 'E-ticket, PDF or photo (the worker can open it)', full: 1, read: 'flight' },
    { k: 'workerId', t: 'select', l: 'Worker', o: wOpts(), req: 1 },
    { k: 'date', t: 'date', l: 'Date', req: 1 },
    { k: 'time', t: 'time', l: 'Departure time' },
    { k: 'from', l: 'From', req: 1 },
    { k: 'to', l: 'To', req: 1 },
    { k: 'airline', l: 'Airline' },
    { k: 'ref', l: 'Booking reference' },
    { k: 'cost', t: 'number', l: 'Cost €' },
    {
      k: 'billTo',
      t: 'select',
      l: 'Paid by',
      o: [
        ['company', 'Company'],
        ['client', 'Rebill to client'],
        ['worker', 'Worker pays']
      ]
    },
    { k: 'projectId', t: 'select', l: 'Charge to project', o: pOpts(), blank: "The worker's project" },
    { k: 'note', l: 'Note for the worker (optional)', full: 1 }
  ],
  doc: () => [
    ...(S.role === 'worker'
      ? []
      : [
          { k: 'file', t: 'file', l: 'Photo or PDF of the document', full: 1, read: 'doc' },
          { k: 'workerId', t: 'select', l: 'Worker', o: wOpts(), req: 1 }
        ]),
    { k: 'title', l: 'Document', req: 1 },
    {
      k: 'type',
      t: 'select',
      l: 'Type',
      o: [
        'ID document',
        'Residence permit',
        'Visa / work permit',
        'Certificate',
        'Medical',
        'Driving licence',
        'Contract',
        'Other'
      ].map(x => [x, x])
    },
    { k: 'expires', t: 'date', l: 'Valid until' }
  ],
  cost: () => [
    { k: 'receipt', t: 'file', l: 'Photo or PDF of the bill (take a photo on your phone)', full: 1, read: 'bill' },
    {
      k: 'category',
      t: 'select',
      l: 'Category',
      o: BCATS.map(x => [x, x])
    },
    { k: 'supplier', l: 'Supplier', req: 1 },
    { k: 'supplierCode', l: 'Supplier company code' },
    { k: 'supplierVat', l: 'Supplier VAT code (for i.SAF)' },
    { k: 'ref', l: 'Invoice no. / description', full: 1 },
    { k: 'date', t: 'date', l: 'Invoice date', d: today },
    { k: 'due', t: 'date', l: 'Due date' },
    { k: 'fxCur', t: 'select', l: 'Currency', o: CURO, d: 'EUR' },
    { k: 'fxNet', t: 'number', l: 'Amount on the bill, excl. VAT' },
    { k: 'fxRate', t: 'number', l: 'Exchange rate: units for 1 euro' },
    { k: 'amount', t: 'number', l: 'Amount € excl. VAT', req: 1 },
    ...coField('Company that pays it'),
    { k: 'vatRate', t: 'select', l: 'VAT', o: VATR() },
    {
      k: 'status',
      t: 'select',
      l: 'Status',
      o: [
        ['unpaid', 'Unpaid'],
        ['paid', 'Paid']
      ]
    },
    { k: 'projectId', t: 'select', l: 'Charge to project', o: pOpts(), blank: 'Company overhead (no project)', full: 1 },
    {
      k: 'sectionId',
      t: 'select',
      l: 'Section of the project',
      o: D.projects.flatMap(p => secsOf(p).map(x => [x.id, x.name])),
      blank: 'No section (site overhead)',
      full: 1
    }
  ]
};
const delBtn = (col, id) =>
  id
    ? `<button type="button" class="no" data-a="del" data-col="${col}" data-id="${e(id)}" style="margin-right:auto">Delete</button>`
    : '';
// An older record has no company written on it: it is the main company's.
const coVal = cur => (cur && coMany() ? { co: coOf(cur) } : {});
const editor =
  (col, key, title, wide) =>
  ({ id, cand, reg }) => {
    const cur = id ? by(col, id) : null;
    const rg = reg ? by('regs', reg) : null; // what the person filled in on the registration page
    const from = !cur && cand ? by('cands', cand) : null; // a new worker who comes from Recruitment
    form(
      (cur ? 'Edit ' : col === 'workers' || col === 'clients' ? 'Register ' : 'Add ') + title,
      FORMS[key](),
      col === 'workers'
        ? { ...wkVals(cur), ...(from ? candVals(from) : {}), ...(rg ? regVals(rg, cur) : {}), ...coVal(cur) }
        : cur && { ...cur, ...coVal(cur) },
      o => {
        const rec = { ...(cur || {}), ...o, id: cur ? cur.id : uid(key[0]) };
        // The type buttons only steer the form; the tax profile already says the same.
        delete rec.wType;
        if (col === 'workers' && rec.taxProfile) rec.kind = rec.taxProfile === 'sub' ? 'subcontractor' : 'employee';
        if (col === 'workers' && rec.taxProfile === 'lt') rec.payType = 'monthly';
        if (col === 'workers') {
          const miss = assignMiss(cur, rec);
          if (miss.length) {
            const lf = lastForm;
            compBlock(
              rec,
              miss,
              () => form(lf[0], lf[1], { ...lf[2], ...o }, lf[3], lf[4], lf[5], lf[6]),
              () => {
                const p = put(col, { ...rec, _override: 1 });
                if (from) candHired(from, rec.id, p);
                if (rg) regDone(rg, rec.id, p);
                toast(`${wn(rec)} assigned without: ${rL(miss)}`);
              }
            );
            return;
          }
        }
        const p = put(col, rec);
        if (from) candHired(from, rec.id, p);
        if (rg) regDone(rg, rec.id, p);
        if (!cur && col === 'workers') {
          const sent = autoSend('onboard', rec.id);
          if (sent.length) toast(`${wn(rec)} registered · ${sent.length} onboarding documents requested`);
        }
      },
      rg ? '' : delBtn(col, id),
      col === 'workers' || col === 'clients',
      rg ? 'Approve' : undefined
    );
  };

function hoursForm(h) {
  const w = S.role === 'worker' ? by('workers', S.id) : null;
  const f = [
    ...(S.role === 'worker' ? [] : [{ k: 'workerId', t: 'select', l: 'Worker', o: wOpts(), req: 1 }]),
    { k: 'projectId', t: 'select', l: 'Project', o: pOpts(), req: 1, d: w?.projectId },
    { k: 'date', t: 'date', l: 'Date', d: today, req: 1 },
    { k: 'start', t: 'time', l: 'Start', d: '08:00', req: 1 },
    { k: 'end', t: 'time', l: 'End', d: '16:30', req: 1 },
    { k: 'brk', t: 'number', l: 'Break, minutes', d: 30 },
    { k: 'note', l: 'Note', full: 1 }
  ];
  const v = h ? { ...h, brk: Math.max(0, Math.round((tm(h.end) - tm(h.start) - h.hours) * 60)) } : null;
  form(
    h ? 'Edit hours' : 'Log hours',
    f,
    v,
    o => {
      const hrs = Math.max(0, Math.round((tm(o.end) - tm(o.start) - o.brk / 60) * 4) / 4);
      const r = {
        ...(h || {}),
        workerId: o.workerId || S.id,
        projectId: o.projectId,
        date: o.date,
        start: o.start,
        end: o.end,
        hours: hrs,
        ot: 0,
        note: o.note,
        status: perm('hours.edit') && h ? h.status : 'pending',
        id: h ? h.id : uid('h')
      };
      put('hours', r);
      toast(S.role === 'worker' ? 'Sent for approval' : 'Saved');
    },
    h && perm('hours.edit') ? delBtn('hours', h.id) : ''
  );
}
const tm = s => {
  const [a, b] = (s || '0:0').split(':').map(Number);
  return a + b / 60;
};

// ---------- actions: what the buttons of this section do ----------
Object.assign(A, {
  editWorker: editor('workers', 'worker', 'worker'),
  editProject: editor('projects', 'project', 'project'),
  editClient: editor('clients', 'client', 'client'),
  editCar: editor('cars', 'car', 'car'),
  editHouse: editor('houses', 'house', 'property'),
  editStay: editor('stays', 'stay', 'stay')
});
