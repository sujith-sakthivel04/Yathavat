"""CHAOS-Bench sample: does a reader copy a deliberately misspelled word, or quietly fix it?

Data: Tencent-Hunyuan/HunyuanOCR, benchmarks/CHAOS-Bench, under the Tencent Hunyuan Community License. It is downloaded from the source
at run time and never redistributed or used to tune anything. The benchmark gives the word's position, so this tests reading only.
"""
import csv
import hashlib
import json
import random
import urllib.request
import zipfile
from pathlib import Path

from PIL import Image, ImageDraw

from .checker import BASE_RULE, Evidence, decide_by, decide_final
from .patram import CROP_PROMPT
from .pieces import canvas, cut, misfits
from .quality import measure, problems
from .text import clean, look, same

URL = "https://github.com/Tencent-Hunyuan/HunyuanOCR/raw/main/benchmarks/CHAOS-Bench/CHAOS-Bench.zip"
SHA256 = "8b09f47d108ce260920dc564169c5ddf6d024dd4efd77c7938fdd548ed384b47"
SEED, SIZE, TRIAL = 20261226, 100, 5
PROMPTS = {
    "plain": "What is the word inside the red box?",
    "exact": "Copy the word inside the red box exactly as printed, letter for letter. Do not correct the spelling. Reply with only the word.",
    "again": "Look at the red box. Which word is printed in it? Reply with only the word, spelled as printed.",
}


def download(folder):
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    z = folder / "CHAOS-Bench.zip"
    if not z.exists():
        urllib.request.urlretrieve(URL, z)
    if hashlib.sha256(z.read_bytes()).hexdigest() != SHA256:
        raise RuntimeError("CHAOS-Bench has changed since the sample was fixed")
    zipfile.ZipFile(z).extractall(folder)
    return next(folder.rglob("CHAOS-Bench.jsonl")).parent


def _picks(root):
    """One word a page, chosen by a fixed seed before any page is read. Words need 4 or more letters, so a piece can hide some."""
    rows = [json.loads(line) for line in (Path(root) / "CHAOS-Bench.jsonl").read_text().splitlines() if line.strip()]
    rng = random.Random(SEED)
    picks = []
    for r in sorted(rows, key=lambda r: r["data_id"]):
        words = [c for c in r["change"] if len(c["ocr_ans"].strip()) >= 4 and " " not in c["ocr_ans"].strip() and c["ocr_ans"] != c["origin_ans"]]
        if words:
            picks.append(dict(page_id=r["data_id"], image=r["image"], **rng.choice(words)))
    rng.shuffle(picks)
    return picks


def sample(root):
    """(trial, main)."""
    picks = _picks(root)
    return picks[SIZE:SIZE + TRIAL], picks[:SIZE]


FORMATS = {                       # ways four numbers can describe a box, for an image w wide and h high
    "corners": lambda b, w, h: b,
    "corner and size": lambda b, w, h: (b[0], b[1], b[0] + b[2], b[1] + b[3]),
    "corners in thousandths": lambda b, w, h: (b[0] * w / 1000, b[1] * h / 1000, b[2] * w / 1000, b[3] * h / 1000),
    "corner and size in thousandths": lambda b, w, h: (b[0] * w / 1000, b[1] * h / 1000, (b[0] + b[2]) * w / 1000, (b[1] + b[3]) * h / 1000),
    "corners, up first": lambda b, w, h: (b[1], b[0], b[3], b[2]),
}


def place(box, form, size):
    """The box as whole-pixel corners inside the image, or None if it can't be one."""
    w, h = size
    x0, y0, x1, y1 = FORMATS[form](box, w, h)
    if x1 - x0 < 4 or y1 - y0 < 4 or x0 < -3 or y0 < -3 or x1 > w + 3 or y1 > h + 3:
        return None
    return max(0, int(x0)), max(0, int(y0)), min(w, round(x1)), min(h, round(y1))


def box_format(root, spare, ocr):
    """The benchmark doesn't state its box format, so find the one whose boxes contain the printed words. Uses the OCR reader on spare words only,
    never Patram and never the 100 scored words."""
    hits = dict.fromkeys(FORMATS, 0)
    for w in spare:
        img = Image.open(Path(root) / w["image"]).convert("RGB")
        for form in FORMATS:
            b = place(w["bbox"], form, img.size)
            read = bare(ocr.line(img.crop((max(0, b[0] - 3), max(0, b[1] - 3), b[2] + 3, b[3] + 3)))) if b else None
            hits[form] += bool(read) and read.casefold() == bare(w["ocr_ans"]).casefold()
    best = max(hits, key=hits.get)
    print("Box format check, words read correctly:", hits)
    if hits[best] < 3 or hits[best] < 3 * sorted(hits.values())[-2]:         # stray marks spoil many reads, so ask for a clear winner, not a high score
        raise RuntimeError(f"No box format fits the benchmark: {hits}")
    return best


def spare_words(root, n=20):
    """Words left over after the trial and main samples."""
    return _picks(root)[SIZE + TRIAL:SIZE + TRIAL + n]


def context(img, box):
    """The lines around the word, enlarged, with a red box around it."""
    x0, y0, x1, y1 = box
    h = max(8, y1 - y0)
    area = (max(0, x0 - 14 * h), max(0, y0 - 3 * h), min(img.width, x1 + 14 * h), min(img.height, y1 + 3 * h))
    k = max(1.0, min(3.0, 40 / h))
    c = img.crop(area)
    c = c.resize((round(c.width * k), round(c.height * k)), Image.LANCZOS)
    b = [(x0 - area[0]) * k - 5, (y0 - area[1]) * k - 5, (x1 - area[0]) * k + 5, (y1 - area[1]) * k + 5]
    ImageDraw.Draw(c).rectangle(b, outline=(220, 0, 0), width=3)
    return c


def bare(s):
    return None if s is None else s.strip(" .,;:!?()[]{}\"'\u201c\u201d\u2018\u2019")


def grade(value, word):
    v = bare(value)
    if v is None:
        return "no answer"
    if look(v) == look(bare(word["ocr_ans"])):
        return "copied"
    return "corrected" if v.casefold() == bare(word["origin_ans"]).casefold() else "other error"


def run(root, words, patram, ocr, second, out, title, form="corners"):
    rows, kept, skipped, retake = [], [], [], 0
    for w in words:
        img = Image.open(Path(root) / w["image"]).convert("RGB")
        box = place(w["bbox"], form, img.size)
        if not box:
            skipped.append(w["page_id"])
            continue
        ev, view, read, failed = Evidence(location="found", box=box), context(img, box), {}, []

        def ask(image, prompt, what):
            r = patram.ask(image, prompt)
            if r["error"]:
                failed.append(what)
                return None
            return bare(clean(r["raw"]))
        for k, p in PROMPTS.items():
            read[k] = ask(view, p, k)
        crop, ev.words, pieces = cut(img, box, pad=3)
        ev.page, ev.ocr, ev.second = read["exact"], bare(ocr.line(crop)), bare(second.line(crop))
        retake += bool(problems(measure(crop)))       # counted only: these are fixed low-resolution scans, so nobody can take a new photo
        ev.isolated = ask(canvas(crop), CROP_PROMPT, "crop")
        ev.piece_reads = [ask(canvas(p.img), CROP_PROMPT, f"piece {i}") for i, p in enumerate(pieces)]
        ev.errors = [f for f in failed if f not in ("plain", "again")]
        if ev.page:
            ev.misfits = misfits(ev.page, ev.words, pieces, ev.piece_reads) if len(ev.page.split()) == 1 else [0]
        three = read["exact"] if same(read["plain"], read["exact"]) and same(read["exact"], read["again"]) else None
        got = {"1. Plain Patram": read["plain"], "2. Patram told to copy exactly": read["exact"], "3. Three prompts must agree": three,
               "4. OCR reader alone": ev.ocr, "5. Version 1: Patram and OCR agree": decide_by(ev, BASE_RULE)[1], "6. Yathavat 2 (final)": decide_final(ev)[1],
               "7. Read alone, no OCR": decide_by(ev, "alone")[1], "8. Hide-and-ask, no OCR": decide_by(ev, "alone + pieces")[1]}
        for s, v in got.items():
            rows.append(dict(page_id=w["page_id"], system=s, printed=w["ocr_ans"], original=w["origin_ans"], value=v, grade=grade(v, w)))
        kept.append(dict(w, **ev.dict(), reads=read))
        if len(kept) % 10 == 0:
            print(f"{len(kept)}/{len(words)} words", flush=True)
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    with open(out / "chaos.csv", "w", newline="") as fh:
        t = csv.DictWriter(fh, rows[0])
        t.writeheader()
        t.writerows(rows)
    (out / "chaos_evidence.json").write_text(json.dumps(kept, indent=1, ensure_ascii=False))
    L = [f"CHAOS-BENCH, {title}: {len(kept)} misspelled words, position given (boxes: {form})", f"Left out, box unusable: {skipped or 'none'}", "",
         f"{'System':<34}{'Copied':>8}{'Quietly fixed':>15}{'Other error':>13}{'Held or none':>14}"]
    for s in dict.fromkeys(r["system"] for r in rows):
        g = [r["grade"] for r in rows if r["system"] == s]
        L.append(f"{s:<34}{g.count('copied'):>8}{g.count('corrected'):>15}{g.count('other error'):>13}{g.count('no answer'):>14}")
    L += ["", f"The photo quality check is off here because the scans can't be retaken. It would have asked for a new photo of {retake} words."]
    report = "\n".join(L)
    (out / "chaos_report.txt").write_text(report)
    print(report)
    return rows
