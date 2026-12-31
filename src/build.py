#!/usr/bin/env python3
"""Builds the site from src/ + vendor/.   python3 src/build.py
Output: index.html, app.css, app.js (the browser caches them separately; ?v= changes when they do).
"""
import os, re, base64, hashlib

here = os.path.dirname(os.path.abspath(__file__))
root = os.path.dirname(here)


def read(p):
    return open(os.path.join(root, p), encoding='utf-8').read()


def write(p, s):
    open(os.path.join(root, p), 'w', encoding='utf-8').write(s)


def ver(p):
    return hashlib.sha1(open(os.path.join(root, p), 'rb').read()).hexdigest()[:8]


# fonts become real files instead of base64 inside the page
fonts = read('src/fonts.css')
n = [0]
def font_file(m):
    name = 'vendor/fonts/cairo-%d.woff2' % n[0]
    n[0] += 1
    open(os.path.join(root, name), 'wb').write(base64.b64decode(m.group(1)))
    return 'url(%s)' % name
fonts = re.sub(r'url\(data:font/woff2;base64,([A-Za-z0-9+/=]+)\)', font_file, fonts).replace('font-display:block', 'font-display:swap')

write('app.css', '\n'.join([fonts, read('src/app.css'), read('src/paper.css'), read('src/theme.css')]))
write('app.js', read('src/app.js'))

html = read('src/index.html')
for f in ['app.css', 'app.js', 'vendor/qrcode.js', 'vendor/supabase.js', 'config.js']:
    html = html.replace('{v:%s}' % f, '%s?v=%s' % (f, ver(f)))
write('index.html', html)
print('index.html', len(html), 'bytes')
