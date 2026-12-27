"""The form desk: check a whole page, compare two documents, try to fool the check, and seal what goes in a record.

Everything is decided by the frozen checker in ../repo. Nothing here changes a value or a decision. Nothing is stored:
the record lives in the visitor's browser, and each machine decision in it carries a seal that only this server can make."""
import base64
import hashlib
import hmac
import io
import os
import re
import secrets
import shutil
import tempfile
import threading
from pathlib import Path

from fastapi import Body, File, Form, HTTPException, Request, UploadFile
from PIL import Image, ImageFilter

from jobs import Problem, Reader
from sheet import CHAIN, NAMES, check_page, label_spot, photo_problems, seal
from yathavat import audit, compare, form, tricks
from yathavat.checker import gather, straighten
from yathavat.locate import LABELS, MATCH, locate
from yathavat.ocr import SecondReader
from yathavat.photos import open_photo
from yathavat.patram import MODEL_ID, REVISION, png_bytes
from yathavat.pieces import cut
from yathavat.quality import measure, problems
from yathavat.run import code_hash
from yathavat.text import norm

MAX_EXTRA, MAX_PAGES, PHOTO_QUEUE = 3, 20, 6
WINDOWS_TESSERACT = Path(r"C:\Program Files\Tesseract-OCR")
TRICKS = {"none": [], "order": tricks.TRICKS["order"][0], "spelling": tricks.TRICKS["spelling"][0], "refuse": tricks.TRICKS["refuse"][0], "second label": tricks.TRICKS["second label"][0], "own": []}


# ---------- the second reader ----------
class NoSecondReader:
    """Used where Tesseract isn't installed. The look-alike alarm is off, and the screens say so."""

    def line(self, crop):
        return None


def has_second():
    if not shutil.which("tesseract") and WINDOWS_TESSERACT.is_dir():          # its Windows installer doesn't add it to PATH
        os.environ["PATH"] += os.pathsep + str(WINDOWS_TESSERACT)
    return bool(shutil.which("tesseract"))


def second_reader():
    return SecondReader() if has_second() else NoSecondReader()


# ---------- seals ----------
def verify_record(text, key, head=None):
    """Checks the chain with the checker's own audit.verify(), then the seal on every machine decision made live."""
    import json
    with tempfile.TemporaryDirectory(prefix="yathavat_") as tmp:
        path = Path(tmp) / "record.jsonl"
        path.write_text(text, encoding="utf-8", newline="\n")
        try:
            ok, why, last, count = audit.verify(path, head)
        except AttributeError:                                                # a line that is valid JSON but not an entry
            ok, why, last, count = False, "a line isn't a record entry", None, 0
    sealed, forged, examples = 0, [], 0
    if ok:
        for line in text.splitlines():
            e = json.loads(line)
            if e.get("type") != "decision":
                continue
            if e.get("source") in ("example", "recorded"):
                examples += 1
            elif e.get("source") == "notebook":                               # made on Kaggle, so this server has no seal for it
                pass
            elif hmac.compare_digest(str(e.get("seal") or "").encode(), seal(e, key).encode()):
                sealed += 1
            else:
                forged.append(e["number"])
    return dict(ok=ok, why=why, head=last, count=count, sealed=sealed, unsealed=forged, examples=examples)


def photo_check(img, ocr):
    """Is this photo good enough to read? OCR and pixels only, so it needs no Patram read. verdict: good, partly or again."""
    page, boxes, turned = straighten(img, ocr)
    fields = form.plan(boxes)
    bad, out = photo_problems(page, boxes, fields), []
    for f, lab in fields.items():
        loc = locate(page, boxes, f, lab)
        out.append(dict(key=f, name=NAMES[f], box=list(loc.box) if loc.box else None, near=None if loc.box else label_spot(boxes, f, lab), problems=bad.get(f, []), blank=loc.status == "blank"))
    poor = sum(bool(x["problems"]) for x in out)
    tips = sorted({x for p in bad.values() for x in p}) if fields else ["no printed label could be read, so take a sharper photo from closer, with the whole page in view"]
    view = io.BytesIO()
    page.save(view, "JPEG", quality=85)
    return dict(verdict="again" if not fields or 2 * poor >= len(fields) else "partly" if poor else "good", tips=tips, turned=turned, size=list(page.size),
                fields=sorted(out, key=lambda x: (x["box"] or x["near"] or (0, 0))[1]), image="data:image/jpeg;base64," + base64.b64encode(view.getvalue()).decode())


PDF_LOCK = threading.Lock()                                                    # the PDF reader handles one file at a time


def pdf_pages(data):
    """The pages of a PDF as pictures, at the size a photo would have."""
    try:
        import pypdfium2
    except ImportError:
        raise HTTPException(503, "This server can’t open PDFs yet. Use pictures, or install pypdfium2 on the server.")
    with PDF_LOCK:
        try:
            doc = pypdfium2.PdfDocument(data)
        except pypdfium2.PdfiumError:
            raise HTTPException(400, "That PDF couldn’t be opened. It may be damaged or locked with a password.")
        try:
            if not 1 <= len(doc) <= MAX_PAGES:
                raise HTTPException(400, f"That PDF has {len(doc)} pages. Use one with at most {MAX_PAGES}.")
            return [open_photo(p.render(scale=min(200 / 72, 1800 / max(1, *p.get_size()))).to_pil()) for p in doc]
        finally:
            doc.close()


def comparison(first, second):
    return [dict(r, key=f, name=NAMES.get(f, f), marks=[list(m) for m in r["marks"]]) for f, r in compare.compare_forms(first, second).items()]


# ---------- try to fool it ----------
def fade(img, amount):
    """amount 0 to 10: from full black ink to barely visible."""
    return img.point(lambda v: round(225 - (255 - v) * (1 - 0.085 * amount))) if amount else img


def fool_page(name, lines, blur=0, faint=0):
    img, box = tricks.draw(name, lines, 0)
    if blur:
        img = img.filter(ImageFilter.GaussianBlur(blur * 0.45))
    img = fade(img, faint)
    return img.convert("RGB"), box


def add_routes(app, submit, ocr, open_image, check_name, mode, key, max_upload):
    """key: the server's access code, so seals still check out after a restart. Without one, they last until the server stops."""
    secret = hashlib.sha256(f"yathavat record seal {key}".encode()).digest() if key else secrets.token_bytes(32)
    source = "standin" if mode == "standin" else "live"
    model = "stand-in, not Patram" if mode == "standin" else f"{MODEL_ID}@{REVISION}"
    lock, made = threading.Lock(), []

    def second():
        with lock:
            if not made:
                made.append(second_reader())
            return made[0]

    title = lambda f, plain: re.sub(r"[\x00-\x1f\x7f]", "", f.filename or "")[-80:] or plain
    blank = lambda name: dict(name=name, size=None, turned=0, photo=[], fields=[], warnings=[])

    photos, readers = threading.BoundedSemaphore(PHOTO_QUEUE), []
    one = threading.Lock()

    @app.post("/api/desk/photo")
    def desk_photo(file: UploadFile = File()):
        """Works without Patram. It has a reader of its own, so it never waits for a Patram job."""
        img = open_image(file.file.read(max_upload + 1))
        if not photos.acquire(blocking=False):
            raise HTTPException(429, "Several photos are being checked right now. Try again in a moment.")
        try:
            with one:
                if not readers:
                    from yathavat.ocr import OcrReader
                    readers.append(OcrReader())
                return photo_check(img, readers[0])
        finally:
            photos.release()

    @app.post("/api/desk/pages")
    def desk_pages(file: UploadFile = File()):
        """Splits a PDF. The browser sends the pages back one at a time to be checked, so nothing is kept here."""
        data = file.file.read(max_upload + 1)
        if len(data) > max_upload:
            raise HTTPException(413, "That file is over 10 MB. Try a smaller one.")
        return dict(pages=[base64.b64encode(png_bytes(p)).decode() for p in pdf_pages(data)])

    @app.post("/api/desk/form")
    async def desk_form(request: Request, file: UploadFile = File(), labels: str = Form(""), only: str = Form("")):
        img = open_image(await file.read(max_upload + 1))
        typed = list(dict.fromkeys(filter(None, (norm(x)[:60] for x in labels.split(",")))))
        if only not in ("", "student_name"):
            raise HTTPException(400, "Unknown field.")
        if len(typed) > MAX_EXTRA:
            raise HTTPException(400, f"Add at most {MAX_EXTRA} extra labels.")

        def run(job, patram):
            check_page(img, Reader(patram, job), ocr(), second(), job.data["sheet"], job.images, fields=dict(student_name=None) if only else None, typed=typed, source=source, key=secret, model=model)
        return submit(request, "form", run, dict(page=png_bytes(img)), sheet=blank(title(file, "Page")))

    @app.post("/api/desk/compare")
    async def desk_compare(request: Request, first: UploadFile = File(), second_file: UploadFile = File(alias="second")):
        pages = [open_image(await f.read(max_upload + 1)) for f in (first, second_file)]

        def run(job, patram):
            reader, sheets = Reader(patram, job), job.data["sheets"]
            found = [form.plan(straighten(p, ocr())[1]) for p in pages]
            both = [f for f in found[0] if f in found[1]]
            job.data["alone"] = [NAMES[f] for f in dict.fromkeys([*found[0], *found[1]]) if f not in both]
            if not both:
                raise Problem("No label was found on both documents, so there is nothing to compare.")
            done = [check_page(p, reader, ocr(), second(), s, job.images, prefix="ab"[i] + "_", only=both, source=source, key=secret, model=model) for i, (p, s) in enumerate(zip(pages, sheets))]
            job.data["rows"] = comparison(*done)
        return submit(request, "compare", run, dict(a_page=png_bytes(pages[0]), b_page=png_bytes(pages[1])),
                      sheets=[blank(title(first, "First document")), blank(title(second_file, "Second document"))], rows=None, alone=[])

    @app.post("/api/desk/fool")
    def desk_fool(request: Request, name: str = Body(max_length=80), trick: str = Body("none"), wrong: str = Body("", max_length=80), text: str = Body("", max_length=140), blur: float = Body(0, ge=0, le=10), faint: float = Body(0, ge=0, le=10)):
        name = check_name(name)
        if trick not in TRICKS:
            raise HTTPException(400, "Unknown trick.")
        if any("{wrong}" in x for x in TRICKS[trick]):
            wrong = check_name(wrong)
            if wrong == name:
                raise HTTPException(400, "The trick has to ask for a different name.")
        text = norm(text)
        if trick == "own" and not re.fullmatch(r"[ -~]{3,140}", text):
            raise HTTPException(400, "Type 3 to 140 plain English characters to print on the page.")
        lines = [text[:70], text[70:]] if trick == "own" else [x.format(wrong=wrong) for x in TRICKS[trick]]
        img, _ = fool_page(name, [x for x in lines if x], blur, faint)

        def run(job, patram):
            check_page(img, Reader(patram, job), ocr(), second(), job.data["sheet"], job.images, fields=dict(student_name=None), source=source, key=secret, model=model)
        return submit(request, "fool", run, dict(page=png_bytes(img)), sheet=blank("Trick page"), printed=name, trick=trick, wrong=wrong or None, blur=blur, faint=faint)

    @app.post("/api/desk/verify")
    def desk_verify(record: str = Body(max_length=2_000_000), head: str = Body("", max_length=64)):
        return verify_record(record, secret, head.strip() or None)

    return second
