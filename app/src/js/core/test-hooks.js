/*
 * core/test-hooks.js
 * What the page shows to automated tests (window.__gtg). Nothing here is used by people.
 */
window.__gtg = {
  get D() {
    return D;
  },
  payTests: () => payTests(),
  payAudit: m => payAudit(m),
  payDoc: (p, x) => payDoc(p, x),
  payDocDe: p => payDocDe(p),
  atRow: (w, p, m) => atRow(w, p, m),
  kvOf: w => kvOf(w),
  vatRows: m => vatRows(m),
  vatSum: R => vatSum(R),
  isafXml: m => isafXml(m),
  faDep: (a, t) => faDep(a, t),
  invCalc,
  glBuild: () => glBuild(),
  glBal: (a, b, c) => glBal(a, b, c),
  parseCamt,
  parseBankCsv,
  bkImport,
  bkMatch,
  a1Calc,
  wdOf,
  ltDays,
  taxChecks,
  subTax,
  ltPcOk,
  postDays,
  taxPack,
  taxCsv,
  workHrs,
  pay,
  projFin,
  projMonth,
  wShare,
  projPlan,
  pMonths,
  secFin,
  plNeeds: p => plNeeds(p),
  plView: p => plView(p),
  I18N_MISS,
  T_
};
