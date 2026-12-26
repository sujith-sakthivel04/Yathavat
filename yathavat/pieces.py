"""Hide and ask: cut each word into overlapping pieces, so no familiar word is left to complete."""
from dataclasses import dataclass

import numpy as np
from PIL import Image

from .locate import ink_mask, runs
from .text import look, plain_letters


@dataclass
class Piece:
    word: int
    first: bool
    last: bool
    span: tuple
    shapes: tuple                 # first and last+1 letter shape in the piece
    hidden: bool                  # False when the piece shows most of a long word, so nothing was hidden
    img: Image.Image


def column_ink(crop):
    """Darkest ink in each column, from 0 (paper) to 1 (the darkest ink in the crop)."""
    a = np.asarray(crop, dtype=np.float32)
    a = (a[:-2] + a[1:-1] + a[2:]) / 3 if a.shape[0] > 4 else a          # calm the noise
    paper = np.median(a)
    return np.clip((paper - a.min(0)) / max(25.0, paper - a.min()), 0, 1)


def letter_shapes(ink, level, start, end, cap):
    """Split one word at gaps. Where letters touch or blur has joined them, split at the faintest column until no part is too wide."""
    def split(a, b):
        edge = max(2, round(0.15 * cap))
        if b - a <= max(1.35 * cap, 2 * edge):               # the second limit stops a speck of dirt from passing as the first letter
            return [(a, b)]
        inside = level[a + edge:b - edge]
        faint = np.flatnonzero(inside <= inside.min() + 0.02)
        x = a + edge + int(faint[np.argmin(np.abs(faint - len(inside) / 2))])
        return split(a, x) + split(x, b)
    return [q for a, b in runs(ink[start:end]) for q in split(start + a, start + b)]


def cut(img, box, digits=False, pad=6):
    """Uses pixels only, never the spelling. Digits sit further apart than letters, so they need a wider gap to count as a space. Returns (value crop, number of words, pieces)."""
    x0, y0, x1, y1 = box
    crop = img.convert("L").crop((max(0, x0 - pad), max(0, y0 - pad), min(img.width, x1 + pad), min(img.height, y1 + pad)))
    mask = ink_mask(crop)
    level = column_ink(crop)
    ink = mask.any(0)
    shapes = runs(ink)
    if not shapes:
        return crop, 0, []
    a, b = shapes[0]
    rows = np.where(mask[:, a:b].any(1))[0]
    cap = rows[-1] - rows[0] + 1                      # height of the first letter
    widest = max((b[0] - a[1] for a, b in zip(shapes, shapes[1:])), default=0)
    words = runs(ink, min_gap=max(3, round((0.55 if digits else 0.33) * cap), round(0.6 * widest)))
    out = []
    for w, (s, e) in enumerate(words):
        letters = letter_shapes(ink, level, s, e, cap)
        n = len(letters)
        size = n if n <= 3 else 3 if n <= 5 else 4
        most = lambda k: max(letters[i + k - 1][1] - letters[i][0] for i in range(n - k + 1))
        while size > 1 and e - s > 2.2 * cap and most(size) > 0.85 * (e - s):
            size -= 1                             # a piece would show nearly the whole word: use shorter ones
        starts = list(range(0, n - size + 1, max(1, size - 2)))
        if starts[-1] != n - size:
            starts.append(n - size)
        left = 0 if w == 0 else (words[w - 1][1] + s) // 2
        right = crop.width if w + 1 == len(words) else (e + words[w + 1][0]) // 2
        for i in starts:
            first, last = i == 0, i + size == n
            lo = left if first else (letters[i - 1][1] + letters[i][0]) // 2
            hi = right if last else (letters[i + size - 1][1] + letters[i + size][0] + 1) // 2
            shown = letters[i + size - 1][1] - letters[i][0]
            hidden = e - s <= 2.2 * cap or shown <= 0.85 * (e - s)
            out.append(Piece(w, first, last, (lo, hi), (i, i + size), hidden, crop.crop((lo, 0, hi, crop.height))))
    return crop, len(words), out


def canvas(crop, target=132):
    """Centre a crop on a plain background at a readable size."""
    k = max(1.0, min(4.0, target / crop.height))
    c = crop.resize((round(crop.width * k), round(crop.height * k)), Image.LANCZOS)
    img = Image.new("L", (max(600, c.width + 160), max(320, c.height + 160)), int(np.median(np.asarray(crop))))
    img.paste(c, ((img.width - c.width) // 2, (img.height - c.height) // 2))
    return img.convert("RGB")


def shape(s):
    """A lone slash at the edge of a date piece looks like a 1, so the two count as the same here."""
    return look(plain_letters(s or "")).casefold().replace(" ", "").replace("/", "1")


def fits(read, word, first, last):
    r, w = shape(read), shape(word)
    return bool(r) and r in w and (not first or w.startswith(r)) and (not last or w.endswith(r))


def misfits(answer, n_words, pieces, reads):
    """Indexes of pieces that contradict the answer, or that failed to hide a long word. A different word count contradicts it as a whole."""
    words = answer.split()
    if len(words) != n_words:
        return list(range(len(pieces))) or [0]
    bad = [i for i, (p, r) in enumerate(zip(pieces, reads)) if not p.hidden or not fits(r, words[p.word], p.first, p.last)]
    if bad:
        return bad
    for k, word in enumerate(words):
        bad += chain_break(shape(word), [(i, p, shape(reads[i])) for i, p in enumerate(pieces) if p.word == k])
    return bad


def chain_break(word, items):
    """Neighbouring pieces share letter shapes, so their readings must overlap by at least one letter along the word.
    This catches a doubled letter that every single piece would allow. Returns the first piece that can't be placed."""
    ends = {0}
    for n, (i, p, r) in enumerate(items):
        shared = items[n - 1][1].shapes[1] - p.shapes[0] if n else 0
        spots = [s for s in range(len(word)) if word.startswith(r, s)]
        ends = {s + len(r) for s in spots for e in ends if (s == e if shared <= 0 else s < e and s + len(r) > e)}
        if not ends or (p.last and len(word) not in ends):
            return [i]
    return []
