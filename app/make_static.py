"""python make_static.py OUT [--live SERVER] [--notebook LINK]

Copies the built pages for any static host (a Hugging Face static Space, Cloudflare Pages, Netlify). Everything shown is recorded, so no server is needed.
--notebook adds a link to the notebook where visitors run Patram on their own page.
--live, such as https://NAME.modal.run, lets visitors who open it with ?key=APP_KEY run the live Patram tests on that server."""
import argparse
import html
import shutil
from pathlib import Path

STATIC = Path(__file__).resolve().parent / "static"
TAG = '<meta name="yathavat-server" content="same">'
CARD = """---
title: Yathavat
emoji: 🔎
colorFrom: yellow
colorTo: gray
sdk: static
app_file: index.html
pinned: false
short_description: Did the AI copy it exactly?
thumbnail: SPACE/resolve/main/share.png
---
Checks whether Patram 1.5 copied a printed value exactly, from the right place on the page. It never corrects one.

This copy shows recorded Patram answers and fictional examples. It does not run Patram. On "Your own page" you bring a page and any AI's answer, and our second reader runs in your browser. The page stays on your device.
"""

SPACE = "https://huggingface.co/spaces/sujithsakthivel/yathavat"
PREVIEW = f'''
<meta property="og:title" content="Yathavat: did the AI copy it exactly?">
<meta property="og:description" content="Two readers agree, or a person checks.">
<meta property="og:image" content="{SPACE}/resolve/main/share.png">
<meta name="twitter:card" content="summary_large_image">'''


def main(out, live="none", notebook=None):
    assert live == "none" or live.startswith("https://"), __doc__
    assert not notebook or notebook.startswith("https://"), __doc__
    from server import recorded                      # server.py also finds the checker
    out = Path(out)
    shutil.copytree(STATIC, out)                     # stops if the folder is already there
    page = out / "index.html"
    text = page.read_text(encoding="utf-8")
    assert TAG in text
    tags = TAG.replace("same", live) + '\n<meta name="yathavat-pictures" content="recorded/">' + PREVIEW
    if notebook:
        tags += f'\n<meta name="yathavat-notebook" content="{html.escape(notebook)}">'
    page.write_text(text.replace(TAG, tags), encoding="utf-8")
    (out / "recorded").mkdir()
    for pid, _ in recorded.SHOWN:
        if pid.startswith("P"):                      # the pilot pages can be drawn again
            recorded.case(pid)[1].save(out / "recorded" / f"{pid}.webp", quality=82)
    (out / "README.md").write_text(CARD.replace("SPACE", SPACE), encoding="utf-8")


if __name__ == "__main__":
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("out")
    a.add_argument("--live", default="none")
    a.add_argument("--notebook")
    a = a.parse_args()
    main(a.out, a.live, a.notebook)
