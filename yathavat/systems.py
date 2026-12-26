"""The six systems compared, plus two diagnostics (7, 8) that show what Patram can catch with no OCR reader. Each returns (outcome, value)."""
from .checker import ABSTAIN, ACCEPT, BASE_RULE, JOB_ERROR, REVIEW, decide, decide_by, decide_final
from .patram import prompts
from .text import clean, same

NAMES = {1: "Plain Patram", 2: "Patram told to copy exactly", 3: "Three prompts must agree", 4: "OCR reader alone (diagnostic)",
         5: "Version 1: Patram and OCR agree", 6: "Yathavat 2 (final)",
         7: "  Read alone, no OCR", 8: "  + hide-and-ask, no OCR"}


def run_all(image_bytes, field, ev, patram, light=False):
    """Returns {system: dict(outcome, value, calls, seconds)}. ev is the evidence from checker.gather."""
    ask = prompts(field)
    if light:                      # practice runs: skip the two extra full-page prompts, so systems 1 and 3 are left out
        ask = dict(plain=ask["exact"], exact=ask["exact"], row=ask["exact"])
    r = {k: patram.ask(image_bytes, p) for k, p in ask.items()}
    val = {k: None if x["error"] else clean(x["raw"]) for k, x in r.items()}

    def single(k):
        if r[k]["error"]:
            return JOB_ERROR, None
        return (ACCEPT, val[k]) if val[k] else (ABSTAIN, None)

    if any(x["error"] for x in r.values()):
        three = JOB_ERROR, None
    elif not any(val.values()):
        three = ABSTAIN, None
    elif same(val["plain"], val["exact"]) and same(val["exact"], val["row"]):
        three = ACCEPT, val["exact"]
    else:
        three = REVIEW, None
    ocr = (ACCEPT, ev.ocr) if ev.location == "found" and ev.ocr else (ABSTAIN if ev.location in ("blank", "absent") else REVIEW, None)
    found = ev.location == "found"
    crop_calls = len(ev.piece_reads)
    out = {1: single("plain"), 2: single("exact"), 3: three, 4: ocr, 5: decide_by(ev, BASE_RULE), 6: decide_final(ev),
           7: decide(ev, False, False)[:2], 8: decide(ev, True, False)[:2]}
    cost = {1: (1, r["plain"]["seconds"]), 2: (1, r["exact"]["seconds"]), 3: (3, sum(x["seconds"] for x in r.values())), 4: (0, 0.0),
            8: (1 + found + crop_calls, ev.seconds), 7: (1 + found, ev.seconds - ev.piece_seconds)}
    cost[5] = cost[6] = cost[2]
    return {k: dict(outcome=o, value=v, calls=cost[k][0], seconds=round(cost[k][1], 2)) for k, (o, v) in out.items() if not (light and k in (1, 3))}
