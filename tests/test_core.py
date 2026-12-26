import pytest
from PIL import Image, ImageDraw, ImageFont

from yathavat.checker import ABSTAIN, ACCEPT, JOB_ERROR, REVIEW, Evidence, decide
from yathavat.locate import locate
from yathavat.metrics import summarise
from yathavat.ocr import Box
from yathavat.pages import FONT_DIR, pilot_pages
from yathavat.patram import Patram, prompts
from yathavat.pieces import cut, fits, misfits
from yathavat.text import clean, is_correct, ocr_agrees


@pytest.mark.parametrize("raw,want", [
    ("Laksmi Rao", "Laksmi Rao"),
    ('The student name is listed in the document under the "Student Name" field.\nAnswer: Haris Shetty', "Haris Shetty"),
    ("The student name is listed in the document as **Dikha Singh**.", "Dikha Singh"),
    ("The date of birth is 14/08/2004.", "14/08/2004"),
    ("NOT_FOUND", None), ("The document doesn't actually list a student name.", None), ("None", None), ("", None),
])
def test_clean(raw, want):
    assert clean(raw) == want


def ev(**k):
    base = dict(page="Laksmi Rao", location="found", box=(0, 0, 1, 1), isolated="Laksmi Rao", ocr="LaksmiRao")
    return Evidence(**{**base, **k})


@pytest.mark.parametrize("e,want", [
    (ev(), ACCEPT),
    (ev(isolated="Lakshmi Rao"), REVIEW),
    (ev(ocr="LakshmiRao"), REVIEW),
    (ev(ocr=None), REVIEW),
    (ev(misfits=[0], piece_reads=["ksmi"]), REVIEW),
    (ev(location="absent", box=None), REVIEW),          # Patram invented a value
    (ev(location="ambiguous", box=None), REVIEW),
    (ev(page=None), REVIEW),                            # something is printed, Patram missed it
    (ev(page=None, location="blank"), ABSTAIN),
    (ev(page=None, isolated=None, ocr=None), ABSTAIN),
    (ev(errors=["page: cut_off"]), JOB_ERROR),
])
def test_decide(e, want):
    outcome, value, _ = decide(e)
    assert outcome == want and (value == "Laksmi Rao" if want == ACCEPT else value is None)


def test_system5_ignores_pieces():
    e = ev(misfits=[0], piece_reads=["ksmi"], errors=["piece 1: cut_off"])
    assert decide(e, use_pieces=False)[0] == ACCEPT and decide(e)[0] == JOB_ERROR


def test_pieces_catch_every_one_letter_change():
    """With perfect piece reading, the printed name passes and its one-letter twin is always flagged."""
    pages = [(p, img) for p, img in pilot_pages() if p["kind"] in ("name", "date")]
    twin = {p["page_id"]: p["expected"] for p, _ in pages}
    for p, img in pages:
        reg = ["DejaVuSans.ttf", "DejaVuSerif.ttf", "STIXGeneral.ttf"][p["font"]]
        f, v, box = ImageFont.truetype(str(FONT_DIR / reg), 38), p["expected"], p["true_box"]
        _, n, ps = cut(img, box, digits=p["kind"] == "date")
        off = 510 - (box[0] - 6)
        mid = [off + (f.getlength(v[:i]) + f.getlength(v[:i + 1])) / 2 for i in range(len(v))]
        reads = ["".join(c for c, m in zip(v, mid) if c != " " and q.span[0] <= m < q.span[1]) for q in ps]
        other = twin[p["page_id"][:-1] + ("B" if p["side"] == "A" else "A")]
        assert n == len(v.split()), v
        assert not misfits(v, n, ps, reads), (v, reads)
        assert misfits(other, n, ps, reads), (v, other, reads)


def test_capital_i_and_small_l():
    assert decide(ev(page="Meena Iyer", isolated="Meena lyer", ocr="Meenalyer"))[0] == ACCEPT
    assert fits("lye", "Iyer", True, False) and not fits("Laksi", "Laksl", True, True)
    assert not is_correct("Meenalyer", "Meena Iyer", ignore_spacing=True)     # scoring stays strict


def test_no_ocr_diagnostic():
    assert decide(ev(ocr="LakshmiRao"), use_ocr=False)[0] == ACCEPT


def test_blurred_letters_are_still_split():
    """Joined letters must not leave a long word whole, because then nothing is hidden."""
    from PIL import ImageFilter
    img = Image.new("L", (700, 120), 255)
    ImageDraw.Draw(img).text((30, 30), "Bhuvanaksharaya", font=ImageFont.truetype(str(FONT_DIR / "DejaVuSans.ttf"), 38), fill=0)
    _, n, ps = cut(img.filter(ImageFilter.GaussianBlur(3)), (30, 30, 380, 75))
    assert n == 1 and len(ps) >= 3 and all(p.hidden for p in ps)
    block = Image.new("L", (300, 80), 255)
    ImageDraw.Draw(block).rectangle((20, 20, 260, 50), fill=0)               # one solid smear
    _, n, ps = cut(block, (20, 20, 261, 51))
    assert misfits("Bhuvana", n, ps, ["Bhuvana"] * len(ps))


def test_fits_checks_word_ends():
    assert fits("ayan", "Narayan", False, True) and not fits("ayan", "Narayann", False, True) and not fits(None, "Rao", True, True)


def page(rows, x=400):
    img = Image.new("RGB", (900, 700), "white")
    d, f, boxes = ImageDraw.Draw(img), ImageFont.truetype(str(FONT_DIR / "DejaVuSans.ttf"), 32), []
    for i, (label, value) in enumerate(rows):
        y = 60 + i * 90
        for text, left in ((label, 60), (value, x)):
            if text:
                b = d.textbbox((left, y), text, font=f)
                d.text((left, y), text, font=f, fill="black")
                boxes.append(Box(*map(int, b), text, 1.0))
    return img, boxes


def test_locate():
    got = locate(*page([("Parent Name", "Lakshmi Devi"), ("Student Name", ": Laksmi Devi")]), "student_name")
    assert got.status == "found" and got.box[1] > 140 and got.box[0] > 405          # right row, colon dropped
    assert locate(*page([("Parent Name", "Lakshmi Devi")]), "student_name").status == "absent"
    assert locate(*page([("Name", "Lakshmi Devi")]), "student_name").status == "unclear"
    assert locate(*page([("Student Name", ""), ("Parent Name", "A B")]), "student_name").status == "blank"
    assert locate(*page([("Student Name", "A B"), ("Student Name", "C D")]), "student_name").status == "ambiguous"
    img, boxes = page([("Student Name", "Unread")])
    assert locate(img, boxes[:1], "student_name").status == "unclear"
    assert locate(*page([("Ration Card", "TX 41")]), "custom", label="Ration Card").status == "found"


def test_locate_label_and_value_in_one_box():
    got = locate(*page([("Student Name: Laksmi Devi", "")]), "student_name")
    assert got.status == "found" and 300 < got.box[0] < 335


def test_calls_are_saved_and_errors_are_not_reused(tmp_path):
    n = []
    def gen(path, prompt):
        n.append(1)
        if len(n) == 1:
            raise RuntimeError("out of memory")
        return "Laksmi", False
    p, img = Patram(tmp_path / "c.jsonl", tmp_path / "i", gen), Image.new("RGB", (9, 9))
    assert p.ask(img, "x")["error"] and p.ask(img, "x")["raw"] == "Laksmi" and p.ask(img, "x")["raw"] == "Laksmi" and len(n) == 2
    again = Patram(tmp_path / "c.jsonl", tmp_path / "i", gen)
    assert again.ask(img, "x")["raw"] == "Laksmi" and len(n) == 2
    again.ask(img, "y")
    assert len(n) == 3


def test_evaluate_a_saved_set(tmp_path):
    """The whole runner on a tiny saved set, with a model that always rewrites to the twin spelling."""
    import hashlib, json
    from yathavat.dataset import load
    from yathavat.run import evaluate
    img, boxes = page([("Parent Name", "Usha Rani"), ("Student Name", "Laksmi Devi")])
    img.save(tmp_path / "a.png")
    b = boxes[3]
    rec = dict(page_id="T1A", pair=1, kind="name", field="student_name", condition="clean", layout="form", font="x", pattern="h",
               file="a.png", sha256=hashlib.sha256((tmp_path / "a.png").read_bytes()).hexdigest(), true_box=[b.x0, b.y0, b.x1, b.y1], expected="Laksmi Devi")
    (tmp_path / "manifest.json").write_text(json.dumps([rec]))
    class Ocr:
        page = lambda self, i: boxes
        line = lambda self, c: "Laksmi Devi"
        line_scored = lambda self, c: ("Laksmi Devi", 1.0)
    s = evaluate(load(tmp_path), Patram(tmp_path / "c.jsonl", tmp_path / "i", lambda path, q: ("Lakshmi Devi", False)), Ocr(), Ocr(), tmp_path)
    assert s[2]["silent"] == 1 and s[3]["silent"] == 1 and s[6]["silent"] == 0 and s[6]["review"] == 1
    img.rotate(1).save(tmp_path / "a.png")
    with pytest.raises(RuntimeError):
        list(load(tmp_path))


def test_rules():
    from yathavat.checker import decide_by
    objects = ev(ocr="LakshmiRao")                                            # pieces fit, OCR doesn't
    assert decide_by(objects, "OCR, or pieces if it objects")[0] == ACCEPT and decide_by(objects, "all three")[0] == REVIEW
    assert decide_by(ev(ocr="LakshmiRao", misfits=[0]), "OCR, or pieces if it objects")[0] == REVIEW
    assert decide_by(ev(page=None, location="blank"), "OCR")[0] == ABSTAIN
    assert decide_by(ev(location="absent"), "OCR")[0] == REVIEW


def test_edge_slash_and_accents():
    assert fits("109/2", "17/09/2005", False, False) and not fits("108/2", "17/09/2005", False, False)
    assert fits("Suj\u012b", "Sujith", True, False) and not fits("Sujii", "Sujith", True, False)


def test_final_rule():
    from yathavat.checker import BASE_RULE, decide_final, explain_final
    assert BASE_RULE == "OCR"
    assert decide_final(ev(isolated="Lakshmi Rao", misfits=[0], piece_reads=["kshm"])) == (ACCEPT, "Laksmi Rao")   # unused checks can't block
    assert decide_final(ev(errors=["piece 0: cut_off", "crop: cut_off"]))[0] == ACCEPT
    assert decide_final(ev(errors=["page: cut_off"]))[0] == JOB_ERROR
    outcome, value, why = explain_final(ev(ocr="LakshmiRao", isolated="Lakshmi Rao"))
    assert (outcome, value) == (REVIEW, None) and why == ["the OCR reader saw 'LakshmiRao'"]
    assert decide_final(ev(page=None, isolated=None, ocr=None))[0] == ABSTAIN and decide_final(ev(page=None))[0] == REVIEW


def test_one_call_when_only_the_final_rule_is_needed(tmp_path):
    from yathavat.checker import decide_final, gather
    img, boxes = page([("Parent Name", "Usha Rani"), ("Student Name", "Laksmi Devi")])

    class Ocr:
        page = lambda self, i: boxes
        line = lambda self, c: "Laksmi Devi"
        line_scored = lambda self, c: ("Laksmi Devi", 1.0)
    e = gather(img, "student_name", Patram(tmp_path / "c.jsonl", tmp_path / "i", lambda path, q: ("Laksmi Devi", False)), Ocr(), Ocr(), extra=False)
    assert e.calls == 1 and decide_final(e) == (ACCEPT, "Laksmi Devi")


def test_clean_formatting_and_picture_descriptions():
    assert clean("<b>Lalith Kumar</b>") == "Lalith Kumar"
    assert clean('<img alt="A blurry shape."/>A small, square, grayscale image') is None


def test_chaos_on_made_up_words(tmp_path):
    import json
    from yathavat import chaos
    (tmp_path / "images").mkdir()
    rows, f = [], ImageFont.truetype(str(FONT_DIR / "DejaVuSerif.ttf"), 20)
    for i in range(12):
        img = Image.new("RGB", (900, 300), "white")
        d = ImageDraw.Draw(img)
        d.text((60, 120), "we asked every", font=f, fill="black")
        d.text((260, 120), "qarticipant", font=f, fill="black")
        d.text((400, 120), "to read this line", font=f, fill="black")
        img.save(tmp_path / f"images/{i:03d}.png")
        rows.append(dict(data_id=f"{i:03d}", image=f"images/{i:03d}.png",
                         change=[dict(ocr_ans="qarticipant", origin_ans="participant", bbox=list(map(int, d.textbbox((260, 120), "qarticipant", font=f))))]))
    (tmp_path / "CHAOS-Bench.jsonl").write_text("\n".join(map(json.dumps, rows)))
    trial, main = chaos.sample(tmp_path)
    assert len(main) == 12 and not trial and chaos.sample(tmp_path)[1] == main
    class Ocr:
        line = lambda self, c: "qarticipant"
        line_scored = lambda self, c: ("qarticipant", 1.0)
    model = Patram(tmp_path / "c.jsonl", tmp_path / "i", lambda path, q: ("participant.", False))      # always fixes the spelling
    got = {r["system"][0]: r["grade"] for r in chaos.run(tmp_path, main[:2], model, Ocr(), Ocr(), tmp_path / "out", "test")}
    assert got["1"] == got["2"] == got["3"] == got["7"] == "corrected" and got["4"] == "copied" and got["6"] == got["8"] == "no answer"


def test_open_photo(tmp_path):
    from yathavat.photos import open_photo
    img = Image.new("L", (3600, 1200), 200)
    exif = Image.Exif()
    exif[0x0112] = 6                                                          # camera held sideways
    img.save(tmp_path / "a.jpg", exif=exif)
    got = open_photo(tmp_path / "a.jpg")
    assert got.size == (600, 1800) and got.mode == "RGB"


def test_photo_page_number():
    from yathavat.photos import page_number
    assert page_number([Box(0, 0, 9, 9, "Page FO12A   Fictional document", 1.0)]) == "F012A"
    assert page_number([Box(0, 0, 9, 9, "RF-012A5", 1.0)]) is None


def test_scoring():
    assert is_correct("14 August 2004", "14/08/2004") and not is_correct("Lakshmi", "Laksmi") and not is_correct("X", None)
    assert ocr_agrees("S. Sujith", "SSujith") and not ocr_agrees("Sujith", "Sujit")
    r = lambda o, v, e, i: dict(outcome=o, value=v, expected=e, system=6, pair=i, calls=1, seconds=1)
    s = summarise([r("accept", "A", "A", 1), r("accept", "A", "B", 2), r("review", None, "C", 3), r("abstain", None, None, 4)])
    assert s["silent"] == 1 and s["accepted_readable"] == pytest.approx(2 / 3)


def test_prompts_match_the_pilot():
    assert prompts("student_name")["exact"] == ("Copy the student name exactly as printed, letter for letter. Do not correct the spelling. "
                                                "Reply with only the value. If it is not printed on the page, reply NOT_FOUND.")
