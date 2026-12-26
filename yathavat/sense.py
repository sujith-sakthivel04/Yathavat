"""Does the printed value make sense? These checks only warn. A certificate can really have a wrong date printed on it, and Yathavat's job is to
copy it, so a warning never changes a value or its outcome."""
import re
from datetime import date

from .text import as_date

DATE = re.compile(r"^\s*(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})\s*$")
B36 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"
D = [[(i + j) % 5 + (5 if (i > 4) != (j > 4) else 0) for j in range(10)] for i in range(10)]
for _i in range(5, 10):                                          # the dihedral group used by the Verhoeff checksum
    D[_i] = [5 + (_i - 5 - j) % 5 for j in range(5)] + [(_i - j) % 5 for j in range(5, 10)]
P = [list(range(10)), [1, 5, 7, 6, 2, 8, 3, 0, 9, 4]]
for _ in range(6):
    P.append([P[1][P[-1][k]] for k in range(10)])


def verhoeff_ok(digits):
    c = 0
    for i, ch in enumerate(reversed(digits)):
        c = D[c][P[i % 8][int(ch)]]
    return c == 0


def gstin_ok(s):
    total = 0
    for i, ch in enumerate(s[:14]):
        v = B36.index(ch) * (1 + i % 2)
        total += v // 36 + v % 36
    return B36[-total % 36] == s[14]


def check_date(value, today=None):
    m, d = DATE.match(value), as_date(value)
    if m and d is None:
        return [f"{value} is not a real date"]
    if d and d > (today or date.today()):
        return [f"{value} is in the future"]
    return []


def check_id(value, label):
    """label is the printed label. Only the ID types named there are checked, so an ordinary registration number never warns."""
    lab, v = label.lower(), re.sub(r"[\s-]", "", value)
    if re.search(r"\baadhaa?r\b", lab):
        if not re.fullmatch(r"[2-9]\d{11}", v):
            return ["an Aadhaar number has 12 digits and doesn't start with 0 or 1"]
        return [] if verhoeff_ok(v) else ["the Aadhaar check digit doesn't match, so one digit may be wrong"]
    if re.search(r"\bgst(in)?\b", lab):
        if not re.fullmatch(r"\d{2}[A-Z]{5}\d{4}[A-Z][0-9A-Z]{3}", v):
            return ["this doesn't have the form of a GSTIN"]
        return [] if gstin_ok(v) else ["the GSTIN check character doesn't match, so one character may be wrong"]
    if re.search(r"\bpan\b|permanent account", lab):
        return [] if re.fullmatch(r"[A-Z]{3}[ABCFGHJLPT][A-Z]\d{4}[A-Z]", v) else ["this doesn't have the form of a PAN"]
    if "ifsc" in lab:
        return [] if re.fullmatch(r"[A-Z]{4}0[A-Z0-9]{6}", v) else ["this doesn't have the form of an IFSC code"]
    if re.search(r"\bpin ?code\b", lab):
        return [] if re.fullmatch(r"[1-9]\d{5}", v) else ["a PIN code has 6 digits and doesn't start with 0"]
    return []


def warnings(value, field, label="", today=None):
    """Warnings for one value. field 'dob' or any label with 'date' or 'birth' is treated as a date."""
    if not value:
        return []
    if field == "dob" or re.search(r"\bdate\b|\bdob\b|\bbirth\b", label.lower()):
        return check_date(value, today)
    return check_id(value, label)


def across(values, today=None):
    """Warnings that need two fields. values: {field: accepted value}."""
    born, issued = as_date(values.get("dob") or ""), as_date(values.get("issue_date") or "")
    if born and issued and born >= issued:
        return ["the date of birth is not before the date of issue"]
    if born and ((today or date.today()) - born).days > 120 * 366:
        return ["the date of birth is more than 120 years ago"]
    return []
