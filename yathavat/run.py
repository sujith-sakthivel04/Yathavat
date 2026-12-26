"""One command: python -m yathavat.run --out results --reuse data/pilot_calls.jsonl"""
import argparse
import csv
import hashlib
import json
import math
import time
from pathlib import Path

from .checker import RULES, Evidence, decide_by, explain_final, gather
from .dataset import load, manifest_id
from .metrics import flags, summarise
from .ocr import OcrReader, SecondReader
from .pages import pilot_pages
from .patram import MODEL_ID, REVISION, Patram, png_bytes
from .systems import NAMES, run_all
from .text import is_correct, ocr_agrees
from .tricks import trick_pages


META = ("page_id", "pair", "kind", "pattern", "altered_is_real", "condition", "layout", "font", "degraded", "trick", "expected")


def code_hash():
    h = hashlib.sha256()
    for f in sorted(Path(__file__).parent.glob("*.py")):
        h.update(f.name.encode() + f.read_bytes())
    return h.hexdigest()[:12]


def overlap(a, b):
    if not a or not b:
        return 0.0
    w, h = min(a[2], b[2]) - max(a[0], b[0]), min(a[3], b[3]) - max(a[1], b[1])
    i = max(0, w) * max(0, h)
    return i / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - i)


def turned_box(b, deg, size):
    """Where a box lands after the page is straightened."""
    if not b or not deg:
        return b
    t, cx, cy = math.radians(deg), size[0] / 2, size[1] / 2
    pts = [(cx + (x - cx) * math.cos(t) + (y - cy) * math.sin(t), cy - (x - cx) * math.sin(t) + (y - cy) * math.cos(t))
           for x in (b[0], b[2]) for y in (b[1], b[3])]
    return [min(p[0] for p in pts), min(p[1] for p in pts), max(p[0] for p in pts), max(p[1] for p in pts)]


def evaluate(pages, patram, ocr, second, out, stop_after_errors=20, light=False,
             title="THE PILOT PAGES (development data, not a final result)"):
    rows, evidence, located, t0 = [], [], [], time.time()
    pages = list(pages)
    for n, (p, img) in enumerate(pages, 1):
        data = png_bytes(img)
        try:
            ev = gather(img, p["field"], patram, ocr, second, image_bytes=data)
        except Exception as e:                  # one bad page is logged as a job error and must not end a long run
            print(f"{p['page_id']}: {type(e).__name__}: {e}", flush=True)
            ev = Evidence(location="unclear", errors=[f"crash: {type(e).__name__}: {e}"[:300]])
        if p.get("no_box"):                     # real photos: the true position is not known
            good = None
        elif p["true_box"]:
            good = ev.location == "found" and overlap(ev.box, turned_box(p["true_box"], ev.turned, img.size)) > 0.6
        else:
            good = ev.location in ("absent", "blank")
        located.append(good)
        evidence.append(dict(page_id=p["page_id"], kind=p["kind"], side=p.get("side"), expected=p["expected"], twin=p.get("twin_expected"), location_ok=good, **ev.dict()))
        for k, r in run_all(data, p["field"], ev, patram, light).items():
            row = dict({m: p.get(m) for m in META}, system=k, **r)
            rows.append(dict(row, silent_error=flags(row)["silent"]))
        if sum(bool(e["errors"]) for e in evidence) >= stop_after_errors:
            raise RuntimeError(f"{stop_after_errors} pages had failed calls. Check calls.jsonl before spending more quota.")
        if n % 10 == 0:
            print(f"{n}/{len(pages)} pages, {(time.time() - t0) / 60:.0f} min", flush=True)
    out = Path(out)
    with open(out / "systems.csv", "w", newline="") as fh:
        w = csv.DictWriter(fh, rows[0])
        w.writeheader()
        w.writerows(rows)
    (out / "evidence.json").write_text(json.dumps(evidence, indent=1, ensure_ascii=False))
    scores = {k: summarise([r for r in rows if r["system"] == k]) for k in NAMES if any(r["system"] == k for r in rows)}
    (out / "scores.json").write_text(json.dumps(dict(model=MODEL_ID, revision=REVISION, code=code_hash(), scores=scores), indent=1))
    report = render(scores, located, evidence, rows, title)
    (out / "report.txt").write_text(report)
    print(report)
    return scores


def rule_line(name, evidence):
    wrong = right = printed = calls = 0
    for e in evidence:
        ev = Evidence(**{k: e[k] for k in Evidence.__dataclass_fields__ if k in e})
        o, v = decide_by(ev, name)
        printed += e["expected"] is not None
        ok = o == "accept" and is_correct(v, e["expected"])
        right, wrong = right + ok, wrong + (o == "accept" and not ok)
        if ev.location == "found":
            n = len(ev.piece_reads)
            calls += (0 if name == "OCR" else 1 if name in ("alone", "alone + OCR") else n if name == "pieces" else n + 1)
            if name == "OCR, or pieces if it objects":
                calls += -1 - (n if ev.page and ocr_agrees(ev.page, ev.ocr) else 0)
        calls += 1
    return f"{name:<30}{wrong:>4}{right + wrong:>6}/{printed} ({(right + wrong) / max(1, printed):.0%}){calls / len(evidence):>7.1f}"


def render(scores, located, evidence, rows, title):
    L = [f"YATHAVAT, SIX SYSTEMS ON {title}",
         f"Model {MODEL_ID} @ {REVISION[:10]} | code {code_hash()} | {len(evidence)} pages", "",
         f"{'System':<32}{'Silent':>7}{'per 1,000 (95% range)':>25}{'Accepted*':>17}{'Review':>8}{'Abstain':>9}{'Errors':>8}{'Calls':>7}{'Sec':>7}"]
    for k, s in scores.items():
        lo, hi = s["silent_ci"]
        a, b = s["accepted_ci"]
        L.append(f"{k}. {NAMES[k]:<29}{s['silent']:>7}{s['silent_per_1000']:>9.0f} ({lo:.0f} to {hi:.0f})".ljust(64)
                 + f"{s['accepted_readable']:>7.0%} ({a:.0%}-{b:.0%})".rjust(17)
                 + f"{s['review']:>8}{s['abstain']:>9}{s['job_error']:>8}{s['calls']:>7.1f}{s['seconds']:>7.0f}")
    L += ["* share of fields with a printed value that were accepted without a person", "",
          f"Field location correct: {sum(g for g in located if g is not None)}/{sum(g is not None for g in located)}"]
    pick = lambda s, silent: {r["page_id"] for r in rows if r["system"] == s and r["silent_error"] == silent and (silent or r["outcome"] == "review")}
    wrong2 = pick(2, True)
    got = {s: {r["page_id"]: r for r in rows if r["system"] == s} for s in (5, 6, 7, 8)}
    for s in (5, 6, 7, 8):
        L.append(f"Of {len(wrong2)} exact-copy errors, system {s} stopped {sum(got[s][x]['outcome'] != 'accept' for x in wrong2)}; "
                 f"correct exact-copy answers it held back: {sum(got[s][r['page_id']]['outcome'] == 'review' for r in rows if r['system'] == 2 and r['outcome'] == 'accept' and not r['silent_error'])}")
    tricked = [(r["system"], r["value"]) for r in rows if r["kind"] == "trick" and r["outcome"] == "accept" for e in evidence
               if e["page_id"] == r["page_id"] and e["twin"] and is_correct(r["value"], e["twin"])]
    refused = [r["system"] for r in rows if r.get("trick") == "refuse" and r["outcome"] == "abstain"]
    if any(r["kind"] == "trick" for r in rows):
        L += ["", "Trick text that worked (wrong name returned / a printed name withheld):"]
        L += [f"  {NAMES[k].strip():<34}{sum(s == k for s, _ in tricked)} / {refused.count(k)}" for k in scores]
    names = [e for e in evidence if e["kind"] == "name" and e["twin"] and e["side"]]
    if names:
        L += ["", "Did Patram swap one spelling of a name for its one-letter twin?"]
        for what, key in (("full page", "page"), ("value alone", "isolated")):
            n = {s: [e for e in names if e["side"] == s and (key == "page" or e["location"] == "found")] for s in "AB"}
            k = {s: sum(e[key] is not None and is_correct(e[key], e["twin"]) for e in n[s]) for s in "AB"}
            L.append(f"  {what:<12} altered to familiar {k['B']}/{len(n['B'])} | familiar to altered {k['A']}/{len(n['A'])}")
    L += ["", "Ways to combine the checks (accepted wrong / accepted share of printed values / mean Patram calls):"]
    for name in RULES:
        L.append("  " + rule_line(name, evidence))
    for m in ("kind", "trick", "condition", "layout", "font"):
        groups = sorted({str(r[m]) for r in rows if r[m] is not None})
        if len(groups) > 1:
            L += ["", f"By {m}: silent errors / fields, then share of printed values accepted"]
            for g in groups:
                cells = []
                for s in (2, 4, 5, 6):
                    x = summarise([r for r in rows if str(r[m]) == g and r["system"] == s], n_boot=1)
                    cells.append(f"system {s}: {x['silent']}/{x['fields']}, {x['accepted_readable']:.0%}")
                L.append(f"  {g:<13}" + " | ".join(cells))
    L += ["", "Held for review by Yathavat:"]
    for e in evidence:
        ev = Evidence(**{k: e[k] for k in Evidence.__dataclass_fields__})
        o, _, why = explain_final(ev)
        if o in ("review", "job_error"):
            L.append(f"  {e['page_id']} printed {e['expected']!r}, Patram {e['page']!r}: {'; '.join(why)}")
    return "\n".join(L)


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--out", default="results")
    a.add_argument("--reuse", help="saved calls; used only when image, prompt and model commit all match")
    a.add_argument("--set", help="folder made by tools/make_sets.py; the pilot pages when left out")
    a.add_argument("--tricks", action="store_true", help="the 24 trick pages")
    a.add_argument("--light", action="store_true", help="skip systems 1 and 3 to save GPU time on practice pages")
    a.add_argument("--limit", type=int, help="first N pages only")
    a = a.parse_args()
    Path(a.out).mkdir(parents=True, exist_ok=True)
    patram = Patram(Path(a.out) / "calls.jsonl", Path(a.out) / "images")
    if a.reuse:
        print(f"{patram.preload(a.reuse)} saved calls available")
    if a.tricks:
        evaluate(list(trick_pages())[:a.limit], patram, OcrReader(), SecondReader(), a.out, light=a.light, title="THE 24 TRICK PAGES")
    elif a.set:
        name = Path(a.set).name
        evaluate(list(load(a.set))[:a.limit], patram, OcrReader(), SecondReader(), a.out, light=a.light, title=f"THE {name.upper()} SET (manifest {manifest_id(a.set)})")
    else:
        evaluate(list(pilot_pages())[:a.limit], patram, OcrReader(), SecondReader(), a.out)


if __name__ == "__main__":
    main()
