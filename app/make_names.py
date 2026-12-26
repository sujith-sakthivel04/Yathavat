"""python make_names.py   Writes official Unicode character names into ui/src/data/names.json, from Python's own copy of the Unicode database.

The browser has no list of names, and no name is ever typed by hand here. Control characters have no name in the database,
so they take their standard alias, checked with unicodedata.lookup. Only the blocks below are included, to keep the pages small."""
import json
import unicodedata
from pathlib import Path

BLOCKS = [(0x0000, 0x052F), (0x0900, 0x0D7F), (0x0E00, 0x0E7F), (0x1C80, 0x1C8F), (0x1E00, 0x1FFF), (0x2000, 0x23FF), (0x25A0, 0x27BF), (0x2DE0, 0x2DFF),
          (0xA640, 0xA69F), (0xA8E0, 0xA8FF), (0xFB00, 0xFB06), (0xFE00, 0xFE0F), (0xFEFF, 0xFEFF), (0xFF00, 0xFFEF), (0xFFFD, 0xFFFD)]
ALIASES = {0x09: "CHARACTER TABULATION", 0x0A: "LINE FEED", 0x0C: "FORM FEED", 0x0D: "CARRIAGE RETURN"}
OUT = Path(__file__).resolve().parent / "ui" / "src" / "data" / "names.json"


def names():
    for code, alias in ALIASES.items():
        assert unicodedata.lookup(alias) == chr(code)
    found = {c: ALIASES.get(c) or unicodedata.name(chr(c), None) for lo, hi in BLOCKS for c in range(lo, hi + 1)}
    return {f"{c:X}": n for c, n in found.items() if n}


if __name__ == "__main__":
    OUT.write_text(json.dumps(dict(version=unicodedata.unidata_version, names=names()), separators=(",", ":")), encoding="utf-8")
