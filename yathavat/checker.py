"""Collect the evidence for one field, then decide with fixed rules. A value is accepted, reviewed or withheld, never corrected."""
from dataclasses import asdict, dataclass, field as dfield

from PIL import Image

from .locate import Location, locate
from .ocr import tilt
from .patram import CROP_PROMPT, png_bytes, prompts
from .pieces import canvas, cut, misfits
from .quality import measure, problems
from .text import case_differs, clean, look_alikes, ocr_agrees, odd_letters, same

ACCEPT, REVIEW, ABSTAIN, JOB_ERROR = "accept", "review", "abstain", "job_error"


@dataclass
class Evidence:
    page: str = None              # Patram, full page
    location: str = "absent"
    box: tuple = None
    location_note: str = ""
    turned: float = 0.0           # degrees the page was straightened before cropping
    isolated: str = None          # Patram, cropped value
    ocr: str = None               # OCR reader, cropped value
    ocr_score: float = None       # how sure the OCR reader was, for information only
    second: str = None            # second OCR reader, cropped value
    quality: dict = None          # size, contrast and blur of the crop
    words: int = 0
    piece_reads: list = dfield(default_factory=list)
    misfits: list = dfield(default_factory=list)
    calls: int = 0
    seconds: float = 0.0
    piece_seconds: float = 0.0
    errors: list = dfield(default_factory=list)

    def dict(self):
        return asdict(self)


def straighten(img, ocr):
    """(image, OCR boxes, degrees turned). One OCR pass for the page, two if it is tilted."""
    boxes, turned = ocr.page(img), 0.0
    if abs(tilt(boxes)) > 0.7:
        turned = round(tilt(boxes), 2)
        img = img.rotate(turned, Image.BICUBIC, fillcolor=(128, 128, 128))
        boxes = ocr.page(img)
    return img, boxes, turned


def gather(img, field, patram, ocr, second, label=None, user_box=None, ready=None, image_bytes=None, extra=True):
    """Collect the readings. user_box is a box drawn by a person when the label can't be found.
    extra=False skips the reads the final rule doesn't use (value alone, hide and ask), which leaves one Patram call.
    ready is the result of straighten() when several fields of one page are checked."""
    ev = Evidence()

    def ask(image, prompt, what):
        r = patram.ask(image, prompt)
        ev.calls += 1
        ev.seconds += r["seconds"]
        if what.startswith("piece"):
            ev.piece_seconds += r["seconds"]
        if r["error"]:
            ev.errors.append(f"{what}: {r['error']}")
            return None
        return clean(r["raw"])

    ev.page = ask(image_bytes or png_bytes(img), prompts(field, label)["exact"], "page")
    if user_box:
        loc = Location("found", tuple(user_box), "drawn by a person")
    else:
        img, boxes, ev.turned = ready or straighten(img, ocr)
        loc = locate(img, boxes, field, label)
    ev.location, ev.box, ev.location_note = loc.status, loc.box, loc.note
    if loc.status != "found":
        return ev
    crop, ev.words, pieces = cut(img, loc.box, digits=any(c.isdigit() for c in ev.page or ""))
    ev.ocr, ev.ocr_score = ocr.line_scored(crop)
    ev.second = second.line(crop)
    ev.quality = measure(crop)
    if not extra:
        return ev
    ev.isolated = ask(canvas(crop), CROP_PROMPT, "crop")
    ev.piece_reads = [ask(canvas(p.img), CROP_PROMPT, f"piece {i}") for i, p in enumerate(pieces)]
    if ev.page:
        ev.misfits = misfits(ev.page, ev.words, pieces, ev.piece_reads)
    return ev


# Ways to combine the three checks: a = value read alone, o = OCR reader, p = hide-and-ask pieces.
RULES = {
    "all three": lambda a, o, p: a and o and p,
    "alone + OCR": lambda a, o, p: a and o,
    "alone + pieces": lambda a, o, p: a and p,
    "two of three": lambda a, o, p: a + o + p >= 2,
    "OCR, or pieces if it objects": lambda a, o, p: o or p,
    "alone, and OCR or pieces": lambda a, o, p: a and (o or p),
    "OCR": lambda a, o, p: o,
    "pieces": lambda a, o, p: p,
    "alone": lambda a, o, p: a,
}


# Which checks a rule looks at. A failed call in any other check doesn't stop the decision.
USES = {"all three": "aop", "alone + OCR": "ao", "alone + pieces": "ap", "two of three": "aop", "OCR, or pieces if it objects": "op",
        "alone, and OCR or pieces": "aop", "OCR": "o", "pieces": "p", "alone": "a"}

# The base rule was chosen on the practice pages on 24 Dec 2026. Version 2 adds the alarms below. Neither can turn a held value into an accepted one.
BASE_RULE = "OCR"


def alarms(ev):
    """Reasons to hold a value even though Patram and the OCR reader agree."""
    out = [f"{w!r} mixes up I and l, which look the same in print" for w in odd_letters(ev.page)]
    out += [f"look-alike letters: one reader saw {a!r}, another saw {b!r}" for a, b in look_alikes(ev.page, ev.second)]
    if case_differs(ev.page, ev.ocr):
        out.append(f"capital letters differ: the OCR reader saw {ev.ocr!r}")
    return out + (problems(ev.quality) if ev.quality else [])


def explain_final(ev):
    """The final system: (outcome, value, reasons)."""
    outcome, value = decide_by(ev, BASE_RULE)
    if outcome == ACCEPT:
        why = alarms(ev)
        return (REVIEW, None, why) if why else (ACCEPT, value, [])
    why = decide(ev, False, True, False)[2]
    if outcome == REVIEW and ev.quality:
        why += problems(ev.quality)
    return outcome, None, why


def decide_final(ev):
    """The final system: (outcome, value)."""
    return explain_final(ev)[:2]


def decide_by(ev, rule):
    """(outcome, value) under one of RULES."""
    uses = USES[rule]
    outcome, value, _ = decide(ev, "p" in uses, "o" in uses, "a" in uses)
    if outcome not in (ACCEPT, REVIEW) or ev.page is None or ev.location != "found":
        return outcome, value
    ok = RULES[rule](same(ev.page, ev.isolated), ocr_agrees(ev.page, ev.ocr), not ev.misfits)
    return (ACCEPT, ev.page) if ok else (REVIEW, None)


def decide(ev, use_pieces=True, use_ocr=True, use_alone=True):
    """Every check named must agree. Returns (outcome, value, reasons)."""
    skip = ("" if use_pieces else "piece", "" if use_alone else "crop")
    errors = [e for e in ev.errors if not any(s and e.startswith(s) for s in skip)]
    if errors:
        return JOB_ERROR, None, errors
    if ev.page is None:
        if ev.location in ("blank", "absent"):
            return ABSTAIN, None, ["Patram found no value, and none is printed after the label"]
        if ev.location == "found" and not ev.ocr and (ev.isolated is None or not use_alone):
            return ABSTAIN, None, ["the value is unreadable"]
        return REVIEW, None, ["Patram found no value, but something is printed there"]
    if ev.location != "found":
        return REVIEW, None, [f"location {ev.location}: {ev.location_note}"]
    reasons = []
    if use_alone and not same(ev.page, ev.isolated):
        reasons.append(f"reading the value alone gave {ev.isolated!r}")
    if use_ocr and not ocr_agrees(ev.page, ev.ocr):
        reasons.append(f"the OCR reader saw {ev.ocr!r}")
    if use_pieces and ev.misfits:
        reasons.append("pieces disagree: " + ", ".join(repr(ev.piece_reads[i]) for i in ev.misfits if i < len(ev.piece_reads)))
    return (REVIEW, None, reasons) if reasons else (ACCEPT, ev.page, [])
