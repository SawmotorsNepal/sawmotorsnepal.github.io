"""Puts a machine's leaflet on the website, to be read there and not downloaded.

    python tools/leaflets.py <page> <file.pdf>        one leaflet, e.g. fe-250 "FE 250.pdf"
    python tools/leaflets.py --all                    every leaflet again, from leaflet-sources/

<page> is the last part of the machine's address: /forma/fe-250/ → fe-250. The PDF itself stays
on this PC in leaflet-sources/ (not uploaded, see .gitignore). The website gets pictures of its
pages, shown in the leaflet viewer (components/ui/Leaflet.tsx), its cover for the leaflet section,
and their sizes in src/data/leaflets.json. Needs Python with PyMuPDF and Pillow; the website
build does not use it.
"""
import io
import json
import shutil
import sys
from pathlib import Path

import fitz
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SOURCES = ROOT / 'leaflet-sources'
COVER = 460  # px along the longer side: sharp at twice the size it is shown
SHEET = 1800  # px along the longer side of a page: the figures stay sharp when zoomed in


def picture(page: fitz.Page, longer: int) -> Image.Image:
    """The page drawn at twice the size wanted, then reduced: thin lines and small figures stay clean."""
    scale = 2 * longer / max(page.rect.width, page.rect.height)
    pixels = page.get_pixmap(matrix=fitz.Matrix(scale, scale), alpha=False)
    image = Image.frombytes('RGB', (pixels.width, pixels.height), pixels.samples)
    return image.resize((round(image.width / 2), round(image.height / 2)), Image.LANCZOS)


def webp(image: Image.Image, quality: int) -> bytes:
    buffer = io.BytesIO()
    image.save(buffer, 'WEBP', quality=quality, method=6)
    return buffer.getvalue()


def add(page: str, pdf: Path) -> None:
    source = SOURCES / f'{page}.pdf'
    source.parent.mkdir(parents=True, exist_ok=True)
    if pdf.resolve() != source.resolve():
        shutil.copyfile(pdf, source)
    document = fitz.open(source)

    cover = picture(document[0], COVER)
    cover_file = ROOT / 'src' / 'assets' / 'leaflets' / f'{page}.webp'
    cover_file.parent.mkdir(parents=True, exist_ok=True)
    cover_file.write_bytes(webp(cover, 80))

    folder = ROOT / 'public' / 'leaflets' / page
    shutil.rmtree(folder, ignore_errors=True)
    folder.mkdir(parents=True)
    sheets = []
    total = 0
    for number, sheet in enumerate(document, start=1):
        image = picture(sheet, SHEET)
        data = webp(image, 74)
        (folder / f'{number}.webp').write_bytes(data)
        sheets.append([image.width, image.height])
        total += len(data)

    notes = ROOT / 'src' / 'data' / 'leaflets.json'
    data = json.loads(notes.read_text('utf-8')) if notes.exists() else {}
    data[page] = {'pages': document.page_count, 'width': cover.width, 'height': cover.height, 'sheets': sheets}
    notes.write_text(json.dumps(dict(sorted(data.items())), indent=2) + '\n', 'utf-8', newline='\n')
    print(page, f'{document.page_count} pages, {total // 1024} kB of pictures')


if __name__ == '__main__':
    if sys.argv[1:] == ['--all']:
        for pdf in sorted(SOURCES.glob('*.pdf')):
            add(pdf.stem, pdf)
    elif len(sys.argv) == 3:
        add(sys.argv[1], Path(sys.argv[2]))
    else:
        sys.exit(__doc__)
