"""The numbers in the README and on the website's typo map."""
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE / "tools"))
import every_typo  # noqa: E402


def test_every_typo_matches_the_website():
    r = every_typo.main()
    assert r["answers"] == 119
    assert r["count"]["letters"] == dict(tried=192946, checker=2, extra=2)
    assert all(sum(x != y for x, y in zip(a, b)) == 1 and "I" in b for a, b in r["through"])
    assert r == json.loads((HERE / "app/ui/src/data/typos.json").read_text(encoding="utf-8"))
