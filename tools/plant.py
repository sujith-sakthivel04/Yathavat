"""Planted-error test: how often would the OCR readers agree with a wrong answer? No GPU needed.

python tools/plant.py OUT.csv [--pages 100] [--part 0/4]
python tools/plant.py --report OUT.csv [more parts]
Prints one spelling of a name, then supposes Patram returned a spelling one letter away. The checker should refuse the wrong one and
accept the right one. Names come from the pilot and practice lists only, never from the final set.
"""
import argparse
import csv
import random
import re
import sys
from pathlib import Path

from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).parent))
sys.path.insert(0, str(Path(__file__).parent.parent))
import make_sets as ms                                          # noqa: E402
from yathavat.checker import BASE_RULE, Evidence, decide_by, decide_final   # noqa: E402
from yathavat.ocr import OcrReader, SecondReader                # noqa: E402
from yathavat.pages import NAME_PAIRS                           # noqa: E402
from yathavat.pieces import cut                                 # noqa: E402

LOOK = [("rn", "m"), ("m", "rn"), ("vv", "w"), ("cl", "d"), ("d", "cl"), ("nn", "m"), ("I", "l"), ("ii", "u")]


def change(name, rng):
    """(pattern, new spelling) one small step away: the kinds of slip the pilot looked for, plus look-alike letters."""
    opts = []
    for m in re.finditer(r"[bcdgjkpst](?!h)", name):
        opts.append(("h", name[:m.end()] + "h" + name[m.end():]))
    for m in re.finditer(r"(?<=[bcdgjkpstBCDGJKPST])h", name):
        opts.append(("h", name[:m.start()] + name[m.end():]))
    for m in re.finditer(r"([a-z])\1", name):
        opts.append(("double", name[:m.start()] + name[m.start() + 1:]))
    for m in re.finditer(r"(?<=[a-z])([aelntmr])(?!\1)(?=[a-z])", name):
        opts.append(("double", name[:m.end()] + m[1] + name[m.end():]))
    for a, b in (("ksh", "kh"), ("x", "k"), ("ksh", "ks"), ("x", "ks")):
        if a in name:
            opts.append(("ks_x", name.replace(a, b, 1)))
    for m in re.finditer(r"[aeiou]", name):
        opts.append(("vowel", name[:m.start()] + rng.choice([v for v in "aeiou" if v != m[0]]) + name[m.end():]))
    for a, b in LOOK:
        if a in name[1:]:
            i = name.index(a, 1)
            opts.append(("look", name[:i] + b + name[i + len(a):]))
    if not opts:
        return None
    kinds = sorted({k for k, _ in opts})
    k = rng.choice(kinds)
    return rng.choice([o for o in opts if o[0] == k])


SWAPS = {"0": "OD8", "O": "0D", "1": "I7", "I": "1", "5": "S6", "S": "5", "8": "B3", "B": "8", "2": "Z", "Z": "2", "6": "G5", "G": "6", "3": "8", "7": "1", "D": "0", "9": "4", "4": "9"}


def code(rng):
    """(kind, printed, wrong) for an ID code or a date."""
    if rng.random() < 0.3:
        s, kind = f"{rng.randint(10, 28)}/0{rng.randint(1, 9)}/{rng.randint(1985, 2008)}", "date"
        spots = [i for i, c in enumerate(s) if c.isdigit()]
        i = rng.choice(spots)
        return kind, s, s[:i] + rng.choice([c for c in "0123456789" if c != s[i]]) + s[i + 1:]
    s = "".join(rng.choice("ABDGIOSZKR") for _ in range(2)) + "-" + "".join(rng.choice("0123456789BDGIOSZ") for _ in range(6))
    i = rng.choice([i for i, c in enumerate(s) if c in SWAPS])
    return "code", s, s[:i] + rng.choice(SWAPS[s[i]]) + s[i + 1:]


def report(files):
    rows = [r for f in files for r in csv.DictReader(open(f))]
    ev = lambda r, answer: Evidence(page=answer, location="found", ocr=r["ocr"], second=r["second"])
    print(f"{len(rows)} printed values, each with one planted wrong answer")
    for name, rule in (("Version 1", lambda e: decide_by(e, BASE_RULE)), ("Version 2", decide_final)):
        for what, keep in (("names", lambda k: k not in ("code", "date")), ("dates", lambda k: k == "date"), ("codes", lambda k: k == "code")):
            part = [r for r in rows if keep(r["kind"])]
            wrong, right = (sum(rule(ev(r, r[k]))[0] == "accept" for r in part) for k in ("wrong", "printed"))
            print(f"{name}  {what:<6} wrong answers accepted {wrong:>3} of {len(part)}   right answers accepted {right} of {len(part)} ({right / len(part):.1%})")


def main():
    if sys.argv[1:2] == ["--report"]:
        return report(sys.argv[2:])
    a = argparse.ArgumentParser()
    a.add_argument("out")
    a.add_argument("--pages", type=int, default=100)
    a.add_argument("--start", type=int, default=0)
    a.add_argument("--part", default="0/1")
    a = a.parse_args()
    part, parts = map(int, a.part.split("/"))
    pool = [n for x in list(NAME_PAIRS) + list(ms.DEV_NAMES) for n in x[:2]]
    firsts, lasts = sorted({n.split()[0] for n in pool}), sorted({n.split()[-1] for n in pool})
    ocr, second, rows = OcrReader(), SecondReader(), []
    for n in range(a.start, a.start + a.pages):
        if n % parts != part:
            continue
        rng = random.Random(9000 + n)
        cond, face = ms.CONDITIONS[n % 5], list(ms.FONTS)[(n // 5) % 5]
        img = Image.new("L", (ms.W, ms.H), 255)
        d, f, items = ImageDraw.Draw(img), ms.font(face, 27 if cond == "small" else 37), []
        for i in range(12):
            step = None
            while not step:
                name = rng.choice(firsts) + " " + rng.choice(lasts)
                step = change(name, rng)
            kind, wrong = step
            if i % 3 == 2:
                kind, name, wrong = code(rng)
            elif rng.random() < 0.5:
                name, wrong = wrong, name
            d.text((150, 120 + i * 90), name, font=f, fill=0, anchor="ls")
            items.append((name, wrong, kind, d.textbbox((150, 120 + i * 90), name, font=f, anchor="ls")))
        img, move = ms.degrade(img, dict(seed=9000 + n, condition=cond))
        for name, wrong, kind, b in items:
            pts = [move(x, y) for x in (b[0], b[2]) for y in (b[1], b[3])]
            box = [round(min(p[0] for p in pts)), round(min(p[1] for p in pts)), round(max(p[0] for p in pts)), round(max(p[1] for p in pts))]
            crop = cut(img, box)[0]
            text, score = ocr.line_scored(crop)
            rows.append(dict(page=n, condition=cond, font=face, kind=kind, printed=name, wrong=wrong, ocr=text, score=round(score, 3), second=second.line(crop)))
    with open(a.out, "w", newline="") as fh:
        w = csv.DictWriter(fh, rows[0])
        w.writeheader()
        w.writerows(rows)


if __name__ == "__main__":
    main()
