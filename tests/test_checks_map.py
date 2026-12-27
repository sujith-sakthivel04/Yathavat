"""The dots on the website's "Switch the checks off" must match the saved results and the scores in the README."""
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(HERE), str(HERE / "tools")]
import checks_map                                               # noqa: E402
from evaluate import chaos_counts, count, saved_rows            # noqa: E402


def test_dots_match_the_scores():
    import csv
    r = checks_map.main()
    assert r == json.loads((HERE / "app/ui/src/data/checks.json").read_text(encoding="utf-8"))
    with open(HERE / "results/chaos/chaos.csv", newline="", encoding="utf-8") as fh:
        scores = dict(chaos=chaos_counts(list(csv.DictReader(fh))), **{k: count(saved_rows(k)) for k in ("final", "photos", "tricks")})
    for name, rows in r.items():
        for i, system in {0: 2, 1: 4, 3: 6}.items():
            wrong, accepted, _ = scores[name][system]
            assert (sum(x[0][i] == "w" for x in rows), sum(x[0][i] in "wr" for x in rows)) == (wrong, accepted), (name, system)
