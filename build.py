#!/usr/bin/env python3
"""Builds the two pages of the app from the sources in app/src.

  app/index.html         the whole app in one file with sample data (the beta; the CI tests run on it)
  pb_public/index.html   the same app plus the server adapter (web/shim.js); this is what the server serves

  python3 build.py           build both pages
  python3 build.py --check   build in memory and fail if a saved page differs from its sources (CI runs this)

Where things come from (see docs/CODE-MAP.md):
  app/src/page.html        the frame of the page, with the places for /*CSS*/, /*SEED*/ and /*JS*/
  app/src/css/*.css        styles, joined in the order of their numbers
  app/src/js/**            the code, joined in the order of app/src/load-order.txt
  app/seed.js              sample data (also copied to pb_hooks/seed.js for the server's first start)
  app/i18n/lt.json         Lithuanian texts
  web/                     server adapter, service worker, manifest, icons
"""
import base64, hashlib, json, pathlib, re, shutil, sys

root = pathlib.Path(__file__).parent
src = root / 'app' / 'src'
check = '--check' in sys.argv[1:]


def read(p):
    return pathlib.Path(p).read_text(encoding='utf-8')


def beta_page():
    """The app as one file: frame + styles + sample data + code + Lithuanian texts."""
    order = [l.strip() for l in read(src / 'load-order.txt').splitlines() if l.strip() and not l.lstrip().startswith('#')]
    on_disk = sorted(str(p.relative_to(src / 'js')).replace('\\', '/') for p in (src / 'js').rglob('*.js'))
    assert len(set(order)) == len(order), 'a file is listed twice in load-order.txt'
    assert sorted(order) == on_disk, 'load-order.txt and app/src/js do not list the same files: ' + ', '.join(sorted(set(order) ^ set(on_disk)))
    js = '\n'.join(read(src / 'js' / f) for f in order)
    css = '\n'.join(read(p) for p in sorted((src / 'css').glob('*.css')))
    seed = read(root / 'app' / 'seed.js').replace("if(typeof module!=='undefined')module.exports=makeSeed;", '')
    assert 'module' not in seed
    lt = json.dumps(json.loads(read(root / 'app' / 'i18n' / 'lt.json')), ensure_ascii=False, separators=(',', ':'), sort_keys=True)
    js, n = re.subn(r'/\*I18N_LT\*/\s*\{\}', lambda m: lt, js)
    assert n == 1, 'the place for the Lithuanian texts (/*I18N_LT*/ {}) must be in the code exactly once'
    assert '</script' not in js.lower() and '</script' not in seed.lower() and '</style' not in css.lower()
    page = read(src / 'page.html')
    for mark, text in (('/*CSS*/', css), ('/*SEED*/', seed), ('/*JS*/', js)):
        assert page.count(mark) == 1, mark
        page = page.replace(mark, text)
    return page


def server_page(html):
    """The beta page plus the server adapter, the app links for phones, and the Content-Security-Policy."""
    shim = read(root / 'web' / 'shim.js')
    css = read(root / 'web' / 'shim.css')
    i = html.index('<script>')
    html = html[:i] + '<script>\n' + shim + '\n</script>\n' + html[i:]
    html = html.replace('</style>', css + '</style>', 1)
    head = ('<link rel="manifest" href="/manifest.json"><meta name="theme-color" content="#0b1d33"><link rel="icon" href="/favicon.ico" sizes="any">'
            '<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png"><meta name="apple-mobile-web-app-capable" content="yes">'
            '<meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="GTG">')
    html = html.replace('</head>', head + '</head>', 1)
    # Content-Security-Policy: only this page's own scripts may run (each inline script is allowed by its hash), nothing loads from
    # other sites except the Google font files, and the page can only talk to its own server.
    hs = ["'sha256-" + base64.b64encode(hashlib.sha256(m.encode()).digest()).decode() + "'" for m in re.findall(r'<script>(.*?)</script>', html, re.S)]
    csp = ("default-src 'self'; script-src 'self' " + ' '.join(hs) + "; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
           "font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https://tile.openstreetmap.org; connect-src 'self'; media-src 'self' blob:; "
           "worker-src 'self'; manifest-src 'self'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'self'")
    j = html.index('<head>') + len('<head>')
    html = html[:j] + '<meta http-equiv="Content-Security-Policy" content="' + csp + '">' + html[j:]
    assert html.count('<script') == len(hs), 'every script must be inline and hashed'
    return html


def public_page(name):
    """A public page (application, registration): a page of its own that may only run its own script and talk to its own server."""
    html = read(root / 'web' / name)
    for mark, part in (('/*FORM_CSS*/', 'public-form.css'), ('/*FORM_JS*/', 'public-form.js')):
        assert html.count(mark) == 1, mark
        html = html.replace(mark, read(root / 'web' / part))
    hs = ["'sha256-" + base64.b64encode(hashlib.sha256(m.encode()).digest()).decode() + "'" for m in re.findall(r'<script>(.*?)</script>', html, re.S)]
    csp = ("default-src 'none'; script-src " + ' '.join(hs) + "; style-src 'unsafe-inline'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'")
    return html.replace('<head>', '<head><meta http-equiv="Content-Security-Policy" content="' + csp + '">', 1)


beta = beta_page()
server = server_page(beta)
pages = ((root / 'app' / 'index.html', beta), (root / 'pb_public' / 'index.html', server),
         (root / 'pb_public' / 'apply' / 'index.html', public_page('apply.html')),
         (root / 'pb_public' / 'register' / 'index.html', public_page('register.html')))
copies = [(root / 'app' / 'seed.js', root / 'pb_hooks' / 'seed.js'),
          (root / 'web' / 'sw.js', root / 'pb_public' / 'sw.js'),
          (root / 'web' / 'manifest.json', root / 'pb_public' / 'manifest.json'),
          # Browsers ask for these at the top level whatever the page says (Safari, bookmarks, home-screen icons).
          (root / 'web' / 'favicon.ico', root / 'pb_public' / 'favicon.ico'),
          (root / 'web' / 'icons' / 'apple-touch-icon.png', root / 'pb_public' / 'apple-touch-icon.png'),
          (root / 'web' / 'icons' / 'apple-touch-icon.png', root / 'pb_public' / 'apple-touch-icon-precomposed.png')]
copies += [(f, root / 'pb_public' / 'icons' / f.name) for f in sorted((root / 'web' / 'icons').iterdir())]

if check:
    stale = [str(p.relative_to(root)) for p, text in pages if not p.exists() or read(p) != text]
    stale += [str(b.relative_to(root)) for a, b in copies if not b.exists() or a.read_bytes() != b.read_bytes()]
    if stale:
        sys.exit('These files are not what the sources build. Run python3 build.py and commit the result: ' + ', '.join(stale))
    print('built files match their sources')
else:
    (root / 'pb_public' / 'icons').mkdir(parents=True, exist_ok=True)
    for p, text in pages:
        p.write_text(text, encoding='utf-8')
    for a, b in copies:
        shutil.copy(a, b)
    print('built app/index.html', len(beta), 'and pb_public/index.html', len(server))
