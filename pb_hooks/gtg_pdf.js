// Makes a PDF of a document page (invoice, payslip, quote, ...) with the headless browser that is in the image (Dockerfile).
// Only pages that passed gtg_mail.js activeHtml() and sealDoc() may come here: they hold no scripts and load nothing.
// The browser gets no network either, so the fonts are the ones installed in the image (pdf/fonts).
const MAXRUN = 2; // pages made at the same time; the rest wait their turn
function browser() { return String($os.getenv("GTG_PDF_BROWSER") || "chromium") }
function turn(d) { const s = $app.store(), n = Math.max(0, (parseInt(s.get("gtg-pdf-run") || "0", 10) || 0) + d); s.set("gtg-pdf-run", String(n)); return n }
// Writes the PDF in a folder of its own, hands its path to use(path), then removes the folder.
// inside: called from within another make(), so it already has its turn (several PDFs on one email).
function make(sealed, use, inside) {
  let i = 0; while (!inside && (parseInt($app.store().get("gtg-pdf-run") || "0", 10) || 0) >= MAXRUN) { if (++i > 100) throw new BadRequestError("The server is busy. Try again in a minute."); sleep(200) }
  if (!inside) turn(1); let dir = "";
  try {
    dir = $os.tempDir() + "/gtgpdf-" + $security.randomString(20); $os.mkdirAll(dir, 0o700); const src = dir + "/doc.html", out = dir + "/doc.pdf";
    $os.writeFile(src, String(sealed).replace(/<link [^>]*fonts\.googleapis\.com[^>]*>/gi, ""), 0o600);
    const cmd = $os.cmd("timeout", "40", browser(), "--headless", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage", "--disable-extensions", "--disable-background-networking",
      "--no-first-run", "--font-render-hinting=none", "--host-resolver-rules=MAP * ~NOTFOUND", "--user-data-dir=" + dir + "/profile", "--no-pdf-header-footer", "--print-to-pdf=" + out, "file://" + src);
    try { cmd.combinedOutput() } catch (x) { console.log("pdf failed", String(x && x.message || x)) }
    let ok = false; try { ok = $os.stat(out).size() > 500 } catch (_) { }
    if (!ok) throw new BadRequestError("The PDF could not be made. Try again in a minute.");
    return use(out);
  } finally { if (!inside) turn(-1); if (dir) try { $os.removeAll(dir) } catch (_) { } }
}
// At most 40 downloads a minute per login, so one login can't keep the server busy.
function quota(uid) {
  const s = $app.store(), k = "gtg-pdf-" + uid, min = Math.floor(Date.now() / 60000); let m = {};
  try { m = JSON.parse(s.get(k) || "{}") || {} } catch (_) { }
  if (m.t !== min) m = { t: min, n: 0 };
  if (++m.n > 40) throw new TooManyRequestsError("Too many downloads at once. Wait a minute.");
  s.set(k, JSON.stringify(m));
}
module.exports = { make, quota };
