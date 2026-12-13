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
head = ('<link rel="manifest" href="/manifest.json"><meta name="theme-color" content="#0b1d33">'
        '<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png"><meta name="apple-mobile-web-app-capable" content="yes">'
        '<meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="GTG">')
html = html.replace('</head>', head + '</head>', 1)
(root / 'pb_public').mkdir(exist_ok=True)
import shutil
(root / 'pb_public' / 'icons').mkdir(exist_ok=True)
for f in (root / 'web' / 'icons').iterdir(): shutil.copy(f, root / 'pb_public' / 'icons' / f.name)
shutil.copy(root / 'web' / 'sw.js', root / 'pb_public' / 'sw.js')
shutil.copy(root / 'web' / 'manifest.json', root / 'pb_public' / 'manifest.json')
(root / 'pb_public' / 'index.html').write_text(html)
print('built pb_public/index.html', len(html))
