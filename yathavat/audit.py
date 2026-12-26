"""A record of every decision. Each line carries a fingerprint of the line before it, so editing, removing or reordering a line breaks the chain.

The chain can't show that lines were cut from the very end, or that someone rebuilt the whole file. To rule that out, keep the last fingerprint
(`head`) somewhere else, such as in an email or on paper, and pass it to verify().
"""
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path

START = "0" * 64
CHOICES = ("confirmed", "rejected", "asked for a new photo")


def fingerprint(entry):
    body = {k: v for k, v in entry.items() if k != "hash"}
    return hashlib.sha256(json.dumps(body, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


class AuditLog:
    """One writer at a time."""

    def __init__(self, path):
        self.path = Path(path)
        ok, why, self.head, self.count = verify(self.path)
        if not ok:
            raise RuntimeError(f"The audit file has been changed: {why}")

    def _add(self, entry):
        entry = dict(entry, number=self.count + 1, time=datetime.now(timezone.utc).isoformat(timespec="seconds"), previous=self.head)
        entry = json.loads(json.dumps(entry, ensure_ascii=False))          # what is hashed is exactly what is read back
        entry["hash"] = fingerprint(entry)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.path.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps(entry, ensure_ascii=False) + "\n")
        self.head, self.count = entry["hash"], entry["number"]
        return entry

    def decision(self, image_bytes, field, result, code, model):
        """result is one field from form.check_form."""
        ev = result["evidence"]
        return self._add(dict(type="decision", page=hashlib.sha256(image_bytes).hexdigest(), field=field, label=result["label"], outcome=result["outcome"],
                              value=result["value"], reasons=result["reasons"], warnings=result["warnings"], code=code, model=model,
                              readings=dict(patram=ev["page"], ocr=ev["ocr"], second=ev["second"]), box=ev["box"]))

    def person(self, number, choice, who):
        """A person's answer to entry `number`. There is no way to type a different value here."""
        if choice not in CHOICES:
            raise ValueError(f"choice must be one of {CHOICES}")
        if not 1 <= number <= self.count:
            raise ValueError("no such entry")
        return self._add(dict(type="person", about=number, choice=choice, who=who))


def verify(path, head=None):
    """(ok, problem, last fingerprint, number of entries)."""
    last, n, path = START, 0, Path(path)
    if path.exists():
        for n, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
            try:
                e = json.loads(line)
                good = e["previous"] == last and e["number"] == n and e["hash"] == fingerprint(e)
            except (ValueError, KeyError, TypeError):
                good = False
            if not good:
                return False, f"entry {n} doesn't match its fingerprint or its place", last, n - 1
            last = e["hash"]
    if head and head != last:
        return False, "the last entry isn't the one that was noted down", last, n
    return True, "", last, n
