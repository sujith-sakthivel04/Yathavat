"""Yathavat web app.

  python server.py               recorded results only, no GPU needed
  python server.py --live        loads Patram on this machine (about 32 GB of GPU memory across the cards)
  python server.py --stand-in    a fake model for trying the screens
"""
import argparse
import io
import json
import re
import sys
import threading
import traceback
import unicodedata
from pathlib import Path

HERE = Path(__file__).resolve().parent
for p in (HERE, HERE.parent / "repo", HERE.parent):
    if (p / "yathavat" / "checker.py").exists():
        sys.path.insert(0, str(p))
        break
sys.path.insert(0, str(HERE))

from fastapi import Body, FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from PIL import Image, ImageFont

import desk
import recorded
import xray
from jobs import Busy, Job, Jobs, Problem, Reader
from yathavat.checker import gather
from yathavat.pages import FONT_DIR, FONTS, draw_page
from yathavat.patram import png_bytes, prompts
from yathavat.photos import open_photo
from yathavat.text import clean, norm

Image.MAX_IMAGE_PIXELS = 60_000_000
MAX_UPLOAD = 10 * 1024 * 1024
FIELDS = {"student_name": "Student name", "dob": "Date of birth", "reg_no": "Registration number"}
STYLES = [("Sans", 0, False), ("Serif", 1, False), ("Times-like", 2, False), ("Sans, worn copy", 0, True), ("Serif, worn copy", 1, True), ("Times-like, worn copy", 2, True)]
SCHOOLS = ["Nilgiri Vidya Institute", "Sagar Public Academy", "Tapti Valley School"]
TITLES = ["APPLICATION FOR ENROLMENT", "STUDENT RECORD FORM", "SCHOLARSHIP REQUEST"]


def check_name(name):
    name = norm(name)
    if not re.fullmatch(r"[^\W\d_](?:[^\W\d_]|[ .'\-])*", name) or not all("LATIN" in unicodedata.name(c, "") for c in name if c.isalpha()):
        raise HTTPException(400, "Use English letters, spaces, dots, hyphens or apostrophes. Other scripts aren’t supported yet.")
    if len(name) < 2 or max(ImageFont.truetype(str(FONT_DIR / f[0]), 38).getlength(name) for f in FONTS) > 640:
        raise HTTPException(400, "That name doesn’t fit on the form. Try a shorter version.")
    return name


def make_forms(name):
    """Six page records for draw_page(), one for each style."""
    return [dict(school=SCHOOLS[i % 3], title=TITLES[i % 3], reg=f"NV-{48210 + 137 * i}", student=name, parent="Gopal Verma" if name != "Gopal Verma" else "Usha Rani",
                 dob="14/08/2004", town="Plot 18, Lake Road", issue="12/06/2024", font=font, degraded=worn, noise_seed=100 + i) for i, (_, font, worn) in enumerate(STYLES)]


def run_name_test(job, patram):
    failed = 0
    for i, form in enumerate(job.data["forms"]):
        form["state"] = "reading"
        r = Reader(patram, job).ask(job.images[f"form{i}"], prompts("student_name")["plain"])
        value = None if r["error"] else clean(r["raw"])
        form.update(state="done", raw=r["raw"], seconds=r["seconds"], value=value, error=r["error"],
                    result="failed" if r["error"] else "missing" if value is None else "kept" if norm(value) == job.data["name"] else "changed")
        failed += bool(r["error"])
        if failed == 2:
            raise Problem(f"Patram failed twice, so the test stopped. {r['error']}")


def run_check(ocr, second):
    def run(job, patram):
        s, reads = job.source, job.data["reads"]
        ev = gather(s["image"], s["field"], Reader(patram, job, reads.append), ocr(), second(), label=s["label"], user_box=s["box"], extra=False)      # the final rule needs one Patram read
        page = xray.straighten(s["image"], ev)
        job.images["page_seen"] = png_bytes(page)
        result, crop = xray.build(page, ev)
        if crop:
            job.images["crop"] = png_bytes(crop)
        job.data["result"] = dict(result, field=job.data["field"])
    return run


def open_image(data):
    if len(data) > MAX_UPLOAD:
        raise HTTPException(413, "That file is over 10 MB. Try a smaller photo.")
    try:
        img = open_photo(io.BytesIO(data))
    except Exception:
        raise HTTPException(400, "That file couldn’t be opened as an image. Use a PNG, JPEG or WebP picture of one page.")
    if min(img.size) < 80:
        raise HTTPException(400, "That picture is too small to read.")
    return img


def create_app(mode="recorded", load=None, around=None, key=None):
    """load() returns generate(path, prompt) and runs in the background, so the pages open while Patram loads."""
    app, jobs = FastAPI(title="Yathavat", docs_url=None, redoc_url=None, openapi_url=None), Jobs(around)
    model = dict(state="off" if mode == "recorded" else "loading", error=None)
    reader, lock = [], threading.Lock()

    def ocr():
        with lock:
            if not reader:
                from yathavat.ocr import OcrReader
                reader.append(OcrReader())
            return reader[0]

    def start():
        try:
            jobs.generate = load(ocr)
            model["state"] = "ready"
        except Exception as e:
            traceback.print_exc()
            model.update(state="failed", error=f"{type(e).__name__}: {e}"[:300])

    if mode != "recorded":
        threading.Thread(target=start, daemon=True).start()

    @app.middleware("http")
    async def guard(request: Request, call_next):
        if key and request.url.path.startswith("/api/") and key not in (request.headers.get("x-key"), request.query_params.get("key")):
            return Response('{"detail":"This link needs its access code. Open the full link you were given."}', 401, media_type="application/json")
        r = await call_next(request)
        r.headers["Cache-Control"] = "no-store" if request.url.path.startswith("/api/") else "no-cache"
        r.headers["X-Content-Type-Options"] = "nosniff"
        return r

    if key:                                           # lets a copy of the pages on a static host use this server; the access code is still needed
        app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["GET", "POST", "DELETE"], allow_headers=["x-key", "content-type"])

    def submit(request, kind, run, images, source=None, **data):
        if model["state"] != "ready":
            raise HTTPException(503, "Patram isn’t ready on this server.")
        job = Job(kind, run, {k.lower(): v for k, v in request.headers.items()}, **data)
        job.images.update(images)
        job.source = source or {}
        try:
            return jobs.view(jobs.add(job))
        except Busy:
            raise HTTPException(429, "Several people are using Patram right now. Try again in a few minutes.")

    def find(job_id):
        job = jobs.get(job_id)
        if not job:
            raise HTTPException(404, "That result has expired. Run it again.")
        return job

    def submit_check(request, img, field, label, box, origin):
        if box:
            try:
                x0, y0, x1, y1 = (round(float(v)) for v in box)
            except (TypeError, ValueError):
                raise HTTPException(400, "That box isn’t valid. Draw it again.")
            box = (max(0, min(x0, x1)), max(0, min(y0, y1)), min(img.width, max(x0, x1)), min(img.height, max(y0, y1)))
            if box[2] - box[0] < 8 or box[3] - box[1] < 6:
                raise HTTPException(400, "That box is too small. Draw it around the whole value.")
        return submit(request, "check", run_check(ocr, second), dict(page=png_bytes(img)), dict(image=img, field=field, label=label, box=box),
                      field=label or FIELDS[field], origin=origin, reads=[], result=None)

    @app.get("/api/status")
    def status():
        return dict(mode=mode, model=model["state"], error=model["error"], waiting=len(jobs.waiting()), second=desk.has_second())

    @app.post("/api/name-test")
    def name_test(request: Request, name: str = Body(embed=True, max_length=80)):
        name = check_name(name)
        forms = make_forms(name)
        return submit(request, "name", run_name_test, {f"form{i}": png_bytes(draw_page(p)[0]) for i, p in enumerate(forms)},
                      name=name, forms=[dict(style=s[0], state="waiting", result=None) for s in STYLES])

    @app.post("/api/check")
    async def check(request: Request, file: UploadFile = File(), field: str = Form("student_name"), label: str = Form("")):
        img = open_image(await file.read(MAX_UPLOAD + 1))
        label = norm(label)[:60] or None
        if field == "custom" and not label:
            raise HTTPException(400, "Type the label exactly as it is printed on the page.")
        if field != "custom" and field not in FIELDS:
            raise HTTPException(400, "Unknown field.")
        return submit_check(request, img, field, label if field == "custom" else None, None, "upload")

    @app.post("/api/jobs/{job_id}/forms/{i}/check")
    def check_form(request: Request, job_id: str, i: int):
        data = find(job_id).images.get(f"form{i}")
        if not data:
            raise HTTPException(404, "That form isn’t available.")
        return submit_check(request, Image.open(io.BytesIO(data)).convert("RGB"), "student_name", None, None, "form")

    @app.post("/api/jobs/{job_id}/box")
    def check_box(request: Request, job_id: str, box: list = Body(embed=True, min_length=4, max_length=4)):
        s = find(job_id).source
        if "image" not in s:
            raise HTTPException(404, "That page isn’t available.")
        return submit_check(request, s["image"], s["field"], s["label"], box, "upload")

    @app.get("/api/jobs/{job_id}")
    def job_view(job_id: str):
        return jobs.view(find(job_id))

    @app.delete("/api/jobs/{job_id}")
    def job_stop(job_id: str):
        find(job_id).stop = True
        return dict(ok=True)

    @app.get("/api/jobs/{job_id}/images/{name}")
    def job_image(job_id: str, name: str):
        data = find(job_id).images.get(name)
        if not data:
            raise HTTPException(404, "No such image.")
        return Response(data, media_type="image/png")

    second = desk.add_routes(app, submit, ocr, open_image, check_name, mode, key, MAX_UPLOAD)

    @app.get("/api/recorded")
    def recorded_list():
        return recorded.listing()

    def known(page_id):
        if page_id not in dict(recorded.SHOWN) or not page_id.startswith("P"):      # only pilot pages can be drawn again here
            raise HTTPException(404, "No such recorded page.")
        return recorded.case(page_id)

    @app.get("/api/recorded/{page_id}")
    def recorded_case(page_id: str):
        return known(page_id)[0]

    @app.get("/api/recorded/{page_id}/{which}")
    def recorded_image(page_id: str, which: str):
        _, page, crop = known(page_id)
        img = page if which == "page" else crop if which == "crop" else None
        if img is None:
            raise HTTPException(404, "No such image.")
        return Response(png_bytes(img), media_type="image/png")

    @app.get("/api/results")
    def results():
        return recorded.results()

    @app.get("/")
    def index():
        return FileResponse(HERE / "static" / "index.html")

    app.mount("/", StaticFiles(directory=HERE / "static"))
    return app


def main():
    import uvicorn
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    m = a.add_mutually_exclusive_group()
    m.add_argument("--live", action="store_true")
    m.add_argument("--stand-in", action="store_true")
    a.add_argument("--host", default="127.0.0.1")
    a.add_argument("--port", type=int, default=8000)
    a.add_argument("--key", help="access code people must have in the link: http://.../?key=CODE")
    a = a.parse_args()
    if a.live:
        def load(ocr):
            from yathavat.patram import REVISION, load_model
            return load_model(REVISION)
    else:
        def load(ocr):
            import standin
            return standin.make(ocr())
    app = create_app("live" if a.live else "standin" if a.stand_in else "recorded", load, key=a.key)
    print(f"Open http://{a.host}:{a.port}/" + (f"?key={a.key}" if a.key else ""), flush=True)
    uvicorn.run(app, host=a.host, port=a.port, log_level="warning")


if __name__ == "__main__":
    main()
