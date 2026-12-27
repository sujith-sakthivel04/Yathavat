"""What each rule decided on every scored page, for "Switch the checks off" on the website. It reads the saved results and runs nothing.

python tools/checks_map.py [OUT.json]"""
import csv
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE))
from yathavat.metrics import flags                              # noqa: E402

RULES = {"P": 2, "O": 4, "PO": 5, "POA": 6}                      # Patram alone, OCR alone, both agree, both agree and no alarm


def main(out=None):
    result = {}
    for name in ("final", "photos", "tricks"):
        pages = {}
        with open(HERE / "results" / name / "systems.csv", newline="", encoding="utf-8") as fh:
            for r in csv.DictReader(fh):
                pages.setdefault(r["page_id"], {})[int(r["system"])] = dict(r, value=r["value"] or None, expected=r["expected"] or None)
        rows = []
        for page in pages.values():
            state = ""
            for s in RULES.values():                             # r right, w wrong, h held or empty, n nothing printed and nothing accepted
                f = flags(page[s])
                state += "w" if f["silent"] else "r" if f["accepted"] else "h" if page[s]["expected"] else "n"
            rows.append([state, page[2]["expected"], page[2]["value"], page[4]["value"]])
        result[name] = rows
    words = {}
    with open(HERE / "results/chaos/chaos.csv", newline="", encoding="utf-8") as fh:
        for i, r in enumerate(csv.DictReader(fh)):
            words.setdefault(i // 8, {})[int(r["system"].strip()[0])] = r["grade"]
    mark = {"copied": "r", "corrected": "w", "other error": "w", "no answer": "h"}
    result["chaos"] = [["".join(mark[w[s]] for s in RULES.values())] for w in words.values()]    # the benchmark's own words stay out of the website
    if out:
        Path(out).write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return result


if __name__ == "__main__":
    for name, rows in main(*sys.argv[1:2]).items():
        print(name, len(rows), {k: {c: sum(r[0][i] == c for r in rows) for c in "rwhn"} for i, k in enumerate(RULES)})
