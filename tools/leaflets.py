"""Puts a machine's PDF leaflet on the website.

    python tools/leaflets.py <page> <file.pdf>        one leaflet, e.g. fe-250 "FE 250.pdf"

<page> is the last part of the machine's address: /forma/fe-250/ → fe-250. The script copies the
file to public/leaflets, draws its cover for the download section and notes its size in
src/data/leaflets.json. Needs Python with PyMuPDF and Pillow; the website build does not use it.
"""
import io
import json
import shutil
import sys
from pathlib import Path

import fitz
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
COVER = 460  # px along the longer side: sharp at twice the size it is shown


def add(page: str, pdf: Path) -> None:
    target = ROOT / 'public' / 'leaflets' / f'{page}.pdf'
    target.parent.mkdir(parents=True, exist_ok=True)
    if pdf.resolve() != target:
        shutil.copyfile(pdf, target)
    document = fitz.open(target)
    first = document[0]
    scale = 2 * COVER / max(first.rect.width, first.rect.height)
    pixels = first.get_pixmap(matrix=fitz.Matrix(scale, scale))
    picture = Image.frombytes('RGB', (pixels.width, pixels.height), pixels.samples)
    picture = picture.resize((round(picture.width / 2), round(picture.height / 2)), Image.LANCZOS)
    cover = ROOT / 'src' / 'assets' / 'leaflets' / f'{page}.webp'
    cover.parent.mkdir(parents=True, exist_ok=True)
    buffer = io.BytesIO()
    picture.save(buffer, 'WEBP', quality=80, method=6)
    cover.write_bytes(buffer.getvalue())

    notes = ROOT / 'src' / 'data' / 'leaflets.json'
    data = json.loads(notes.read_text('utf-8')) if notes.exists() else {}
    data[page] = {'bytes': target.stat().st_size, 'pages': document.page_count, 'width': picture.width, 'height': picture.height}
    notes.write_text(json.dumps(dict(sorted(data.items())), indent=2) + '\n', 'utf-8', newline='\n')
    print(page, data[page], f'cover {len(buffer.getvalue()) // 1024} kB')


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    add(sys.argv[1], Path(sys.argv[2]))
