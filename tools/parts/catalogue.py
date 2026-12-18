"""Turns ACE's parts catalogue of the NG tractors (PDF) into the data and drawings of the parts pages.

    python tools/parts/catalogue.py <catalogue.pdf>
    python tools/parts/catalogue.py --thumbnails     only the small pictures again, from the published ones
    python tools/parts/catalogue.py <catalogue.pdf> --tables   only the tables (src/data/parts/ng.json)

Writes:
    src/data/parts/ng.json        every assembly with its rows (read at build time and on the parts pages)
    public/parts/ng/<page>.webp   each drawing without its printed numbers, on white
    public/parts/ng/<page>-s.webp the same, small, for the lists of assemblies
    public/parts/ng/<page>.json   outlines of the parts in it and where each number points
Needs Python with PyMuPDF, OpenCV, NumPy and Pillow; the website build does not use it.

What cannot be read from the PDF is written by hand beside this file:
    assemblies.json   name, area and version of each assembly, and printing errors that are corrected
    labels.json       numbers of the drawings that are pictures, read by eye: page -> [number, x, y]
"""
import io
import json
import math
import re
import site
import sys
from bisect import bisect
from collections import defaultdict
from pathlib import Path

# Also when run with `python -I`, which leaves out the packages installed for this user.
if site.getusersitepackages() not in sys.path:
    sys.path.append(site.getusersitepackages())

import cv2  # noqa: E402
import fitz  # noqa: E402
import numpy as np  # noqa: E402
from PIL import Image  # noqa: E402

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
sys.path.insert(0, str(HERE))
from drawings import cut  # noqa: E402
from names import clean  # noqa: E402

MODELS = ['di305', 'di854', 'di350', 'di450', 'di550', 'di6565']  # order of the quantity columns
TOP, BOTTOM = 98, 742  # printed area of a drawing page, in points
LINE_ZOOM = 3.2  # pixels per point for the drawings that are lines
LONGEST = 1600  # pixels along the longer side of a published drawing


# ── tables ───────────────────────────────────────────────────────────────────

def _merge(values, gap=2.5):
    groups = []
    for v in sorted(values):
        if groups and v - groups[-1][-1] <= gap:
            groups[-1].append(v)
        else:
            groups.append([v])
    return [sum(g) / len(g) for g in groups]


def read_tables(doc):
    """Every section: its title, drawing page and rows. A cell spanning rows gives each row its value."""
    sections = []
    for pg in range(4, 261, 2):
        if pg == 36:  # a page without a table
            continue
        p = doc[pg]
        vertical, horizontal = [], []
        for drawing in p.get_drawings():
            r = drawing['rect']
            if r.width < 1.6 and r.height > 6:
                vertical.append((r.x0 + r.x1) / 2)
            elif r.height < 1.6 and r.width > 6:
                horizontal.append(((r.y0 + r.y1) / 2, r.x0, r.x1))
        xs = _merge(vertical)
        words = p.get_text('words')
        title = ' '.join(w[4] for w in sorted(words, key=lambda w: (round(w[1] / 8), w[0])) if w[3] < 96 and w[1] > 55)

        def lines(c):
            mid = (xs[c] + xs[c + 1]) / 2
            return [y for y in _merge([h[0] for h in horizontal if h[1] <= mid <= h[2]], 2) if y > 136]

        base = lines(1)
        cells = defaultdict(list)
        for w in words:
            cx, cy = (w[0] + w[2]) / 2, (w[1] + w[3]) / 2
            if 138 <= cy <= 743:
                c = bisect(xs, cx) - 1
                if 0 <= c <= 11:
                    cells[(bisect(base, cy) - 1, c)].append((round(w[1]), w[0], w[4]))
        per_column = [lines(c) for c in range(12)]
        starts = [[any(abs(y - base[r]) < 2.5 for y in per_column[c]) for c in range(12)] for r in range(len(base) - 1)]
        text = [[' '.join(t[2] for t in sorted(cells.get((r, c), []))) for c in range(12)] for r in range(len(base) - 1)]
        for c in range(12):
            if c in (1, 2):
                continue
            r = 0
            while r < len(text):
                e = r + 1
                while e < len(text) and not starts[e][c]:
                    e += 1
                values = [text[k][c] for k in range(r, e) if text[k][c]]
                v = ' '.join(values) if c == 9 and values else values[0] if len(set(values)) == 1 else None
                if v is not None:
                    for k in range(r, e):
                        text[k][c] = v
                r = e
        rows = [v for v in text if any(v)]
        q = doc[pg - 1]
        images = q.get_image_info(xrefs=True)
        picture = len(images) >= 1 and len(q.get_drawings()) < 10
        numbers = tuple(sorted(w[4] for w in q.get_text('words') if 95 < w[1] < 740))
        signature = ('x', max(images, key=lambda m: m['width'] * m['height'])['xref']) if picture else ('v',) + numbers
        if sections and sections[-1]['signature'] == signature and sections[-1]['title'] == title:
            sections[-1]['rows'] += rows
            sections[-1]['pages'].append(pg)
        else:
            sections.append(dict(signature=signature, title=title, pages=[pg], picture=picture, rows=rows))
    for s in sections:
        del s['signature']
    return sections


# ── drawings ─────────────────────────────────────────────────────────────────

def render_drawing(doc, section):
    """The drawing upright as a grey picture; for line drawings also their numbers and lines."""
    pg = section['pages'][0]
    p = doc[pg - 1]
    if section['picture']:
        m = max(p.get_image_info(xrefs=True), key=lambda m: m['width'] * m['height'])
        a = cv2.imdecode(np.frombuffer(doc.extract_image(m['xref'])['image'], np.uint8), cv2.IMREAD_GRAYSCALE)
        return a, None, None
    dirs = [tuple(round(v) for v in line['dir']) for b in p.get_text('dict')['blocks'] for line in b.get('lines', []) if TOP < line['bbox'][1] < BOTTOM]
    turned = dirs.count((0, -1)) > dirs.count((1, 0))
    copy = fitz.open()
    copy.insert_pdf(doc, from_page=pg - 1, to_page=pg - 1)
    page = copy[0]
    for b in page.get_text('dict')['blocks']:
        for line in b.get('lines', []):
            for span in line['spans']:
                page.add_redact_annot(fitz.Rect(span['bbox']), fill=False)
    try:
        page.apply_redactions(images=0, graphics=0, text=0)
    except TypeError:
        page.apply_redactions(images=0)
    pix = page.get_pixmap(matrix=fitz.Matrix(LINE_ZOOM, LINE_ZOOM), colorspace=fitz.csGRAY, clip=fitz.Rect(20, TOP, 592, BOTTOM))
    a = np.frombuffer(pix.samples, np.uint8).reshape(pix.h, pix.w).copy()
    ox, oy = pix.x, pix.y
    numbers = []
    for w in p.get_text('words'):
        if TOP < w[1] < BOTTOM and re.search(r'\d', w[4]):
            numbers.append([w[4], (w[0] + w[2]) / 2 * LINE_ZOOM - ox, (w[1] + w[3]) / 2 * LINE_ZOOM - oy, (w[2] - w[0]) * LINE_ZOOM, (w[3] - w[1]) * LINE_ZOOM])
    lines = []
    circles = []
    short = []  # tiny segments: some drawings draw their circles as many of them
    for g in p.get_drawings():
        for item in g['items']:
            if item[0] == 'l' and math.hypot(item[1].x - item[2].x, item[1].y - item[2].y) < 3:
                short.append(((item[1].x + item[2].x) / 2, (item[1].y + item[2].y) / 2))
        for item in g['items']:
            if item[0] == 'l' and math.hypot(item[1].x - item[2].x, item[1].y - item[2].y) > 6:
                lines.append([item[1].x * LINE_ZOOM - ox, item[1].y * LINE_ZOOM - oy, item[2].x * LINE_ZOOM - ox, item[2].y * LINE_ZOOM - oy])
        # A circle around a number: a round closed path of curves with the number inside.
        r = g['rect']
        kinds = {item[0] for item in g['items']}
        if kinds == {'c'} and 3 <= len(g['items']) <= 8 and 3 < r.width < 24 and abs(r.width - r.height) < 0.15 * r.width:
            cx, cy, rad = (r.x0 + r.x1) / 2 * LINE_ZOOM - ox, (r.y0 + r.y1) / 2 * LINE_ZOOM - oy, r.width / 2 * LINE_ZOOM
            if any(math.hypot(x - cx, y - cy) < rad for _, x, y, _bw, _bh in numbers):
                circles.append([cx, cy, rad])
    # A circle of segments: many of them at one distance from the number, all round it.
    if short:
        mid = np.array(short, np.float32) * LINE_ZOOM - np.array([ox, oy], np.float32)
        for _, x, y, _bw, bh in numbers:
            d = np.hypot(mid[:, 0] - x, mid[:, 1] - y)
            near = (d > 0.45 * bh) & (d < 2.2 * bh)
            if near.sum() < 12:
                continue
            r = float(np.median(d[near]))
            ring = near & (np.abs(d - r) < 0.12 * r + 1.5)
            angles = np.arctan2(mid[ring, 1] - y, mid[ring, 0] - x)
            if len(np.unique((angles / (2 * math.pi) * 24).astype(int))) >= 20:
                circles.append([float(x), float(y), r])
    if turned:
        h = a.shape[0]
        a = cv2.rotate(a, cv2.ROTATE_90_CLOCKWISE)
        numbers = [[t, h - y, x, bh, bw] for t, x, y, bw, bh in numbers]
        lines = [[h - y0, x0, h - y1, x1] for x0, y0, x1, y1 in lines]
        circles = [[h - y, x, rad] for x, y, rad in circles]
    return a, numbers, [lines, circles]


def align(a, b):
    """Affine map from picture `a` to picture `b`, for drawings the catalogue prints twice."""
    k = 700 / max(a.shape)
    sa = cv2.resize(255 - a, None, fx=k, fy=k, interpolation=cv2.INTER_AREA).astype(np.float32)
    kb = 700 / max(b.shape)
    sb = cv2.resize(255 - b, None, fx=kb, fy=kb, interpolation=cv2.INTER_AREA).astype(np.float32)
    sa = cv2.GaussianBlur(sa, (5, 5), 0)
    sb = cv2.GaussianBlur(sb, (5, 5), 0)
    canvas = np.zeros((max(sa.shape[0], sb.shape[0]), max(sa.shape[1], sb.shape[1])), np.float32)
    A = canvas.copy()
    A[: sa.shape[0], : sa.shape[1]] = sa
    B = canvas.copy()
    B[: sb.shape[0], : sb.shape[1]] = sb
    warp = np.eye(2, 3, dtype=np.float32)
    _, warp = cv2.findTransformECC(A, B, warp, cv2.MOTION_AFFINE, (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 200, 1e-6), None, 5)
    m = np.vstack([warp, [0, 0, 1]])
    # In full pixels: scale down by k, map, scale up by 1/kb.
    full = np.diag([1 / kb, 1 / kb, 1]) @ np.linalg.inv(m) @ np.diag([k, k, 1])
    return full


def refine(src, dst, tm, x, y, size):
    """The printed number at (x, y) in `src`, looked up in `dst` near where the map `tm` puts it."""
    k = math.sqrt(abs(np.linalg.det(tm[:2, :2])))
    half = int(round(1.6 * size))
    t = src[max(0, int(y) - half): int(y) + half, max(0, int(x) - half): int(x) + half]
    px, py = (tm @ np.array([x, y, 1]))[:2]
    if t.size == 0 or t.std() < 8:
        return float(px), float(py)
    t = cv2.resize(t, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
    reach = int(round(5 * size * k))
    X0, Y0 = max(0, int(px - reach - t.shape[1] / 2)), max(0, int(py - reach - t.shape[0] / 2))
    win = dst[Y0: int(py + reach + t.shape[0] / 2), X0: int(px + reach + t.shape[1] / 2)]
    if win.shape[0] <= t.shape[0] or win.shape[1] <= t.shape[1]:
        return float(px), float(py)
    m = cv2.matchTemplate(win.astype(np.float32), t.astype(np.float32), cv2.TM_CCOEFF_NORMED)
    _, best, _, at = cv2.minMaxLoc(m)
    if best < 0.45:
        return float(px), float(py)
    return float(X0 + at[0] + t.shape[1] / 2), float(Y0 + at[1] + t.shape[0] / 2)


# ── one drawing ──────────────────────────────────────────────────────────────

def thumbnail(picture):
    """A small picture for the lists of assemblies, 240 px wide. Thin lines would vanish at a
    seventh of the size: they are thickened first, and what is left is darkened."""
    k = 240 / picture.shape[1]
    grow = max(1, round(0.4 / k))
    bold = cv2.erode(picture, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (grow, grow)))
    small = cv2.resize(bold, (240, max(1, round(picture.shape[0] * k))), interpolation=cv2.INTER_AREA)
    small = np.clip((small.astype(np.float32) - 255) * 1.6 + 255, 0, 255).astype(np.uint8)
    buffer = io.BytesIO()
    Image.fromarray(small).save(buffer, 'WEBP', quality=72, method=6)
    return buffer.getvalue()


def publish_drawing(page, a, labels, *, size, ring, picture, lines, circles, out):
    clean_picture, lab, count, pointers, scale = cut(a, labels, size=size, ring=ring, picture=picture, lines=lines, circles=circles)
    # Only the drawing and its numbers, with a narrow margin.
    ys, xs = np.nonzero(clean_picture < 200)
    px = [x for _, x, _ in labels] + list(xs[:: max(1, len(xs) // 20000)])
    py = [y for _, _, y in labels] + list(ys[:: max(1, len(ys) // 20000)])
    margin = 0.025 * max(clean_picture.shape) + 2 * size
    x0, y0 = max(0, int(min(px) - margin)), max(0, int(min(py) - margin))
    x1, y1 = min(clean_picture.shape[1], int(max(px) + margin)), min(clean_picture.shape[0], int(max(py) + margin))
    clean_picture, lab = clean_picture[y0:y1, x0:x1], lab[y0:y1, x0:x1]
    labels = [[t, x - x0, y - y0] for t, x, y in labels]
    pointers = [(part, [line[0] - x0, line[1] - y0, line[2] - x0, line[3] - y0] if line else None) for part, line in pointers]
    h, w = clean_picture.shape
    f = min(1.0, LONGEST / max(h, w))
    small = cv2.resize(clean_picture, (round(w * f), round(h * f)), interpolation=cv2.INTER_AREA) if f < 1 else clean_picture
    buffer = io.BytesIO()
    Image.fromarray(small).save(buffer, 'WEBP', quality=82, method=6)
    (out / f'{page}.webp').write_bytes(buffer.getvalue())
    (out / f'{page}-s.webp').write_bytes(thumbnail(small))
    from drawings import outline

    pieces = [outline(lab, i, max(1, round(scale)), f) for i in range(1, count + 1)]
    numbers = []
    for (text, x, y), (part, line) in zip(labels, pointers):
        numbers.append([text, round(x * f, 1), round(y * f, 1), part - 1, [round(v * f, 1) for v in line] if line else None])
    data = dict(w=small.shape[1], h=small.shape[0], pieces=pieces, numbers=numbers)
    (out / f'{page}.json').write_text(json.dumps(data, separators=(',', ':')), 'utf-8')
    return dict(bytes=len(buffer.getvalue()), parts=count, numbers=len(labels), found=sum(1 for p, _ in pointers if p))


# ── everything ───────────────────────────────────────────────────────────────

def main(pdf, drawings_too=True):
    doc = fitz.open(pdf)
    meta = json.loads((HERE / 'assemblies.json').read_text('utf-8'))
    eye = json.loads((HERE / 'labels.json').read_text('utf-8'))
    sections = read_tables(doc)
    out = ROOT / 'public' / 'parts' / 'ng'
    out.mkdir(parents=True, exist_ok=True)

    drawings = {}
    report = []
    # Drawing the pages takes minutes, so they are kept between runs (tools/parts/.cache, not published).
    cache = HERE / '.cache'
    cache.mkdir(exist_ok=True)
    rendered = {}
    for s in sections if drawings_too else []:
        pg = s['pages'][0]
        png, extra = cache / f'{pg}.png', cache / f'{pg}.json'
        if png.exists() and extra.exists():
            numbers, shapes = json.loads(extra.read_text('utf-8'))
            rendered[pg] = (cv2.imread(str(png), cv2.IMREAD_GRAYSCALE), numbers, shapes)
            continue
        rendered[pg] = render_drawing(doc, s)
        cv2.imwrite(str(png), rendered[pg][0])
        extra.write_text(json.dumps(rendered[pg][1:]), 'utf-8')
    for s in sections if drawings_too else []:
        pg = s['pages'][0]
        m = meta[str(pg)]
        source = m.get('drawing', pg)
        if source in drawings:
            continue
        a, numbers, shapes = rendered[source]
        lines, circles = shapes or ([], [])
        size_info = m.get('numbers') or meta[str(source)].get('numbers') or {}
        if numbers is not None:
            labels = [[t, x, y] for t, x, y, _bw, _bh in numbers]
            size = float(np.median([bh for *_, bh in numbers])) if numbers else 20.0
            ring = False
        else:
            if str(source) in eye:
                labels = [list(v) for v in eye[str(source)]]
            else:
                copy = size_info['copy']
                tm = align(rendered[copy][0], a)
                labels = [[t, *refine(rendered[copy][0], a, tm, x, y, size_info['size'])] for t, x, y in eye[str(copy)]]
            size, ring = size_info['size'], size_info['ring']
        # "22," and "33A,": a comma after the last number of a list that ends at the line.
        labels = [[re.sub(r'^0(?=\d)', '', t.strip(',')), float(x), float(y)] for t, x, y in labels]
        result = publish_drawing(source, a, labels, size=size, ring=ring, picture=numbers is None, lines=lines, circles=circles, out=out)
        drawings[source] = result
        report.append((source, result))

    assemblies = []
    for s in sections:
        pg = s['pages'][0]
        m = meta[str(pg)]
        rows = []
        last = ''
        for v in s['rows']:
            no = v[0] or last  # an empty number belongs to the row above
            # The catalogue prints 3.10 as "3.1": its zero is lost. A ".1" right after ".9" of the same item is ".10".
            sub, before = re.fullmatch(r'(\d+)\.(\d+)', no), re.fullmatch(r'(\d+)\.(\d+)', last)
            if sub and before and sub[1] == before[1] and int(sub[2] + '0') == int(before[2]) + 1:
                no = f'{sub[1]}.{sub[2]}0'
            last = no
            qty = []
            for c in range(3, 9):
                t = v[c].strip()
                qty.append(float(t) if re.fullmatch(r'\d+(\.\d+)?', t) else 0)
            row = [no, v[1].replace(' ', ''), clean(v[2]), [int(q) if q == int(q) else q for q in qty], v[9].strip(), v[10].strip(), v[11].strip()]
            if not row[1]:
                continue
            rows.append(row)
        for fix in m.get('fixes', []):
            for row in rows:
                if fix['no'] in ('*', row[0]) and (not fix.get('part') or fix['part'] == row[1]):
                    if 'qty' in fix:
                        for model, value in fix['qty'].items():
                            row[3][MODELS.index(model)] = value
                    if 'no_to' in fix and row[0] == fix['no']:
                        row[0] = fix['no_to']
                        break
        assemblies.append(dict(
            id=m['id'], page=pg, name=m['name'], area=m['area'], **({'group': m['group']} if m.get('group') else {}),
            **({'drive': m['drive']} if m.get('drive') else {}), drawing=m.get('drawing', pg), title=s['title'],
            rows=rows, **({'note': m['note']} if m.get('note') else {}),
        ))
    data = dict(models=MODELS, assemblies=assemblies)
    target = ROOT / 'src' / 'data' / 'parts' / 'ng.json'
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), 'utf-8')
    if not drawings_too:
        print(f'{len(assemblies)} assemblies, {sum(len(a["rows"]) for a in assemblies)} rows; drawings left as they are')
        return
    total = sum(r['bytes'] for _, r in report)
    print(f'{len(assemblies)} assemblies, {sum(len(a["rows"]) for a in assemblies)} rows, {len(report)} drawings, {total / 1024:.0f} kB of pictures')
    print('numbers that lead to a part:', sum(r['found'] for _, r in report), 'of', sum(r['numbers'] for _, r in report))
    for page, r in report:
        if r['numbers'] and r['found'] / r['numbers'] < 0.8:
            print('  page', page, f"{r['found']} of {r['numbers']}")


def thumbnails():
    out = ROOT / 'public' / 'parts' / 'ng'
    for path in sorted(out.glob('*.webp')):
        if not path.stem.endswith('-s'):
            (out / f'{path.stem}-s.webp').write_bytes(thumbnail(np.array(Image.open(path).convert('L'))))


if __name__ == '__main__':
    if len(sys.argv) not in (2, 3):
        sys.exit(__doc__)
    if sys.argv[1] == '--thumbnails':
        thumbnails()
    else:
        main(sys.argv[1], drawings_too=sys.argv[2:] != ['--tables'])
