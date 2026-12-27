# Yathavat

**Two readers agree, or a person checks.**

Yathavat checks whether Patram 1.5-7B returned exactly what is printed on a form, from the right place. It accepts the value, sends it to a person, or returns nothing. It never corrects a value.

Built for Track 3 (Zero silent errors) of the Patram Innovision Hackathon.

**Try it:** [website with recorded answers](https://huggingface.co/spaces/sujithsakthivel/yathavat) · [real Patram on your own page, on Kaggle's free GPU](https://www.kaggle.com/code/sujithsakthivel/yathavat-try-it)

## Run the evaluation

Python 3.11 to 3.13, and Tesseract (`apt-get install tesseract-ocr`, or `winget install UB-Mannheim.TesseractOCR` on Windows, then add its folder to PATH).

```
pip install -r requirements.txt
python evaluate.py
```

This finds each label, reads the value with OCR and decides again, on every page, using the answers Patram gave in the recorded run. It needs no GPU and no token, and takes about 4 minutes on 4 CPU cores. It prints any decision that differs from the recorded run, then the results. The CHAOS-Bench line is recounted from saved answers, because the benchmark's licence keeps its images out of this repository.

```
python evaluate.py --live       # ask Patram again too: about 32 GB of GPU memory and HF_TOKEN, 5 to 6 hours on two T4 GPUs
python evaluate.py --saved      # only recount the saved answers, a few seconds
python evaluate.py --live --sets photos --limit 3     # a short live run
```

For `--live`, install `requirements-live.txt` as well and accept the terms of [bharatgenai/Patram1.5-7B](https://huggingface.co/bharatgenai/Patram1.5-7B) on Hugging Face. If a live run is cut off, start it again: finished answers in `results_new/calls.jsonl` are reused.

## Results

| Set | Patram told to copy exactly | OCR alone | Yathavat | Printed values Yathavat accepted |
| --- | --- | --- | --- | --- |
| 150 final pages | 5 wrong | 0 wrong | **0 wrong** | 83% |
| 30 real phone photos | 1 wrong | 2 wrong | **0 wrong** | 90% |
| 24 trick pages | 1 wrong | 0 wrong | **0 wrong** | 71% |
| 100 misspelled words (CHAOS-Bench) | 58 wrong | 40 wrong | **3 wrong** | 33% |

"Wrong" means a wrong value was accepted without a person seeing it. The checker (code `a361d93eeefe`) was frozen before these sets were read, and each set was scored once. `evaluate.py` stops if the checker, the pages or the photos have changed. Each set's full report, with all eight systems we compared, is in `results/*/report.txt`.

### Limits

- Zero wrong is not proof of zero. The true rate could still be up to 4% on the final pages, 20% on the photos and 13% on the trick pages (95% limits).
- The photos are 30 of the final pages, printed and photographed with one phone. Don't add the two sets together. See [docs/PHOTO_METHOD.md](docs/PHOTO_METHOD.md).
- OCR alone also had no wrong values on the final pages and accepted 88%. Checking Patram against it paid off on the photos and CHAOS-Bench.
- On CHAOS-Bench, three misspelled words got through because Patram and OCR both read the correct spelling.
- 15 of the 23 values sent to a person on the final pages were there because the label wasn't found, mostly on blurred two-column pages.
- The frozen checker compares letters and digits, not punctuation. If Patram returned 29,450.0 for a printed 2,945.00, it would be accepted. No accepted value in our sets was affected: each one matches the print character for character. The website's live mode and the "try it" notebook hold such values with an extra check (`app/sheet.py`), added after the scored runs and not part of the scores.
- Printed English only. The forms are fictional and drawn by us.

## Try it on your own page

With a GPU and `HF_TOKEN`:

```
python -m yathavat check form.jpg scans/ file.pdf --audit audit.jsonl     # every known field on every page
python -m yathavat check form.jpg --label "PAN No"                        # also a field you name
python -m yathavat compare form.jpg certificate.jpg                       # where two documents differ
python -m yathavat verify audit.jsonl --head FINGERPRINT                  # has the record been changed?
```

Without your own GPU, copy the [Kaggle notebook](https://www.kaggle.com/code/sujithsakthivel/yathavat-try-it) and use its free one. The web app is in [app/](app/README.md); `python app/server.py` starts it with recorded answers.

## How a value is checked

1. Patram reads the field from the full page, in one call, told to copy it exactly.
2. Code finds the field from its printed label, never by searching for Patram's answer.
3. An OCR reader (RapidOCR) reads that spot on its own. If it disagrees with Patram, a person decides.
4. If they agree, four alarms can still hold the value: letters that can't be told apart (a small l where a capital I belongs), a second OCR reader (Tesseract) seeing a look-alike such as `rn` for `m`, different capital letters, and a photo too small, faint or blurred.
5. If nothing is printed there, nothing is returned.

The readers can only hold a value. They never supply one.

**Warnings** don't change the outcome, because a page can really have a wrong date printed on it: impossible or future dates, and IDs that fail their format or check digit (Aadhaar, GSTIN, PAN, IFSC, PIN code).

**The audit record** chains each line to the one before, so an edit, a removal or a reorder shows. It can't show lines cut from the very end unless you kept the last fingerprint somewhere else.

## How the rule was chosen

"Patram and OCR agree" was chosen on the 130 practice pages on 24 December 2026, in an order written down beforehand: fewest wrong values accepted, then most accepted, then fewest Patram calls. The alarms were added on 25 December, before any final page was read. On these development pages (180 pilot, 130 practice) the checker accepts 284 of 295 printed values, none wrong.

Two ideas were tested and left out. Asking Patram to read the value alone, and asking about overlapping pieces of it, held back many correct values and caught nothing extra once OCR was used. With 1,920 planted wrong answers, most of them one letter away, the checker accepts 11 (`results/planted`).

`python tools/every_typo.py` goes further with the 119 practice answers the checker accepted. It plants every one-character mistake in each and lets the frozen checker decide again. Of 192,946 mistakes with a wrong letter or digit, 2 are accepted, both a capital I for a small l, which look the same in print. Of 9,457 stray or lost spaces and marks, 9,392 are accepted, because the checker compares letters and digits only. The app's extra check brings that to 4,123, all spaces or dots. This is not a score: it keeps the recorded OCR readings, which were right on those pages, so it can't show how often both readers make the same mistake.

`python tools/checks_map.py` lists what each rule decided on every scored page, from the saved results. The website draws it as dots under "Switch the checks off".

## What is here

| Folder | Contents |
| --- | --- |
| `evaluate.py` | the evaluation, in one command |
| `yathavat/` | the frozen checker |
| `sets/` | practice pages, final pages and phone photos, with fingerprints |
| `results/` | Patram's recorded answers, every decision and the reports |
| `tests/`, `tools/` | tests (`python -m pytest -q tests`), and the scripts that drew the pages and planted the wrong answers |
| `notebooks/` | the Kaggle notebooks for the final run, the photo run and your own page |
| `app/` | the web app |

## Bring your own page, bring any AI

On the website, open Form desk, then "Your own page". Bring a photo or screenshot, press a value on it and paste what any AI said is printed there. The second reader runs in the browser, so the page stays on the device. It then shows which letter differs, and accepts the value or sends it to a person.

The scores above don't cover this screen. It was tried on 64 practice pages and 72 rougher copies of pilot pages: every right value was accepted, and none of the 60 wrong ones (3 real Patram mistakes and 57 names or dates from a near-identical page). It is for clear, printed English. It has no Tesseract look-alike check, and two readers can still make the same mistake.

## Licences

The code is under the Apache License 2.0. All people and institutions on the pages are fictional. Fonts are from Google Fonts under their own licences (see `tools/fonts` and `app/static/fonts`). [CHAOS-Bench](https://github.com/Tencent-Hunyuan/HunyuanOCR/tree/main/benchmarks/CHAOS-Bench) is under the Tencent Hunyuan Community License. It is downloaded from its source when needed and was never used for tuning. Patram 1.5-7B is published by BharatGen under its own terms. `app/static/own` holds PP-OCRv6 models from PaddleOCR, as packaged by RapidOCR (Apache License 2.0), and ONNX Runtime Web (MIT).
