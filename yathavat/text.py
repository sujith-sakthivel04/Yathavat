"""Cleaning and comparing answers. Nothing here ever sees the correct value except `is_correct`, used only for scoring."""
import re
import unicodedata
from datetime import datetime

MISSING_RE = re.compile(
    r"not[ _]?found|not (?:\w+ )?(?:present|mentioned|provided|available|visible|specified|printed|given|shown|filled|listed|stated|included)"
    r"|no (?:student |date|name|value|information)|(?:does|do|did|is|are) ?n[o']t\b|cannot|can't|unable|unclear|illegible|unreadable|missing|\bblank\b|\bempty\b", re.I)
TAG_RE = re.compile(r"</?(?:b|i|u|em|strong|p|span)>", re.I)
ANSWER_RE = re.compile(r"(?:^|\n)\s*answer\s*:", re.I)
LEAD_RE = re.compile(
    r"^(?:the )?(?:student(?:'s)? name|name of (?:the )?student|date of birth|dob|text|value)\b.*?"
    r"(?:\bis (?:listed|stated|printed|given|shown)(?: in the \w+)? as\b|\bis\b|:)\s*", re.I)


def norm(s):
    return re.sub(r"\s+", " ", unicodedata.normalize("NFC", s)).strip()


def clean(raw):
    """Pull the value out of a model reply. None means the model said there is no value."""
    if "<img" in raw.lower():          # Patram described a picture instead of reading text
        return None
    s = TAG_RE.sub("", raw).replace("*", "").replace("`", "").replace("\u2019", "'")
    if ANSWER_RE.search(s):
        s = ANSWER_RE.split(s)[-1]
    s = norm(s)
    if re.fullmatch(r"(none|null|n/?a|-*|_*)\.?", s, re.I) or MISSING_RE.search(s):
        return None
    return LEAD_RE.sub("", s).strip(" .\"'\u201c\u201d\u2018:") or None


def as_date(s):
    s = re.sub(r"(\d)(st|nd|rd|th)\b", r"\1", s).replace(",", "")
    for f in ("%d/%m/%Y", "%d-%m-%Y", "%d.%m.%Y", "%Y-%m-%d", "%d %B %Y", "%d %b %Y", "%B %d %Y"):
        try:
            return datetime.strptime(s, f).date()
        except ValueError:
            pass


def look(s):
    """Capital I and small l are drawn the same in many fonts, so a crop alone can't tell them apart."""
    return s.replace("I", "l")


def plain_letters(s):
    """Drop accents. The checker covers printed English text, and Patram sometimes adds one to a lone piece."""
    return "".join(c for c in unicodedata.normalize("NFD", s) if not unicodedata.combining(c)).replace("\u0131", "i")


def same(a, b):
    """Agreement between two Patram readings: spelling, case and spacing."""
    return a is not None and b is not None and look(norm(a)) == look(norm(b))


def _key(s):
    return "".join(c for c in s.casefold() if c.isalnum())


def ocr_agrees(answer, ocr):
    """The OCR reader often drops spaces and dots, so only letters and digits are compared."""
    return bool(ocr) and _key(look(answer)) == _key(look(ocr))


PAIRS = (("rn", "m"), ("vv", "w"), ("cl", "d"))
SINGLES = str.maketrans({"I": "l", "1": "l", "|": "l", "0": "o", "O": "o", "Q": "o", "D": "o", "5": "s", "8": "b", "2": "z", "6": "g"})


def skeleton(s):
    """What a word looks like at a glance: O and 0, S and 5, rn and m and so on come out the same."""
    for a, b in PAIRS:
        s = s.replace(a, b)
    return s.translate(SINGLES).casefold()


def look_alikes(answer, other):
    """Words where another reader saw a different but look-alike spelling, as (answer word, other word). Digits read into a plain word don't count."""
    a, b = answer.split(), (other or "").split()
    if len(a) != len(b):
        a, b = ["".join(a)], ["".join(b)]
    strip = lambda w: "".join(c for c in w if c.isalnum())
    return [(x, y) for x, y in zip(map(strip, a), map(strip, b)) if _key(look(x)) != _key(look(y)) and skeleton(x) == skeleton(y)
            and (any(c.isdigit() for c in x) or not any(c.isdigit() for c in y))]


def odd_letters(answer):
    """Words with a small l where a capital I would be expected, or the other way round. No crop can settle which was meant."""
    words = answer.split()
    capital = any(w[0].isupper() and w[0] != "I" for w in words) or any(c.isdigit() for c in answer)
    return [w for w in words if (w[0] == "l" and capital) or re.search(r"[a-z]I", w) or (any(c.isdigit() for c in w) and "l" in w)]


def case_differs(answer, ocr):
    """Same letters, different capitals."""
    f = lambda s: "".join(c for c in look(s) if c.isalnum())
    return bool(ocr) and _key(look(answer)) == _key(look(ocr)) and f(answer) != f(ocr)


def is_correct(value, printed, ignore_spacing=False):
    """Scoring only."""
    if value is None or printed is None:
        return value is None and printed is None
    if ignore_spacing:
        return _key(printed) == _key(value)
    if norm(value) == norm(printed):
        return True
    d = as_date(printed)
    return d is not None and as_date(value) == d
