"""python make_preview.py OUT.html   Puts the built pages in one file that opens without a server."""
import base64
import re
import sys
from pathlib import Path

from make_static import STATIC, TAG


def main(out):
    html = (STATIC / "index.html").read_text(encoding="utf-8").replace(TAG, TAG.replace("same", "none"))
    html = re.sub(r"url\((fonts/[^)]+)\)", lambda m: "url(data:font/woff2;base64," + base64.b64encode((STATIC / m[1]).read_bytes()).decode() + ")", html)
    html = html.replace('href="/favicon.svg"', 'href="data:image/svg+xml;base64,' + base64.b64encode((STATIC / "favicon.svg").read_bytes()).decode() + '"')
    js = (STATIC / "app.js").read_text(encoding="utf-8").replace("</script", "<\\/script")
    js = re.sub(r"desk/[\w-]+\.webp", lambda m: "data:image/webp;base64," + base64.b64encode((STATIC / m[0]).read_bytes()).decode(), js)
    html = html.replace('<script src="app.js"></script>', f"<script>{js}</script>")
    Path(out).write_text(html, encoding="utf-8")


if __name__ == "__main__":
    main(sys.argv[1])
