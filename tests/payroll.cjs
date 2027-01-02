// Payroll and smoke tests, run by CI before the image is built (.github/workflows/image.yml).
// Loads the app with its sample data in headless Chromium and checks:
//  1. the payroll calculator against the reference cases (payTests in app.html),
//  2. no payslip in the sample month has a blocking problem (payAudit),
//  3. every kind of subcontractor registration gets the right GPM code, class and withholding,
//  4. the main pages open without script errors.
const path = require('path');
const { chromium } = require('playwright');
(async () => {
  const file = 'file://' + path.resolve(__dirname, '..', 'app', 'index.html');
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const pg = await b.newPage({ viewport: { width: 1360, height: 900 } });
  const errs = []; pg.on('pageerror', x => errs.push(String(x)));
  await pg.addInitScript(() => { window.__noPriv = 1 });
  await pg.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await pg.goto(file); await pg.waitForFunction(() => window.__gtg && document.querySelector('[data-a=demoList],[data-a=login]'), null, { timeout: 30000 });
  await pg.evaluate(() => { if (!document.querySelector('.modal [data-a=login]')) { const x = document.querySelector('[data-a=demoList]'); if (x) x.click() } });
  await pg.click('[data-a=login][data-r=superadmin]'); await pg.waitForTimeout(500);
  let fail = 0;
  const T = await pg.evaluate(() => __gtg.payTests());
  T.forEach(t => { console.log((t.ok ? 'ok   ' : 'FAIL ') + t.n + (t.ok ? '' : ': ' + t.bad.join(', '))); if (!t.ok) fail++ });
  const A = await pg.evaluate(() => __gtg.payAudit('2026-11').filter(x => x.lvl === 'r').map(x => x.p.workerId + ': ' + x.t));
  A.forEach(x => { console.log('FAIL payslip ' + x); fail++ });
  // registration, home country, country of work -> code + class + rate withheld
  const C = [
    ['iv', 'LT', 'FI', '93B0'], ['iv', '', '', '93B0'], ['iv', 'PL', 'LT', '93B0'], ['iv', 'PL', 'FI', '0'],
    ['vl', 'LT', 'LT', '92B0'], ['abroad', 'LT', 'FI', '93B0'], ['abroad', 'PL', 'LT', '0'], ['abroad', '', 'IT', '0'],
    ['none', 'LT', 'IT', '77A0.15'], ['none', '', 'IT', '0'], ['none', 'PL', 'IT', '0'], ['none', 'PL', 'LT', '0'],
    ['mbn', 'LT', 'FI', '77B0'], ['mbn', 'PL', 'FI', '77A0.15'], ['co', 'LT', 'LT', '0'], ['', 'LT', 'LT', '0']
  ];
  const S = await pg.evaluate(C => C.map(([r, c, w]) => { const s = __gtg.subTax({ selfReg: r, resCountry: c }, { country: w }); return s.code + s.cls + s.wh }), C);
  C.forEach((c, i) => { if (S[i] !== c[3]) { console.log(`FAIL subcontractor code ${c.slice(0, 3).join('/')}: ${S[i]}, expected ${c[3]}`); fail++ } });
  // margin per hour (Rates page and worker profile): kind of worker, pay, client rate -> cost, margin, what is missing
  const M = await pg.evaluate(() => {
    const D = __gtg.D, w = D.workers[0], p = D.projects[0], W = { ...w }, P = { ...p }, R = D.rates.splice(0), out = [];
    const run = (n, o, bill, want) => {
      Object.assign(w, { wage: 0, dayRate: 0, salary: 0, a1Gross: 0, dnRate: 0, contractType: '', workC: '', payType: 'hourly' }, o);
      p.rate = bill;
      const m = __gtg.marginOf(w.id, p.id), r = x => (x == null ? null : Math.round(x * 100) / 100), got = [r(m.cost), r(m.mg), m.why];
      if (JSON.stringify(got) !== JSON.stringify(want)) out.push(`${n}: ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
    };
    run('self-employed', { taxProfile: 'sub', wage: 14 }, 19.5, [14, 5.5, '']);
    run('self-employed, no pay', { taxProfile: 'sub' }, 19.5, [null, null, 'Pay not set']);
    run('self-employed, no client rate', { taxProfile: 'sub', wage: 14 }, 0, [14, null, 'Client rate not set']);
    run('employee LT', { taxProfile: 'lt', payType: 'monthly', salary: 1680 }, 20, [10.18, 9.82, '']);
    run('country not set up', { taxProfile: 'std', workC: 'XX', wage: 20 }, 30, [null, null, 'Country payroll not set']);
    const a = __gtg.a1Avg(w);
    run('posted, hourly rate is not used', { taxProfile: 'a1', wage: 0 }, 55, [Math.round(a.hr * 100) / 100, Math.round((55 - a.hr) * 100) / 100, '']);
    run('posted, same with a rate typed in', { taxProfile: 'a1', wage: 99 }, 55, [Math.round(a.hr * 100) / 100, Math.round((55 - a.hr) * 100) / 100, '']);
    if (!(a.hr > 15 && a.hr < 35)) out.push('posted worker cost per hour ' + a.hr);
    Object.assign(w, W); Object.assign(p, P); D.rates.push(...R);
    return out;
  });
  M.forEach(x => { console.log('FAIL margin ' + x); fail++ });
  for (const h of ['dash', 'rates', 'payslips', 'close', 'projects', 'workers', 'hours', 'invoices', 'ledger', 'sodra', 'quotes']) {
    await pg.evaluate(h => { location.hash = h }, h); await pg.waitForTimeout(250);
  }
  errs.forEach(x => { console.log('FAIL page error ' + x); fail++ });
  console.log(`${T.length} reference cases, ${A.length} payslip problems, ${errs.length} page errors`);
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch(x => { console.error(x); process.exit(1) });
