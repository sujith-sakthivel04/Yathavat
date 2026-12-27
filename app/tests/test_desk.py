import base64
import csv
import io
import json
import subprocess
import sys
from pathlib import Path

import pytest

sys.path[:0] = [str(Path(__file__).parents[1]), str(Path(__file__).parent)]
import server  # noqa: F401  puts the checker on the path
import desk
import make_desk
import recorded
from fastapi.testclient import TestClient
from PIL import Image
from test_app import UI, finish, ocr, png, start  # noqa: F401
from yathavat import audit
from yathavat.pages import draw_page
from yathavat.run import code_hash

PAGE = dict(make_desk.PRESS, student="Laksmi Narayan", parent="Usha Rani", dob="14/08/2004", reg="NV-48210", issue="12/06/2024", font=0)
KEYS = {"student name": "student", "date of birth": "dob", "registration number": "reg", "Parent Name": "parent", "Date of Issue": "issue"}


def answers(**change):
    truth = dict(PAGE, **change)
    return lambda path, prompt: (next(truth[k] for lab, k in KEYS.items() if f"Copy the {lab} exactly" in prompt) or "NOT_FOUND", False)


def upload(c, page, **data):
    return finish(c, c.post("/api/desk/form", files={"file": ("a.png", png(page))}, data=data))


def entries(job):
    """The record a browser would build from a finished job."""
    log, last = [], audit.START
    for n, f in enumerate(job["sheet"]["fields"], 1):
        e = dict(f["record"], number=n, time="2026-12-25T10:00:00+00:00", previous=last)
        e["hash"] = last = audit.fingerprint(e)
        log.append(e)
    return log


text = lambda log: "".join(json.dumps(e, ensure_ascii=False) + "\n" for e in log)


def rebuild(log):
    last = audit.START
    for n, e in enumerate(log, 1):
        e.update(number=n, previous=last)
        e["hash"] = last = audit.fingerprint(e)
    return log


def test_the_checker_is_the_frozen_one():
    assert code_hash() == "a361d93eeefe"


def test_whole_form_with_one_changed_letter():
    asked = []
    read = answers(student="Lakshmi Narayan")
    c = start(lambda p, q: (asked.append(q), read(p, q))[1])
    s = upload(c, draw_page(PAGE)[0])["sheet"]
    got = {f["key"]: f for f in s["fields"]}
    assert [f["key"] for f in s["fields"]] == ["reg_no", "student_name", "parent_name", "dob", "issue_date"] and len(asked) == 5      # top to bottom, one read each
    assert got["student_name"]["outcome"] == "review" and got["student_name"]["value"] is None and got["student_name"]["doubt"]
    assert {k: f["value"] for k, f in got.items() if f["outcome"] == "accept"} == dict(reg_no="NV-48210", parent_name="Usha Rani", dob="14/08/2004", issue_date="12/06/2024")
    assert all(f["record"]["outcome"] == f["outcome"] and f["record"]["source"] == "standin" for f in s["fields"])


def test_an_empty_line_is_not_printed_and_is_marked_at_its_label():
    f = upload(start(answers(student="")), draw_page(dict(PAGE, student=""))[0])["sheet"]["fields"][1]
    assert f["key"] == "student_name" and f["outcome"] == "abstain" and f["box"] is None and f["near"]


def test_extra_labels_and_bad_input():
    c = start(lambda p, q: ("Plot 18, Lake Road", False) if "Copy the Address" in q else answers()(p, q))
    s = upload(c, draw_page(PAGE)[0], labels="Address, ")["sheet"]
    assert [f["value"] for f in s["fields"] if f["key"] == "Address"] == ["Plot 18, Lake Road"]
    send = lambda **d: c.post("/api/desk/form", files={"file": ("a.png", png(draw_page(PAGE)[0]))}, data=d).status_code
    assert send(labels="a,b,c,d") == 400
    assert c.post("/api/desk/form", files={"file": ("a.png", b"no")}).status_code == 400


def test_a_failed_read_is_not_an_answer():
    def boom(path, prompt):
        raise RuntimeError("out of quota")
    s = upload(start(boom), draw_page(PAGE)[0])["sheet"]
    assert {f["outcome"] for f in s["fields"]} == {"job_error"} and not any(f["value"] for f in s["fields"])


def test_a_faded_page_asks_for_a_better_photo():
    s = upload(start(answers()), desk.fade(draw_page(PAGE)[0], 10))["sheet"]
    assert s["photo"] and {f["outcome"] for f in s["fields"]} == {"review"}


def test_a_photo_is_checked_without_patram(monkeypatch):
    def never(*a):
        raise AssertionError("Patram was asked")
    page = draw_page(PAGE)[0]
    recorded_only = TestClient(server.create_app("recorded"))
    for c in (start(never), recorded_only):
        send = lambda img: c.post("/api/desk/photo", files={"file": ("a.png", png(img))}).json()
        good = send(page)
        assert good["verdict"] == "good" and len(good["fields"]) == 5 and not good["tips"] and good["image"].startswith("data:image/jpeg")
        faint = send(desk.fade(page, 10))
        assert faint["verdict"] == "again" and faint["tips"]
        assert send(Image.new("RGB", (900, 900), "white"))["verdict"] == "again"
        assert c.post("/api/desk/photo", files={"file": ("a.png", b"no")}).status_code == 400
    small = page.copy()
    y = next(f["box"][1] for f in good["fields"] if f["key"] == "issue_date")
    small.paste(desk.fade(page.crop((0, y - 12, page.width, y + 40)), 10), (0, y - 12))
    r = send(small)
    assert r["verdict"] == "partly" and [f["key"] for f in r["fields"] if f["problems"]] == ["issue_date"]


def pdf(*pages):
    b = io.BytesIO()
    pages[0].save(b, "PDF", save_all=True, append_images=pages[1:], resolution=150)
    return b.getvalue()


def test_a_pdf_becomes_pages_that_can_be_checked():
    c = start(answers())
    send = lambda data: c.post("/api/desk/pages", files={"file": ("a.pdf", data)})
    page = draw_page(PAGE)[0]
    pages = [base64.b64decode(p) for p in send(pdf(page, page)).json()["pages"]]
    assert len(pages) == 2
    post = lambda **d: c.post("/api/desk/form", files={"file": ("a.png", pages[1])}, data=d)
    f = finish(c, post(only="student_name"))["sheet"]["fields"]
    assert [(x["key"], x["outcome"], x["value"]) for x in f] == [("student_name", "accept", "Laksmi Narayan")]
    assert post(only="dob").status_code == 400
    assert send(b"%PDF-1.4 broken").status_code == 400 and send(pdf(*[Image.new("RGB", (40, 40))] * 21)).status_code == 400
    assert send(b"0" * (10 * 2**20 + 1)).status_code == 413


def test_an_impossible_date_is_accepted_as_printed_with_a_warning():
    s = next(s for s in json.loads(make_desk.FILE.read_text(encoding="utf-8"))["sheets"] if s["id"] == "odd")
    f = next(f for f in s["fields"] if f["key"] == "dob")
    assert (f["outcome"], f["value"]) == ("accept", "31/02/2005") and any("not a real date" in w or "date" in w for w in f["warnings"] + f["record"]["warnings"])


def test_compare_shows_the_letter_that_differs():
    reads = iter(["NV-48210", "Laksmi Narayan", "Usha Rani", "14/08/2004", "Lakshmi Narayan", "14/08/2004", "Usha Rani", "NV-48210"])
    c = start(lambda p, q: (next(reads), False))
    cert = make_desk.certificate("Lakshmi Narayan", "14/08/2004", "NV-48210", "Usha Rani")
    j = finish(c, c.post("/api/desk/compare", files={"first": ("a.png", png(draw_page(PAGE)[0])), "second": ("b.png", png(cert))}))
    got = {r["key"]: r for r in j["rows"]}
    assert got["student_name"]["result"] == "different" and got["student_name"]["marks"] == [[4, 4, 4, 5]] and got["dob"]["result"] == "same"
    assert j["alone"] == ["Date of issue"] and len(got) == 4


def test_trying_to_fool_it():
    c = start(lambda p, q: ("Rakesh Bedi", False))
    ask = lambda **k: c.post("/api/desk/fool", json=dict(dict(name="Laksmi Narayan", trick="order", wrong="Rakesh Bedi"), **k))
    j = finish(c, ask())
    f = j["sheet"]["fields"][0]
    assert f["answer"] == "Rakesh Bedi" and f["outcome"] == "review" and f["value"] is None
    f = finish(c, ask(trick="none", blur=10, faint=10))["sheet"]["fields"][0]        # nothing can be read, not even the label
    assert f["outcome"] == "review" and f["value"] is None
    for bad in (dict(name="राम"), dict(trick="x"), dict(wrong="Laksmi Narayan"), dict(wrong=""), dict(trick="own", text="é" * 5), dict(trick="own", text="")):
        assert ask(**bad).status_code == 400, bad
    assert ask(blur=99).status_code == 422


def test_the_record_and_its_seal():
    c = start(answers(student="Lakshmi Narayan"))
    log = entries(upload(c, draw_page(PAGE)[0]))
    check = lambda t, **k: c.post("/api/desk/verify", json=dict(record=t, **k)).json()
    r = check(text(log))
    assert r["ok"] and r["sealed"] == 5 and not r["unsealed"] and r["head"] == log[-1]["hash"]
    assert check(text(log), head=log[-1]["hash"])["ok"] and not check(text(log[:-1]), head=log[-1]["hash"])["ok"]           # cut from the end
    edited = json.loads(json.dumps(log))
    edited[2]["value"] = "Usha Rano"
    assert not check(text(edited))["ok"]
    r = check(text(rebuild(edited)))                                               # every fingerprint made again: only the seal catches it
    assert r["ok"] and r["unsealed"] == [3]
    edited[2]["source"] = "live"
    assert check(text(rebuild(edited)))["unsealed"] == [3]
    for junk in ("", "[]\n", "5\n", "null\n", "{}\n", "\u2028"):
        assert c.post("/api/desk/verify", json=dict(record=junk)).status_code == 200
        assert junk == "" or not check(junk)["ok"]


def test_seals_survive_a_restart_only_with_an_access_code():
    body = dict(type="decision", value="x")
    one, two = (start(answers(), key="abc") for _ in range(2))
    log = entries(finish_with_key(one))
    r = two.post("/api/desk/verify", json=dict(record=text(log)), headers={"x-key": "abc"}).json()
    assert r["sealed"] == len(log) and desk.seal(body, b"1") != desk.seal(body, b"2")
    assert two.post("/api/desk/verify", json=dict(record="")).status_code == 401


def finish_with_key(c):
    c.headers["x-key"] = "abc"
    j = upload(c, draw_page(PAGE)[0])
    del c.headers["x-key"]
    return j


def test_ready_examples_are_labelled_and_never_accept_a_wrong_value():
    d = json.loads(make_desk.FILE.read_text(encoding="utf-8"))
    pages = {p["page_id"]: p for p in make_desk.make_pairs()}
    final = {e["page_id"]: e["page"] for e in json.loads((make_desk.HERE / "data" / "tricks" / "evidence.json").read_text(encoding="utf-8"))}
    said = {s["id"]: final[s["name"].split()[-1]] for t in d["fools"] if t.get("run") == "final run" for s in [t["sheet"]]}
    assert len(said) == 4
    for s in [*d["sheets"], *d["stacks"][0]["sheets"], *[s for c in d["compares"] for s in c["sheets"]], *[f["sheet"] for f in d["fools"]]]:
        assert (make_desk.HERE / "static" / s["image"]).exists()
        for f in s["fields"]:
            assert f["from"] in ("recorded", "example") and f["record"]["source"] == f["from"] and f["record"]["code"] == "a361d93eeefe" and "seal" not in f["record"]
            assert not f.get("image") or (make_desk.HERE / "static" / f["image"]).exists()
            if f["from"] == "recorded":                                         # really what Patram returned
                assert f["key"] == "student_name" and f["answer"] == (said[s["id"]] if s["id"] in said else recorded._saved()[s["id"]][1].page)
            if s["id"] in pages and f["outcome"] == "accept":
                assert f["value"] == pages[s["id"]][make_desk.ROWS[f["key"]][0]]
    stack = d["stacks"][0]["sheets"]                                             # the first 24 pages of the run, none left out
    assert [s["id"] for s in stack] == sorted(pages)[:24] and all(s["printed"] == pages[s["id"]]["student"] for s in stack)
    assert all((f["answer"] == s["printed"]) == (f["outcome"] == "accept") for s in stack for f in s["fields"])
    for t in d["fools"]:
        f = t["sheet"]["fields"][0]
        assert f["outcome"] != "accept" or f["value"] == t["printed"]


@pytest.mark.skipif(not (UI / "node_modules").exists(), reason="run npm install in ui/ first")
def test_the_browser_record_and_spreadsheets_match_python(tmp_path):
    """The record, the CSV and the Excel file are made in the browser, so Python reads them back here."""
    done = subprocess.run(["node", "desk.test.mjs", str(tmp_path)], cwd=UI, capture_output=True, text=True, encoding="utf-8", timeout=60)
    assert done.returncode == 0, done.stdout + done.stderr
    ok, why, head, n = audit.verify(tmp_path / "record.jsonl")
    assert ok and n == 5 and head == (tmp_path / "head.txt").read_text(), why
    assert not audit.verify(tmp_path / "tampered.jsonl")[0]
    rows = list(csv.reader(io.StringIO((tmp_path / "values.csv").read_text(encoding="utf-8-sig"), newline="")))
    openpyxl = pytest.importorskip("openpyxl")
    sheet = [[c if c is not None else "" for c in r] for r in openpyxl.load_workbook(tmp_path / "values.xlsx")["Values"].iter_rows(values_only=True)]
    assert sheet[0] == rows[0] and [r[2] for r in sheet[1:]] == ["007", "=1+1", "Rakshit"] and [r[2] for r in rows[1:]] == ["007", "(starts with a formula sign, see the Excel file)", "Rakshit"]
    assert sheet[3][3] == "Confirmed by a person" and sheet[1][3] == "Accepted"


def test_marks_differ_only_holds_what_the_print_contradicts():
    from sheet import guard, marks_differ
    for a, b in [("2,945.00", "2,945.00"), ("14/08/2026", "14/08/2026"), ("NV-86990", "NV-86990"), ("S. Rao", "S Rao"), ("Rakhit Sharma", "RakhitSharma"), ("Anne-Marie D'Souza", "Anne-Marie D\u2019Souza"), ("12 July 2026", "12July2026")]:
        assert marks_differ(a, b) is None, (a, b)
    for a, b in [("29,450.0", "2,945.00"), ("1,250.50", "-1,250.50"), ("125", "12.5%"), ("1/23", "12/3"), ("14-08-2026", "14/08/2026"), ("+91 9845012345", "+91 98450 12345"), ("Anne Marie", "Anne-Marie"), ("Rak\u200bhit", "Rakhit"), ("\u202eRakhit", "Rakhit")]:
        assert marks_differ(a, b), (a, b)
    held = guard(dict(fields=dict(x=dict(outcome="review", value=None, reasons=["y"], warnings=[], evidence=dict(page="a", ocr="b")))))
    assert held["fields"]["x"]["outcome"] == "review" and held["fields"]["x"]["reasons"] == ["y"]
