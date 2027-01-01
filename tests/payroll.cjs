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
  for (const h of ['dash', 'payslips', 'close', 'projects', 'workers', 'hours', 'invoices', 'ledger', 'sodra', 'quotes']) {
    await pg.evaluate(h => { location.hash = h }, h); await pg.waitForTimeout(250);
  }
  errs.forEach(x => { console.log('FAIL page error ' + x); fail++ });
  console.log(`${T.length} reference cases, ${A.length} payslip problems, ${errs.length} page errors`);
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch(x => { console.error(x); process.exit(1) });
