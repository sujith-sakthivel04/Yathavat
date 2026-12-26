"""Letter X-ray: line the readings up letter by letter and point at the doubtful place in the image. Display only, it never changes a decision."""
from difflib import SequenceMatcher

from PIL import Image, ImageFont

from yathavat.checker import explain_final
from yathavat.locate import ink_mask, runs
from yathavat.pages import FONT_DIR
from yathavat.pieces import cut
from yathavat.quality import problems
from yathavat.text import look, look_alikes, ocr_agrees


def _ops(ref, other, loose):
    """Yields (ref index or None, other index or None, equal). `loose` is for OCR, which ignores case and drops spaces and dots."""
    t = (lambda c: look(c).casefold()) if loose else look
    for op, a0, a1, b0, b1 in SequenceMatcher(None, [t(c) for c in ref], [t(c) for c in other], autojunk=False).get_opcodes():
        n = max(a1 - a0, b1 - b0)
        for k in range(n):
            yield (a0 + k if a0 + k < a1 else None), (b0 + k if b0 + k < b1 else None), op == "equal"


def compare(ref, readings):
    """readings: [(name, text, loose)]. Returns a grid of rows with the same columns, first row is `ref`."""
    cells, inserts = [], []
    for _, text, loose in readings:
        row, ins, at = {}, {}, 0
        for i, j, equal in _ops(ref, text or "", loose):
            ch = text[j] if j is not None else ""
            soft = loose and not ((ref[i] if i is not None else "") + ch).strip(" .'-/")
            if i is None:
                ins.setdefault(at, []).append(dict(c=ch, s="same" if soft else "differs"))
            else:
                row[i] = dict(c=ch, s="same" if equal or soft else "differs" if ch else "missing")
                at = i + 1
        cells.append(row)
        inserts.append(ins)
    width = {i: max((len(x.get(i, ())) for x in inserts), default=0) for i in range(len(ref) + 1)}
    top, rows = [], [[] for _ in readings]
    for i in range(len(ref) + 1):
        for k in range(width[i]):
            got = [x.get(i, [])[k] if k < len(x.get(i, [])) else dict(c="", s="none") for x in inserts]
            top.append(dict(c="", s="missing" if any(g["s"] == "differs" for g in got) else "none"))
            for r, g in zip(rows, got):
                r.append(g)
        if i < len(ref):
            got = [x[i] for x in cells]
            top.append(dict(c=ref[i], s="same" if all(g["s"] == "same" for g in got) else "differs"))
            for r, g in zip(rows, got):
                r.append(g)
    return [top] + rows


def _letter_spots(ink, pieces, witness):
    """Where each non-space letter of `witness` sits in the crop. One shape per letter when the counts match, otherwise a guess from usual letter widths."""
    font, spots = ImageFont.truetype(str(FONT_DIR / "DejaVuSerif.ttf"), 40), []
    words = witness.split()
    if len(words) != len({p.word for p in pieces}):
        return None
    for w, word in enumerate(words):
        lo, hi = min(p.span[0] for p in pieces if p.word == w), max(p.span[1] for p in pieces if p.word == w)
        shapes = [(lo + a, lo + b) for a, b in runs(ink[lo:hi])]
        if not shapes:
            return None
        if len(shapes) != len(word):
            x0, k = shapes[0][0], (shapes[-1][1] - shapes[0][0]) / font.getlength(word)
            shapes = [(x0 + k * font.getlength(word[:i]), x0 + k * font.getlength(word[:i + 1])) for i in range(len(word))]
        spots += shapes
    return spots


def _doubt_in_image(ink, pieces, page, witness, loose):
    """The printed place where two readings part ways, as [x0, x1], or None."""
    where, found, seen = _letter_spots(ink, pieces, witness), [], 0
    if where is None:
        return None
    at = {j: k for k, j in enumerate(i for i, c in enumerate(witness) if c != " ")}
    for i, j, equal in _ops(page, witness, loose):
        if j in at:
            seen = at[j] + 1
        if equal or not ((page[i] if i is not None else "") + (witness[j] if j is not None else "")).strip(" .'-/"):
            continue
        if j in at:
            found.append(where[at[j]])
        elif 0 < seen < len(where):                     # Patram added a letter: point at the join where it isn't
            found.append((where[seen - 1][1] - 6, where[seen][0] + 6))
    return [min(s[0] for s in found), max(s[1] for s in found)] if found else None


def _sentence(page, witness, who, loose):
    for i, j, equal in _ops(page, witness, loose):
        p, w = page[i] if i is not None else "", witness[j] if j is not None else ""
        if equal or not (p + w).strip(" .'-/"):
            continue
        n = (i if i is not None else j) + 1
        if p and w:
            return f"Letter {n}: Patram wrote “{p}”, but {who} saw “{w}”."
        if p:
            return f"Letter {n}: Patram wrote “{p}”, but {who} saw no letter there."
        return f"Near letter {n}: {who} saw “{w}”, which is not in Patram’s answer."


def straighten(img, ev):
    """The page as the checker saw it. Boxes are in these coordinates."""
    return img.rotate(ev.turned, Image.BICUBIC, fillcolor=(128, 128, 128)) if ev.turned else img


def build(img, ev):
    """img is the page after straighten(). Shows only what the final rule uses: Patram's page read, the place found from the label, the two OCR readers and the picture quality. Returns (JSON-ready result, crop image or None)."""
    outcome, value, reasons = explain_final(ev)
    out = dict(outcome=outcome, value=value, reasons=reasons, answer=ev.page, location=ev.location, location_note=ev.location_note,
               box=list(ev.box) if ev.box else None, size=list(img.size), drawn=ev.location_note == "drawn by a person", turned=ev.turned,
               calls=ev.calls, seconds=round(ev.seconds, 1), checks=[], grid=None, crop=None, doubt=None, doubt_text=None)
    located = ev.location == "found"
    check = lambda name, ok, text: out["checks"].append(dict(name=name, ok=ok, text=text))
    if outcome == "job_error":
        return out, None
    check("Found the field", located if ev.page else None,
          ("A person drew the box" if out["drawn"] else "Found from its printed label") if located else ev.location_note or ev.location)
    if not located:
        return out, None
    agrees = ocr_agrees(ev.page, ev.ocr) if ev.page else None
    check("Second reader (OCR)", agrees, f"OCR read “{ev.ocr}”" if ev.ocr else "OCR read nothing")
    if ev.second is not None and ev.page:
        alike = look_alikes(ev.page, ev.second)
        check("Look-alike reader", not alike, f"It saw “{alike[0][1]}”, which looks the same as “{alike[0][0]}”" if alike else "No look-alike letters found")
    if ev.quality:
        bad = problems(ev.quality)
        check("Picture quality", not bad, ". ".join(b[0].upper() + b[1:] for b in bad) if bad else "Clear enough to trust")
    crop, _, pieces = cut(img, ev.box, digits=any(c.isdigit() for c in ev.page or ""))
    out["crop"] = [crop.width, crop.height]
    if not ev.page or not ev.ocr:
        return out, crop
    out["grid"] = [dict(who=who, cells=r) for who, r in zip(["Patram, whole page", "OCR reader"], compare(ev.page, [("OCR reader", ev.ocr, True)]))]
    if not agrees:
        out["doubt_text"] = _sentence(ev.page, ev.ocr, "the OCR reader", True)
        spot, w = _doubt_in_image(ink_mask(crop).any(0), pieces, ev.page, ev.ocr, True), crop.width
        if spot:
            out["doubt"] = [max(0, spot[0] - 3) / w, min(w, spot[1] + 3) / w]
    return out, crop
