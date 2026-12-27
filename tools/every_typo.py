"""Every one-character mistake in every accepted practice answer: would the checker stop it? Takes a few seconds, no GPU or OCR.

python tools/every_typo.py [OUT.json]

Each answer is changed in one place (a character added, changed or lost, or two neighbours swapped) and the frozen checker decides again.
What the OCR readers saw stays as recorded, and it was right on all of these pages. So this shows which mistakes the comparison lets through,
not how often Patram and an OCR reader make the same mistake. It is not a score. OUT.json is the map on the website's Benchmarks tab."""
import dataclasses
import json
import string
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(HERE), str(HERE / "app")]
from sheet import marks_differ                                  # noqa: E402
from yathavat.checker import Evidence, explain_final            # noqa: E402
from yathavat.text import clean                                 # noqa: E402

CHARS = string.ascii_uppercase + string.ascii_lowercase + string.digits + " .,-/'"
SHOWN = ["Alaknanda Bakshi", "LS-35K790", "03/08/2001"]          # the first one has a mistake that gets through


def letters(s):
    return [c for c in s if c.isalnum()]


def typos(s):
    for i in range(len(s) + 1):
        yield from (s[:i] + c + s[i:] for c in CHARS)
        if i < len(s):
            yield from (s[:i] + c + s[i + 1:] for c in CHARS)
            yield s[:i] + s[i + 1:]
            yield s[:i] + s[i + 1:i + 2] + s[i] + s[i + 2:]


def judge(ev, answer):
    """One letter for the map: o the OCR reader disagrees, a an alarm, x only the app's extra check, P gets through, = no real change."""
    answer = clean(answer)
    if answer == ev.page:
        return "="
    if not answer:
        return "o"
    outcome, _, why = explain_final(dataclasses.replace(ev, page=answer))
    if outcome == "accept":
        return "x" if marks_differ(answer, ev.ocr) else "P"
    return "a" if any(w in " ".join(why) for w in ("mixes up", "look-alike", "capital letters")) else "o"


def main(out=None):
    known = {f.name for f in dataclasses.fields(Evidence)}
    rows = json.loads((HERE / "results/practice/evidence.json").read_text(encoding="utf-8"))
    evidence = [e for e in (Evidence(**{k: v for k, v in r.items() if k in known}) for r in rows) if explain_final(e)[0] == "accept"]
    count = {k: dict(tried=0, checker=0, extra=0) for k in ("letters", "marks")}
    through = []
    for ev in evidence:
        for t in {clean(t) for t in typos(ev.page)} - {None, ev.page}:
            kind = "letters" if letters(t) != letters(ev.page) else "marks"
            got, c = judge(ev, t), count[kind]
            c["tried"] += 1
            c["checker"] += got in "xP"
            c["extra"] += got == "P"
            if got == "P" and kind == "letters":
                through.append([ev.page, t])
    first = {}
    for ev in evidence:
        first.setdefault(ev.page, ev)
    maps = [dict(printed=s, rows=["".join(judge(first[s], s[:i] + c + s[i + 1:]) for c in CHARS) for i in range(len(s))]) for s in SHOWN]
    result = dict(answers=len(evidence), count=count, through=sorted(through), chars=CHARS, maps=maps)
    if out:
        Path(out).write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return result


if __name__ == "__main__":
    r = main(*sys.argv[1:2])
    print(f"{r['answers']} accepted practice answers. Mistakes accepted by the frozen checker, then with the app's extra check:")
    for k, say in dict(letters="A letter or digit is wrong", marks="Only a space or a mark is wrong").items():
        c = r["count"][k]
        print(f"  {say:<34}{c['tried']:>8,} tried  {c['checker']:>6,} accepted  {c['extra']:>6,} with the extra check")
    print("  Wrong letters that got through:", ", ".join(f"{b} for {a}" for a, b in r["through"]) or "none")
