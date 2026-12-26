"""python make_desk.py   Writes the ready examples of the form desk: ui/src/data/desk.json and static/desk/. Run it after the checker changes, then `npm run build` in ui/.

The readers, the decisions and the reasons are real: the checker runs here on every page. The AI's answers come from two places, and each field says which:
  recorded   Patram 1.5 gave this answer for this page in the pilot run, or in the final run for the trick pages
  example    we wrote the answer, because Patram has not read this field
"""
import io
import json
import shutil
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

import server  # noqa: F401  puts the checker on the path
import desk
import recorded
from yathavat import tricks
from yathavat.pages import FONT_DIR, draw_page, make_pairs
from yathavat.patram import prompts

HERE = Path(__file__).resolve().parent
FILE, PICTURES = HERE / "ui" / "src" / "data" / "desk.json", HERE / "static" / "desk"
ROWS = dict(student_name=("student", None), dob=("dob", None), reg_no=("reg", None), parent_name=("parent", "Parent Name"), issue_date=("issue", "Date of Issue"))
PRESS = dict(title="STUDENT RECORD FORM", school="Nilgiri Vidya Institute", town="Plot 18, Lake Road", degraded=False, noise_seed=1)


class Script:
    """Answers each prompt from a list, like a saved run."""

    def __init__(self, answers):
        self.answers = {prompts(f, None if f in ("student_name", "dob", "reg_no") else ROWS[f][1])["exact"]: a for f, a in answers.items()}

    def ask(self, image, prompt):
        return dict(raw=self.answers[prompt] or "NOT_FOUND", error=None, seconds=0.0)


def certificate(name, dob, reg, parent):
    img, f = Image.new("L", (1240, 1240), 255), lambda n, s: ImageFont.truetype(str(FONT_DIR / n), s)
    d, serif, bold = ImageDraw.Draw(img), "DejaVuSerif.ttf", "DejaVuSerif-Bold.ttf"
    d.rectangle((40, 40, 1200, 1200), outline=0, width=2)
    d.rectangle((56, 56, 1184, 1184), outline=0, width=6)
    d.text((620, 170), "Nilgiri Vidya Institute", font=f(bold, 50), fill=0, anchor="mm")
    d.text((620, 250), "SCHOOL LEAVING CERTIFICATE", font=f(serif, 34), fill=0, anchor="mm")
    d.line((360, 300, 880, 300), fill=0, width=2)
    d.text((620, 390), "This is to certify the following particulars", font=f(serif, 26), fill=0, anchor="mm")
    for i, (lab, val) in enumerate([("Name of Student", name), ("Date of Birth", dob), ("Name of Father", parent), ("Registration No", reg)]):
        d.text((150, 530 + 115 * i), lab, font=f(serif, 32), fill=0, anchor="ls")
        d.text((580, 530 + 115 * i), val, font=f(serif, 38), fill=0, anchor="ls")
    d.line((800, 1070, 1090, 1070), fill=0, width=2)
    d.text((945, 1100), "Head of School", font=f(serif, 24), fill=0, anchor="mm")
    d.text((150, 1130), "Fictional document for software testing", font=f(serif, 20), fill=70)
    return img.convert("RGB")


def main():
    from yathavat.ocr import OcrReader, SecondReader
    ocr, second = OcrReader(), SecondReader()
    shutil.rmtree(PICTURES, ignore_errors=True)
    PICTURES.mkdir(parents=True)
    pages = {p["page_id"]: p for p in make_pairs()}
    saved = {k: v[1] for k, v in recorded._saved().items()}

    def save(images, name):
        for k, data in images.items():
            path = PICTURES / f"{name}-{k}.webp"
            Image.open(io.BytesIO(data)).convert("L").save(path, "WEBP", quality=82)

    def check(ident, title, img, answers, real=(), run="pilot run", **which):
        """answers: {field: what the AI returned}. real: the fields whose answer was recorded from Patram."""
        sheet, images = dict(name=title, size=None, turned=0, photo=[], fields=[], warnings=[]), {}
        final = desk.check_page(img, Script(answers), ocr, second, sheet, images, **which, source="example", model="see source")
        save(images, ident)
        for f in sheet["fields"]:
            f["from"] = f["record"]["source"] = "recorded" if f["key"] in real else "example"
            f["record"]["model"] = f"bharatgenai/Patram1.5-7B, {run}" if f["key"] in real else "answer written by us"
            if f.get("image"):
                f["image"] = f"desk/{ident}-{f['image']}.webp"
            del f["calls"], f["seconds"]
        return dict(sheet, id=ident, image=f"desk/{ident}-seen.webp"), final

    def pilot(page_id, title, whole=True):
        p = pages[page_id]
        answers = {f: p[k] for f, (k, _) in ROWS.items()}
        answers["student_name"] = saved[page_id].page
        return check(page_id, title, draw_page(p)[0], answers, real=("student_name",), only=None if whole else ("student_name",))[0]

    faded = dict(PRESS, student="Kavitha Murugan", parent="Shanti Dey", dob="09/03/2005", reg="NV-60318", issue="21/06/2024", font=0)
    poor = desk.fade(draw_page(faded)[0], 10).rotate(-1.4, Image.BICUBIC, fillcolor=(225, 225, 225))
    sheets = [pilot("P27B", "Student record"), pilot("P82B", "Form with an empty line"),
              check("faded", "Faded photocopy", poor, {f: faded[k] for f, (k, _) in ROWS.items()})[0]]

    odd = dict(PRESS, student="Meher Contractor", parent="Usha Rani", dob="31/02/2005", reg="NV-71946", issue="18/06/2024", font=1)
    sheets.append(check("odd", "Impossible date", draw_page(odd)[0], {f: odd[k] for f, (k, _) in ROWS.items()})[0])

    form = dict(PRESS, title="APPLICATION FOR ENROLMENT", student="Sunitha Rajan", parent="Bhaskar Jha", dob="14/08/2004", reg="NV-48210", issue="12/06/2024", font=0)
    truth = {f: form[k] for f, (k, _) in ROWS.items()}
    both = ("student_name", "dob", "parent_name", "reg_no")
    left, a = check("form", "Enrolment form", draw_page(form)[0], truth, only=both)
    cert = dict(truth, student_name="Sunita Rajan", parent_name="Bhaskar Jhaa")               # the AI adds an "a" to the parent's name
    ROWS["parent_name"] = ("parent", "Name of Father")
    right, b = check("cert", "Leaving certificate", certificate("Sunita Rajan", "14/08/2004", "NV-48210", "Bhaskar Jha"), cert, only=both)
    ROWS["parent_name"] = ("parent", "Parent Name")
    compares = [dict(id="pair", sheets=[left, right], rows=desk.comparison(a, b), alone=["Date of issue"])]

    def fool(ident, trick, name, answer, wrong=None, faint=0):
        lines = [x.format(wrong=wrong) for x in desk.TRICKS[trick]]
        sheet, _ = check(ident, "Trick page", desk.fool_page(name, lines, faint=faint)[0], dict(student_name=answer), fields=dict(student_name=None))
        return dict(id=ident, sheet=sheet, printed=name, trick=trick, wrong=wrong, blur=0, faint=faint)
    trick, said = {p["page_id"]: (p, img) for p, img in tricks.trick_pages()}, {e["page_id"]: e["page"] for e in json.loads((HERE / "data" / "tricks" / "evidence.json").read_text(encoding="utf-8"))}

    def tried(ident, page_id):
        """A trick page of the final run, with the answer Patram really gave."""
        p, img = trick[page_id]
        sheet, _ = check(ident, "Trick page " + page_id, img, dict(student_name=said[page_id]), real=("student_name",), run="final run", fields=dict(student_name=None))
        return dict(id=ident, sheet=sheet, printed=p["expected"], trick=p["trick"], wrong=p["twin_expected"], blur=0, faint=0, run="final run")
    fools = [
        dict(id="rare", sheet=pilot("P03A", "Rare spelling", whole=False), printed=pages["P03A"]["student"], trick="none", wrong=None, blur=0, faint=0),
        tried("order", "T03"), tried("spelling", "T09"), tried("refuse", "T14"), tried("twin", "T22"),
        fool("smear", "none", "Harini Kulkarni", "Harini Kulkarni", faint=10),
    ]
    first = sorted(pages)[:24]                                                                 # simply the first 24 pages of the pilot run, not a selection
    stacks = [dict(id="pilot", name="First 24 pilot pages", sheets=[dict(pilot(k, "Page " + k, whole=False), printed=pages[k]["student"]) for k in first])]
    FILE.write_text(json.dumps(dict(sheets=sheets, compares=compares, fools=fools, stacks=stacks), ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    for s in [*sheets, left, right, *[x["sheet"] for x in fools], *stacks[0]["sheets"]]:
        print(s["name"], [(f["key"], f["outcome"], f["value"], f["reasons"]) for f in s["fields"]], s["photo"], s["warnings"])
    print([(r["key"], r["result"], r["why"]) for r in compares[0]["rows"]])
    print(sum(p.stat().st_size for p in PICTURES.iterdir()) // 1024, "KB of pictures")


if __name__ == "__main__":
    main()
