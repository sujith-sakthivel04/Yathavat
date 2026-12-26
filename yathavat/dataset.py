"""Load a saved page set and check that no page has changed since it was made."""
import hashlib
import json
from pathlib import Path

from PIL import Image


def load(folder):
    folder = Path(folder)
    for p in json.loads((folder / "manifest.json").read_text()):
        f = folder / p["file"]
        if hashlib.sha256(f.read_bytes()).hexdigest() != p["sha256"]:
            raise RuntimeError(f"{f.name} is not the page that was frozen")
        yield p, Image.open(f).convert("RGB")


def manifest_id(folder):
    return hashlib.sha256((Path(folder) / "manifest.json").read_bytes()).hexdigest()[:16]
