"""python make_deploy.py modal OUT   or   python make_deploy.py space OUT

Gathers the app, the checker and the host's entry file into one new folder. `space` needs Hugging Face PRO, or a free account with a verified email that is over 30 days old."""
import shutil
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
CARD = """---
title: Yathavat
emoji: 🔎
colorFrom: purple
colorTo: gray
sdk: gradio
sdk_version: 6.17.3
python_version: "3.12"
app_file: app.py
startup_duration_timeout: 1h
models:
  - bharatgenai/Patram1.5-7B
---
Checks whether Patram 1.5 copied a printed value exactly. It never corrects one.
"""
SPACE_NEEDS = """spaces==0.53.0
torch==2.10.0
torchvision==0.25.0
transformers==4.57.6
accelerate
"""


def main(host, out):
    assert host in ("modal", "space"), __doc__
    out = Path(out)
    site = out / "site" if host == "modal" else out
    site.mkdir(parents=True)                          # stops if the folder is already there
    skip = shutil.ignore_patterns("__pycache__", "*.pyc")
    engine = next(p for p in (HERE, HERE.parent / "repo", HERE.parent) if (p / "yathavat" / "checker.py").exists())
    shutil.copytree(engine / "yathavat", site / "yathavat", ignore=skip)
    for d in ("static", "data"):
        shutil.copytree(HERE / d, site / d, ignore=skip)
    for f in ("server.py", "desk.py", "sheet.py", "jobs.py", "xray.py", "recorded.py"):
        shutil.copy(HERE / f, site / f)
    if host == "modal":
        shutil.copy(HERE / "modal_app.py", out / "modal_app.py")
        return
    shutil.copy(HERE / "space_app.py", out / "app.py")
    (out / "packages.txt").write_text("tesseract-ocr\n", encoding="utf-8")
    (out / "README.md").write_text(CARD, encoding="utf-8")
    (out / "requirements.txt").write_text(SPACE_NEEDS + (HERE / "requirements.txt").read_text(encoding="utf-8"), encoding="utf-8")


if __name__ == "__main__":
    main(*sys.argv[1:3])
