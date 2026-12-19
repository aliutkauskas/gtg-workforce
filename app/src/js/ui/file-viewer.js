// ---------- opening uploaded files: bills, e-tickets, documents, receipts, contracts, site photos ----------
// On the server a file is a /_blob/<id> link. The server sends it only to people who may see a record that links to
// it (main.pb.js, GET /_blob), so a button here never widens who sees a file. "Open" shows it in a new tab (PDFs in the
// browser's own viewer, photos as they are); Word, Excel and other files download. In the beta (data: links) and in
// the installed phone app, where a new tab does not share the sign-in, the file is downloaded instead.
const fileUrlOk = u => /^(\/_blob\/[a-z0-9]{15}$|data:)/.test(String(u || ''));
const fileIsImg = (u, n, t) =>
  /^data:image\//.test(String(u || '')) ||
  (/^\/_blob\//.test(String(u || '')) && (/^image\//.test(t || '') || /\.(jpe?g|png|webp|gif)$/i.test(n || '')));
const fileTab = u =>
  /^\/_blob\/[a-z0-9]{15}$/.test(String(u || '')) && !(matchMedia('(display-mode: standalone)').matches || navigator.standalone);

// Buttons for one file: Open (new tab) and Download. label names the Open button.
function fileActs(u, n, label) {
  u = String(u || '');
  if (!fileUrlOk(u)) return '';
  const open = fileTab(u)
    ? `<a class="btn sm pri" href="${e(u)}" target="_blank" rel="noopener">${ic('file')}${e(label || 'Open the file')}</a>`
    : '';
  return `<span class="fopen">${open}<button type="button" class="sm" data-a="fileDl" data-u="${e(u)}" data-n="${e(n || 'file')}">${ic('down')}Download</button></span>`;
}

// What a file looks like inside a window: the photo itself, or the file's name, then Open and Download.
function filePrev(u, n, t, alt) {
  u = String(u || '');
  if (!fileUrlOk(u)) return n ? `<p class="note">${e(n)} (no file attached)</p>` : '';
  const img = fileIsImg(u, n, t);
  const pic = img
    ? fileTab(u)
      ? `<a href="${e(u)}" target="_blank" rel="noopener" title="Open full size"><img class="prev" src="${e(u)}" alt="${e(alt || n || 'File')}"></a>`
      : `<img class="prev" src="${e(u)}" alt="${e(alt || n || 'File')}">`
    : `<span class="note">${ic('file')}${e(n || 'file')}</span>`;
  return `<div class="bprev fprev">${pic}${fileActs(u, n)}</div>`;
}

// A small button for a table row: opens the file straight away on the server, or a window with it in the beta.
function fileBtn(u, n, t, label) {
  u = String(u || '');
  if (!fileUrlOk(u)) return '';
  return fileTab(u)
    ? `<a class="btn sm" href="${e(u)}" target="_blank" rel="noopener" title="${e(n || '')}">${ic('file')}${e(label || 'Open')}</a>`
    : `<button type="button" class="sm" data-a="fileShow" data-u="${e(u)}" data-n="${e(n || '')}" data-t="${e(t || '')}">${ic('file')}${e(label || 'Open')}</button>`;
}

Object.assign(A, {
  fileShow: d =>
    modal(
      `<h2>${e(d.n || 'File')}</h2><div style="margin-top:12px">${filePrev(d.u, d.n, d.t)}</div><div class="foot"><button data-a="close">Close</button></div>`,
      1
    )
});
