/*
 * core/actions.js
 * The action table (A). A button with data-a="name" runs A.name. This file holds the actions used everywhere (go
 * to a page, close a dialog, delete, copy); every section adds its own actions at the end of its own file.
 */
const A = {
  mMore: () => mMore(),
  go: d => {
    close();
    location.hash = d.p;
    F.q = '';
    F.project = '';
    F.status = '';
    render();
    scrollTo(0, 0);
  },
  close,
  ovClose: (d, el, ev) => {
    if (ev.target === el) close();
  },
  confirmYes: () => {
    const s = onSave;
    close();
    s && s();
  },
  del: d => {
    const col = d.col,
      id = d.id;
    confirmBox('Delete this record?', () => del(col, id));
  },
  copyTxt: async d => {
    const t = document.getElementById(d.t);
    try {
      await navigator.clipboard.writeText(t.value);
      toast('Copied');
    } catch {
      t.select();
      toast('Press Ctrl+C to copy');
    }
  }
};
