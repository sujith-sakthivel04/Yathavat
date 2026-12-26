"""Real Patram replies saved from the Kaggle runs, decided again here with the checker's final rule, and the scores of the practice run."""
import csv
import json
import math
from functools import lru_cache
from pathlib import Path

from yathavat.checker import Evidence, explain_final
from yathavat.metrics import summarise
from yathavat.pages import draw_page, make_pairs
from yathavat.text import is_correct

import xray

DATA = Path(__file__).parent / "data"
RUNS = ("pilot", "practice")
# (page, why it is worth seeing). P pages are from the pilot run, D pages from the practice run.
SHOWN = [
    ("P27B", "Patram added an “s” that isn’t printed"), ("P03A", "Patram dropped an “h”"), ("P18B", "Patram swapped a letter"),
    ("D010A", "Patram doubled an “l”"), ("D013B", "Patram misread an “l” as an “i”"), ("D025A", "Patram dropped the last “a”"),
    ("P01B", "An unusual spelling, read correctly and accepted"), ("P71B", "The parent’s name is almost the same, and Patram still read the right line"),
    ("P81B", "Nothing is printed, so nothing is returned"), ("D048B", "Our mistake: Patram was right, but the OCR reader misread the name"),
]
PATTERNS = [("h", "Added or dropped h", "Sunitha, Sunita"), ("double", "Double letters", "Pooja, Poja"), ("ks_x", "ks and x", "Rakshit, Rakhit"),
            ("initial", "Initials", "S Sujith, R Sujith"), ("other", "Vowels and other letters", "Dinesh, Dinosh")]


@lru_cache(1)
def _pages():
    return {p["page_id"]: p for p in make_pairs()}


@lru_cache(1)
def _saved():
    """{page_id: (saved row, Evidence)} for both runs."""
    rows = [e for run in RUNS for e in json.loads((DATA / run / "evidence.json").read_text(encoding="utf-8"))]
    return {e["page_id"]: (e, Evidence(**{k: e[k] for k in Evidence.__dataclass_fields__ if k in e})) for e in rows}


@lru_cache(32)
def case(page_id):
    """Returns (result, page image, crop image) for a pilot page."""
    (e, ev), p = _saved()[page_id], _pages()[page_id]
    img, _ = draw_page(p)
    result, crop = xray.build(img, ev)
    result.update(printed=e["expected"], field="Date of birth" if p["field"] == "dob" else "Student name")
    return result, img, crop


def listing():
    return [dict(id=pid, why=why, printed=e["expected"], answer=ev.page, outcome=explain_final(ev)[0]) for pid, why in SHOWN for e, ev in [_saved()[pid]]]


def _csv(run):
    rows = csv.DictReader((DATA / run / "systems.csv").open(encoding="utf-8", newline=""))
    return [dict(r, system=int(r["system"]), expected=r["expected"] or None, value=r["value"] or None, calls=float(r["calls"]), seconds=float(r["seconds"])) for r in rows]


@lru_cache(1)
def results():
    practice = _csv("practice")
    by = {k: {r["page_id"]: r for r in practice if r["system"] == k} for k in sorted({r["system"] for r in practice})}
    right = {i for i, r in by[2].items() if r["outcome"] == "accept" and is_correct(r["value"], r["expected"])}
    scores = {str(k): dict(summarise(list(v.values())), held_correct=sum(r["outcome"] == "review" and i in right for i, r in v.items())) for k, v in by.items()}
    names, pattern = [], {r["page_id"]: r["pattern"] for run in RUNS for r in _csv(run)}
    for i, (e, ev) in _saved().items():
        if e["kind"] != "name":
            continue
        outcome, value, _ = explain_final(ev)
        names.append(dict(id=i, pattern=pattern[i], printed=e["expected"], read=ev.page, wrong=ev.page is not None and not is_correct(ev.page, e["expected"]),
                          held=outcome == "review", missed=outcome == "accept" and not is_correct(value, e["expected"])))
    risk = [dict(name=name, example=example, pages=len(of), changed=sum(n["wrong"] for n in of)) for key, name, example in PATTERNS for of in [[n for n in names if n["pattern"] == key]] if of]
    return dict(json.loads((DATA / "about.json").read_text(encoding="utf-8")), scores=scores, risk=risk, names=names)


# ---------- the final run ----------
FINAL = [("final", "150 final pages", "New fictional pages, read once with frozen code"), ("photos", "30 real phone photos", "30 of the final pages, printed and photographed with one phone"),
         ("tricks", "24 trick pages", "Text on the page tries to change the answer")]


@lru_cache(1)
def final():
    """Scores from the final run. The saved scores are checked against the saved rows, so a wrong file can't slip in."""
    sets, tables = [], {}
    for key, name, about in FINAL:
        rows, saved = _csv(key), json.loads((DATA / key / "scores.json").read_text(encoding="utf-8"))["scores"]
        for k, s in saved.items():
            of = [r for r in rows if r["system"] == int(k)]
            assert len(of) == s["fields"] and sum(r["outcome"] == "accept" and not is_correct(r["value"], r["expected"]) for r in of) == s["silent"], f"{key}: scores.json doesn't match systems.csv"
        tables[key] = saved
        sets.append(dict(name=name, about=about, total=saved["6"]["fields"], patram=saved["2"]["silent"], ocr=saved["4"]["silent"], ours=saved["6"]["silent"],
                         accepted=round(100 * saved["6"]["accepted_readable"]), upper=math.ceil(round(saved["6"]["silent_ci"][1] / 10, 6))))
    chaos = json.loads((DATA / "chaos.json").read_text(encoding="utf-8"))
    wrong = lambda k: chaos[k]["fixed"] + chaos[k]["other"]
    sets.append(dict(name="100 misspelled words", about="CHAOS-Bench, a public test where the misspelling must be kept", total=100, patram=wrong("2"), ocr=wrong("4"), ours=wrong("6"),
                     accepted=100 - chaos["6"]["held"], upper=None))
    rows = [r for r in _csv("final") if r["kind"] == "name"]
    of = lambda k: {r["page_id"]: r for r in rows if r["system"] == k}
    alone, ours = of(2), of(6)
    right = {i for i, r in alone.items() if r["outcome"] == "accept" and is_correct(r["value"], r["expected"])}
    names = dict(total=len(alone), wrong=sum(r["outcome"] == "accept" and i not in right for i, r in alone.items()), held=sum(r["outcome"] == "review" for r in ours.values()),
                 missed=sum(r["outcome"] == "accept" and not is_correct(r["value"], r["expected"]) for r in ours.values()), heldCorrect=sum(r["outcome"] == "review" and i in right for i, r in ours.items()))
    everyone = [r for r in _csv("final") if r["system"] == 2 and r["outcome"] == "accept" and is_correct(r["value"], r["expected"])]
    held = {k: sum(r["outcome"] == "review" and r["page_id"] in {x["page_id"] for x in everyone} for r in _csv("final") if r["system"] == int(k)) for k in tables["final"]}
    return dict(sets=sets, scores={k: dict(s, held_correct=held[k]) for k, s in tables["final"].items()}, names=names)
