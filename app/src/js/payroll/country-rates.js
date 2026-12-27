/*
 * payroll/country-rates.js
 * Starting figures for basic payroll in each country. They only fill the setup form: the office checks and confirms them,
 * changes any of them and adds its own lines (payroll/country-payroll.js). Amounts are in the country's own currency.
 *
 * One country: cur currency, y the year of the figures, free tax-free amount a year, costP / costMax standard deduction
 * (percent of gross pay, most a year), bands [up to (a year), rate %, rate % at the end of the band when it climbs],
 * cred yearly amount taken off the tax, lines (below), note what is counted, gap what is NOT counted yet.
 * One line: [type, name, percent, monthly ceiling, taken off before income tax, monthly amount it starts from].
 *   type emp = the worker pays, er = the company pays on top. A fixed amount a month is written as '=99'.
 * Source: PwC Worldwide Tax Summaries (taxsummaries.pwc.com), read 27 Dec 2026, unless src says otherwise.
 */
const RATES_BY = {
  AT: {
    cur: 'EUR',
    y: 2026,
    slug: 'austria',
    bands: [
      [13539, 0],
      [21992, 20],
      [36458, 30],
      [70365, 40],
      [104859, 48],
      [1000000, 50],
      [0, 55]
    ],
    lines: [
      ['emp', 'Social insurance', 18.07, 6930, 1],
      ['er', 'Social insurance', 20.98, 6930],
      ['er', 'Family fund (FLAF)', 3.7],
      ['er', 'Municipal tax', 3],
      ['er', 'Chamber levy', 0.4],
      ['er', 'Employee pension fund', 1.53]
    ],
    gap: 'the 13th and 14th salary at their own low rates, and personal tax credits'
  },
  BE: {
    cur: 'EUR',
    y: 2025,
    slug: 'belgium',
    costP: 30,
    costMax: 5930,
    cred: 2918.43,
    bands: [
      [16320, 26.75],
      [28800, 42.8],
      [49840, 48.15],
      [0, 53.5]
    ],
    lines: [
      ['emp', 'Social security', 13.07, 0, 1],
      ['er', 'Social security', 27]
    ],
    note: 'Average municipal tax of 7% is inside the tax rates.',
    gap: 'the special social security contribution and family reductions'
  },
  BG: {
    cur: 'EUR',
    y: 2026,
    slug: 'bulgaria',
    bands: [[0, 10]],
    lines: [
      ['emp', 'Social and health insurance', 13.78, 2300, 1],
      ['er', 'Social and health insurance', 18.92, 2300]
    ],
    note: 'The company rate depends on the accident risk of the work (18.92% to 19.62%).'
  },
  CH: {
    cur: 'CHF',
    y: 2026,
    slug: 'switzerland',
    bands: [],
    lines: [
      ['emp', 'Old age and disability (AHV/IV/EO)', 5.3, 0, 1],
      ['emp', 'Unemployment (ALV)', 1.1, 12350, 1],
      ['emp', 'Accidents outside work', 1, 12350, 1],
      ['er', 'Old age and disability (AHV/IV/EO)', 5.3],
      ['er', 'Unemployment (ALV)', 1.1, 12350],
      ['er', 'Family fund', 1.5],
      ['er', 'Accidents at work', 1, 12350]
    ],
    note: 'Accident and family fund rates depend on the insurer and the canton.',
    gap: 'income tax (it depends on the canton: put the tax rate on the worker) and the pension plan'
  },
  CZ: {
    cur: 'CZK',
    y: 2026,
    slug: 'czech-republic',
    cred: 30840,
    bands: [
      [1762812, 15],
      [0, 23]
    ],
    lines: [
      ['emp', 'Social security', 7.1, 195868],
      ['emp', 'Health insurance', 4.5],
      ['er', 'Social security', 24.8, 195868],
      ['er', 'Health insurance', 9]
    ]
  },
  DE: {
    cur: 'EUR',
    y: 2026,
    slug: 'germany',
    src: 'https://www.gesetze-im-internet.de/estg/__32a.html',
    free: 1230,
    bands: [
      [12348, 0],
      [17799, 14, 23.97],
      [69878, 23.97, 42],
      [277825, 42],
      [0, 45]
    ],
    lines: [
      ['emp', 'Pension insurance', 9.3, 8450, 1],
      ['emp', 'Unemployment insurance', 1.3, 8450],
      ['emp', 'Health insurance', 8.75, 5812.5, 1],
      ['emp', 'Long-term care insurance', 1.8, 5812.5, 1],
      ['er', 'Pension insurance', 9.3, 8450],
      ['er', 'Unemployment insurance', 1.3, 8450],
      ['er', 'Health insurance', 8.75, 5812.5],
      ['er', 'Long-term care insurance', 1.8, 5812.5],
      ['er', 'Insolvency levy', 0.15, 8450]
    ],
    note: 'For a single person in tax class I. The health rate has the average extra of 2.9%.',
    gap: 'other tax classes, church tax, the solidarity surcharge, the 0.6% care extra without children, and accident insurance'
  },
  DK: {
    cur: 'DKK',
    y: 2026,
    slug: 'denmark',
    cardNet: 1,
    costP: 8.62,
    costMax: 42786,
    cred: 20049,
    bands: [
      [641200, 37.06],
      [777900, 44.56],
      [2592700, 52.06],
      [0, 57.06]
    ],
    lines: [
      ['emp', 'Labour market contribution (AM)', 8, 0, 1],
      ['emp', 'ATP pension', '=99', 0, 1],
      ['er', 'ATP pension', '=198'],
      ['er', 'Other public schemes', '=1042']
    ],
    note: 'Average municipal tax of 25.049% is inside the tax rates. The employment allowance is counted at its tax value.',
    gap: 'the worker’s own tax card: put its rate on the worker'
  },
  EE: {
    cur: 'EUR',
    y: 2026,
    slug: 'estonia',
    free: 8400,
    bands: [[0, 22]],
    lines: [
      ['emp', 'Unemployment insurance', 1.6, 0, 1],
      ['emp', 'Funded pension (II pillar)', 2, 0, 1],
      ['er', 'Social tax', 33],
      ['er', 'Unemployment insurance', 0.8]
    ],
    gap: 'the lowest monthly base of the social tax'
  },
  ES: {
    cur: 'EUR',
    y: 2026,
    slug: 'spain',
    free: 2000,
    cred: 1054.5,
    bands: [
      [12450, 19],
      [20200, 24],
      [35200, 30],
      [60000, 37],
      [300000, 45],
      [0, 47]
    ],
    lines: [
      ['emp', 'Social security', 6.5, 5101.2, 1],
      ['er', 'Social security', 30.65, 5101.2],
      ['er', 'Accidents at work', 1.5, 5101.2]
    ],
    note: 'The accident rate depends on the work (1.5% is for an office).',
    gap: 'regional tax scales, family amounts, reductions for low pay and the solidarity contribution above the ceiling'
  },
  FR: {
    cur: 'EUR',
    y: 2026,
    slug: 'france',
    src: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F1419',
    costP: 10,
    bands: [
      [11600, 0],
      [29579, 11],
      [84577, 30],
      [181917, 41],
      [0, 45]
    ],
    lines: [
      ['emp', 'Social contributions', 22, 0, 1],
      ['er', 'Social contributions', 45]
    ],
    note: 'Contributions are averages of many small ones. Income tax is for one person.',
    gap: 'the exact list of contributions with their ceilings, and the reduction for lower pay. The tax office gives each worker a rate: put it on the worker'
  },
  GB: {
    cur: 'GBP',
    y: 2026,
    slug: 'united-kingdom',
    free: 12570,
    bands: [
      [37700, 20],
      [87430, 40],
      [112570, 60],
      [0, 45]
    ],
    lines: [
      ['emp', 'National Insurance', 8, 4189, 0, 1048],
      ['emp', 'National Insurance', 2, 0, 0, 4189],
      ['er', 'National Insurance', 15, 0, 0, 416.67]
    ],
    note: 'Tax year 2026/27, National Insurance from 2025/26. The 60% band is the personal allowance running out above £100,000.',
    gap: 'Scottish rates, tax codes other than 1257L, workplace pension and student loans'
  },
  GR: {
    cur: 'EUR',
    y: 2026,
    slug: 'greece',
    bands: [
      [10000, 9],
      [20000, 20],
      [30000, 26],
      [40000, 34],
      [60000, 39],
      [0, 44]
    ],
    lines: [
      ['emp', 'Social insurance (EFKA)', 13.37, 7761.94, 1],
      ['er', 'Social insurance (EFKA)', 21.79, 7761.94]
    ],
    gap: 'the tax credit, lower scales for children and people under 30, and the 13th and 14th salary'
  },
  HR: {
    cur: 'EUR',
    y: 2026,
    slug: 'croatia',
    free: 7200,
    bands: [
      [60000, 20],
      [0, 30]
    ],
    lines: [
      ['emp', 'Pension insurance', 20, 11958, 1],
      ['er', 'Health insurance', 16.5]
    ],
    note: 'Tax rates are the default ones; each town may set its own.'
  },
  HU: {
    cur: 'HUF',
    y: 2026,
    slug: 'hungary',
    bands: [[0, 15]],
    lines: [
      ['emp', 'Social security', 18.5],
      ['er', 'Social contribution tax', 13]
    ],
    gap: 'family tax relief and relief for people under twenty-five'
  },
  IE: {
    cur: 'EUR',
    y: 2026,
    slug: 'ireland',
    cred: 4000,
    bands: [
      [44000, 20],
      [0, 40]
    ],
    lines: [
      ['emp', 'PRSI', 4.35],
      ['emp', 'Universal Social Charge', 0.5, 1001],
      ['emp', 'Universal Social Charge', 2, 2391.67, 0, 1001],
      ['emp', 'Universal Social Charge', 3, 5837, 0, 2391.67],
      ['emp', 'Universal Social Charge', 8, 0, 0, 5837],
      ['er', 'PRSI', 11.4]
    ],
    note: 'PRSI rates are those from October 2026. For a single person.',
    gap: 'the rule that no USC is due under €13,000 a year, and lower PRSI for low weekly pay'
  },
  IT: {
    cur: 'EUR',
    y: 2026,
    slug: 'italy',
    bands: [
      [28000, 23],
      [50000, 33],
      [0, 43]
    ],
    lines: [
      ['emp', 'Social contributions (INPS)', 10, 0, 1],
      ['er', 'Social contributions (INPS)', 30]
    ],
    note: 'Contributions are averages.',
    gap: 'the employee tax credit, regional tax (1.23% to 3.33%), town tax (up to 0.9%) and severance pay (TFR)'
  },
  LU: {
    cur: 'EUR',
    y: 2026,
    slug: 'luxembourg',
    bands: [],
    lines: [
      ['emp', 'Health insurance', 2.8, 13856.63, 1],
      ['emp', 'Pension insurance', 8.5, 13856.63, 1]
    ],
    gap: 'income tax (put the rate from the tax card on the worker), the dependency contribution and everything the company pays: add those lines'
  },
  LV: {
    cur: 'EUR',
    y: 2026,
    slug: 'latvia',
    free: 6600,
    bands: [
      [105300, 25.5],
      [0, 33]
    ],
    lines: [
      ['emp', 'Social insurance', 10.5, 8775, 1],
      ['er', 'Social insurance', 23.59, 8775]
    ],
    gap: 'allowances for dependants'
  },
  NL: {
    cur: 'EUR',
    y: 2026,
    slug: 'netherlands',
    bands: [
      [38883, 35.75],
      [78426, 37.56],
      [0, 49.5]
    ],
    lines: [['er', 'Health insurance (Zvw)', 6.1, 6617.42]],
    note: 'National insurance is inside the first tax band.',
    gap: 'the general and labour tax credits, so tax is too high until you add them, employee insurances paid by the company, holiday allowance of 8% and pension'
  },
  NO: {
    cur: 'NOK',
    y: 2026,
    slug: 'norway',
    free: 114550,
    costP: 46,
    costMax: 95700,
    bands: [[0, 22]],
    lines: [
      ['emp', 'National insurance', 7.6],
      ['emp', 'Bracket tax', 1.7, 26525, 0, 18841.67],
      ['emp', 'Bracket tax', 4, 60420.83, 0, 26525],
      ['emp', 'Bracket tax', 13.7, 81675, 0, 60420.83],
      ['emp', 'Bracket tax', 16.8, 122266.67, 0, 81675],
      ['emp', 'Bracket tax', 17.8, 0, 0, 122266.67],
      ['er', 'National insurance', 14.1]
    ],
    note: 'The company rate is lower in some regions.',
    gap: 'holiday pay and the compulsory pension'
  },
  PL: {
    cur: 'PLN',
    y: 2026,
    slug: 'poland',
    free: 3000,
    cred: 3600,
    bands: [
      [120000, 12],
      [0, 32]
    ],
    lines: [
      ['emp', 'Pension and disability', 11.26, 23550, 1],
      ['emp', 'Sickness insurance', 2.45, 0, 1],
      ['emp', 'Health insurance', 9, 0, 0, 0, 1],
      ['er', 'Pension and disability', 16.26, 23550],
      ['er', 'Accident insurance', 1.67],
      ['er', 'Labour Fund', 2.45],
      ['er', 'Guaranteed Benefits Fund', 0.1]
    ],
    gap: 'the PPK savings plan and relief for people under 26'
  },
  PT: {
    cur: 'EUR',
    y: 2026,
    slug: 'portugal',
    free: 4587,
    bands: [
      [8342, 12.5],
      [12587, 15.7],
      [17838, 21.2],
      [23089, 24.1],
      [29397, 31.1],
      [43090, 34.9],
      [46566, 43.1],
      [86634, 44.6],
      [0, 48]
    ],
    lines: [
      ['emp', 'Social security', 11],
      ['er', 'Social security', 23.75]
    ],
    note: 'The tax-free amount is the standard work deduction: check it.',
    gap: 'the official monthly withholding tables, the 13th and 14th salary and accident insurance'
  },
  RO: {
    cur: 'RON',
    y: 2026,
    slug: 'romania',
    bands: [[0, 10]],
    lines: [
      ['emp', 'Pension (CAS)', 25, 0, 1],
      ['emp', 'Health (CASS)', 10, 0, 1],
      ['er', 'Work insurance (CAM)', 2.25]
    ],
    gap: 'the personal deduction for lower pay'
  },
  SE: {
    cur: 'SEK',
    y: 2026,
    slug: 'sweden',
    bands: [
      [643000, 32],
      [0, 52]
    ],
    lines: [['er', 'Social contributions', 31.42]],
    note: 'Average town tax of 32%. The 7% pension fee is given back in full through the tax, so it is not shown.',
    gap: 'the basic allowance and the work tax credit, so tax is too high: put the rate from the tax table on the worker'
  },
  SI: {
    cur: 'EUR',
    y: 2026,
    slug: 'slovenia',
    free: 5551.93,
    bands: [
      [9721.43, 16],
      [28592.44, 26],
      [57184.88, 33],
      [82346.23, 39],
      [0, 50]
    ],
    lines: [
      ['emp', 'Social insurance', 22.1, 0, 1],
      ['emp', 'Long-term care', 1, 0, 1],
      ['er', 'Social insurance', 16.1],
      ['er', 'Long-term care', 1]
    ],
    gap: 'the fixed monthly health contribution, and meal and travel money'
  },
  SK: {
    cur: 'EUR',
    y: 2026,
    slug: 'slovak-republic',
    free: 5966.73,
    bands: [
      [43983.32, 19],
      [60349.21, 25],
      [75010.32, 30],
      [0, 35]
    ],
    lines: [
      ['emp', 'Social insurance', 9.4, 16764, 1],
      ['emp', 'Health insurance', 5, 0, 1],
      ['er', 'Social insurance', 24.4, 16764],
      ['er', 'Health insurance', 11],
      ['er', 'Accident insurance', 0.8]
    ],
    gap: 'the tax-free amount getting smaller at high pay'
  }
};
