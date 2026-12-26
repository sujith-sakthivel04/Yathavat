"""Check every known field on one page, then look across the fields. One OCR pass for the page and one Patram read for each field."""
from . import sense
from .checker import ACCEPT, REVIEW, explain_final, gather, straighten
from .locate import LABELS, MATCH, _score
from .patram import png_bytes
from .text import ocr_agrees

EXTRA = {
    "parent_name": ["parent name", "name of parent", "name of the parent", "guardian name", "name of guardian", "name of the guardian",
                    "father name", "fathers name", "name of father", "mother name", "mothers name", "name of mother"],
    "issue_date": ["date of issue", "issue date"],
}


def printed_label(boxes, names):
    """The label as printed on this page, or None."""
    best = max(((_score(b.text.split(":")[0], names), b.text.split(":")[0].strip()) for b in boxes), default=(0, None))
    return best[1] if best[0] >= MATCH else None


def plan(boxes, typed=()):
    """{field: label or None}. Known fields use the checker's own wording. typed is a list of extra labels from the user."""
    out = {f: None for f in LABELS if printed_label(boxes, LABELS[f])}
    for f, names in EXTRA.items():
        lab = printed_label(boxes, names)
        if lab:
            out[f] = lab
    return {**out, **{t: t for t in typed}}


def check_form(img, patram, ocr, second, fields=None, typed=(), today=None):
    """fields: {field: label or None}, or None to check every label found. Returns dict(fields, warnings)."""
    ready, data = straighten(img, ocr), png_bytes(img)
    fields = plan(ready[1], typed) if fields is None else fields
    seen = {f: gather(img, f, patram, ocr, second, label=lab, ready=ready, image_bytes=data, extra=False) for f, lab in fields.items()}
    out = {}
    for f, ev in seen.items():
        outcome, value, why = explain_final(ev)
        if outcome == REVIEW and ev.page:
            why += [f"Patram returned the value printed at {fields[g] or g.replace('_', ' ')!r}" for g, other in seen.items()
                    if g != f and ocr_agrees(ev.page, other.ocr) and not ocr_agrees(ev.page, ev.ocr)]
        out[f] = dict(outcome=outcome, value=value, reasons=why, label=fields[f], warnings=sense.warnings(value, f, fields[f] or "", today), evidence=ev.dict())
    spots = [(f, e.box) for f, e in seen.items() if e.box]
    for i, (f, box) in enumerate(spots):
        for g, other in spots[i + 1:]:
            if box == other:                                        # two labels can't own one value
                for k in (f, g):
                    out[k].update(outcome=REVIEW, value=None, reasons=out[k]["reasons"] + [f"{f} and {g} point to the same spot"])
    return dict(fields=out, warnings=sense.across({f: r["value"] for f, r in out.items() if r["outcome"] == ACCEPT}, today))
