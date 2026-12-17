#!/usr/bin/env python3
"""Build logos.txt: the Deep Cyber and the 40C3 logo as teletext mosaics.

    python3 pages/teletext/content/logos.py

Needs inkscape (to rasterise the SVGs), Pillow and numpy. Reads the Deep Cyber
logo from the inline SVG of pages/deep-logo.html and the 40C3 logo from the
style guide in pages/guides/40c3/ (read only), and writes logos.txt next to
this script, in the markup of pages/teletext/ttx.js.

How a picture becomes mosaic: each layer of a logo (letters, neurons) is
rendered on its own, scaled to 2x3 pixels per cell (mosaic pixels are 1.2
times as wide as high on a 4:3 screen) and cut at a coverage threshold; thin
lines (the synapses) are drawn one mosaic pixel thick instead. A layer gets one
teletext colour, and a layer with a halo keeps the pixels around it free of the
layers below, so the letters stay apart from the lines. Each row is then planned
with dynamic programming: a colour change costs a cell, and with hold mosaics
that cell shows the previous mosaic in the old colour; the plan with the
fewest wrong pixels wins.
"""
import json
import re
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
PAGES = HERE.parent.parent
SVG_NS = 'http://www.w3.org/2000/svg'
N = '{%s}' % SVG_NS
ET.register_namespace('', SVG_NS)
ET.register_namespace('xlink', 'http://www.w3.org/1999/xlink')

COLOURS = ['red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white']
ASPECT = 1.2  # width / height of a mosaic pixel on a 4:3 screen


# ---------- rendering ----------

def render(svg_text, tmp, name):
    """Render SVG text to a white-on-black greyscale image, 1600 px wide."""
    src = tmp / f'{name}.svg'
    out = tmp / f'{name}.png'
    src.write_text(svg_text)
    subprocess.run(['inkscape', str(src), '-o', str(out), '-w', '1600', '-b', 'black'],
                   check=True, stderr=subprocess.DEVNULL)
    return Image.open(out).convert('L')


def set_style(e, **kw):
    st = dict(p.split(':', 1) for p in (e.get('style') or '').split(';') if ':' in p)
    st.update({k.replace('_', '-'): v for k, v in kw.items()})
    e.set('style', ';'.join(f'{k}:{v}' for k, v in st.items()))


class Lines:
    """Straight lines over a picture of the given size, drawn one mosaic pixel
    thick after scaling (instead of rendered and scaled, which thins them out)."""

    def __init__(self, size, segments):
        self.size = size
        self.segments = segments


def deep_cyber_layers(tmp):
    """The Deep Cyber logo: letters and neurons as white-on-black pictures, the
    synapses as Lines. The circuit above the letters is left out: its parallel
    traces are closer than a mosaic pixel and melt into blocks."""
    html = (PAGES / 'deep-logo.html').read_text()
    svg = re.search(r'<svg[^>]*id="logo".*?</svg>', html, re.S).group(0)
    layers = {}
    for layer in ('letters', 'neurons'):
        root = ET.fromstring(svg)
        top = [e for e in root if e.tag != N + 'defs']
        glow, traces, figures = top[1:4]
        glow.set('style', 'display:none')
        traces.set('style', 'display:none')
        for e in figures.iter():
            i = e.get('id') or ''
            if i.startswith('L-'):
                set_style(e, fill='#ffffff', fill_opacity='1', stroke='none')
                if layer != 'letters':
                    set_style(e, display='none')
            if i.startswith('N-'):
                set_style(e, fill='none', stroke='#ffffff', stroke_opacity='1')
                if layer != 'neurons':
                    set_style(e, display='none')
        layers[layer] = render(ET.tostring(root, encoding='unicode'), tmp, f'deep-{layer}')

    # synapses: the graph's edges that end at a neuron, in viewBox units
    graph = json.loads(re.search(r'<script id="graph"[^>]*>(.*?)</script>', html, re.S).group(1))
    vx, vy, vw, _ = map(float, re.search(r'viewBox="([^"]+)"', svg).group(1).split())
    k = layers['letters'].size[0] / vw
    segments = []
    for a, b, pts in graph['edges']:
        if b.startswith('n'):
            xy = [((x - vx) * k, (y - vy) * k) for x, y in zip(pts[::2], pts[1::2])]
            segments += [(*p, *q) for p, q in zip(xy, xy[1:])]
    layers['synapses'] = Lines(layers['letters'].size, segments)
    return layers


def c40_logo(tmp, name='40C3_Logo_0'):
    svg = (PAGES / 'guides/40c3/Assets/Logos' / f'{name}.svg').read_text()
    svg = re.sub(r'fill:\s*#[0-9a-fA-F]+', 'fill: #ffffff', svg)
    return render(svg, tmp, name)


# ---------- pixels ----------

def coverage(img, cols, rows):
    """Coverage 0..1 per mosaic pixel, picture fitted and centred in cols x rows cells."""
    W, H = 2 * cols, 3 * rows
    iw, ih = img.size
    scale = min(W * ASPECT / iw, H / ih)
    tw, th = round(iw * scale / ASPECT), round(ih * scale)
    if isinstance(img, Lines):
        out = np.zeros((H, W))
        ox, oy = (W - tw) // 2, (H - th) // 2
        for x0, y0, x1, y1 in img.segments:
            x0, x1 = ox + x0 * scale / ASPECT, ox + x1 * scale / ASPECT
            y0, y1 = oy + y0 * scale, oy + y1 * scale
            n = int(max(abs(x1 - x0), abs(y1 - y0))) + 1
            for t in np.linspace(0, 1, n + 1):
                x, y = int(x0 + (x1 - x0) * t), int(y0 + (y1 - y0) * t)
                if 0 <= x < W and 0 <= y < H:
                    out[y, x] = 1
        return out
    small = img.resize((tw, th), Image.BOX)
    canvas = Image.new('L', (W, H))
    canvas.paste(small, ((W - tw) // 2, (H - th) // 2))
    return np.asarray(canvas).astype(float) / 255


def mosaic(layers, cols, rows):
    """layers: [(image, colour, threshold, halo)], highest first; a layer with
    halo keeps the pixels around it free of the layers below. Returns the colour
    index per mosaic pixel, -1 for off."""
    H, W = 3 * rows, 2 * cols
    out = np.full((H, W), -1)
    blocked = np.zeros((H, W), bool)
    for img, colour, thr, halo in layers:
        m = (coverage(img, cols, rows) >= thr) & (out < 0) & ~blocked
        out[m] = COLOURS.index(colour)
        if halo:
            on = out >= 0
            p = np.pad(on, 1)
            for dy in range(3):
                for dx in range(3):
                    blocked |= p[dy:dy + H, dx:dx + W]
    return out


def canvas(rows):
    """An empty page area: 40 cells wide, `rows` rows high."""
    return np.full((3 * rows, 80), -1)


def place(area, pix, col, row):
    h, w = pix.shape
    y, x = 3 * row, 2 * col
    region = area[y:y + h, x:x + w]
    region[pix >= 0] = pix[pix >= 0]


# ---------- markup ----------

def sextant(bits):
    """Markup character for a 6-bit pattern (bit 0 top left ... bit 5 bottom right)."""
    special = {0: ' ', 21: '▌', 42: '▐', 63: '█'}
    if bits in special:
        return special[bits]
    return chr(0x1FB00 + bits - 1 - (bits > 21) - (bits > 42))


def plan_row(area, r, cells):
    """Markup for the first `cells` cells of mosaic row r of the area."""
    targets = []
    for c in range(cells):
        targets.append([int(area[3 * r + k // 2, 2 * c + k % 2]) for k in range(6)])

    def cost(t, pattern, colour):
        e = 0.0
        for k, tc in enumerate(t):
            lit = (pattern >> k) & 1
            if (tc >= 0) != bool(lit):
                e += 1
            elif lit and tc != colour:
                e += 0.6
        return e

    # state: (mosaic colour or -1 before the first, hold on, held pattern)
    states = {(-1, False, 0): (0.0, '')}
    used = {tc for t in targets for tc in t if tc >= 0}
    for t in targets:
        want = sum(1 << k for k, tc in enumerate(t) if tc >= 0)
        nxt = {}

        def put(key, val, out):
            if key not in nxt or val < nxt[key][0]:
                nxt[key] = (val, out)

        for (colour, hold, held), (v, out) in states.items():
            shown = held if hold else 0
            ctrl = cost(t, shown, colour) + 0.01
            for nc in range(len(COLOURS)):
                if nc != colour and nc in used:
                    put((nc, hold, held), v + ctrl, out + '{g%s}' % COLOURS[nc])
            if colour < 0:
                put((colour, hold, held), v + cost(t, 0, 0), out + ' ')
                continue
            if not hold:
                put((colour, True, held), v + ctrl, out + '{hold}')
            put((colour, hold, want), v + cost(t, want, colour), out + sextant(want))
            if want:
                put((colour, hold, 0), v + cost(t, 0, colour), out + ' ')
        states = nxt
    return min(states.values(), key=lambda s: s[0])[1]


def area_lines(area, cells=40):
    return [plan_row(area, r, cells) for r in range(area.shape[0] // 3)]


def blank(n):
    return [''] * n


# ---------- the pages ----------

def main():
    with tempfile.TemporaryDirectory() as d:
        tmp = Path(d)
        deep = deep_cyber_layers(tmp)
        cube = c40_logo(tmp)

    def deep_pix(cols, rows):
        return mosaic([(deep['letters'], 'white', 0.5, True),
                       (deep['neurons'], 'cyan', 0.25, True),
                       (deep['synapses'], 'cyan', 0.5, False)], cols, rows)

    def cube_pix(cols, rows):
        return mosaic([(cube, 'green', 0.5, False)], cols, rows)

    subpages = []

    # 1: Deep Cyber, as large as fits
    a = canvas(21)
    place(a, deep_pix(34, 21), 3, 0)
    subpages.append(blank(1) + area_lines(a) + ['{white}       Lower Cyber Space'])

    # 2: 40C3, the cube and its name in double height (a double-height row
    # takes the row below it, so the name gets rows of its own)
    a = canvas(17)
    place(a, cube_pix(16, 17), 12, 0)
    name = ' ' * 11 + '{green}{dh}MODEL_ CITIZENS'
    subpages.append(blank(1) + area_lines(a) + blank(1) + [name, name])

    # 3: both: the Deep Cyber lettering over the cube (the whole Deep Cyber
    # logo next to the cube would be too small to read)
    letters = deep['letters'].crop(deep['letters'].getbbox())
    a = canvas(22)
    place(a, mosaic([(letters, 'white', 0.5, False)], 38, 10), 1, 0)
    place(a, cube_pix(12, 11), 2, 11)
    lines = area_lines(a)
    text = {14: '{yellow}auf dem', 16: '{green}40C3', 17: '{green}MODEL_ CITIZENS'}
    for i, t in text.items():
        lines[i] = lines[i].rstrip() + ' ' * (16 - cells(lines[i].rstrip())) + t
    subpages.append(blank(1) + lines)

    (HERE / 'logos.txt').write_text('\n---\n'.join('\n'.join(p) for p in subpages) + '\n')
    print(f'wrote {HERE / "logos.txt"}', file=sys.stderr)


def cells(markup):
    return len(re.sub(r'\{[a-z]+\}', 'x', markup))


if __name__ == '__main__':
    main()
