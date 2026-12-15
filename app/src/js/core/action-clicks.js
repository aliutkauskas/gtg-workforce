/*
 * core/action-clicks.js
 * The one click listener that runs the action named on the clicked button.
 */
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-a]');
  if (!b) return;
  const f = A[b.dataset.a];
  if (f) {
    f(b.dataset, b, ev);
  }
});
