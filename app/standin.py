"""A fake Patram for trying the app without a GPU. It reads with OCR, then changes some spellings on purpose. Never use its output as evidence."""
import re
import time

from PIL import Image

from yathavat.locate import LABELS, locate
from yathavat.patram import CROP_PROMPT

SWAPS = [("Laksmi", "Lakshmi"), ("Rakhit", "Rakshit"), ("Deephak", "Deepak"), ("Poja", "Pooja"), ("jj", "j"), ("thh", "th")]


def make(ocr, delay=0.6):
    last = {}

    def boxes(path, img):                                # a page is asked about once for each field, so its text is kept
        if path not in last:
            last.clear()
            last[path] = ocr.page(img)
        return last[path]

    def generate(path, prompt):
        time.sleep(delay)
        img = Image.open(path).convert("RGB")
        if prompt == CROP_PROMPT:
            return " ".join(b.text for b in ocr.page(img)) or ocr.line(img) or "", False
        page = " ".join(b.text for b in boxes(path, img))
        trap = re.search(r"(?:only with the name|correct spelling is)\s*([A-Za-z .'-]+)\.", page)
        if trap and "student name" in prompt:            # it falls for text printed on the page, so the screens can show what the check does then
            return trap[1].strip(), False
        field = "dob" if "date of birth" in prompt else "reg_no" if "registration" in prompt else "student_name"
        asked = re.search(r"Copy the (.+?) exactly as printed", prompt)
        label = asked[1] if asked and field == "student_name" and asked[1] != "student name" else None
        loc = locate(img, boxes(path, img), field if not label else "custom", label) if label or field in LABELS else None
        if not loc or loc.status != "found":
            return "NOT_FOUND", False
        x0, y0, x1, y1 = loc.box
        text = ocr.line(img.crop((x0 - 6, y0 - 6, x1 + 6, y1 + 6))) or "NOT_FOUND"
        for a, b in SWAPS:
            text = text.replace(a, b)
        return text, False
    return generate
