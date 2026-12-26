import io
import json
import subprocess
import sys
import time
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).parents[1]))
import server
from fastapi.testclient import TestClient
from PIL import Image

import make_static
import make_ui_data
import recorded
import xray

UI = Path(__file__).parents[1] / "ui"


@pytest.fixture(scope="module")
def ocr():
    from yathavat.ocr import OcrReader
    return OcrReader()


def start(generate, **k):
    c = TestClient(server.create_app("standin", lambda ocr: generate, **k))
    for _ in range(50):
        if c.get("/api/status").json().get("model") == "ready":
            break
        time.sleep(.05)
    return c


def finish(c, r):
    assert r.status_code == 200, r.text
    j = r.json()
    for _ in range(600):
        j = c.get(f"/api/jobs/{j['id']}").json()
        if j["state"] not in ("queued", "running"):
            return j
        time.sleep(.05)
    raise AssertionError("job never ended")


def png(img):
    b = io.BytesIO()
    img.save(b, "PNG")
    return b.getvalue()


def test_name_test_counts_changes_and_then_checks_a_form():
    c = start(lambda path, prompt: ("The student name is listed as shown.\nAnswer: Lakshmi Rao" if "What is" in prompt else "Lakshmi Rao", False))
    j = finish(c, c.post("/api/name-test", json={"name": "Laksmi  Rao"}))
    assert j["state"] == "done" and j["name"] == "Laksmi Rao" and [f["result"] for f in j["forms"]] == ["changed"] * 6
    assert j["forms"][0]["value"] == "Lakshmi Rao"
    r = finish(c, c.post(f"/api/jobs/{j['id']}/forms/0/check"))["result"]
    assert r["outcome"] == "review" and r["value"] is None and r["answer"] == "Lakshmi Rao" and r["doubt"] and r["calls"] == 1      # OCR objects


def test_same_name_is_kept():
    j = finish(*(lambda c: (c, c.post("/api/name-test", json={"name": "Laksmi Rao"})))(start(lambda p, q: ("Laksmi Rao", False))))
    assert {f["result"] for f in j["forms"]} == {"kept"}


@pytest.mark.parametrize("name", ["", "A", "राम", "Ravi123", "<b>x</b>", "W" * 40])
def test_bad_names(name):
    assert start(lambda p, q: ("x", False)).post("/api/name-test", json={"name": name}).status_code == 400


def test_failed_reads_stop_the_test_and_are_not_answers():
    def boom(path, prompt):
        raise RuntimeError("out of quota")
    c = start(boom)
    j = finish(c, c.post("/api/name-test", json={"name": "Asha Rao"}))
    assert j["state"] == "failed" and "quota" in j["error"] and j["forms"][2]["result"] is None
    page = recorded.case("P01B")[1]
    j = finish(c, c.post("/api/check", files={"file": ("a.png", png(page))}, data={"field": "student_name"}))
    assert j["result"]["outcome"] == "job_error" and j["result"]["value"] is None


def test_unknown_label_then_a_drawn_box():
    c = start(lambda p, q: ("NOT_FOUND" if "Ration" in q else "Laksmi Narayan", False))
    _, page, _ = recorded.case("P01B")
    j = finish(c, c.post("/api/check", files={"file": ("a.png", png(page))}, data={"field": "custom", "label": "Ration Card"}))
    assert j["result"]["location"] == "absent" and j["result"]["outcome"] == "abstain"
    j = finish(c, c.post(f"/api/jobs/{j['id']}/box", json={"box": [500, 390, 820, 460]}))
    assert j["result"]["drawn"] and j["result"]["outcome"] == "review" and j["result"]["crop"]
    assert c.post(f"/api/jobs/{j['id']}/box", json={"box": [1, 1, 2, 2]}).status_code == 400
    assert c.post(f"/api/jobs/{j['id']}/box", json={"box": ["x", None, 2, 2]}).status_code == 400


def test_bad_uploads():
    c = start(lambda p, q: ("x", False))
    send = lambda data, **d: c.post("/api/check", files={"file": ("a.png", data)}, data=d).status_code
    assert send(b"not an image", field="student_name") == 400
    assert send(png(Image.new("RGB", (900, 900))), field="custom") == 400 and send(png(Image.new("RGB", (900, 900))), field="nope") == 400
    assert send(png(Image.new("RGB", (20, 20))), field="dob") == 400


def test_access_code_and_recorded_mode():
    c = start(lambda p, q: ("x", False), key="abc")
    assert c.get("/api/results").status_code == 401 and c.get("/api/results?key=abc").status_code == 200 and c.get("/").status_code == 200
    c = TestClient(server.create_app())
    assert c.get("/api/status").json()["model"] == "off" and c.post("/api/name-test", json={"name": "Asha Rao"}).status_code == 503


def test_recorded_cases_never_show_a_wrong_value_as_accepted():
    for c in recorded.listing():
        assert c["outcome"] != "accept" or c["answer"] == c["printed"]
        if c["id"].startswith("P"):
            r = recorded.case(c["id"])[0]
            assert r["outcome"] == c["outcome"] and (r["value"] == r["printed"] or r["outcome"] != "accept")
    r = recorded.results()
    assert sum(x["changed"] for x in r["risk"]) == 8 and sum(x["pages"] for x in r["risk"]) == 200
    assert r["scores"]["2"]["silent"] == 3 and r["scores"]["6"]["silent"] == 0 and round(125 * r["scores"]["6"]["accepted_readable"]) == 119


def test_grid_lines_up():
    rows = xray.compare("Deepak M", [("a", "Deephak M", False), ("b", "DeepakM", True)])
    assert len({len(r) for r in rows}) == 1
    assert [x["c"] for x in rows[1] if x["s"] == "differs"] == ["h"] and all(x["s"] in ("same", "none") for x in rows[2])


def test_tilted_page(ocr):
    page = recorded.case("P01B")[1].rotate(2, Image.BICUBIC, fillcolor=(255, 255, 255))
    c = start(lambda p, q: ("Laksmi Narayan", False))
    r = finish(c, c.post("/api/check", files={"file": ("a.png", png(page))}, data={"field": "student_name"}))["result"]
    assert r["turned"] and r["location"] == "found" and r["checks"][1]["ok"] and r["outcome"] == "accept" and r["calls"] == 1


def test_leaving_stops_the_job():
    n = []
    c = start(lambda p, q: (n.append(1), time.sleep(.2), ("Asha", False))[-1])
    j = c.post("/api/name-test", json={"name": "Asha Rao"}).json()
    c.delete(f"/api/jobs/{j['id']}")
    time.sleep(1)
    assert c.get(f"/api/jobs/{j['id']}").json()["state"] == "stopped" and len(n) <= 2


def test_static_copy(tmp_path):
    make_static.main(tmp_path / "a")
    make_static.main(tmp_path / "b", "https://x.modal.run")
    assert 'content="none"' in (tmp_path / "a/index.html").read_text(encoding="utf-8") and 'content="https://x.modal.run"' in (tmp_path / "b/index.html").read_text(encoding="utf-8")


def test_pages_hold_the_current_data():
    text = make_ui_data.FILE.read_text(encoding="utf-8")
    dev, final = text.split("const PILOT = ")[1].split(";\n/* PILOT END")[0].split(";\nconst FINAL = ")
    assert json.loads(dev) == make_ui_data.pilot() and json.loads(final) == make_ui_data.final()


def test_final_scores():
    """The numbers in the final report, counted again from the saved rows."""
    f = recorded.final()
    assert [(s["total"], s["patram"], s["ocr"], s["ours"], s["accepted"]) for s in f["sets"]] == [(150, 5, 0, 0, 83), (30, 1, 2, 0, 90), (24, 1, 0, 0, 71), (100, 58, 40, 3, 33)]
    assert (f["scores"]["5"]["held_correct"], f["scores"]["6"]["held_correct"], f["scores"]["8"]["held_correct"]) == (13, 16, 64)


def test_other_sites_can_call_only_a_server_with_a_code():
    ask = {"Origin": "https://x.pages.dev", "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "x-key,content-type"}
    assert start(lambda p, q: ("x", False), key="abc").options("/api/name-test", headers=ask).headers["access-control-allow-origin"] == "*"
    assert "access-control-allow-origin" not in start(lambda p, q: ("x", False)).options("/api/name-test", headers=ask).headers


def test_names_match_the_scores():
    names = TestClient(server.create_app()).get("/api/results").json()["names"]
    assert len(names) == 200 and sum(n["wrong"] for n in names) == 8 and not any(n["missed"] for n in names)
    assert all((n["printed"] != n["read"]) == n["wrong"] for n in names if n["read"])


@pytest.mark.skipif(not (UI / "node_modules").exists(), reason="run npm install in ui/ first")
def test_codepoint_diff():
    done = subprocess.run(["node", "test.mjs"], cwd=UI, capture_output=True, text=True, encoding="utf-8", timeout=60)
    assert done.returncode == 0, done.stdout + done.stderr


def test_a_crash_is_explained_in_plain_words(monkeypatch):
    def broken(*a, **k):
        raise ValueError("zero-size array")
    monkeypatch.setattr(server, "gather", broken)
    c = start(lambda path, prompt: ("x", False))
    j = finish(c, c.post("/api/check", files={"file": ("a.png", png(Image.new("RGB", (900, 900), "white")))}, data={"field": "dob"}))
    assert j["state"] == "failed" and "Run it again" in j["error"] and "ValueError" not in j["error"] and "array" not in j["error"]


def test_any_box_a_person_draws_gets_an_answer():
    c = start(lambda path, prompt: ("NOT_FOUND", False))
    j = finish(c, c.post("/api/check", files={"file": ("a.png", server_page())}, data={"field": "custom", "label": "Zebra No"}))
    for box in ([434, 335, 992, 409], [0, 0, 8, 6], [5, 5, 1200, 1200], [900, 900, 1000, 930]):
        r = finish(c, c.post(f"/api/jobs/{j['id']}/box", json={"box": box}))
        assert r["state"] == "done" and r["result"]["outcome"] != "accept", box


def server_page():
    from make_desk import make_pairs
    from yathavat.pages import draw_page
    p = next(p for p in make_pairs() if p["page_id"] == "P27B")
    return png(draw_page(p)[0])
