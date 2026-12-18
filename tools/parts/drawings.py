"""Cuts a catalogue drawing into its parts.

Input: the drawing as a grey picture (white paper, dark lines) and the places of its printed
numbers. Output: the drawing without numbers and frames, the outline of every part, and for
each number the part its pointer leads to.

A part is what an outline encloses: the lines are thickened until the strokes of one part
touch, everything the paper cannot reach from outside is filled, and thin lines (pointers,
centre lines) are opened away. A pointer starts at its number and ends at a part.
"""
import math

import cv2
import numpy as np

INK = 190  # darker than this is a line


def _disk(r):
    r = max(1, int(round(r)))
    return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))


def remove_frames(a):
    """Long straight lines along the edges of the picture: page frames, not parts."""
    a = a.copy()
    h, w = a.shape
    ink = (a < INK).astype(np.uint8)
    for axis, length in ((1, w), (0, h)):
        run = cv2.morphologyEx(ink, cv2.MORPH_OPEN, np.ones((1, int(length * 0.55)) if axis == 1 else (int(length * 0.55), 1), np.uint8))
        n, lab, st, _ = cv2.connectedComponentsWithStats(run)
        for i in range(1, n):
            x, y, bw, bh, _ = st[i]
            near_edge = (y < 0.08 * h or y + bh > 0.92 * h) if axis == 1 else (x < 0.08 * w or x + bw > 0.92 * w)
            if near_edge:
                a[cv2.dilate((lab == i).astype(np.uint8), np.ones((5, 5), np.uint8)) > 0] = 255
    return a


def erase_circles(a, circles):
    """Circles around the numbers of a line drawing, known from the PDF: x, y, radius."""
    a = a.copy()
    for x, y, r in circles:
        cv2.circle(a, (int(round(x)), int(round(y))), int(round(r + 3)), 255, -1)
    return a


def erase_numbers(a, labels, size, ring):
    """Paints the printed numbers (and their circles) white. Returns the picture and the erased radius of each."""
    a = a.copy()
    radii = []
    for text, x, y in labels:
        if ring:
            r = size * 1.13 + 2.5
            cv2.circle(a, (int(round(x)), int(round(y))), int(round(r)), 255, -1)
        else:
            h = size * 1.18
            w = max(1, len(text.replace('.', ''))) * 0.62 * h + 0.35 * h * text.count('.') + 0.3 * h
            cv2.rectangle(a, (int(x - w / 2 - 2), int(y - h / 2 - 2)), (int(x + w / 2 + 2), int(y + h / 2 + 2)), 255, -1)
            r = math.hypot(w / 2, h / 2) + 2
        radii.append(r)
    return a, radii


def ring_around(a, x, y, r0, r1):
    """Share of directions in which the band between r0 and r1 holds ink: a drawn circle gives nearly 1."""
    hits = 0
    for k in range(48):
        t = 2 * math.pi * k / 48
        for r in np.arange(r0, r1, 0.7):
            px, py = int(round(x + r * math.cos(t))), int(round(y + r * math.sin(t)))
            if 0 <= px < a.shape[1] and 0 <= py < a.shape[0] and a[py, px] < INK:
                hits += 1
                break
    return hits / 48


def erase_empty_circles(a, labels, size):
    """Line drawings print the number as text inside a drawn circle; the text is gone, the circle goes now."""
    a = a.copy()
    radii = []
    for text, x, y in labels:
        best = None
        for r in np.arange(size * 0.75, size * 1.9, 1.0):
            share = ring_around(a, x, y, r - 1.2, r + 1.2)
            if share > 0.8 and (best is None or share > best[1] + 0.02):
                best = (r, share)
        if best:
            cv2.circle(a, (int(round(x)), int(round(y))), int(round(best[0] + 2.5)), 255, -1)
            radii.append(best[0] + 2.5)
        else:
            radii.append(size * 0.9)
    return a, radii


def parts_of(a, scale):
    """Label map of the parts: 0 = paper or thin lines, 1… = parts. `scale`: stroke width in pixels."""
    ink = (a < INK).astype(np.uint8)
    grow = max(2, int(round(1.6 * scale)))
    closed = cv2.dilate(ink, _disk(grow))
    h, w = a.shape
    # Paper is what can be reached from the edge.
    pad = cv2.copyMakeBorder(1 - closed, 1, 1, 1, 1, cv2.BORDER_CONSTANT, value=1)
    mask = np.zeros((h + 4, w + 4), np.uint8)
    cv2.floodFill(pad, mask, (0, 0), 2)
    filled = (pad[1:-1, 1:-1] != 2).astype(np.uint8)
    filled = cv2.erode(filled, _disk(grow))
    solid = cv2.morphologyEx(filled, cv2.MORPH_OPEN, _disk(max(2, 1.4 * scale)))
    n, lab, st, _ = cv2.connectedComponentsWithStats(solid, connectivity=8)
    keep = np.zeros(n, np.int32)
    k = 0
    for i in range(1, n):
        if st[i][4] >= 22 * scale * scale:
            k += 1
            keep[i] = k
    return keep[lab], k


def group_frames(a, lab, count, labels, scale):
    """Boxes drawn around a group of parts (a kit, an arrangement): four straight sides, dashed or
    holding the numbers of other parts. They are not parts. Returns the picture without them."""
    ink = (a < INK).astype(np.uint8)
    h, w = a.shape
    out = a.copy()
    found = 0
    for i in range(1, count + 1):
        m = (lab == i).astype(np.uint8)
        area = int(m.sum())
        if area < 0.012 * h * w:
            continue
        cnt, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        c = max(cnt, key=cv2.contourArea)
        hull = cv2.convexHull(c)
        poly = cv2.approxPolyDP(hull, 0.02 * cv2.arcLength(hull, True), True)
        if len(poly) != 4 or cv2.contourArea(c) < 0.93 * cv2.contourArea(hull):
            continue
        # How much of the outline is drawn: a dashed line leaves gaps.
        band = np.zeros_like(m)
        cv2.drawContours(band, [poly], -1, 1, int(round(2 * scale)))
        drawn = (ink & band).sum() / max(1, band.sum())
        inside = sum(1 for _, x, y in labels if cv2.pointPolygonTest(poly, (float(x), float(y)), True) > 3 * scale)
        if drawn < 0.55 or inside >= 2:
            cv2.drawContours(out, [poly], -1, 255, int(round(3.5 * scale)))
            found += 1
    return out, found


def outline(lab, i, scale, factor):
    """Outline of part i, a little wider than its strokes, in output pixels."""
    m = (lab == i).astype(np.uint8)
    m = cv2.dilate(m, _disk(max(1, scale)))
    cnt, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    out = []
    for c in sorted(cnt, key=cv2.contourArea, reverse=True)[:3]:
        if cv2.contourArea(c) < 20 * scale * scale and out:
            continue
        p = cv2.approxPolyDP(c, 0.9 * scale, True).reshape(-1, 2) * factor
        out.append([int(round(v)) for v in p.flatten()])
    return out


def nearest_part(lab, x, y, reach):
    """Part at or near a point, within `reach` pixels."""
    h, w = lab.shape
    x0, x1, y0, y1 = max(0, int(x - reach)), min(w, int(x + reach) + 1), max(0, int(y - reach)), min(h, int(y + reach) + 1)
    win = lab[y0:y1, x0:x1]
    ys, xs = np.nonzero(win)
    if not len(ys):
        return 0
    d = (xs + x0 - x) ** 2 + (ys + y0 - y) ** 2
    j = int(np.argmin(d))
    return int(win[ys[j], xs[j]]) if d[j] <= reach * reach else 0


def pointers_from_lines(labels, radii, lines, lab, scale):
    """Line drawings: the pointers are lines of the PDF. One end at the number, the other at a part."""
    ends = np.array([[x0, y0, x1, y1] for x0, y0, x1, y1 in lines], np.float32).reshape(-1, 4)
    a_end, b_end = ends[:, 0:2], ends[:, 2:4]
    out = []
    for (text, x, y), r in zip(labels, radii):
        best = None
        if len(ends):
            here = np.array([x, y], np.float32)
            for start, far in ((a_end, b_end), (b_end, a_end)):
                d = np.hypot(*(start - here).T)
                for i in np.nonzero(d <= r + 6 * scale)[0]:
                    bx, by = far[i]
                    ex, ey = float(bx), float(by)
                    # A pointer may bend once: follow a second line that starts where the first ends.
                    for s2, f2 in ((a_end, b_end), (b_end, a_end)):
                        j = np.nonzero(np.hypot(*(s2 - far[i]).T) < 2 * scale)[0]
                        for k in j:
                            if k != i and math.hypot(f2[k][0] - x, f2[k][1] - y) > math.hypot(bx - x, by - y):
                                ex, ey = float(f2[k][0]), float(f2[k][1])
                    part = nearest_part(lab, ex, ey, 5 * scale)
                    score = (part > 0, -float(d[i]))
                    if best is None or score > best[0]:
                        best = (score, part, (float(start[i][0]), float(start[i][1]), ex, ey))
        out.append((best[1], best[2]) if best else (0, None))
    return out


def pointers_from_picture(a, labels, radii, lab, scale):
    """Picture drawings: thin ink that leaves the place of the number, followed to its far end."""
    ink = (a < INK).astype(np.uint8)
    solid = cv2.dilate((lab > 0).astype(np.uint8), _disk(max(1, scale)))
    thin = ink & (1 - solid)
    n, comp = cv2.connectedComponents(thin, connectivity=8)
    # Pixels of each thin component, found once.
    order = np.argsort(comp, axis=None, kind='stable')
    flat = comp.ravel()[order]
    bounds = np.searchsorted(flat, np.arange(n + 1))
    ys_all, xs_all = np.unravel_index(order, comp.shape)
    where = {c: (ys_all[bounds[c]:bounds[c + 1]], xs_all[bounds[c]:bounds[c + 1]]) for c in range(1, n)}
    out = []
    for (text, x, y), r in zip(labels, radii):
        best = None
        ring = np.zeros_like(thin)
        cv2.circle(ring, (int(round(x)), int(round(y))), int(round(r + 4 * scale)), 1, -1)
        cv2.circle(ring, (int(round(x)), int(round(y))), int(round(max(1, r - 1))), 0, -1)
        for c in np.unique(comp[(ring > 0) & (thin > 0)]):
            if c == 0:
                continue
            ys, xs = where[c]
            d = np.hypot(xs - x, ys - y)
            j = int(np.argmax(d))
            ex, ey = float(xs[j]), float(ys[j])
            if d[j] < r + 3 * scale:
                continue
            part = nearest_part(lab, ex, ey, 6 * scale)
            # start of the pointer: its point nearest to the number
            k = int(np.argmin(d))
            score = (part > 0, float(d[j]))
            if best is None or score > best[0]:
                best = (score, part, (float(xs[k]), float(ys[k]), ex, ey))
        out.append((best[1], best[2]) if best else (0, None))
    return out


def cut(a, labels, *, size, ring, picture, lines=None, scale=None, circles=None):
    """The whole job for one drawing. Pixels stay those of the input."""
    a = remove_frames(a)
    if circles:
        a = erase_circles(a, circles)
    if picture:
        a, radii = erase_numbers(a, labels, size, ring)
        if ring:
            # Some numbers stand in a larger circle than the others.
            a, wider = erase_empty_circles(a, labels, size * 1.15)
            radii = [max(r, q) for r, q in zip(radii, wider)]
    else:
        a, radii = erase_empty_circles(a, labels, size)
    if scale is None:
        # Width of a pen stroke. Pictures have shaded areas, so the thickness of the ink says little.
        scale = 2.0
    lab, count = parts_of(a, scale)
    framed, frames = group_frames(a, lab, count, labels, scale)
    if frames:
        lab, count = parts_of(framed, scale)
    if picture:
        pointers = pointers_from_picture(a, labels, radii, lab, scale)
    else:
        pointers = pointers_from_lines(labels, radii, lines or [], lab, scale)
    # A number that stands right beside its part has no pointer: the nearest part it is.
    pointers = [(part, line) if part else (nearest_part(lab, x, y, r + 4 * size), line) for (part, line), (_, x, y), r in zip(pointers, labels, radii)]
    return a, lab, count, pointers, scale
