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
(root / 'pb_public').mkdir(exist_ok=True)
(root / 'pb_public' / 'index.html').write_text(html)
print('built pb_public/index.html', len(html))
