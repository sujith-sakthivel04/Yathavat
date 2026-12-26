"""Turn phone photos of the printed final pages into a scored set. The page number comes from the footer, never from the names."""
import io
import json
import re
from pathlib import Path

from PIL import Image, ImageOps

from .ocr import tilt

PAGE = re.compile(r"F\s*([0-9OQ]{3})\s*([AB8])")


def page_number(boxes):
    """'F012A' from the footer line. Only a line that also says 'Page' or 'Fictional' counts."""
    for b in boxes:
        if re.search(r"page|fiction", b.text, re.I):
            m = PAGE.search(b.text.upper())
            if m:
                return "F" + re.sub("[OQ]", "0", m[1]) + m[2].replace("8", "B")


def open_photo(source):
    """Open any upload or phone photo the same way: camera rotation applied, RGB, longest side at most 1800 pixels."""
    img = ImageOps.exif_transpose(source if isinstance(source, Image.Image) else Image.open(source)).convert("RGB")
    img.thumbnail((1800, 1800), Image.LANCZOS)
    return img


def upright(img, ocr):
    """Turn sideways photos until the footer can be read."""
    img = open_photo(img)
    for turn in (0, 90, 270, 180):
        t = img.rotate(turn, expand=True)
        boxes = ocr.page(t)
        if abs(tilt(boxes)) > 0.7:
            boxes = ocr.page(t.rotate(tilt(boxes), Image.BICUBIC, fillcolor=(128, 128, 128)))
        n = page_number(boxes)
        if n:
            return t, n
    return img, None


def load_photos(folder, final_manifest, ocr, overrides=None):
    """Yields (record, image). overrides maps a file name to a page number when the footer can't be read."""
    truth = {p["page_id"]: p for p in json.loads(Path(final_manifest).read_text())}
    seen, problems = {}, []
    for f in sorted(Path(folder).iterdir()):
        if f.suffix.lower() not in (".jpg", ".jpeg", ".png", ".webp"):
            continue
        img, n = upright(Image.open(f), ocr)
        n = (overrides or {}).get(f.name, n)
        if n not in truth or n in seen:
            problems.append(f"{f.name}: " + (f"second photo of {n}, same as {seen[n]}" if n in seen else f"page number not read ({n})"))
            continue
        seen[n] = f.name
        yield dict(truth[n], condition="real_photo", no_box=True, true_box=None, file=f.name), img
    if problems:
        print("Photos left out, fix these before scoring:\n  " + "\n  ".join(problems))
