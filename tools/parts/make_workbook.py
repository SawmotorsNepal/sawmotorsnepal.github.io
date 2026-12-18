"""Writes the workbook in which SAW Motors keeps the prices, stock and names of spare parts. It is
the source of the price list that the parts pages read (src/data/parts/sheet.ts).

    python tools/parts/make_workbook.py

Writes tools/parts/out/SAW Motors parts price list.xlsx (not published, not kept in git). It is
uploaded to Google Sheets once; after that the staff work there and this file is not needed again.

Sheets:
    ACE parts     every part number of ACE's catalogue of the NG tractors, with name, tractors, area
    FORMA parts   empty, for FORMA's parts until its catalogues arrive
    Help          how to use the list, with example rows
    Lists         the choices of the drop-down lists (hidden)

The names of machines and areas are read from the site's own files, so the list and the pages
always use the same words. Needs Python with openpyxl.
"""
import json
import re
import site
import sys
from pathlib import Path

# Also when run with `python -I`, which leaves out the packages installed for this user.
if site.getusersitepackages() not in sys.path:
    sys.path.append(site.getusersitepackages())

from openpyxl import Workbook  # noqa: E402
from openpyxl.comments import Comment  # noqa: E402
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side  # noqa: E402
from openpyxl.worksheet.datavalidation import DataValidation  # noqa: E402

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
OUT = HERE / 'out' / 'SAW Motors parts price list.xlsx'

# The columns, in the order and with the words that sheet.ts looks for.
COLUMNS = [
    ('Catalogue number', 17, 'Do not change: it connects the row with the drawing on the website. Empty in rows of new parts.'),
    ('New part number', 17, 'Only where ACE or FORMA has replaced the number, or for a new part. The website then shows this one.'),
    ('Part name', 46, 'The name customers see on the website. Change it where it helps.'),
    ('Price (Rs.)', 13, 'Selling price in rupees, numbers only. Empty: the website says "Ask for the price".'),
    ('In stock', 10, 'yes or no. Empty: the website says nothing about stock.'),
    ('Note', 32, 'A short note for customers, shown with the part.'),
    ('Machines', 36, 'The machines the part fits, separated by commas, or "all". Needed for new parts.'),
    ('Area', 30, 'Where the part sits, as on the website. Needed for new parts.'),
    ('Hide', 7, 'x = the part is not shown on the website.'),
]
ROOM = 1000  # empty rows with drop-down lists below the last part, for new parts

FONT = 'Arial'
INK = '14171A'
GREY = 'E7E9EC'
GOLD = 'FFC20E'
THIN = Side(style='thin', color='C9CDD2')


def area_names():
    """Areas of the tractors (catalogue.ts) and of the FORMA machines (areas.ts), as the pages name them."""
    catalogue = (ROOT / 'src/data/parts/catalogue.ts').read_text('utf-8')
    tractor = dict(re.findall(r"\{ id: '([a-z0-9-]+)', name: '([^']+)'", catalogue))
    areas = (ROOT / 'src/data/parts/areas.ts').read_text('utf-8')
    forma = []
    for name in re.findall(r"A\('[a-z-]+', '([^']+)'", areas):
        if name not in forma:
            forma.append(name)
    return tractor, forma


def machine_names():
    tractors = re.findall(r"^\s+name: '([^']+)',", (ROOT / 'src/data/tractors.ts').read_text('utf-8'), re.M)
    forma = re.findall(r"name: 'FORMA (F[A-Z]+[ -]?\d[^']*)'", (ROOT / 'src/data/machines.ts').read_text('utf-8'))
    return tractors, forma


def catalogue_rows(tractor_areas):
    """One row per part number that a tractor uses: its name, the tractors and its first area."""
    data = json.loads((ROOT / 'src/data/parts/ng.json').read_text('utf-8'))
    tractors, _ = machine_names()
    names = {m: next(t for t in tractors if t.replace(' ', '').lower().startswith(m)) for m in data['models']}
    order = list(tractor_areas)
    parts = {}
    for a in data['assemblies']:
        for no, number, name, qty, *_ in a['rows']:
            used = [m for m, q in zip(data['models'], qty) if q]
            if not used:
                continue
            p = parts.setdefault(number, {'name': name, 'area': a['area'], 'machines': []})
            for m in used:
                if m not in p['machines']:
                    p['machines'].append(m)
    rows = []
    for number, p in parts.items():
        machines = [names[m] for m in data['models'] if m in p['machines']]
        rows.append((order.index(p['area']), p['name'].lower(), number, p['name'], ', '.join(machines), tractor_areas[p['area']]))
    rows.sort()
    return [r[2:] for r in rows]


def head(ws, legend, last):
    """Row 1: what to do, row 2: the column headings (with notes), frozen, with filters."""
    ws.sheet_view.showGridLines = True
    ws['A1'] = legend
    ws['A1'].font = Font(name=FONT, size=10, bold=True, color=INK)
    ws['A1'].alignment = Alignment(vertical='center')
    ws.row_dimensions[1].height = 22
    for i, (title, width, note) in enumerate(COLUMNS, start=1):
        c = ws.cell(row=2, column=i, value=title)
        c.font = Font(name=FONT, size=10, bold=True, color='FFFFFF')
        c.fill = PatternFill('solid', fgColor=INK)
        c.alignment = Alignment(vertical='center', wrap_text=True)
        c.border = Border(bottom=THIN)
        c.comment = Comment(note, 'SAW Motors')
        ws.column_dimensions[c.column_letter].width = width
    ws.row_dimensions[2].height = 30
    ws.freeze_panes = 'A3'
    ws.auto_filter.ref = f'A2:I{last}'


def lists(ws, column, values):
    """Writes a list of choices into a column of the Lists sheet; returns its range."""
    ws.cell(row=1, column=column, value=values[0])
    for i, v in enumerate(values[1:], start=2):
        ws.cell(row=i, column=column, value=v)
    letter = ws.cell(row=1, column=column).column_letter
    return f"Lists!${letter}$2:${letter}${len(values)}"


def choices(ws, machines_range, areas_range, last):
    """Drop-down lists. Machines and Area accept other text too: several machines, new areas."""
    stock = DataValidation(type='list', formula1='"yes,no"', allow_blank=True, showErrorMessage=True, error='Write yes or no.', errorTitle='In stock')
    hide = DataValidation(type='list', formula1='"x"', allow_blank=True, showErrorMessage=True, error='Write x to hide the part.', errorTitle='Hide')
    # A range of another sheet, written without "=" as the file format wants it.
    machines = DataValidation(type='list', formula1=machines_range, allow_blank=True, showErrorMessage=False)
    area = DataValidation(type='list', formula1=areas_range, allow_blank=True, showErrorMessage=False)
    price = DataValidation(type='decimal', operator='greaterThanOrEqual', formula1='0', allow_blank=True, showErrorMessage=True, error='Numbers only, in rupees.', errorTitle='Price (Rs.)')
    for v, col in ((stock, 'E'), (hide, 'I'), (machines, 'G'), (area, 'H'), (price, 'D')):
        v.add(f'{col}3:{col}{last}')
        ws.add_data_validation(v)


def body_style(ws, last):
    plain = Font(name=FONT, size=10, color=INK)
    for row in ws.iter_rows(min_row=3, max_row=last, max_col=len(COLUMNS)):
        for c in row:
            c.font = plain
            c.alignment = Alignment(vertical='top')
    for r in range(3, last + 1):
        ws.cell(row=r, column=1).number_format = '@'
        ws.cell(row=r, column=2).number_format = '@'
        ws.cell(row=r, column=4).number_format = '#,##0.##'


def main():
    tractor_areas, forma_areas = area_names()
    tractors, forma = machine_names()
    rows = catalogue_rows(tractor_areas)

    wb = Workbook()
    ace = wb.active
    ace.title = 'ACE parts'
    ace_last = len(rows) + 2 + ROOM
    head(ace, 'Fill in Price, In stock and Note. The grey column stays as it is. New parts: in a new row at the end. How it works: see the Help tab.', ace_last)
    grey = PatternFill('solid', fgColor=GREY)
    for i, (number, name, machines, area) in enumerate(rows, start=3):
        a = ace.cell(row=i, column=1, value=number)
        a.fill = grey
        ace.cell(row=i, column=3, value=name)
        ace.cell(row=i, column=7, value=machines)
        ace.cell(row=i, column=8, value=area)
    body_style(ace, ace_last)

    fm = wb.create_sheet('FORMA parts')
    head(fm, 'FORMA parts: one row per part, with Machines and Area. How it works: see the Help tab.', ROOM + 2)
    body_style(fm, ROOM + 2)

    ls = wb.create_sheet('Lists')
    ace_machines = lists(ls, 1, ['ACE tractors', *tractors, 'all'])
    ace_areas = lists(ls, 2, ['Areas of the tractors', *tractor_areas.values()])
    forma_machines = lists(ls, 3, ['FORMA machines', *forma, 'all'])
    forma_list = lists(ls, 4, ['Areas of the FORMA machines', *forma_areas])
    for c in 'ABCD':
        ls.column_dimensions[c].width = 32
    ls.sheet_state = 'hidden'
    choices(ace, ace_machines, ace_areas, ace_last)
    choices(fm, forma_machines, forma_list, ROOM + 2)

    help_sheet(wb.create_sheet('Help', 0), len(rows))
    wb.active = 0

    OUT.parent.mkdir(parents=True, exist_ok=True)
    wb.save(OUT)
    print(f'{OUT}: {len(rows)} ACE part numbers, {len(tractors)} tractors, {len(forma)} FORMA machines')


def help_sheet(ws, count):
    ws.sheet_view.showGridLines = False
    ws.column_dimensions['A'].width = 3
    ws.column_dimensions['B'].width = 24
    ws.column_dimensions['C'].width = 70
    ws.column_dimensions['D'].width = 30
    title = Font(name=FONT, size=16, bold=True, color=INK)
    heading = Font(name=FONT, size=12, bold=True, color=INK)
    text = Font(name=FONT, size=10, color=INK)
    bold = Font(name=FONT, size=10, bold=True, color=INK)
    wrap = Alignment(wrap_text=True, vertical='top')
    r = 2

    def line(value, font=text, col=2, span=True):
        nonlocal r
        c = ws.cell(row=r, column=col, value=value)
        c.font = font
        c.alignment = wrap
        if span:
            ws.merge_cells(start_row=r, start_column=col, end_row=r, end_column=4)
            ws.row_dimensions[r].height = max(15, 15 * (len(value) // 110 + 1))
        r += 1

    line('SAW Motors spare parts price list', title)
    r += 1
    line('The parts pages of the website show the prices, stock and names from this list. Once it is in Google Sheets, a change appears on the website within about 5 minutes.')
    line(f'"ACE parts" already holds all {count:,} part numbers of ACE\'s catalogue of the NG tractors. "FORMA parts" is empty until FORMA\'s catalogues arrive: add FORMA parts there.')
    r += 1
    line('The columns', heading)
    for col, value in (('B', 'Column'), ('C', 'What to write'), ('D', 'Example (illustration only)')):
        c = ws[f'{col}{r}']
        c.value = value
        c.font = Font(name=FONT, size=10, bold=True, color='FFFFFF')
        c.fill = PatternFill('solid', fgColor=INK)
    r += 1
    examples = ['445111121000', 'the new number from ACE', 'Crank case with bearing cap', '18500', 'yes', 'Original ACE part', 'DI 350 NG, DI 450 NG', 'Engine', 'x']
    for (name, _width, note), example in zip(COLUMNS, examples):
        ws.cell(row=r, column=2, value=name).font = bold
        ws.cell(row=r, column=3, value=note).font = text
        ws.cell(row=r, column=4, value=example).font = text
        for col in (2, 3, 4):
            ws.cell(row=r, column=col).alignment = wrap
            ws.cell(row=r, column=col).border = Border(bottom=THIN)
        ws.row_dimensions[r].height = 28
        r += 1
    r += 1
    line('Examples (not real parts or prices)', heading)
    sample = [
        ('A price and stock for a catalogue part', ['445111121000', '', 'Crank case M/C (with bearing cap)', '18500', 'yes', '', 'DI 854 NG, DI 350 NG, DI 450 NG, DI 550 NG', 'Engine', '']),
        ('A part of SAW Motors\' own', ['', 'SAW-SC-01', 'Seat cover', '2500', 'yes', 'Fits the seats of the NG tractors', 'DI 350 NG, DI 450 NG, DI 550 NG', 'Bonnet, fenders and fuel tank', '']),
        ('A part taken off the website', ['424619420100', '', 'V BELT-XB1200', '', '', '', 'DI 305 NG, DI 854 NG, DI 350 NG', 'Electrical', 'x']),
    ]
    for label, values in sample:
        ws.cell(row=r, column=2, value=label).font = bold
        r += 1
        for (name, _w, _n), value in zip(COLUMNS, values):
            ws.cell(row=r, column=2, value=name).font = text
            ws.cell(row=r, column=3, value=value).font = text
            ws.cell(row=r, column=3).alignment = Alignment(horizontal='left')
            r += 1
        r += 1
    line('Rules', heading)
    for rule in (
        'Everyone can read the published list. Write selling prices only, never purchase prices or anything private.',
        'Do not rename the tabs or the column headings, and do not change the grey Catalogue number column.',
        'A new part: a new row at the end of its tab, with Part name, its number in New part number, Machines, Area and Price. The Catalogue number stays empty.',
        'Machines: as in the drop-down list, several separated by commas, or "all". Area: as in the drop-down list.',
        'A part that should not be on the website: x in Hide. Do not delete rows of the catalogue.',
        'To see rows that the website could not read, open sawmotorsnepal.github.io/parts/?check',
    ):
        line(f'•  {rule}')
    r += 1
    line('Setting up, once', heading)
    for step in (
        '1. Upload this file to the company\'s Google Drive and open it with Google Sheets (File, Save as Google Sheets).',
        '2. File, Share, Publish to web. Choose the tab "ACE parts" and "Comma-separated values (.csv)". Publish, and copy the link.',
        '3. The same for the tab "FORMA parts".',
        '4. Send both links to the person who looks after the website. From then on, work only in Google Sheets.',
    ):
        line(step)


if __name__ == '__main__':
    main()
