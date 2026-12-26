"""Find a field from its printed label. Never searches for Patram's answer."""
import re
from dataclasses import dataclass
from difflib import SequenceMatcher

import numpy as np

LABELS = {
    "student_name": ["student name", "name of student", "name of the student", "students name", "student full name",
                     "candidate name", "name of candidate", "applicant name", "name of applicant"],
    "dob": ["date of birth", "dob", "birth date"],
    "reg_no": ["registration no", "registration number", "reg no"],
}
# Labels that end a value to their left and are never the student.
OTHER_LABELS = ["parent name", "name of parent", "name of the parent", "name of guardian", "name of the guardian",
                "name of father", "name of mother", "father name", "fathers name", "mother name", "mothers name", "guardian name",
                "roll no", "address", "date of issue", "issue date", "class", "institution", "place of birth", "gender"]
MATCH = 0.88


@dataclass
class Location:
    status: str            # found, blank, absent, ambiguous, unclear
    box: tuple = None      # x0, y0, x1, y1 of the value
    note: str = ""


def _key(s):
    return "".join(c for c in s.lower() if c.isalnum())


def _score(text, names):
    k = _key(text)
    return max((SequenceMatcher(None, k, _key(n)).ratio() for n in names), default=0) if k else 0


def ink_mask(gray):
    """True where there is ink. Paper is the median level."""
    a = np.asarray(gray, dtype=np.float32)
    paper, dark = np.median(a), a.min()
    return a < paper - max(25.0, (paper - dark) * 0.35)


def runs(mask, min_gap=1):
    """(start, end) of True stretches, joining gaps shorter than min_gap."""
    out, start, end, gap = [], None, 0, 0
    for x, on in enumerate(mask):
        if on:
            if start is None:
                start = x
            end, gap = x + 1, 0
        elif start is not None:
            gap += 1
            if gap >= min_gap:
                out.append((start, end))
                start = None
    if start is not None:
        out.append((start, end))
    return out


def _split_merged(gray, b, names):
    """Label and value came back as one box: return (label text, x where the value starts)."""
    head, sep, tail = b.text.partition(":")
    if not sep:
        for i in range(len(b.text) - 1, 2, -1):
            if _score(b.text[:i], names) >= 0.97:
                head, tail = b.text[:i], b.text[i:]
                break
    if not tail.strip() or _score(head, names) < MATCH:
        return None
    ink = ink_mask(gray.crop((b.x0, b.y0, b.x1, b.y1))).any(0)
    r = runs(ink)
    guess = (b.x1 - b.x0) * (len(head) + 0.5) / len(b.text)
    gaps = [(r[i + 1][0] - r[i][1], r[i + 1][0]) for i in range(len(r) - 1)
            if abs((r[i + 1][0] + r[i][1]) / 2 - guess) < 0.15 * (b.x1 - b.x0)]
    return b.x0 + max(gaps)[1] if gaps else None


def _trim(gray, x0, y0, x1, y1, drop_colon):
    """Shrink a region to its ink, dropping a leading colon."""
    m = ink_mask(gray.crop((x0, y0, x1, y1)))
    cols = runs(m.any(0))
    if drop_colon and len(cols) > 1:
        a, b = cols[0]
        rows = runs(m[:, a:b].any(1))
        if len(rows) == 2 and b - a < 0.35 * (y1 - y0):      # two dots, narrow
            cols = cols[1:]
    if not cols:
        return None
    ys = np.where(m[:, cols[0][0]:cols[-1][1]].any(1))[0]
    return (x0 + cols[0][0], y0 + int(ys[0]), x0 + cols[-1][1], y0 + int(ys[-1]) + 1)


def locate(img, boxes, field, label=None):
    """field is a key of LABELS, or anything when `label` gives the printed label to look for."""
    gray = img.convert("L")
    names = [label] if label else LABELS[field]
    others = [n for k, v in LABELS.items() if k != field for n in v] + [n for n in OTHER_LABELS if _score(n, names) < MATCH]
    hits = []
    for b in boxes:
        s = _score(b.text.rstrip(": "), names)
        if s >= MATCH and s > _score(b.text.rstrip(": "), others):
            hits.append((b, None))
        else:
            x = _split_merged(gray, b, names)
            if x:
                hits.append((b, x))
    if not hits:
        if not label and field == "student_name" and any(_key(b.text.split(":")[0]) == "name" for b in boxes):
            return Location("unclear", note="only an unqualified 'Name' label was found")
        return Location("absent", note="label not found")
    if len(hits) > 1:
        return Location("ambiguous", note=f"{len(hits)} matching labels")
    b, start = hits[0]
    h = b.y1 - b.y0
    if start:
        box = _trim(gray, start - 2, b.y0, b.x1, b.y1, True)
        return Location("found", box) if box else Location("blank", note="nothing after the label")
    same_row = sorted((c for c in boxes if c is not b and c.x0 >= b.x1 - 0.2 * h
                       and min(c.y1, b.y1) - max(c.y0, b.y0) > 0.5 * min(h, c.y1 - c.y0)), key=lambda c: c.x0)
    value = []
    for c in same_row:
        if _score(c.text.split(":")[0], others) >= MATCH:
            break
        if value and c.x0 - value[-1].x1 > 4 * h:
            break
        value.append(c)
    if value and any(ch.isalnum() for c in value for ch in c.text):
        first = value[0]
        box = _trim(gray, first.x0, min(c.y0 for c in value), value[-1].x1, max(c.y1 for c in value), first.text.lstrip().startswith(":"))
        if box:
            return Location("found", box)
    # Label seen, no text read. Any tall ink in the row means something is there that OCR missed.
    right = min([c.x0 for c in same_row if _score(c.text.split(":")[0], others) >= MATCH] + [gray.width])
    strip = ink_mask(gray.crop((b.x1 + 2, b.y0, max(b.x1 + 3, min(right, b.x1 + 14 * h)), b.y1)))
    tall = [(s, e) for s, e in runs(strip.any(0)) if strip[:, s:e].any(1).sum() > 0.4 * h and e - s < 3 * h]
    tall = [t for t in tall if not (len(runs(strip[:, t[0]:t[1]].any(1))) == 2 and t[1] - t[0] < 0.35 * h)]   # a colon
    edge = lambda t: strip[:2, t[0]:t[1]].any() and strip[-2:, t[0]:t[1]].any()
    tall = [t for t in tall if not (t[1] - t[0] <= 3 or t[1] - t[0] < 0.25 * h and edge(t))]                   # a border line
    if tall:
        return Location("unclear", note="ink after the label that OCR could not read")
    return Location("blank", note="nothing printed after the label")
