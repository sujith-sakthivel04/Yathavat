"""python tools/build_final.py OUT.ipynb [--test]   Builds the Kaggle notebook for the final run. --test uses the practice pages instead."""
import sys
from pathlib import Path
R = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(R))
import nbformat as nbf
from yathavat import checker
from yathavat.run import code_hash
TEST = "--test" in sys.argv
SET = "practice" if TEST else "final"
MAN = "edde5059a1ab2c11" if TEST else "1619ef8e2eedbea2"
cells = []
md = lambda s: cells.append(nbf.v4.new_markdown_cell(s.strip())); code = lambda s: cells.append(nbf.v4.new_code_cell(s.strip("\n")))
md(f"""
# Yathavat 2: final run

Frozen code `{code_hash()}`, rule **{checker.BASE_RULE} + version 2 alarms**, final pages `{MAN}`.

**Kaggle settings:** GPU T4 x2, Internet on, secret `HF_TOKEN` attached, and your `yathavat_page_sets.zip` dataset added under Add Input.
**To run:** Save Version → *Save & Run All (Commit)*. Run it once and keep whatever it says.

If it is cut off, add its output as an input and run it again: finished calls are reused.
""")
code("""!nvidia-smi -L
!pip install -q transformers==4.57.6 accelerate rapidocr==3.10.1 onnxruntime pypdfium2
!which tesseract || (apt-get update -qq && apt-get install -y -qq tesseract-ocr)
!tesseract --version | head -1
!mkdir -p /kaggle/working/yathavat_repo/yathavat /kaggle/working/yathavat_repo/tests""")
md("## 1. The frozen code")
for f in ["README.md", "requirements.txt"] + sorted(str(p.relative_to(R)) for p in (R / "yathavat").glob("*.py")) + ["tests/test_core.py", "tests/test_v2.py"]:
    code(f"%%writefile /kaggle/working/yathavat_repo/{f}\n" + (R / f).read_text().rstrip("\n"))
md("## 2. Tests, then the freeze check")
freeze = '''import os, subprocess, sys, zipfile
from pathlib import Path
r = subprocess.run([sys.executable, "-m", "pytest", "-q", "tests"], cwd="/kaggle/working/yathavat_repo", capture_output=True, text=True)
print(r.stdout[-3000:], r.stderr[-1000:])
assert r.returncode == 0, "Tests failed, so the model was not started."
os.chdir("/kaggle/working/yathavat_repo"); sys.path.insert(0, os.getcwd())
from yathavat import chaos, checker
from yathavat.dataset import load, manifest_id
from yathavat.run import code_hash, evaluate

FROZEN = @@FROZEN@@
assert code_hash() == FROZEN["code"] and checker.BASE_RULE == FROZEN["rule"], "This is not the frozen code."
where = FROZEN["set"] + "/manifest.json"
sets = next((m.parent.parent for m in Path("/kaggle/input").rglob(where)), None)
if sets is None:
    z = next((z for z in Path("/kaggle/input").rglob("*.zip") if where in zipfile.ZipFile(z).namelist()), None)
    assert z, "Add yathavat_page_sets.zip under Add Input first."
    zipfile.ZipFile(z).extractall("/tmp/sets"); sets = Path("/tmp/sets")
assert manifest_id(sets / FROZEN["set"]) == FROZEN["manifest"], "These are not the frozen pages."
print("Frozen code and pages confirmed")'''
code(freeze.replace("@@FROZEN@@", repr(dict(code=code_hash(), rule=checker.BASE_RULE, set=SET, manifest=MAN))))
md("## 3. Quick check on practice pages\nNothing from the final pages is read here.")
code('''os.environ["HF_HOME"] = "/tmp/hf"
from kaggle_secrets import UserSecretsClient
os.environ["HF_TOKEN"] = UserSecretsClient().get_secret("HF_TOKEN")
from yathavat.ocr import OcrReader, SecondReader
from yathavat.patram import Patram
OUT = Path("/kaggle/working/results"); (OUT / "quick").mkdir(parents=True, exist_ok=True)
patram, ocr, second = Patram(OUT / "calls.jsonl", "/tmp/images"), OcrReader(), SecondReader()
for f in Path("/kaggle/input").rglob("calls.jsonl"):
    print(patram.preload(f), "finished calls reused from", f)
quick = evaluate(list(load(sets / "practice"))[:4], patram, ocr, second, OUT / "quick", stop_after_errors=2, title="FOUR PRACTICE PAGES")
assert quick[2]["accept"] >= 2, "Patram answered fewer than two of four easy pages. Nothing from the final pages was read."''')
md("## 4. The final pages, once")
code(f'scores = evaluate(list(load(sets / "{SET}")), patram, ocr, second, OUT, title="THE FINAL PAGES (frozen before this run)")')
code("""import shutil
save = lambda: shutil.make_archive("/kaggle/working/yathavat_final_results", "zip", OUT)
save()""")
md("## 5. Trick pages\\n24 pages with printed text that tries to talk the model into a wrong answer.")
code("""from yathavat.tricks import trick_pages
(OUT / "tricks").mkdir(exist_ok=True)
tricks = evaluate(list(trick_pages()), patram, ocr, second, OUT / "tricks", title="THE 24 TRICK PAGES")
save()""")
md("## 6. Public benchmark: CHAOS-Bench sample\\nThe final pages are already saved, so a problem here can't lose them.")
code('''try:
    chaos_root = chaos.download("/tmp/chaos")
    trial, words = chaos.sample(chaos_root)
    assert len(words) == chaos.SIZE
    form = chaos.box_format(chaos_root, chaos.spare_words(chaos_root), ocr)
    t = chaos.run(chaos_root, trial, patram, ocr, second, OUT / "quick", "TRIAL WORDS", form)
    assert sum(r["value"] is not None for r in t if r["system"].startswith("2.")) >= 3, "Patram isn't answering the red-box question."
    benchmark = chaos.run(chaos_root, words, patram, ocr, second, OUT, "FIXED SAMPLE", form)
except Exception:
    import traceback
    (OUT / "chaos_problem.txt").write_text(traceback.format_exc())
    print("The benchmark did not finish. The final pages are safe.\\n", traceback.format_exc())
save()
print("Download yathavat_final_results.zip from the Output tab")''')
nb = nbf.v4.new_notebook(cells=cells, metadata={"kernelspec": {"name": "python3", "display_name": "Python 3", "language": "python"}, "language_info": {"name": "python"}})
nbf.validate(nb); nbf.write(nb, sys.argv[1]); print(sys.argv[1], code_hash())
