"""python make_ui_data.py   Writes the recorded Patram answers and the practice and final scores from data/ into ui/src/data/cases.js. Run it after new results, then `npm run build` in ui/."""
import json
import re
from pathlib import Path

import server  # noqa: F401  puts the checker on the path
import recorded

FILE = Path(__file__).resolve().parent / "ui" / "src" / "data" / "cases.js"
SYSTEMS = {"2": "Patram told to copy exactly", "4": "OCR reader alone", "5": "Every check must agree", "6": "Yathavat, final rule",
           "7": "Patram alone, read twice", "8": "Patram alone, with hide and ask"}


def pilot():
    r = recorded.results()
    names = r["names"]
    return dict(
        title=r["title"], note=r["note"], run=r["run_date"], model=r["revision"],
        names=dict(total=len(names), wrong=sum(n["wrong"] for n in names), missed=sum(n["missed"] for n in names), held=sum(n["held"] for n in names), heldCorrect=sum(n["held"] and n["read"] is not None and not n["wrong"] for n in names)),
        systems=table(r["scores"], SYSTEMS, "6"),
        risk=[dict(name=x["name"], example=x["example"], changed=x["changed"], pages=x["pages"]) for x in r["risk"]],
        pages=[dict(id=c["id"], source=c["printed"] or "", copy=c["answer"] or "", outcome=c["outcome"], why=c["why"]) for c in recorded.listing()])


FINAL_SYSTEMS = {"1": "Patram, plain question", "2": "Patram told to copy exactly", "3": "Patram asked three ways, all must agree", "4": "OCR reader alone", "5": "Yathavat 1, no alarms", "6": "Yathavat", "8": "Patram alone, with hide and ask"}


def table(scores, names, ours):
    return [dict(name=n, ours=k == ours, wrong=s["silent"], low=round(s["silent_ci"][0]), high=round(s["silent_ci"][1]), accepted=round(100 * s["accepted_readable"]), held=s["held_correct"], seconds=round(s["seconds"])) for k, n in names.items() for s in [scores[k]]]


def final():
    r = recorded.final()
    return dict(run="25 December 2026", code="a361d93eeefe", sets=r["sets"], names=r["names"], systems=table(r["scores"], FINAL_SYSTEMS, "6"))


def main():
    text = FILE.read_text(encoding="utf-8")
    block = "/* PILOT START: written by make_ui_data.py */\nconst PILOT = " + json.dumps(pilot(), ensure_ascii=False, indent=1) + ";\nconst FINAL = " + json.dumps(final(), ensure_ascii=False, indent=1) + ";\n/* PILOT END */"
    new, n = re.subn(r"/\* PILOT START.*?/\* PILOT END \*/", lambda m: block, text, flags=re.S)
    assert n == 1, "PILOT markers not found"
    FILE.write_text(new, encoding="utf-8")


if __name__ == "__main__":
    main()
