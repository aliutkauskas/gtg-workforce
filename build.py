#!/usr/bin/env python3
"""Builds the server page: the same app as the beta, plus the server adapter (web/shim.js)."""
import pathlib, sys
root = pathlib.Path(__file__).parent
src = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else root / 'app' / 'index.html'
html = src.read_text()
shim = (root / 'web' / 'shim.js').read_text(); css = (root / 'web' / 'shim.css').read_text()
i = html.index('<script>')
html = html[:i] + '<script>\n' + shim + '\n</script>\n' + html[i:]
html = html.replace('</style>', css + '</style>', 1)
head = ('<link rel="manifest" href="/manifest.json"><meta name="theme-color" content="#0b1d33"><link rel="icon" href="/favicon.ico" sizes="any">'
        '<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png"><meta name="apple-mobile-web-app-capable" content="yes">'
        '<meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="GTG">')
html = html.replace('</head>', head + '</head>', 1)
# Content-Security-Policy: only this page's own scripts may run (each inline script is allowed by its hash), nothing loads from other sites
# except the Google font files, and the page can only talk to its own server.
import re, hashlib, base64
hs = ["'sha256-" + base64.b64encode(hashlib.sha256(m.encode()).digest()).decode() + "'" for m in re.findall(r'<script>(.*?)</script>', html, re.S)]
csp = ("default-src 'self'; script-src 'self' " + ' '.join(hs) + "; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
       "font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; media-src 'self' blob:; "
       "worker-src 'self'; manifest-src 'self'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'self'")
j = html.index('<head>') + len('<head>')
html = html[:j] + '<meta http-equiv="Content-Security-Policy" content="' + csp + '">' + html[j:]
assert html.count('<script') == len(hs), 'every script must be inline and hashed'
(root / 'pb_public').mkdir(exist_ok=True)
import shutil
(root / 'pb_public' / 'icons').mkdir(exist_ok=True)
for f in (root / 'web' / 'icons').iterdir(): shutil.copy(f, root / 'pb_public' / 'icons' / f.name)
shutil.copy(root / 'web' / 'sw.js', root / 'pb_public' / 'sw.js')
# Browsers ask for these at the top level whatever the page says (Safari, bookmarks, home-screen icons).
shutil.copy(root / 'web' / 'favicon.ico', root / 'pb_public' / 'favicon.ico')
for n in ('apple-touch-icon.png', 'apple-touch-icon-precomposed.png'): shutil.copy(root / 'web' / 'icons' / 'apple-touch-icon.png', root / 'pb_public' / n)
shutil.copy(root / 'web' / 'manifest.json', root / 'pb_public' / 'manifest.json')
(root / 'pb_public' / 'index.html').write_text(html)
print('built pb_public/index.html', len(html))
