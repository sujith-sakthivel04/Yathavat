"""Version 2: alarms, photo quality, sense checks, whole forms, two documents, audit record and trick pages."""
import json
from datetime import date

import pytest
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from test_core import ev, page

from yathavat import audit, sense
from yathavat.checker import ABSTAIN, ACCEPT, REVIEW, alarms, decide_by, decide_final, explain_final
from yathavat.compare import compare, compare_forms, marked
from yathavat.form import check_form, plan
from yathavat.ocr import Box
from yathavat.pages import FONT_DIR
from yathavat.patram import Patram
from yathavat.pieces import cut
from yathavat.quality import measure, problems
from yathavat.text import look_alikes, odd_letters
from yathavat.tricks import trick_pages

TODAY = date(2026, 12, 25)


# ---- look-alike alarm
@pytest.mark.parametrize("answer,other,hit", [
    ("Harsa Raman", "Harsa Rarnan", True), ("KR-5279GZ", "KR-S279GZ", True), ("TS-500962", "TS-50O962", True), ("AB-10", "AB-I0", True),
    ("Harsa Raman", "Harsa Raman", False), ("Harsa Raman", "Horsa Roman", False),       # a plain misreading is not an alarm
    ("Anil Kumar", "Ani1 Kumar", False), ("Meena Iyer", "Meena lyer", False), ("14/08/2004", None, False),
])
def test_look_alikes(answer, other, hit):
    assert bool(look_alikes(answer, other)) == hit


@pytest.mark.parametrize("answer,hit", [("Malika lrfan", True), ("Malika Irfan", False), ("I Balan", False), ("Manoj l", True), ("AnIl Rao", True),
                                        ("Leela Lal", False), ("AB-1l3", True), ("laksmi rao", False)])
def test_odd_letters(answer, hit):
    assert bool(odd_letters(answer)) == hit


def test_alarms_only_ever_hold():
    assert decide_final(ev(second="LaksmiRao")) == (ACCEPT, "Laksmi Rao")
    risky = ev(page="Harsa Raman", ocr="Harsa Raman", second="Harsa Rarnan")
    assert decide_by(risky, "OCR")[0] == ACCEPT and decide_final(risky) == (REVIEW, None) and "look-alike" in explain_final(risky)[2][0]
    assert decide_final(ev(page="vidhya Balan", ocr="Vidhya Balan"))[0] == REVIEW
    assert decide_final(ev(ocr="LakshmiRao", second="Laksmi Rao"))[0] == REVIEW           # the second reader can't rescue a value
    assert decide_final(ev(page=None, location="blank", second="x"))[0] == ABSTAIN


# ---- photo quality
def test_quality():
    img, boxes = page([("Student Name", "Laksmi Devi")])
    b = boxes[-1]
    crop = lambda im: cut(im, (b.x0, b.y0, b.x1, b.y1))[0]
    assert problems(measure(crop(img))) == []
    assert any("blurry" in p for p in problems(measure(crop(img.filter(ImageFilter.GaussianBlur(9))))))
    faint = img.convert("L").point(lambda v: 200 + v // 8)
    assert any("light" in p for p in problems(measure(crop(faint)))) and problems(measure(Image.new("L", (80, 40), 255)))
    assert any("closer" in p for p in problems(measure(crop(img).resize((60, 9)))))
    bad = ev(quality=dict(height=30, contrast=200, blur=0.9))
    assert explain_final(bad)[0] == REVIEW and "blurry" in alarms(bad)[0]


def test_a_speck_before_the_value_does_not_crash():
    img = Image.new("L", (400, 80), 255)
    d = ImageDraw.Draw(img)
    d.rectangle((12, 40, 13, 40), fill=0)
    d.text((40, 60), "Annapurna", font=ImageFont.truetype(str(FONT_DIR / "DejaVuSerif.ttf"), 34), fill=0, anchor="ls")
    cut(img.filter(ImageFilter.GaussianBlur(1)), (10, 20, 260, 70))


# ---- sense checks
def test_dates():
    assert sense.check_date("31/02/2004", TODAY) and sense.check_date("14/08/2031", TODAY)
    assert not sense.check_date("29/02/2004", TODAY) and not sense.check_date("14 August 2004", TODAY)
    assert sense.across(dict(dob="14/08/2024", issue_date="14/08/2004"), TODAY) and not sense.across(dict(dob="14/08/2004", issue_date="14/08/2024"), TODAY)
    assert sense.across(dict(dob="01/01/1850"), TODAY)


def test_ids():
    assert not sense.check_id("9999 4105 7058", "Aadhaar No") and sense.check_id("9999 4105 7068", "Aadhaar No") and sense.check_id("1234", "Aadhaar No")
    assert not sense.check_id("27AAPFU0939F1ZV", "GSTIN") and sense.check_id("27AAPFU0939F1ZW", "GSTIN")
    assert not sense.check_id("ABCPE1234F", "PAN") and sense.check_id("ABCDE1234F", "PAN No")
    assert not sense.check_id("KT-40H310", "Registration No") and not sense.check_id("x", "Company")   # 'pan' inside a word is not a PAN


def test_every_single_digit_slip_in_an_aadhaar_number_is_caught():
    n = "999941057058"
    assert all(not sense.verhoeff_ok(n[:i] + d + n[i + 1:]) for i in range(12) for d in "0123456789" if d != n[i])


# ---- whole forms
ROWS = [("Student Name", "Laksmi Devi"), ("Parent Name", "Usha Rani"), ("Date of Birth", "31/02/2004"), ("Date of Issue", "12 June 2024")]


class FakeOcr:
    """Reads a drawn page perfectly, by matching the crop's size to the known boxes."""
    def __init__(self, rows, second=False):
        self.img, self.boxes = page(rows)
        self.sizes = {(b.x1 - b.x0, b.y1 - b.y0): b.text for b in self.boxes}

    def page(self, img):
        return self.boxes

    def line_scored(self, crop):
        w, h = crop.width - 12, crop.height - 12
        return self.sizes[min(self.sizes, key=lambda s: abs(s[0] - w) + abs(s[1] - h))].lstrip(": "), 1.0

    def line(self, crop):
        return self.line_scored(crop)[0]


def model(tmp_path, answers):
    """answers: {word in the prompt: reply}"""
    return Patram(tmp_path / "c.jsonl", tmp_path / "i", lambda path, q: (next(v for k, v in answers.items() if k in q.lower()), False))


GOOD = {"student name": "Laksmi Devi", "parent name": "Usha Rani", "date of birth": "31/02/2004", "date of issue": "12 June 2024"}


def test_whole_form(tmp_path):
    ocr = FakeOcr(ROWS)
    assert set(plan(ocr.boxes)) == {"student_name", "dob", "parent_name", "issue_date"}
    r = check_form(ocr.img, model(tmp_path, GOOD), ocr, ocr, today=TODAY)["fields"]
    assert all(x["outcome"] == ACCEPT for x in r.values())
    assert r["dob"]["value"] == "31/02/2004" and r["dob"]["warnings"] == ["31/02/2004 is not a real date"]      # warned, never changed


def test_a_swapped_field_is_explained(tmp_path):
    ocr = FakeOcr(ROWS)
    r = check_form(ocr.img, model(tmp_path, {**GOOD, "student name": "Usha Rani"}), ocr, ocr, today=TODAY)["fields"]
    assert r["student_name"]["outcome"] == REVIEW and r["student_name"]["value"] is None
    assert any("Parent Name" in x for x in r["student_name"]["reasons"]) and r["parent_name"]["outcome"] == ACCEPT


# ---- two documents
@pytest.mark.parametrize("a,b,result,why", [
    ("Laksmi Rao", "Laksmi Rao", "same", "identical"), ("Laksmi Rao", "Lakshmi Rao", "different", "one character"),
    ("14/08/2004", "14 August 2004", "different", "same date"), ("14/08/2004", "14/03/2004", "different", "different dates"),
    ("TS-500962", "TS-50O962", "different", "look-alike"), ("S. Rao", "S Rao", "different", "punctuation"), ("Asha Rao", "ASHA RAO", "different", "capital"),
])
def test_compare(a, b, result, why):
    r = compare((ACCEPT, a), (ACCEPT, b))
    assert r["result"] == result and why in r["why"]


def test_compare_never_guesses():
    assert compare((REVIEW, None), (ACCEPT, "Asha"))["result"] == "person" and compare((ABSTAIN, None), (ACCEPT, "Asha"))["result"] == "person"
    r = compare((ACCEPT, "Laksmi Rao"), (ACCEPT, "Lakshmi Rao"))
    assert marked("Lakshmi Rao", [m[2:] for m in r["marks"]]) == "Laks[h]mi Rao"


def test_command_line(tmp_path, capsys, monkeypatch):
    from yathavat.__main__ import main
    ocr = FakeOcr(ROWS)
    ocr.img.save(tmp_path / "a.png")
    ocr.img.save(tmp_path / "a.pdf", resolution=200)
    kit = (model(tmp_path, GOOD), ocr, ocr)
    log = str(tmp_path / "audit.jsonl")
    assert main(["check", str(tmp_path / "a.png"), str(tmp_path / "a.pdf"), "--audit", log], kit) == 0
    out = capsys.readouterr().out
    assert "a.pdf page 1" in out and "Laksmi Devi" in out and "0 value(s) need a person" in out
    assert main(["verify", log]) == 0 and "8 entries" in capsys.readouterr().out
    assert main(["compare", str(tmp_path / "a.png"), str(tmp_path / "a.png")], kit) == 0 and "identical" in capsys.readouterr().out


def test_compare_forms_covers_fields_on_either_page():
    side = lambda **v: dict(fields={k: dict(outcome=ACCEPT, value=x) for k, x in v.items()})
    r = compare_forms(side(dob="14/08/2004", student_name="Asha"), side(student_name="Asha"))
    assert r["student_name"]["result"] == "same" and r["dob"]["result"] == "person"


# ---- audit record
def entry(value="Asha"):
    return dict(outcome=ACCEPT, value=value, reasons=[], warnings=[], label=None, evidence=dict(page=value, ocr=value, second=value, box=(1, 2, 3, 4)))


def test_audit(tmp_path):
    p = tmp_path / "log" / "a.jsonl"
    log = audit.AuditLog(p)
    for v in ("Asha", "यथावत", "Ravi"):
        log.decision(b"page", "student_name", entry(v), "abc", "patram@1")
    log = audit.AuditLog(p)                                         # reopened, and still in one chain
    log.person(2, "confirmed", "clerk 1")
    assert audit.verify(p, log.head)[0] and log.count == 4
    with pytest.raises(ValueError):
        log.person(2, "Yathavath", "clerk 1")
    lines = p.read_text(encoding="utf-8").splitlines()
    for broken in ([lines[0].replace("Asha", "Usha")] + lines[1:], lines[:1] + lines[2:], [lines[1], lines[0]] + lines[2:], lines[:2] + ["not json"]):
        p.write_text("\n".join(broken) + "\n", encoding="utf-8")
        assert not audit.verify(p)[0]
        with pytest.raises(RuntimeError):
            audit.AuditLog(p)
    p.write_text("\n".join(lines[:-1]) + "\n", encoding="utf-8")       # the end cut off: only the noted fingerprint shows it
    assert audit.verify(p)[0] and not audit.verify(p, json.loads(lines[-1])["hash"])[0]


# ---- trick pages
def test_trick_pages_are_fixed_and_new():
    from yathavat.pages import DECOY_PAIRS, NAME_PAIRS
    recs = [p for p, _ in trick_pages()]
    names = {p["expected"] for p in recs}
    assert len(recs) == len(names) == 24 and not names & ({n for x in NAME_PAIRS for n in x[:2]} | {n for x in DECOY_PAIRS for n in x})
    assert len({p["trick"] for p in recs}) == 4


def test_one_bad_page_does_not_end_the_run(tmp_path):
    from yathavat.run import evaluate

    class Broken(FakeOcr):
        def line_scored(self, crop):
            raise ValueError("bad crop")
    ocr = Broken(ROWS)
    recs = [(dict(page_id=f"X{i}", pair=i, kind="trick", trick="order", field="student_name", expected="Laksmi Devi", twin_expected=None, true_box=None), ocr.img) for i in range(3)]
    s = evaluate(recs, model(tmp_path, {"": "Laksmi Devi"}), ocr, ocr, tmp_path)
    assert s[6]["job_error"] == 3 and s[6]["accept"] == 0 and s[2]["accept"] == 3


# ---- benchmark boxes
def test_box_format_is_found_from_the_print(tmp_path):
    from yathavat import chaos
    from yathavat.ocr import OcrReader
    ocr, f, words = OcrReader(), ImageFont.truetype(str(FONT_DIR / "DejaVuSerif.ttf"), 22), []
    for i, w in enumerate(["qarticipant", "leraning", "netwrok", "sampel", "resutls", "obsevred"]):
        img = Image.new("RGB", (900, 420), "white")
        d, at = ImageDraw.Draw(img), (180 + 60 * i, 90 + 35 * i)
        d.text((40, at[1] - 40), "a line of other words above it, and more of the page", font=f, fill="black")
        d.text(at, w, font=f, fill="black")
        img.save(tmp_path / f"{i}.png")
        words.append((dict(image=f"{i}.png", ocr_ans=w), d.textbbox(at, w, font=f)))
    write = {"corners": lambda x, y, u, v: [x, y, u, v], "corner and size": lambda x, y, u, v: [x, y, u - x, v - y],
             "corners in thousandths": lambda x, y, u, v: [x / .9, y / .42, u / .9, v / .42],
             "corner and size in thousandths": lambda x, y, u, v: [x / .9, y / .42, (u - x) / .9, (v - y) / .42],
             "corners, up first": lambda x, y, u, v: [y, x, v, u]}
    assert set(write) == set(chaos.FORMATS)
    for form, put in write.items():
        assert chaos.box_format(tmp_path, [dict(w, bbox=put(*b)) for w, b in words], ocr) == form
    with pytest.raises(RuntimeError):
        chaos.box_format(tmp_path, [dict(w, bbox=[1, 1, 30, 30]) for w, b in words], ocr)
    assert chaos.place([50, 60, 40, 20], "corners", (900, 420)) is None                  # the box that ended the first run
