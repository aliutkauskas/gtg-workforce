/*
 * core/project-types-and-visibility.js
 * Project types (recruitment or subcontracting) and what a client user may see.
 */
const ETY = { recruitment: 'Recruitment', subcontracting: 'Subcontracting' };
const ptype = p => (p && p.type) || by('clients', p && p.clientId)?.type || 'recruitment';
const tpill = t => `<span class="pill ${t === 'subcontracting' ? 'tsub' : 'trec'}">${ETY[t] || ETY.recruitment}</span>`;
const CU = () => (S && S.role === 'client' && S.u ? by('cusers', S.u) : null);
const isSite = () => CU()?.role === 'site';
const okP = pid => {
  if (!S || S.role !== 'client') return true;
  if (cOfP(pid) !== S.id) return false;
  const u = CU();
  return !(u && u.role === 'site' && (u.projectIds || []).length) || u.projectIds.includes(pid);
};
const FINK = ['invoices', 'see.billrates', 'see.wages', 'budget', 'fin', 'cvar'];
const visWorkers = () => (S.role === 'client' ? D.workers.filter(w => okP(w.projectId)) : D.workers);
