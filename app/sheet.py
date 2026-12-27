"""One checked page as the screens show it: every field with its box, what each reader saw, and the decision of the frozen checker.

The app's server uses this, and so does the Kaggle notebook, which saves the same thing as a file that the website opens."""
import base64
import hashlib
import hmac
import io
import unicodedata

from PIL import Image, ImageOps

import xray
from yathavat import audit, form
from yathavat.checker import gather, straighten
from yathavat.locate import LABELS, MATCH, locate
from yathavat.patram import MODEL_ID, REVISION, png_bytes
from yathavat.photos import open_photo
from yathavat.pieces import cut
from yathavat.quality import measure, problems
from yathavat.run import code_hash

NAMES = {"student_name": "Student name", "dob": "Date of birth", "reg_no": "Registration number", "parent_name": "Parent or guardian name", "issue_date": "Date of issue"}


# ---------- seals ----------
CHAIN = ("seal", "number", "time", "previous", "hash")


def seal(body, key):
    return hmac.new(key, audit.fingerprint({k: v for k, v in body.items() if k not in CHAIN}).encode(), hashlib.sha256).hexdigest()


# ---------- one more reason to hold a value ----------
PLAIN = str.maketrans({"\u2018": "'", "\u2019": "'", "`": "'", "\u2010": "-", "\u2011": "-", "\u2012": "-", "\u2013": "-", "\u2212": "-", "I": "l"})


def marks_differ(answer, ocr):
    """The frozen checker compares letters and digits only, so a moved decimal point or a lost minus sign would pass. This looks at the marks too.
    Returns the reason to hold the value, or None. The OCR reader often drops a space, so only a space it did see counts, and only in a number."""
    if any(unicodedata.category(c) in ("Cf", "Cc", "Co", "Cn") for c in answer):
        return "the answer has a hidden character in it"
    a, b = ("".join(unicodedata.normalize("NFC", t).translate(PLAIN).split()).strip(".:'\"").casefold() for t in (answer, ocr or ""))
    if any(c.isdigit() for c in answer):
        different = a != b or len(ocr.split()) > len(answer.split())
    else:                                                                     # in a name, the OCR reader can miss a dot, but it doesn't make one up
        marks = lambda t, skip="": sorted(c for c in t if not c.isalnum() and c not in skip)
        different = any(marks(b).count(c) > marks(a).count(c) for c in marks(b)) or marks(a, ".,") != marks(b, ".,")
    return f"the punctuation differs: the OCR reader saw {ocr!r}" if different else None


def guard(result):
    """Goes over what check_form() accepted. It was added after the scored runs and isn't part of them. It can only hold a value, never accept or change one."""
    for r in result["fields"].values():
        why = r["outcome"] == "accept" and marks_differ(r["evidence"]["page"], r["evidence"]["ocr"])
        if why:
            r.update(outcome="review", value=None, reasons=r["reasons"] + [why], warnings=[])
    return result


# ---------- one page, field by field ----------
class Replay:
    """The replies already received for this page, so the last look across the fields costs no Patram read."""

    def __init__(self, reader):
        self.reader, self.got = reader, {}

    def ask(self, image, prompt):
        k = (hashlib.sha256(image if isinstance(image, bytes) else png_bytes(image)).hexdigest(), prompt)
        if k not in self.got:
            self.got[k] = self.reader.ask(image, prompt)
        return self.got[k]


def photo_problems(img, boxes, fields):
    """{field: [reasons to retake the photo]}, found before any Patram read."""
    out = {}
    for f, lab in fields.items():
        loc = locate(img, boxes, f, lab)
        if loc.status == "found":
            out[f] = problems(measure(cut(img, loc.box)[0]))
    return out


def label_spot(boxes, field, label):
    """Where the label itself is printed, to mark a field that has no value on the page."""
    names = [label] if label else LABELS[field]
    score, b = max(((form._score(b.text.split(":")[0], names), b) for b in boxes), key=lambda x: x[0], default=(0, None))
    return [b.x0, b.y0, b.x1, b.y1] if score >= MATCH else None


def record_body(page, document, field, result, source, model):
    """The same entry audit.AuditLog.decision() writes, plus the file name and where the answer came from."""
    ev = result["evidence"]
    return dict(type="decision", page=page, document=document, field=field, label=result["label"], outcome=result["outcome"], value=result["value"], reasons=result["reasons"],
                warnings=result["warnings"], code=code_hash(), model=model, readings=dict(patram=ev["page"], ocr=ev["ocr"], second=ev["second"]),
                box=list(ev["box"]) if ev["box"] else None, source=source)


def check_page(img, reader, ocr, second, sheet, images, prefix="", only=None, fields=None, typed=(), source="live", key=b"", model=f"{MODEL_ID}@{REVISION}"):
    """Fills `sheet` as each field is decided. images collects the page as it was read and one crop for each field."""
    data, patram = png_bytes(img), Replay(reader)
    ready = page, boxes, sheet["turned"] = straighten(img, ocr)
    images[prefix + "seen"], sheet["size"] = png_bytes(page), list(page.size)
    fields = form.plan(boxes, typed) if fields is None else fields             # {field: label}, or every label found on the page
    if only is not None:
        fields = {f: lab for f, lab in fields.items() if f in only}
    spots = {f: label_spot(boxes, f, lab) for f, lab in fields.items()}
    fields = dict(sorted(fields.items(), key=lambda x: (spots[x[0]] or (0, 1e9))[1]))                       # read and numbered from the top of the page
    bad = photo_problems(page, boxes, fields)
    sheet["photo"] = sorted({x for p in bad.values() for x in p}) if 2 * sum(map(bool, bad.values())) >= max(1, len(bad)) else []
    if not fields:
        sheet["photo"] = ["no printed label could be read, so try a sharper photo taken from closer"]
    sheet["fields"] = [dict(key=f, name=NAMES.get(f, f), label=lab, state="waiting") for f, lab in fields.items()]
    rows, evidence = {r["key"]: r for r in sheet["fields"]}, {}
    for f, lab in fields.items():
        rows[f]["state"] = "reading"
        evidence[f] = ev = gather(img, f, patram, ocr, second, label=lab, ready=ready, image_bytes=data, extra=False)
        shown, crop = xray.build(page, ev)
        if crop:
            images[f"{prefix}crop{list(fields).index(f)}"] = png_bytes(crop)
            shown["image"] = f"{prefix}crop{list(fields).index(f)}"
        rows[f].update(shown, state="done", near=None if ev.box else spots[f])
    final = guard(form.check_form(img, patram, ocr, second, fields=fields))
    for f, r in final["fields"].items():
        rows[f].update(outcome=r["outcome"], value=r["value"], reasons=r["reasons"], warnings=r["warnings"])
        body = record_body(hashlib.sha256(data).hexdigest(), sheet.get("name"), f, r, source, model)
        rows[f]["record"] = dict(body, seal=seal(body, key)) if key else body
    sheet["warnings"] = final["warnings"]
    return final


# ---------- opening a visitor's own pages ----------
def on_white(img):
    """A see-through picture on white paper. Otherwise dark text on nothing turns into black on black."""
    if img.mode not in ("RGBA", "LA", "PA") and "transparency" not in img.info:
        return img
    img = ImageOps.exif_transpose(img).convert("RGBA")
    return Image.alpha_composite(Image.new("RGBA", img.size, "white"), img).convert("RGB")


def upright(img, ocr):
    """Turns a page that lies on its side or upside down. A page where a known label is already readable is left alone."""
    def readable(boxes):
        return sum(b.score * len(b.text) for b in boxes if b.x1 - b.x0 > b.y1 - b.y0)

    boxes = ocr.page(img)
    if form.plan(boxes) or not boxes:
        return img
    turned = [(readable(boxes) * 1.15, 0, img)]                               # turning has to read clearly better
    for turn in (90, 180, 270):
        t = img.rotate(turn, expand=True)
        got = ocr.page(t)
        turned.append((readable(got) * (2 if form.plan(got) else 1), turn, t))
    return max(turned, key=lambda x: x[0])[2]


def open_pages(paths, ocr, say=print, most=3):
    """[(name, picture)] for up to `most` pages. A file that can't be opened is named and left out, so the others are still checked."""
    out = []
    for path in paths:
        try:
            if path.suffix.lower() == ".pdf":
                import pypdfium2
                with pypdfium2.PdfDocument(path) as doc:
                    for i in range(min(len(doc), most - len(out))):
                        page = doc[i]
                        out.append((f"{path.name} page {i + 1}", open_photo(page.render(scale=min(200 / 72, 1800 / max(1, *page.get_size()))).to_pil())))
            elif len(out) < most:
                with Image.open(path) as img:
                    out.append((path.name, open_photo(on_white(img))))
        except Exception as e:                                                # noqa: BLE001  any damaged file ends up here
            say(f"{path.name} couldn't be opened, so it was left out. It may be damaged or locked with a password. ({type(e).__name__})")
    return [(name, upright(img, ocr)) for name, img in out]


# ---------- labels on any other kind of page ----------
def other_labels(img, ocr, most=6):
    """Text ending in a colon that the checker has no name for, such as "Invoice No:", from the top of the page. Each can be given to the checker as a typed label."""
    known, out = [n for names in (*LABELS.values(), *form.EXTRA.values()) for n in names], []
    for b in sorted(straighten(img, ocr)[1], key=lambda b: b.y0):
        lab, colon, _ = b.text.partition(":")
        lab = lab.strip()
        if colon and 2 <= len(lab) <= 40 and sum(c.isalpha() for c in lab) >= 2 and form._score(lab, known) < MATCH and lab not in out:
            out.append(lab)
    return out[:most]


# ---------- the file that the notebook saves ----------
FILE_VERSION = 1


def picture(data, widest):
    """A smaller copy for the file. Boxes are kept as shares of the page, so they still fit."""
    img, out = Image.open(io.BytesIO(data)).convert("RGB"), io.BytesIO()
    img.thumbnail((widest, widest))
    img.save(out, "JPEG", quality=85)
    return "data:image/jpeg;base64," + base64.b64encode(out.getvalue()).decode()


def carry(pages, reader, ocr, second):
    """pages: [(name, picture, extra labels)]. Everything the website needs to show these pages, with their pictures inside."""
    sheets = []
    for name, img, typed in pages:
        sheet, images = dict(name=name), {}
        check_page(img, reader, ocr, second, sheet, images, typed=typed, source="notebook")
        sheet["image"] = picture(images["seen"], 1400)
        for f in sheet["fields"]:
            f["image"] = picture(images[f["image"]], 700) if f.get("image") else None
        sheets.append(sheet)
    return dict(yathavat=FILE_VERSION, code=code_hash(), model=f"{MODEL_ID}@{REVISION}", sheets=sheets)
