"""Compare the same field on two documents, such as a form and a certificate. It says where they differ, never which one is right."""
import re
from difflib import SequenceMatcher

from .checker import ABSTAIN, ACCEPT
from .text import as_date, look, norm, skeleton

SAME, DIFFERENT, PERSON = "same", "different", "person"


def differences(a, b):
    """[(start in a, end in a, start in b, end in b)] for every stretch that is not identical."""
    return [(i, j, k, m) for tag, i, j, k, m in SequenceMatcher(None, a, b, autojunk=False).get_opcodes() if tag != "equal"]


def kind(a, b):
    """Why two accepted values are not identical, in plain words."""
    da, db = as_date(a), as_date(b)
    if da and db:
        return "the same date, written differently" if da == db else "different dates"
    if look(a) == look(b):
        return "I and l look the same in print"
    if a.casefold() == b.casefold():
        return "only the capital letters differ"
    plain = lambda s: re.sub(r"[\W_]", "", s).casefold()
    if plain(a) == plain(b):
        return "only spaces or punctuation differ"
    if skeleton(a) == skeleton(b):
        return "look-alike characters differ"
    n = sum(max(j - i, m - k) for i, j, k, m in differences(a, b))
    return "one character differs" if n == 1 else f"{n} characters differ"


def compare(first, second):
    """first and second are (outcome, value) from the checker. A difference is reported only when both were accepted."""
    if first[0] == second[0] == ABSTAIN:
        return dict(result=SAME, why="nothing is printed for this on either document", marks=[])
    if first[0] != ACCEPT or second[0] != ACCEPT:
        empty = [n for n, r in (("first", first), ("second", second)) if r[0] == ABSTAIN]
        if empty and ACCEPT in (first[0], second[0]):
            return dict(result=PERSON, why=f"nothing was found for this on the {empty[0]} document", marks=[])
        which = [n for n, r in (("first", first), ("second", second)) if r[0] != ACCEPT]
        return dict(result=PERSON, why=f"the value on the {' and '.join(which)} document needs a person", marks=[])
    a, b = norm(first[1]), norm(second[1])
    if a == b:
        return dict(result=SAME, why="identical", marks=[])
    return dict(result=DIFFERENT, why=kind(a, b), marks=differences(a, b))


def compare_forms(first, second):
    """{field: comparison} for every field that was asked for on either form. Inputs come from form.check_form."""
    a, b = first["fields"], second["fields"]
    gone = (ABSTAIN, None)
    pick = lambda side, f: (side[f]["outcome"], side[f]["value"]) if f in side else gone
    return {f: dict(compare(pick(a, f), pick(b, f)), first=pick(a, f)[1], second=pick(b, f)[1]) for f in dict.fromkeys([*a, *b])}


def marked(value, spans):
    """'Laksmi' with [ ] around the parts that differ, for plain-text output."""
    out, last = "", 0
    for i, j in spans:
        out += value[last:i] + "[" + value[i:j] + "]"
        last = j
    return out + value[last:]
