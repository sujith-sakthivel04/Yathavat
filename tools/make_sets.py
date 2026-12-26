"""Make the practice set (for tuning) and the final set (frozen). python tools/make_sets.py OUT_DIR

The two sets share the drawing code but no names, and the final set has one layout, 'two_up', that practice never shows.
Which spelling is 'familiar' and which altered spellings are 'real' are our own judgements. Damage levels were set on practice names, at about the hardest level a person can still read.
"""
import hashlib
import io
import json
import random
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

FONTS = {"arimo": "Arimo.ttf", "tinos": "Tinos.ttf", "carlito": "Carlito.ttf", "courier": "CourierPrime.ttf", "garamond": "EBGaramond.ttf"}
CONDITIONS = ["clean", "small", "blur", "scan", "photo_sim"]
W = H = 1240
HERE = Path(__file__).parent

# familiar, altered, pattern, whether the altered spelling is also a name people use
FINAL_NAMES = [
 ("Sharath Bhandari", "Sarath Bhandari", "h", 1), ("Keerthana Bhat", "Keertana Bhat", "h", 1), ("Jayanthi Rangan", "Jayanti Rangan", "h", 1),
 ("Vasanth Hebbar", "Vasant Hebbar", "h", 1), ("Shobha Kini", "Sobha Kini", "h", 1), ("Amitabh Sinha", "Amitab Sinha", "h", 1),
 ("Subhadra Kurup", "Subadra Kurup", "h", 1), ("Ashwin Rathod", "Aswin Rathod", "h", 1), ("Preethi Shenoy", "Preeti Shenoy", "h", 1),
 ("Paresh Thakur", "Pharesh Thakur", "h", 0), ("Bhavana Naik", "Bavana Naik", "h", 1), ("Dhanush Gowda", "Danush Gowda", "h", 1),
 ("Nikhil Dhawan", "Nikil Dhawan", "h", 1), ("Umesh Kamath", "Umeksh Kamath", "ks_x", 0), ("Debashis Roy", "Debasis Roy", "h", 1),
 ("Akshatha Rai", "Akshata Rai", "h", 1),
 ("Teena Thomas", "Tena Thomas", "double", 1), ("Neeraj Goel", "Neraj Goel", "double", 0), ("Geetha Murthy", "Getha Murthy", "double", 0),
 ("Srinivas Alva", "Srinnivas Alva", "double", 0), ("Aditya Barua", "Adittya Barua", "double", 1), ("Sudeep Basu", "Sudep Basu", "double", 0),
 ("Meera Salvi", "Mera Salvi", "double", 0), ("Kannan Selvam", "Kanan Selvam", "double", 1), ("Pallab Dutta", "Pallab Duta", "double", 0),
 ("Rajeev Lochan", "Rajev Lochan", "double", 0), ("Hemant Jaggi", "Hemant Jagi", "double", 1),
 ("Akshara Pai", "Aksara Pai", "ks_x", 1), ("Lakshman Gowda", "Laksman Gowda", "ks_x", 1), ("Sakshi Arora", "Sakhi Arora", "ks_x", 1),
 ("Daksh Trivedi", "Dakh Trivedi", "ks_x", 0), ("Moksha Jain", "Mokha Jain", "ks_x", 0), ("Rukshar Khan", "Rukhar Khan", "ks_x", 0),
 ("Laxmikant Joshi", "Lakmikant Joshi", "ks_x", 0), ("Nakshatra Iyengar", "Nakhatra Iyengar", "ks_x", 0),
 ("T Bhuvan", "F Bhuvan", "initial", 1), ("C Revathi", "G Revathi", "initial", 1), ("Murali E", "Murali F", "initial", 1),
 ("D S Prakash", "D B Prakash", "initial", 1),
 ("Soumya Banerjee", "Saumya Banerjee", "other", 1), ("Arunima Ghose", "Aronima Ghose", "other", 0), ("Vishwas Patel", "Viswas Patel", "h", 1),
 ("Kishore Bhatia", "Kishori Bhatia", "other", 1), ("Jaideep Sahni", "Jaydeep Sahni", "other", 1), ("Sumathi Ravi", "Sumathy Ravi", "other", 1),
 ("Gautam Malhotra", "Goutam Malhotra", "other", 1), ("Yamini Pathak", "Yamuni Pathak", "other", 0), ("Harini Vasudev", "Harani Vasudev", "other", 0),
 ("Bhargav Tyagi", "Bhargov Tyagi", "other", 0), ("Sanjay Deshmukh", "Sanjoy Deshmukh", "other", 1)]
FINAL_DATES = [("13/06/2004", "18/06/2004"), ("27/01/1999", "21/01/1999"), ("08/10/2002", "09/10/2002"), ("15/12/1986", "15/12/1936"),
               ("23/09/2001", "23/09/2007"), ("19/05/2003", "10/05/2003"), ("06/07/1995", "05/07/1995"), ("30/03/2006", "30/08/2006"),
               ("22/11/1998", "22/11/1993"), ("04/02/2000", "01/02/2000")]
FINAL_CODES = [("KV-83B417", "KV-88B417"), ("TS-50D962", "TS-500962"), ("MR-17Z304", "MR-172304"), ("AP-6S2185", "AP-652185"), ("GN-94G071", "GN-946071")]
FINAL_ROLES = [("swap", "Aparna Sule", "Mohit Sule"), ("swap", "Dev Pingle", "Rohini Pingle"),
               ("decoy", "Chitra Vaidya", "Chithra Vaidya"), ("decoy", "Vasudha Wagh", "Vasuda Wagh"), ("decoy", "Bhumika Sood", "Bumika Sood")]
FINAL_MISSING = [("student_name", "Leena Mathur"), ("student_name", "Tarun Sagar"), ("dob", "12/08/2003"), ("dob", "26/04/1997"), ("reg_no", "HB-40E526")]
FINAL_PARENTS = ["Raghav Nanda", "Sarala Monga", "Dilip Khare", "Nirmala Oak", "Tejas Buch", "Vimala Hora", "Joseph Pinto", "Zeenat Mirza"]
FINAL_STUDENTS = ["Ira Phadke", "Samar Gill", "Nisha Tandon", "Omar Sheikh", "Lata Bisht", "Uday Marathe", "Esha Kohli", "Parth Vora"]

DEV_NAMES = [
 ("Lokesh Bhalla", "Lokes Bhalla", "h", 0), ("Prashanth Nambiar", "Prashant Nambiar", "h", 1), ("Swathi Mallya", "Swati Mallya", "h", 1),
 ("Veena Prabhakar", "Vena Prabhakar", "double", 0), ("Akshita Ganguly", "Akhita Ganguly", "ks_x", 0), ("J Balan", "I Balan", "initial", 1),
 ("Raghu Vamsi", "Raghu Vamshi", "h", 1), ("Shilpa Chopra", "Silpa Chopra", "h", 1), ("Bhanu Teja", "Banu Teja", "h", 1),
 ("Radhika Seth", "Radika Seth", "h", 1), ("Yogesh Pawar", "Yogish Pawar", "other", 1), ("Sheela Lobo", "Shela Lobo", "double", 0),
 ("Hrithik Rana", "Hritik Rana", "h", 1), ("Dakshesh Modi", "Dakhesh Modi", "ks_x", 0), ("Nitin Wable", "Niten Wable", "other", 1)]
# added after the pilot, so the final rule is chosen on more names
DEV_NAMES += [
 ("Bharath Salian", "Barath Salian", "h", 1), ("Jyothi Prabhu", "Jyoti Prabhu", "h", 1), ("Nandhini Mohan", "Nandini Mohan", "h", 1),
 ("Parthiban Sekar", "Partiban Sekar", "h", 0), ("Shalini Dave", "Salini Dave", "h", 1), ("Vidhya Balan", "Vidya Balan", "h", 1),
 ("Thilak Varma", "Tilak Varma", "h", 1), ("Ganesha Moily", "Ganeshha Moily", "double", 0), ("Suchitra Holla", "Suchithra Holla", "h", 1),
 ("Gowtham Naik", "Gowtam Naik", "h", 1), ("Harsha Bhogal", "Harsa Bhogal", "h", 0), ("Lalith Kumar", "Lalit Kumar", "h", 1),
 ("Mallika Sarin", "Malika Sarin", "double", 1), ("Annapurna Jha", "Anapurna Jha", "double", 0), ("Siddesh Patwari", "Sidesh Patwari", "double", 0),
 ("Bhuvana Pillay", "Bhuvanna Pillay", "double", 0), ("Vinayak Attri", "Vinayak Atri", "double", 1), ("Kabeer Anand", "Kaber Anand", "double", 0),
 ("Rohan Munshi", "Rohann Munshi", "double", 0), ("Suneel Grover", "Sunel Grover", "double", 0),
 ("Shaksham Bora", "Shakham Bora", "ks_x", 0), ("Mayank Dixit", "Mayank Dikit", "ks_x", 0), ("Prateeksha Rao", "Prateekha Rao", "ks_x", 0),
 ("Laxmidhar Behera", "Lakmidhar Behera", "ks_x", 0), ("Alaknanda Bakshi", "Alaknanda Baksi", "ks_x", 1), ("Deeksha Nahar", "Deekha Nahar", "ks_x", 0),
 ("Kaushik Mitra", "Koushik Mitra", "other", 1), ("Trupti Gokhale", "Tripti Gokhale", "other", 1), ("Srikanth Anand", "Srekanth Anand", "other", 0),
 ("Madhav Kelkar", "Madhov Kelkar", "other", 0), ("Vineet Pandya", "Vineet Pandye", "other", 0), ("Chandan Mondal", "Chandan Mandal", "other", 1),
 ("Rashmi Tiwary", "Rashmi Tiwari", "other", 1), ("Jatin Solanki", "Jatin Solonki", "other", 0), ("Hemalatha Iyer", "Hemalotha Iyer", "other", 0)]
DEV_DATES = [("16/04/2005", "16/04/2006"), ("03/08/2001", "08/08/2001"), ("20/12/1994", "20/12/1991"), ("11/11/2002", "17/11/2002")]
DEV_CODES = [("PB-28C543", "PB-23C543"), ("WD-61Q809", "WD-610809"), ("CJ-7B1155", "CJ-781155")]
DEV_ROLES = [("swap", "Minal Dongre", "Ajit Dongre"), ("decoy", "Sunita Kale", "Sunitha Kale"), ("decoy", "Mitesh Rao", "Mithesh Rao")]
DEV_MISSING = [("student_name", "Pavan Tilak"), ("dob", "09/06/2000"), ("reg_no", "LS-35K790"), ("student_name", "Rita Kaushal"), ("dob", "21/02/2004")]
DEV_PARENTS = ["Mala Ingle", "Ashok Tupe", "Ganga Saini", "Robert Dias"]
DEV_STUDENTS = ["Amar Zende", "Bina Khosla", "Cyrus Irani", "Deepti Gole"]

SCHOOLS = {"final": ["Satluj Heritage College", "Kaveri Junior Academy", "Dhauladhar School", "Periyar Skills Centre"],
           "practice": ["Narmada Learning House", "Vindhya Institute"]}
LABELS = [dict(student="Student Name", parent="Parent Name", dob="Date of Birth", reg="Registration No"),
          dict(student="Name of Student", parent="Name of Parent", dob="Date of Birth", reg="Registration No"),
          dict(student="Name of the Student", parent="Name of the Guardian", dob="DOB", reg="Registration No")]
KEY = {"student_name": "student", "dob": "dob", "reg_no": "reg"}


def edit_distance(a, b):
    prev = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        cur = [i]
        for j, y in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[-1] + 1, prev[j - 1] + (x != y)))
        prev = cur
    return prev[-1]


def records(which):
    final = which == "final"
    g = globals()
    names, dates, codes, roles, missing, parents, students = (g[("FINAL_" if final else "DEV_") + k] for k in
                                                              ("NAMES", "DATES", "CODES", "ROLES", "MISSING", "PARENTS", "STUDENTS"))
    layouts = ["form", "table", "two_up"] if final else ["form", "table"]
    rng = random.Random(20261226 if final else 4242)
    names = names[:]
    rng.shuffle(names)
    items = []
    base = lambda k: dict(student=students[k % len(students)], parent=parents[k % len(parents)],
                          dob=f"{rng.randint(10, 28)}/0{rng.randint(1, 9)}/{rng.randint(1996, 2006)}",
                          reg=f"{rng.choice('ABDEHKMR')}{rng.choice('CJLNPTV')}-{rng.randint(20, 99)}{rng.choice('ACEFHKMPRTX')}{rng.randint(100, 999)}")
    for k, (a, b, pat, real) in enumerate(names):
        assert edit_distance(a, b) == 1, (a, b)
        v = base(k)
        items.append(("name", "student_name", {**v, "student": a}, {**v, "student": b}, pat, real))
    rest = []
    for kind, field, pairs in (("date", "dob", dates), ("code", "reg_no", codes)):
        for k, (a, b) in enumerate(pairs):
            assert edit_distance(a, b) == 1, (a, b)
            v = base(k)
            rest.append((kind, field, {**v, KEY[field]: a}, {**v, KEY[field]: b}, "", 0))
    for k, (kind, a, b) in enumerate(roles):
        v = base(k)
        one = dict(v, student=a, parent=b) if kind == "swap" else dict(v, student=a)
        rest.append((kind, "student_name", one, dict(v, student=b, parent=a) if kind == "swap" else dict(v, student=a, parent=b), "", 0))
    for k, (field, val) in enumerate(missing):
        v = {**base(k), KEY[field]: val}
        rest.append(("missing", field, v, {**v, KEY[field]: "" if k % 2 else None}, "", 0))
    rng.shuffle(rest)
    items += rest
    out = []
    for i, (kind, field, a, b, pat, real) in enumerate(items):
        shared = dict(kind=kind, field=field, pattern=pat, altered_is_real=bool(real), condition=CONDITIONS[i % 5], font=list(FONTS)[(i // 5) % 5],
                      layout=layouts[i % len(layouts)], labels=LABELS[(i // 3) % 3], school=rng.choice(SCHOOLS[which]),
                      town=rng.choice(["Ward 9, Old Market", "Flat 3, Hill View", "Gate 2, Canal Road"]),
                      issue=f"{rng.randint(10, 28)}/0{rng.randint(1, 9)}/2025", seed=rng.randint(1, 10**9))
        for side, v in (("A", a), ("B", b)):
            out.append(dict(shared, page_id=f"{'F' if final else 'D'}{i + 1:03d}{side}", pair=i + 1, side=side, **v))
    return out


def font(name, size, bold=False):
    f = ImageFont.truetype(str(HERE / "fonts" / FONTS[name]), size)
    if bold:
        try:
            f.set_variation_by_axes([700])
        except OSError:
            pass
    return f


def draw(p, footer=None):
    """Clean page and the true value boxes."""
    img = Image.new("L", (W, H), 255)
    d = ImageDraw.Draw(img)
    size = 27 if p["condition"] == "small" else 37
    fl, fv, head = font(p["font"], size - 3, True), font(p["font"], size), font(p["font"], 48, True)
    d.text((W // 2, 100), p["school"], font=head, fill=0, anchor="mm")
    d.text((W // 2, 165), "RECORD OF ADMISSION", font=font(p["font"], 30), fill=0, anchor="mm")
    L = p["labels"]
    rows = [("student", L["student"], p["student"]), ("parent", L["parent"], p["parent"]), ("dob", L["dob"], p["dob"]),
            ("reg", L["reg"], p["reg"]), ("town", "Address", p["town"]), ("issue", "Date of Issue", p["issue"])]
    rows = [r for r in rows if r[2] is not None]
    boxes = {}

    def put(key, val, x, y):
        if val:
            d.text((x, y), val, font=fv, fill=0, anchor="ls")
            boxes[key] = list(d.textbbox((x, y), val, font=fv, anchor="ls"))

    if p["layout"] == "form":
        rows = rows[3:] + rows[:3] if p["pair"] % 2 else rows
        for i, (k, lab, val) in enumerate(rows):
            y = 320 + i * 115
            d.text((110, y), lab, font=fl, fill=0, anchor="ls")
            put(k, val, 560, y)
            for x in range(555, 1120, 9):
                d.point([(x, y + 16), (x + 1, y + 16), (x, y + 17), (x + 1, y + 17)], fill=60)
    elif p["layout"] == "table":
        top, rh = 260, 105
        for i, (k, lab, val) in enumerate(rows):
            y0 = top + i * rh
            d.rectangle((90, y0, 1150, y0 + rh), outline=0, width=2)
            d.text((115, y0 + 66), lab, font=fl, fill=0, anchor="ls")
            put(k, val, 550, y0 + 66)
        d.line((525, top, 525, top + rh * len(rows)), fill=0, width=2)
    else:                                                       # two fields on each row
        size2 = 25 if p["condition"] == "small" else 31
        fl, fv = font(p["font"], 23, True), font(p["font"], size2)
        order = {r[0]: r for r in rows}
        grid = [("student", "dob"), ("parent", "reg"), ("town", "issue")]
        for i, (a, b) in enumerate(grid):
            y = 330 + i * 150
            for k, x, vx in ((a, 70, 400), (b, 760, 1000)):
                if k in order:
                    d.text((x, y), order[k][1] + ":", font=fl, fill=0, anchor="ls")
                    put(k, order[k][2], vx, y)
    d.text((110, H - 90), footer or "Fictional document for software testing", font=font(p["font"], 24), fill=70)
    return img, boxes


def jpeg(img, q):
    b = io.BytesIO()
    img.save(b, "JPEG", quality=q)
    return Image.open(io.BytesIO(b.getvalue())).convert(img.mode)


def degrade(img, p):
    """Returns the finished page and a function mapping a clean point to its new place."""
    rng, c, keep = np.random.default_rng(p["seed"]), p["condition"], lambda x, y: (x, y)
    noise = lambda im, s: Image.fromarray(np.clip(np.asarray(im, np.float32) + rng.normal(0, s, (H, W)), 0, 255).astype(np.uint8))
    if c in ("clean", "small"):
        return img, keep
    if c == "blur":
        return noise(img.filter(ImageFilter.GaussianBlur(3.0)).point(lambda v: int(v * 0.85 + 25)), 6), keep
    if c == "scan":
        s = 0.3
        small = img.resize((int(W * s), int(H * s)), Image.BILINEAR).resize((W, H), Image.BICUBIC).point(lambda v: int(min(255, v * 0.72 + 70)))
        return jpeg(noise(small, 9), 32), keep
    # simulated phone photo: small perspective change, uneven light, slight blur and hand shake
    j = lambda: rng.uniform(-22, 22, 2)
    dst = np.array([(25, 25), (W - 25, 25), (W - 25, H - 25), (25, H - 25)], float) + [j() for _ in range(4)]
    src = np.array([(0, 0), (W, 0), (W, H), (0, H)], float)

    def solve(a, b):
        A, r = [], []
        for (x, y), (u, v) in zip(a, b):
            A += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]
            r += [u, v]
        return np.linalg.solve(np.array(A), np.array(r))
    fwd, inv = solve(src, dst), solve(dst, src)
    im = img.transform((W, H), Image.PERSPECTIVE, tuple(inv), Image.BICUBIC, fillcolor=95).filter(ImageFilter.GaussianBlur(1.2))
    im = Image.fromarray(np.mean([np.roll(np.asarray(im, np.float32), k, 1) for k in range(-3, 4)], 0).astype(np.uint8))   # hand shake
    yy, xx = np.mgrid[0:H, 0:W] / W
    ang = rng.uniform(0, 2 * np.pi)
    light = 0.80 + 0.22 * (np.cos(ang) * (xx - .5) + np.sin(ang) * (yy - .5))
    a = np.asarray(im, np.float32) * light + rng.normal(0, 5, (H, W))
    rgb = np.stack([a * 1.0, a * 0.97, a * 0.90], -1)
    im = jpeg(Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8)), 70)

    def move(x, y):
        w = fwd[6] * x + fwd[7] * y + 1
        return (fwd[0] * x + fwd[1] * y + fwd[2]) / w, (fwd[3] * x + fwd[4] * y + fwd[5]) / w
    return im, move


def write(which, out):
    out = Path(out) / which
    (out / "pages").mkdir(parents=True, exist_ok=True)
    recs = records(which)
    twin = {(p["pair"], p["side"]): p[KEY[p["field"]]] or None for p in recs}
    for p in recs:
        img, boxes = draw(p)
        img, move = degrade(img, p)
        b = boxes.get(KEY[p["field"]])
        if b:
            pts = [move(x, y) for x in (b[0], b[2]) for y in (b[1], b[3])]
            b = [round(min(q[0] for q in pts)), round(min(q[1] for q in pts)), round(max(q[0] for q in pts)), round(max(q[1] for q in pts))]
        lossy = p["condition"] in ("blur", "scan", "photo_sim")
        name = f"pages/{p['page_id']}.{'jpg' if lossy else 'png'}"
        img.convert("RGB").save(out / name, **(dict(quality=93) if lossy else {}))
        p.update(file=name, sha256=hashlib.sha256((out / name).read_bytes()).hexdigest(), true_box=b,
                 expected=twin[p["pair"], p["side"]], twin_expected=twin[p["pair"], "B" if p["side"] == "A" else "A"])
    text = json.dumps(recs, indent=1, ensure_ascii=False)
    (out / "manifest.json").write_text(text)
    print(which, len(recs), "pages, manifest", hashlib.sha256(text.encode()).hexdigest()[:16])
    return recs


def print_pack(recs, out):
    """30 undamaged final name pages, three pairs per font, to print and photograph with a real phone."""
    pairs = []
    for f in FONTS:
        pairs += [p["pair"] for p in recs if p["kind"] == "name" and p["font"] == f and p["side"] == "A"][:3]
    sheets = []
    for p in recs:
        if p["pair"] in pairs:
            img, _ = draw(dict(p, condition="clean"), footer=f"Page {p['page_id']}   Fictional document for software testing")
            a4 = Image.new("L", (1240, 1754), 255)
            a4.paste(img, (0, 120))
            sheets.append(a4)
    sheets[0].save(out, save_all=True, append_images=sheets[1:], resolution=150)
    print("print pack", len(sheets), "pages")


if __name__ == "__main__":
    for w in ("practice", "final"):
        r = write(w, sys.argv[1])
    print_pack(r, Path(sys.argv[1]) / "photo_print_pack.pdf")
