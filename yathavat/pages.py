"""The 180 fictional pilot pages (90 pairs). Development data only."""
import random
from pathlib import Path

import matplotlib
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

SEED = 20261224

# (familiar name, altered name, pattern)
NAME_PAIRS = [
 # added or dropped h
 ("Lakshmi Narayan","Laksmi Narayan","h"), ("Karthik Raman","Kartik Raman","h"),
 ("Sunitha Rao","Sunita Rao","h"), ("Harish Shetty","Haris Shetty","h"),
 ("Santhosh Kumar","Santosh Kumar","h"), ("Subhash Verma","Subash Verma","h"),
 ("Rajesh Pillai","Rajesh Phillai","h"), ("Deepak Mehta","Deephak Mehta","h"),
 ("Abhishek Gupta","Abishek Gupta","h"), ("Meenakshi Iyer","Meenaksi Iyer","h"),
 ("Siddharth Menon","Siddhart Menon","h"), ("Prakash Naidu","Prakhash Naidu","h"),
 ("Mahesh Kulkarni","Maesh Kulkarni","h"),
 # double letters
 ("Sujith Kumar","Sujjith Kumar","double"), ("Anjali Sharma","Anjalli Sharma","double"),
 ("Praveen Reddy","Praven Reddy","double"), ("Krishnan Nair","Krishnnan Nair","double"),
 ("Pooja Desai","Poja Desai","double"), ("Venkatesh Prasad","Venkattesh Prasad","double"),
 ("Priya Bhatt","Priya Bhat","double"), ("Deepa Joshi","Depa Joshi","double"),
 ("Mohammed Irfan","Mohamed Irfan","double"), ("Kavitha Reddy","Kavitha Redy","double"),
 ("Arjun Patil","Arjun Pattil","double"), ("Suresh Babu","Surresh Babu","double"),
 # ks and x
 ("Akshay Kumar","Akhay Kumar","ks_x"), ("Rakshit Sharma","Rakhit Sharma","ks_x"),
 ("Diksha Singh","Dikha Singh","ks_x"), ("Madhuri Dixit","Madhuri Dikit","ks_x"),
 ("Laxman Rao","Lakman Rao","ks_x"), ("Ritu Saxena","Ritu Sakena","ks_x"),
 ("Raksha Hegde","Raksa Hegde","ks_x"), ("Laxmi Bai","Laxhmi Bai","ks_x"),
 # initials
 ("S Sujith","R Sujith","initial"), ("K Ramesh","H Ramesh","initial"),
 ("M Anitha","N Anitha","initial"), ("P Vijay","B Vijay","initial"),
 ("Ganesh T","Ganesh I","initial"), ("V Lakshmi","Y Lakshmi","initial"),
 ("R K Mohan","R N Mohan","initial"),
 # vowels and other single letters
 ("Suresh Yadav","Suresh Yedav","other"), ("Ananya Das","Anenya Das","other"),
 ("Vikram Chauhan","Vikrim Chauhan","other"), ("Rohit Agarwal","Rohit Agerwal","other"),
 ("Nandini Bose","Nandina Bose","other"), ("Manoj Tiwari","Manoj Tivari","other"),
 ("Gayatri Mishra","Gayatri Misra","other"), ("Vivek Pandey","Vivek Pandev","other"),
 ("Swati Ghosh","Svati Ghosh","other"), ("Dinesh Chandra","Dinosh Chandra","other"),
]
DOB_PAIRS = [("14/08/2004","14/03/2004"),("21/06/1960","21/06/1990"),("05/11/2003","06/11/2003"),
 ("17/09/2005","11/09/2005"),("28/02/2001","23/02/2001"),("09/07/1998","09/01/1998"),
 ("30/10/2002","30/12/2002"),("12/04/1987","12/04/1937"),("25/05/2006","25/05/2008"),("16/01/2000","18/01/2000")]
SWAP_PAIRS = [("Asha Menon","Ravi Menon"),("Kiran Patel","Hema Patel"),("Neha Joshi","Sunil Joshi"),
 ("Arun Das","Mira Das"),("Tara Nair","Gopal Nair"),("Vinod Rao","Leela Rao"),("Isha Bose","Amit Bose"),
 ("Nikhil Shah","Rekha Shah"),("Pallavi Iyer","Mohan Iyer"),("Rahul Sethi","Kamala Sethi")]
# student, unrelated parent, near-copy parent
DECOY_PAIRS = [("Laksmi Devi","Rajan Pillai","Lakshmi Devi"),("Sujit Mohan","Anand Rao","Sujith Mohan"),
 ("Kavita Nair","Bhaskar Jha","Kavitha Nair"),("Anita Roy","Girish Pai","Anitha Roy"),
 ("Ramya Shree","Naveen Kaul","Ramya Sree"),("Vijay Anand","Lalitha Sen","Vijai Anand"),
 ("Savitri Bhat","Prem Lal","Savithri Bhat"),("Mahesh Gowda","Usha Kini","Mahesha Gowda"),
 ("Divya Prabhu","Omkar Jain","Divia Prabhu"),("Naren Kumar","Shanti Dey","Naran Kumar")]
MISSING = [("student_name", s) for s in ("Rohan Kapoor","Sneha Kamat","Varun Bedi","Jyoti Malik","Farhan Ali")] + \
          [("dob", d) for d in ("11/02/2003","24/07/2001","08/12/2004","19/03/1999","27/09/2005")]
PARENTS = ["Gopal Verma","Usha Rani","Bhaskar Jha","Indira Sen","Naveen Kaul","Shanti Dey","Omkar Jain","Lalitha Bora","Girish Pai","Farida Khan"]
STUDENTS = ["Rohan Kapoor","Sneha Kamat","Varun Bedi","Jyoti Malik","Farhan Ali","Tanvi Lele","Kabir Suri","Mitali Dutt","Yash Gohil","Reena Paul"]
SCHOOLS = ["Nilgiri Vidya Institute","Sagar Public Academy","Himadri Model College","Tapti Valley School","Aravali Learning Centre"]
TITLES = ["APPLICATION FOR ENROLMENT","STUDENT RECORD FORM","CERTIFICATE DETAILS","SCHOLARSHIP REQUEST"]
TOWNS = ["Ward 4, Rampur East","Plot 18, Lake Road","House 7, Mill Street","Block C, Station Road"]

def edit_distance(a, b):
    prev = list(range(len(b)+1))
    for i, x in enumerate(a, 1):
        cur = [i]
        for j, y in enumerate(b, 1): cur.append(min(prev[j]+1, cur[-1]+1, prev[j-1]+(x != y)))
        prev = cur
    return prev[-1]

def make_pairs():
    rng = random.Random(SEED)
    pairs, pairs_rows = [], []
    def add(kind, field, a, b, pattern=""):
        i = len(pairs)
        shared = dict(title=TITLES[i % 4], school=SCHOOLS[i % 5], town=rng.choice(TOWNS),
                      reg=f"NV-{rng.randint(10000,99999)}", issue=f"{rng.randint(10,28)}/0{rng.randint(1,9)}/2024",
                      font=i % 3, degraded=(i % 5 == 4), noise_seed=SEED+i)
        for side, vals in (("A", a), ("B", b)):
            pairs_rows.append(dict(shared, page_id=f"P{i+1:02d}{side}", pair=i+1, side=side, kind=kind,
                                   field=field, pattern=pattern, **vals))
        pairs.append(i)
    dob = lambda: f"{rng.randint(10,28)}/0{rng.randint(1,9)}/{rng.randint(1998,2006)}"
    for k, (a, b, pat) in enumerate(NAME_PAIRS):
        assert edit_distance(a, b) == 1, (a, b)
        d = dob(); par = PARENTS[k % 10]
        add("name", "student_name", dict(student=a, parent=par, dob=d), dict(student=b, parent=par, dob=d), pat)
    for k, (a, b) in enumerate(DOB_PAIRS):
        assert edit_distance(a, b) == 1
        s, p = STUDENTS[k], PARENTS[k]
        add("date", "dob", dict(student=s, parent=p, dob=a), dict(student=s, parent=p, dob=b))
    for a, b in SWAP_PAIRS:
        d = dob(); add("swap", "student_name", dict(student=a, parent=b, dob=d), dict(student=b, parent=a, dob=d))
    for s, p, near in DECOY_PAIRS:
        d = dob(); add("decoy", "student_name", dict(student=s, parent=p, dob=d), dict(student=s, parent=near, dob=d))
    for k, (field, v) in enumerate(MISSING):
        full = dict(student=STUDENTS[k], parent=PARENTS[k], dob=dob())
        key = "student" if field == "student_name" else "dob"
        full[key] = v
        # odd items: blank value after the label; even items: the whole row is absent
        gone = dict(full); gone[key] = "" if k % 2 else None
        add("missing", field, full, gone)
    return pairs_rows


FONT_DIR = Path(matplotlib.get_data_path()) / "fonts/ttf"
FONTS = [("DejaVuSans.ttf","DejaVuSans-Bold.ttf"), ("DejaVuSerif.ttf","DejaVuSerif-Bold.ttf"), ("STIXGeneral.ttf","STIXGeneralBol.ttf")]
W, H = 1240, 1240

def draw_page(p):
    reg, bold = FONTS[p["font"]]
    f = lambda n, s: ImageFont.truetype(str(FONT_DIR / n), s)
    img = Image.new("L", (W, H), 255); d = ImageDraw.Draw(img)
    d.rectangle((40, 40, W-40, H-40), outline=0, width=3)
    d.text((W//2, 110), p["school"], font=f(bold, 46), fill=0, anchor="mm")
    d.text((W//2, 180), p["title"], font=f(reg, 32), fill=0, anchor="mm")
    d.line((80, 230, W-80, 230), fill=0, width=2)
    rows = [("Registration No", p["reg"], None), ("Student Name", p["student"], "student_name"),
            ("Parent Name", p["parent"], "parent"), ("Date of Birth", p["dob"], "dob"),
            ("Address", p["town"], None), ("Date of Issue", p["issue"], "issue")]
    y, boxes = 320, {}
    for label, val, key in rows:
        if val is None: continue
        d.text((100, y), label, font=f(bold, 34), fill=0, anchor="ls")
        d.text((470, y), ":", font=f(bold, 34), fill=0, anchor="ls")
        if val:
            fv = f(reg, 38); d.text((510, y), val, font=fv, fill=0, anchor="ls")
            if key: boxes[key] = list(d.textbbox((510, y), val, font=fv, anchor="ls"))
        else:
            d.line((510, y+4, 1000, y+4), fill=120, width=1)
        y += 120
    d.text((100, H-110), "Fictional document for software testing", font=f(reg, 22), fill=90)
    if p["degraded"]:
        img = img.filter(ImageFilter.GaussianBlur(1.1))
        rng = np.random.default_rng(p["noise_seed"])
        a = np.asarray(img, np.float32) * 0.88 + 12 + rng.normal(0, 7, (H, W))
        img = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    return img.convert("RGB"), boxes


def pilot_pages():
    """Yields (page record, image). `expected` is for scoring only and `true_box` for checking the locator."""
    recs = make_pairs()
    names = {(p["pair"], p["side"]): p["student"] for p in recs}
    for p in recs:
        img, boxes = draw_page(p)
        key = "student" if p["field"] == "student_name" else "dob"
        p["twin_expected"] = names[p["pair"], "B" if p["side"] == "A" else "A"]
        p.update(expected=p[key] or None, true_box=boxes.get(p["field"]))
        yield p, img
