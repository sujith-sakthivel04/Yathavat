"""Small independent OCR reader (RapidOCR, CPU). It can block a value but never supply one."""
import io
import os
import re
import shutil
import subprocess
from dataclasses import dataclass

import numpy as np
from PIL import Image


@dataclass
class Box:
    x0: int
    y0: int
    x1: int
    y1: int
    text: str
    score: float
    angle: float = 0.0


def tilt(boxes):
    """Typical slope of the longer text lines, in degrees."""
    a = [b.angle for b in boxes if b.x1 - b.x0 > 3 * (b.y1 - b.y0)]
    return float(np.median(a)) if a else 0.0


class OcrReader:
    def __init__(self):
        from rapidocr import RapidOCR
        self.engine = RapidOCR()

    def page(self, img):
        r = self.engine(np.asarray(img.convert("RGB"))[:, :, ::-1], use_det=True, use_cls=False, use_rec=True)
        if r.boxes is None:
            return []
        return [Box(int(b[:, 0].min()), int(b[:, 1].min()), int(b[:, 0].max()), int(b[:, 1].max()),
                    t.replace("\uff1a", ":"), float(s),
                    float(np.degrees(np.arctan2(b[1, 1] - b[0, 1], b[1, 0] - b[0, 0])))) for b, t, s in zip(r.boxes, r.txts, r.scores)]

    def line(self, crop):
        """Read one cropped value."""
        return self.line_scored(crop)[0]

    def line_scored(self, crop):
        """(text or None, how sure the reader is from 0 to 1)."""
        r = self.engine(np.asarray(padded(crop.convert("RGB"), 12, 8))[:, :, ::-1], use_det=False, use_cls=False, use_rec=True)
        text = " ".join(r.txts or ()).replace("\uff1a", ":")
        text = re.sub(r"^\s*:\s*", "", text).strip() or None
        return text, float(min(r.scores)) if text and r.scores else 0.0


def padded(crop, dx, dy):
    """The crop on a border of its own paper colour."""
    paper = np.median(np.asarray(crop), axis=(0, 1))
    img = Image.new(crop.mode, (crop.width + 2 * dx, crop.height + 2 * dy), tuple(int(v) for v in paper) if crop.mode == "RGB" else int(paper))
    img.paste(crop, (dx, dy))
    return img


class SecondReader:
    """Tesseract, a different engine from a different maker. Its word lists are off, so it can't tidy a rare name into a common one."""
    HEIGHT = 40                   # chosen on the pilot and practice crops

    def __init__(self):
        if not shutil.which("tesseract"):
            raise RuntimeError("Tesseract is not installed. On Ubuntu: apt-get install tesseract-ocr")

    def line(self, crop):
        c = crop.convert("L")
        c = c.resize((max(1, round(c.width * self.HEIGHT / c.height)), self.HEIGHT), Image.LANCZOS)
        buf = io.BytesIO()
        padded(c, 20, 20).save(buf, "PNG")
        r = subprocess.run(["tesseract", "-", "-", "--psm", "7", "-l", "eng", "-c", "load_system_dawg=0", "-c", "load_freq_dawg=0"],
                           input=buf.getvalue(), capture_output=True, timeout=30, env={**os.environ, "OMP_THREAD_LIMIT": "1"})
        if r.returncode:
            raise RuntimeError("Tesseract failed: " + r.stderr.decode(errors="replace")[:200])
        return re.sub(r"^\s*:\s*", "", " ".join(r.stdout.decode(errors="replace").split())).strip() or None
