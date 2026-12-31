"""Build the stand-alone site: python3 netlify/build.py OUT_DIR [start.json]"""
import json, pathlib, shutil, sys
src = pathlib.Path(__file__).resolve().parent.parent; out = pathlib.Path(sys.argv[1])
if out.exists(): sys.exit(f'{out} already exists')
def swap(s, a, b):
    assert s.count(a) == 1, (s.count(a), a); return s.replace(a, b)
shutil.copytree(src / 'room', out / 'room'); shutil.copy(src / 'netlify/home.js', out / 'room/home.js')
app = out / 'room/app.js'; app.write_text(swap(app.read_text(), "'/_blob/' + encodeURIComponent(o.asset)", 'window.claude.url(o.asset)'))
h = (src / 'index.html').read_text(); i = h.index('<meta name="claude:search"'); j = h.index('\n', i)
icon = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect x='2' y='5' width='28' height='22' rx='3' fill='%23a5703f'/%3E%3Crect x='5' y='8' width='22' height='16' fill='%23e0ad72'/%3E%3Crect x='10' y='11' width='11' height='10' fill='%23fff8ee'/%3E%3Ccircle cx='15.5' cy='11' r='2' fill='%23a5605a'/%3E%3C/svg%3E"
h = h[:i] + f'<meta name="description" content="لوحة أحلام بصورك وأهدافك">\n<meta name="theme-color" content="#d9c4aa">\n<link rel="icon" href="{icon}">' + h[j:]
start = '<script src="room/start.js"></script>\n' if len(sys.argv) > 2 else ''
if start: (out / 'room/start.js').write_text('window.BOARD_START = ' + json.dumps(json.load(open(sys.argv[2])), ensure_ascii=False) + ';\n')
(out / 'index.html').write_text(swap(h, '<script src="room/lang.js">', start + '<script src="room/home.js"></script>\n<script src="room/lang.js">'))
