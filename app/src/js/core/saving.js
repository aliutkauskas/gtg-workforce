/*
 * core/saving.js
 * Saving and deleting records (put, putMany, del) with roll-back when the server refuses, and the toast
 * messages.
 */
// ---------- persistence ----------
function strip(o) {
  const c = { ...o };
  return JSON.parse(JSON.stringify(c));
}
// The form that was just sent, so a save the server refuses can bring it back with what was typed.
let SUB = null;
function reForm() {
  const q = SUB;
  SUB = null;
  if (!q || document.querySelector('.modal')) return;
  const lf = q.lf,
    o = q.o;
  form(
    lf[0],
    lf[1],
    {
      ...lf[2],
      ...Object.fromEntries(
        Object.entries(o).filter(
          ([k, v]) =>
            !(v instanceof File) && !(Array.isArray(v) && lf[1].some(f => f.k === k && (f.t === 'file' || f.t === 'files')))
        )
      )
    },
    lf[3],
    lf[4],
    lf[5],
    lf[6]
  );
}
const saveMsg = er => {
  let m = er && er.message ? String(er.message) : '';
  const k = /^“([^”]+)”(.*)$/.exec(m);
  if (k && SUB) {
    const f = SUB.lf[1].find(f => f.k === k[1]);
    if (f && f.l) m = `“${f.l}”${k[2]}`;
  }
  return m ? 'Not saved. ' + m : 'Not saved: ' + ((er && er.code) || 'error') + '. Check the connection and try again.';
};
async function put(col, obj) {
  if (S && S.ro) {
    toast('This login can only look. Ask the owner if something needs changing.', 'bad');
    return;
  }
  const ov = obj._override;
  if (ov) {
    obj = { ...obj };
    delete obj._override;
  }
  const i = RAW[col].findIndex(x => x.id === obj.id);
  const prev = i < 0 ? undefined : RAW[col][i];
  coStamp(col, obj, i < 0);
  if (i < 0) RAW[col].push(obj);
  else RAW[col][i] = obj;
  SCV = {};
  schedule();
  if (mode === 'live' || mode === 'slow') {
    try {
      await db
        .collection(col)
        .doc(obj.id)
        .set(strip(ov ? { ...obj, _override: 1 } : obj));
      if (SUB) SUB.ok++;
    } catch (er) {
      // Not saved: put the screen back as it was, so nothing looks saved that is not.
      const j = RAW[col].findIndex(x => x === obj);
      if (j >= 0) {
        if (prev === undefined) RAW[col].splice(j, 1);
        else RAW[col][j] = prev;
      }
      schedule();
      toast(saveMsg(er), 'bad');
      if (SUB && !SUB.ok && Date.now() - SUB.at < 15000) setTimeout(reForm, 60);
      return false;
    }
  }
  return true;
}
async function putMany(col, objs) {
  for (const o of objs) await put(col, o);
}
async function del(col, id) {
  const i = RAW[col].findIndex(x => x.id === id),
    prev = i < 0 ? null : RAW[col][i];
  D[col] = RAW[col].filter(x => x.id !== id);
  schedule();
  if (db && mode !== 'preview') {
    try {
      await db.collection(col).doc(id).delete();
    } catch (er) {
      if (prev && !RAW[col].some(x => x.id === id)) {
        RAW[col].splice(Math.min(i, RAW[col].length), 0, prev);
        schedule();
      }
      toast('Not deleted. ' + (er && er.message ? er.message : 'Check the connection and try again.'), 'bad');
      return false;
    }
  }
  return true;
}
function toast(t, kind) {
  const ob = document.querySelector('.toast.bad');
  if (!kind && ob && Date.now() - (+ob.dataset.at || 0) < 1500) return ob;
  document.querySelectorAll('.toast').forEach(x => x.remove());
  const d = document.createElement('div');
  d.className = 'toast' + (kind ? ' ' + kind : '');
  d.textContent = t;
  if (kind === 'bad') {
    d.dataset.at = Date.now();
    d.setAttribute('role', 'alert');
    d.addEventListener('click', () => d.remove());
  }
  document.body.append(d);
  if (kind !== 'busy') setTimeout(() => d.remove(), kind === 'bad' ? 9000 : 2600);
  return d;
}
const busyOff = () => document.querySelectorAll('.toast.busy').forEach(x => x.remove());
