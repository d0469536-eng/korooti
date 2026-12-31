#!/usr/bin/env python3
"""Builds the final single-file index.html from src/ + vendor/.
Run from anywhere:  python3 src/build.py
"""
import os

here = os.path.dirname(os.path.abspath(__file__))
root = os.path.dirname(here)


def read(p):
    return open(os.path.join(root, p), encoding='utf-8').read()


tpl = read('src/index.html')
css = read('src/fonts.css') + '\n' + read('src/app.css') + '\n' + read('src/paper.css')
app = read('src/app.js')
vendor = ''.join(read('vendor/' + f) + '\n;\n' for f in ['qrcode.js', 'supabase.js'])
tpl = tpl.replace('<script>', '<script type="text/plain" id="jsqrSrc">\n/*__JSQR__*/\n</script>\n<script>', 1)
out = tpl.replace('/*__CSS__*/', css).replace('/*__VENDOR__*/', vendor).replace('/*__APP__*/', app).replace('/*__JSQR__*/', read('vendor/jsqr.js'))
open(os.path.join(root, 'index.html'), 'w', encoding='utf-8').write(out)
print('index.html', len(out), 'bytes')
