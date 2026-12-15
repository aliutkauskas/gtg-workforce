/*
 * core/boot.js
 * Start-up: first draw, then connect to the saved data.
 */
// ---------- boot ----------
render();
const useSeed = () => {
  const s = makeSeed();
  COLS.forEach(c => (D[c] = s[c] || []));
  mode = 'preview';
  schedule();
};
let timer = setTimeout(() => {
  if (mode === 'loading') {
    mode = db ? 'slow' : 'preview';
    if (!db) useSeed();
    schedule();
  }
}, 10000);
(async () => {
  try {
    db = window.claude && typeof claude.use === 'function' ? await claude.use('db') : null;
  } catch {
    db = null;
  }
  if (!db) {
    clearTimeout(timer);
    useSeed();
    return;
  }
  const got = new Set();
  COLS.forEach(c =>
    db.collection(c).onSnapshot(
      snap => {
        D[c] = snap.docs.map(d => ({ ...d.data(), id: d.id }));
        if (!snap.metadata.fromCache) got.add(c);
        if (got.size === COLS.length && mode !== 'live') {
          mode = 'live';
          clearTimeout(timer);
        }
        schedule();
      },
      err => {
        got.add(c);
        if (got.size === COLS.length && mode !== 'live') {
          mode = 'live';
          clearTimeout(timer);
        }
        toast('Data error: ' + ((err && err.code) || 'unknown'));
        schedule();
      }
    )
  );
})();
