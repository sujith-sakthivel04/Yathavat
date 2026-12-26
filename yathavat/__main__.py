"""Check pages from the command line.

python -m yathavat check page.jpg [more pages, PDFs or folders] [--label "PAN No"] [--audit audit.jsonl]
python -m yathavat compare form.jpg certificate.jpg
python -m yathavat verify audit.jsonl [--head FINGERPRINT]
"""
import argparse
import json
import sys
from pathlib import Path

from .audit import AuditLog, verify
from .compare import compare_forms, marked
from .form import check_form
from .patram import MODEL_ID, REVISION, Patram, png_bytes
from .photos import open_photo

PICTURES = (".png", ".jpg", ".jpeg", ".webp")


def pages(paths):
    """(name, image) for pictures, PDFs and folders of either."""
    for p in map(Path, paths):
        if p.is_dir():
            yield from pages(sorted(f for f in p.iterdir() if f.suffix.lower() in PICTURES + (".pdf",)))
        elif p.suffix.lower() == ".pdf":
            import pypdfium2
            with pypdfium2.PdfDocument(p) as doc:
                for i in range(len(doc)):
                    yield f"{p.name} page {i + 1}", open_photo(doc[i].render(scale=200 / 72).to_pil())
        elif p.suffix.lower() in PICTURES:
            yield p.name, open_photo(p)
        else:
            raise SystemExit(f"{p} is not a picture, PDF or folder")


def readers(folder):
    from .ocr import OcrReader, SecondReader
    return Patram(Path(folder) / "calls.jsonl", Path(folder) / "images"), OcrReader(), SecondReader()


def show(name, result):
    lines = [name]
    for f, r in result["fields"].items():
        lines.append(f"  {r['label'] or f.replace('_', ' '):<24}{r['outcome']:<10}{r['value'] or ''}")
        lines += [f"      {x}" for x in r["reasons"]] + [f"      Warning: {x}" for x in r["warnings"]]
    return "\n".join(lines + [f"  Warning: {x}" for x in result["warnings"]])


def main(argv=None, tools=None):
    a = argparse.ArgumentParser(prog="yathavat")
    sub = a.add_subparsers(dest="job", required=True)
    c = sub.add_parser("check")
    c.add_argument("paths", nargs="+")
    c.add_argument("--audit")
    d = sub.add_parser("compare")
    d.add_argument("first")
    d.add_argument("second")
    for x in (c, d):
        x.add_argument("--label", action="append", default=[], help="another printed label to check, as it appears on the page")
        x.add_argument("--work", default="yathavat_work", help="folder for saved Patram answers")
        x.add_argument("--json", action="store_true")
    v = sub.add_parser("verify")
    v.add_argument("file")
    v.add_argument("--head")
    a = a.parse_args(argv)
    if a.job == "verify":
        if not Path(a.file).exists():
            print("No such file")
            return 1
        ok, why, head, n = verify(a.file, a.head)
        print(f"{n} entries, unchanged. Last fingerprint: {head}" if ok else f"CHANGED: {why}")
        return 0 if ok else 1
    kit = tools or readers(a.work)
    if a.job == "compare":
        both = []
        for p in (a.first, a.second):
            found = list(pages([p]))
            if len(found) != 1:
                raise SystemExit(f"{p} must be a single page")
            both.append(check_form(found[0][1], *kit, typed=a.label))
        r = compare_forms(*both)
        if a.json:
            print(json.dumps(r, indent=1, ensure_ascii=False))
        for f, x in ({} if a.json else r).items():
            print(f"{f.replace('_', ' '):<24}{x['result']:<11}{x['why']}")
            if x["marks"]:
                print(f"    first:  {marked(x['first'], [m[:2] for m in x['marks']])}\n    second: {marked(x['second'], [m[2:] for m in x['marks']])}")
        return 0
    from .run import code_hash
    log, waiting, everything = AuditLog(a.audit) if a.audit else None, 0, []
    for name, img in pages(a.paths):
        r = check_form(img, *kit, typed=a.label)
        waiting += sum(x["outcome"] in ("review", "job_error") for x in r["fields"].values())
        everything.append(dict(r, page=name))
        if not a.json:
            print(show(name, r))
        if log:
            for f, x in r["fields"].items():
                log.decision(png_bytes(img), f, x, code_hash(), f"{MODEL_ID}@{REVISION}")
    if a.json:
        print(json.dumps(everything, indent=1, ensure_ascii=False))
    else:
        print(f"\n{waiting} value(s) need a person" + (f"\nAudit fingerprint to keep: {log.head}" if log else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main())
