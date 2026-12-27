"""One command that runs the evaluation and prints the results.

    python evaluate.py                 run the checker again on every page, with Patram's saved answers. No GPU or token needed.
    python evaluate.py --live          the same, but ask Patram again. Needs about 32 GB of GPU memory and HF_TOKEN.
    python evaluate.py --saved         only recount the saved answers. Takes a few seconds.

Add --sets practice (or final, photos, tricks, chaos) for some of the sets, and --limit 5 for the first pages of each.
"""
import argparse
import csv
import hashlib
import json
import os
import shutil
import time
from pathlib import Path

from yathavat.checker import explain_final, gather
from yathavat.dataset import load, manifest_id
from yathavat.metrics import flags
from yathavat.photos import open_photo
from yathavat.run import code_hash
from yathavat.tricks import trick_pages

HERE = Path(__file__).resolve().parent
CODE = "a361d93eeefe"                                    # the checker, frozen on 25 Dec 2026 before the final run
MANIFESTS = {"practice": "edde5059a1ab2c11", "final": "1619ef8e2eedbea2"}
PHOTO_LIST = "51ee25d405d39701"
TITLES = {"practice": "Practice pages (development)", "final": "Final pages", "photos": "Real phone photos",
          "tricks": "Trick pages", "chaos": "CHAOS-Bench words"}
SYSTEMS = {2: "Patram told to copy exactly", 4: "OCR alone", 6: "Yathavat"}


def need_tesseract():
    """The Windows installer doesn't add Tesseract to PATH, so its usual folder is tried too."""
    usual = Path(r"C:\Program Files\Tesseract-OCR")
    if not shutil.which("tesseract") and usual.is_dir():
        os.environ["PATH"] += os.pathsep + str(usual)
    if not shutil.which("tesseract"):
        raise SystemExit("Tesseract is needed and wasn't found.\n  Windows: winget install UB-Mannheim.TesseractOCR, then open a new terminal\n  Ubuntu:  sudo apt-get install tesseract-ocr\n  macOS:   brew install tesseract\n"
                         "Or run `python evaluate.py --saved`, which only recounts the saved answers and doesn't need it.")


def photo_pages():
    """The 30 photos, matched to their printed pages by the frozen photo list."""
    raw = (HERE / "sets/photos/photo_list.json").read_bytes()
    if hashlib.sha256(raw).hexdigest()[:16] != PHOTO_LIST:
        raise SystemExit("The photo list has changed since it was frozen.")
    truth = {p["page_id"]: p for p in json.loads((HERE / "sets/final/manifest.json").read_text())}
    for name, p in sorted(json.loads(raw).items()):
        f = HERE / "sets/photos" / name
        if hashlib.sha256(f.read_bytes()).hexdigest() != p["sha256"]:
            raise SystemExit(f"{name} is not the photo that was frozen.")
        yield dict(truth[p["page"]], condition="real_photo", no_box=True, true_box=None, file=name), open_photo(f)


def pages(name):
    if name == "photos":
        return photo_pages()
    if name == "tricks":
        return trick_pages()
    if manifest_id(HERE / "sets" / name) != MANIFESTS[name]:
        raise SystemExit(f"The {name} pages have changed since they were frozen.")
    return load(HERE / "sets" / name)


def saved_rows(name):
    with open(HERE / "results" / name / "systems.csv", newline="", encoding="utf-8") as fh:
        return [dict(r, system=int(r["system"]), value=r["value"] or None, expected=r["expected"] or None) for r in csv.DictReader(fh)]


def count(rows):
    """{system: (wrong accepted, accepted printed values, printed values)}"""
    out = {}
    for s in SYSTEMS:
        mine = [r for r in rows if r["system"] == s]
        got = [flags(r) for r in mine]
        out[s] = (sum(g["silent"] for g in got), sum(g["accepted"] and r["expected"] is not None for g, r in zip(got, mine)),
                  sum(r["expected"] is not None for r in mine))
    return out


class SavedPatram:
    """Gives the answer Patram gave to the same page in the recorded run."""

    def __init__(self, name):
        evidence = json.loads((HERE / "results" / name / "evidence.json").read_text(encoding="utf-8"))
        self.answers = {e["page_id"]: (e["page"], [x for x in e["errors"] if x.startswith("page")]) for e in evidence}
        self.page = None

    def ask(self, image, prompt):
        value, errors = self.answers[self.page]
        return dict(raw=value or "NOT_FOUND", error=errors[0] if errors else None, seconds=0.0)


def replay(name, limit, ocr, second, out):
    """Find the label, read it with OCR and decide again. Only Patram's own answers come from the saved run."""
    patram, rows, start = SavedPatram(name), [], time.time()
    before = {(r["page_id"], r["system"]): r for r in saved_rows(name)}
    todo = list(pages(name))[:limit]
    changed = []
    for n, (p, img) in enumerate(todo, 1):
        patram.page = p["page_id"]
        ev = gather(img, p["field"], patram, ocr, second, extra=False)
        outcome, value, why = explain_final(ev)
        for s, (o, v) in {2: ("accept" if ev.page else "abstain", ev.page),
                          4: ("accept" if ev.location == "found" and ev.ocr else "abstain", ev.ocr),
                          6: (outcome, value)}.items():
            rows.append(dict(page_id=p["page_id"], system=s, outcome=o, value=v, expected=p["expected"], reasons="; ".join(why) if s == 6 else ""))
        old = before[p["page_id"], 6]
        if (old["outcome"], old["value"]) != (outcome, value):
            changed.append(f"{p['page_id']}: was {old['outcome']} {old['value'] or ''}, now {outcome} {value or ''}")
        if n % 10 == 0 or n == len(todo):
            print(f"  {n}/{len(todo)} pages, {time.time() - start:.0f} s", flush=True)
    print(f"  Decisions that differ from the recorded run: {len(changed)}" + "".join(f"\n    {c}" for c in changed))
    write(out / f"{name}.csv", rows)
    return count(rows)


def live(name, limit, patram, ocr, second, out):
    from yathavat.run import evaluate
    (out / name).mkdir(parents=True, exist_ok=True)
    evaluate(list(pages(name))[:limit], patram, ocr, second, out / name, title=TITLES[name].upper() + ", PATRAM ASKED AGAIN")
    with open(out / name / "systems.csv", newline="", encoding="utf-8") as fh:
        return count([dict(r, system=int(r["system"]), value=r["value"] or None, expected=r["expected"] or None) for r in csv.DictReader(fh)])


def chaos_counts(rows):
    out = {}
    for s, label in {2: "2.", 4: "4.", 6: "6."}.items():
        grades = [r["grade"] for r in rows if r["system"].startswith(label)]
        wrong = grades.count("corrected") + grades.count("other error")
        out[s] = (wrong, wrong + grades.count("copied"), len(grades))
    return out


def write(path, rows):
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, rows[0])
        w.writeheader()
        w.writerows(rows)


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    how = a.add_mutually_exclusive_group()
    how.add_argument("--live", action="store_true", help="ask Patram again (GPU and HF_TOKEN)")
    how.add_argument("--saved", action="store_true", help="only recount the saved answers")
    a.add_argument("--sets", nargs="+", choices=list(TITLES), default=["final", "photos", "tricks", "chaos"])
    a.add_argument("--limit", type=int, help="first N pages of each set")
    a.add_argument("--out", type=Path, default=HERE / "results_new")
    a = a.parse_args()
    if code_hash() != CODE:
        raise SystemExit(f"The checker has changed: {code_hash()} instead of the frozen {CODE}.")
    print(f"Checker {CODE}, unchanged since it was frozen.")

    ocr = second = patram = None
    if a.live or (not a.saved and set(a.sets) != {"chaos"}):
        need_tesseract()
        from yathavat.ocr import OcrReader, SecondReader
        ocr, second = OcrReader(), SecondReader()
    if a.live:
        from yathavat.patram import Patram
        patram = Patram(a.out / "calls.jsonl", a.out / "images")

    totals, notes = {}, []
    for name in a.sets:
        print(f"\n{TITLES[name]}", flush=True)
        if name == "chaos":
            if a.live:
                from yathavat import chaos
                root = chaos.download(a.out / "chaos_data")
                words = chaos.sample(root)[1][:a.limit]
                rows = chaos.run(root, words, patram, ocr, second, a.out / "chaos", "ASKED AGAIN", chaos.box_format(root, chaos.spare_words(root), ocr))
            else:
                with open(HERE / "results/chaos/chaos.csv", newline="", encoding="utf-8") as fh:
                    rows = list(csv.DictReader(fh))
                print("  Recounted from the saved answers. The benchmark's licence keeps its images out of this repository; --live downloads them.")
            totals[name] = chaos_counts(rows)
        elif a.live:
            totals[name] = live(name, a.limit, patram, ocr, second, a.out)
        elif a.saved:
            totals[name] = count(saved_rows(name))
            print("  Recounted from the saved answers.")
        else:
            totals[name] = replay(name, a.limit, ocr, second, a.out)

    print("\nRESULTS: wrong values accepted, and the share of printed values accepted without a person\n")
    print(f"{'':<30}" + "".join(f"{s:>30}" for s in SYSTEMS.values()))
    for name, t in totals.items():
        print(f"{TITLES[name]:<30}" + "".join(f"{f'{w} wrong, {k}/{n} ({k / max(1, n):.0%})':>30}" for w, k, n in t.values()))
    print("\nThe photos are 30 of the final pages, printed and photographed, so don't add the two sets together."
          "\nZero wrong in a small set is not proof of zero: see the limits in README.md.")


if __name__ == "__main__":
    main()
