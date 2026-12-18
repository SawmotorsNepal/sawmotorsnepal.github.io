"""Part names as the catalogue prints them, made readable: sentence case, sure abbreviations written out.

Only abbreviations whose meaning is certain are expanded. Everything else stays as printed, in
capitals, so nobody reads a guess as the catalogue's word.
"""
import re

EXPAND = {
    'ASSY': 'assembly', 'ASSY.': 'assembly', 'ASY.': 'assembly', 'ASY': 'assembly',
    'HSG': 'housing', 'HSG.': 'housing', 'BKT': 'bracket', 'BKT.': 'bracket',
    'MTG': 'mounting', 'MTG.': 'mounting', 'BRG': 'bearing', 'BRG.': 'bearing',
    'GKT': 'gasket', 'GKT.': 'gasket', 'HYD': 'hydraulic', 'HYD.': 'hydraulic',
    'DIFF': 'differential', 'DIFF.': 'differential', 'STG': 'steering', 'STG.': 'steering',
    'LH': 'left', 'RH': 'right', 'EXT.': 'external', 'LUBE.': 'lube', 'HEX.': 'hex', 'HD': 'head',
}
# Kept in capitals: names, standards and abbreviations of the catalogue.
KEEP = {
    'ACE', 'NG', 'DI', 'PTO', 'DCV', 'FIP', 'KOEL', 'HP', 'CRE', 'ZF', 'NUP', 'BSPT', 'DC', 'SC', 'TC', 'EGR', 'KPSA',
    'MHD', 'SPD', 'WB', 'CRPTO', 'CU', 'PVC', 'LED', 'IS', 'II', 'SS', 'MS', 'M/CD', 'M/C', 'A.H', 'A.H.', 'R.V', 'R.V.',
    'C.V', 'C.V.', 'P.S', 'P.S.', 'M.S', 'M.S.', 'G.S.', 'G.S', 'G.S.H.', 'B.P', 'B.P.', 'T.I.G', 'RV', 'BP', 'CC', 'INT.',
    'C.M', 'C.A.', 'G.B', 'B.W.', 'T.P.', 'P.T.O', 'ACC.', 'GR', 'GR.', 'DIA', 'DIA.', 'WD', 'UAF', 'WAF', 'NR', 'FB',
}
UNITS = {'KG': 'kg', 'MM': 'mm', 'DEG': 'deg'}


def _word(w: str) -> str:
    core = w.strip('(),;')
    head, tail = w[: len(w) - len(w.lstrip('(,;'))], w[len(w.rstrip('),;')) :]
    up = core.upper()
    if up in EXPAND:
        out = EXPAND[up]
    elif up in UNITS:
        out = UNITS[up]
    elif re.search(r'\d', core):
        # Sizes and codes stay as printed; a multiplication sign between figures.
        out = re.sub(r'(?<=\d)[xX*](?=[\d.])', '×', core.upper())
        out = re.sub(r'^(\d)CYL$', r'\1-cylinder', out)
        out = re.sub(r'^(\d+)MM$', r'\1 mm', out)
        out = re.sub(r'^(\d+)KG$', r'\1 kg', out)
    elif up in KEEP or (len(core) <= 2 and core.isalpha() and up not in {'OF', 'TO', 'AT', 'IN', 'ON', 'OR', 'NO'}):
        out = up
    else:
        out = core.lower()
    return head + out + tail


def clean(name: str) -> str:
    s = name.replace('�', 'Ø').replace('�', 'Ø')
    s = re.sub(r'\s+', ' ', s).strip()
    s = re.sub(r'\(\s*', '(', s)
    s = re.sub(r'\s*\)', ')', s)
    # "ASSY.(LEFT" and "M/C(WITH": a space before a bracket that follows a word.
    s = re.sub(r'(?<=[A-Za-z.])\(', ' (', s)
    s = re.sub(r'\)(?=[A-Za-z0-9])', ') ', s)
    words = [_word(w) for w in s.split(' ')]
    out = ' '.join(words)
    out = re.sub(r"\bO'? ?RING\b|\bo'? ?ring\b", 'O-ring', out)
    out = re.sub(r'\bCYL HEAD\b|\bcyl head\b', 'cylinder head', out)
    out = re.sub(r'\b(\d)-cylinder\b', r'\1-cylinder', out)
    # "PISTON RING - I", "PISTON RING -II": the numbers of a set, written alike.
    out = re.sub(r'\s*[-–]\s*(i{1,3}|iv|v|vi)$', lambda m: ' – ' + m.group(1).upper(), out, flags=re.I)
    return out[:1].upper() + out[1:] if out else out


if __name__ == '__main__':
    for t in ['CRANK CASE M/C(WITH BEARING CAP)2 CYL', 'HEX NUT (M14X1.5)', 'CYL HEAD ASSY.(WITH SEAT & GUIDE)', "O' RING C.V ASSY.", 'B.P SHAFT LH Z-13',
              'M/CD WASHER DIA10.5XDIA21X2', 'SPACER (WATER PUMP) 20 mm', 'CRANKSHAFT ASSY 2CYL', 'HEX HD SCREW FOR STOPPER M6*25', 'DELIVERY PIPE (RV HSG. TO EXT. PORT \'C\') 1200 KG',
              'FIP ASSY (A25)', 'INT. GEAR PIN', 'BREATHER CUM DIPSTICK ASSY. CRE', 'WATER PUMP (DIA 103), 3YL', 'PISTON RING - I', 'PISTON RING -II']:
        print(f'{t!r:52} -> {clean(t)}')
