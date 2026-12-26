"""Scores with 95% ranges from resampling whole page pairs."""
import numpy as np

from .checker import ACCEPT
from .text import is_correct


def flags(row):
    """row: outcome, value, expected, system."""
    acc = row["outcome"] == ACCEPT
    right = acc and is_correct(row["value"], row["expected"], ignore_spacing=row["system"] == 4)
    return dict(accepted=acc, silent=acc and not right, right=right)


def summarise(rows, seed=0, n_boot=2000):
    """rows for one system. Rates use all fields as the base unless named otherwise."""
    f = [flags(r) for r in rows]
    pair = np.array([r["pair"] for r in rows])
    silent, acc = np.array([x["silent"] for x in f], float), np.array([x["accepted"] for x in f], float)
    readable = np.array([r["expected"] is not None for r in rows])
    ids = np.unique(pair)
    s_by = np.array([silent[pair == i].sum() for i in ids])
    a_by = np.array([(acc * readable)[pair == i].sum() for i in ids])
    n_by, r_by = np.array([(pair == i).sum() for i in ids]), np.array([readable[pair == i].sum() for i in ids])
    pick = np.random.default_rng(seed).integers(0, len(ids), (n_boot, len(ids)))
    ci = lambda k, n: [float(v) for v in np.percentile(k[pick].sum(1) / np.maximum(1, n[pick].sum(1)), (2.5, 97.5))]
    count = lambda o: sum(r["outcome"] == o for r in rows)
    k, n = int(silent.sum()), len(rows)
    lo_hi = ci(s_by, n_by)
    if k == 0:                      # resampling can't give an upper limit when nothing went wrong: use the rule of three on pairs
        lo_hi = [0.0, min(1.0, 3 / len(ids))]
    return dict(fields=n, silent=k, silent_per_1000=1000 * k / n, silent_ci=[1000 * v for v in lo_hi],
                accepted_readable=float((acc * readable).sum() / max(1, readable.sum())), accepted_ci=ci(a_by, r_by),
                accept=count("accept"), review=count("review"), abstain=count("abstain"), job_error=count("job_error"),
                calls=float(np.mean([r["calls"] for r in rows])), seconds=float(np.mean([r["seconds"] for r in rows])))
