# Yathavat web app

A React interface in `ui/src` (`App.jsx` wires it up). It opens on an Overview with the scores, a 7-stop tour and a list of everything to try. The tabs are Form desk, Benchmarks, Flagged diffs, Name check and Page audit. All of them work without a server, on recorded Patram answers. With Patram loaded on the server, the forms, trick pages and typed names can also be checked live. The app imports the checker from `../repo`, or from the folder above it in this repository, and never changes its decisions.

To change the pages: `cd ui && npm install`, edit the files in `src/`, then `npm run build`, which writes `static/app.js`. `npm test` checks the codepoint diff. It uses `framer-motion`, `lucide-react`, `recharts` and `canvas-confetti`. An optional muted background loop can be added as `static/uv-press-loop.mp4`; without it the header just shows the glyph canvas. `LazyMotion` loads `domMax`, because `domAnimation` leaves out the `layoutId` slides.

## Form desk

It has seven steps: check a whole form, your own page (below), many pages at once, compare two documents, the review desk, "Try to fool it", and the record.

- `desk.py` holds the server side (`/api/desk/photo`, `pages`, `form`, `compare`, `fool`, `verify`). `photo` says whether a photo is good enough to read, without Patram, so it works in every mode. `pages` splits a PDF of up to 20 pages. It only calls the checker in `../repo` (version 2, code a361d93eeefe).
- `ui/src/desk/` holds the screens, and `ui/src/styles/desk.css` their style. `record.js` keeps the record in the browser in the same format as `yathavat/audit.py`, and `export.js` writes the CSV and Excel files.
- `camera.js` holds the live camera hints, which are only a guide. Browsers allow the camera only on `localhost` or https. Elsewhere the button opens the phone’s own camera.
- `make_desk.py` writes the ready examples: `ui/src/data/desk.json` and `static/desk/`. Every field says whether its answer was recorded from Patram or written by us.
- Live checks need Tesseract as well as RapidOCR. On Windows: `winget install UB-Mannheim.TesseractOCR`. Without it the look-alike alarm is off and the desk says so. The Modal image installs it.
- A live decision carries a seal made with the server's access code (`--key`, or `APP_KEY` on Modal). Without an access code, seals last until the server stops.

## Your own page

`ui/src/own/` lets a visitor bring any page and paste what any AI said is on it. The second reader runs in the browser (`worker.js`), so the page is never sent anywhere. It uses the same PP-OCRv6 models as RapidOCR in the scored runs, but it is a new version for the browser and the scores don't cover it. The Tesseract look-alike check is missing there. `static/own/` holds the models and the runtime, about 46 MB, fetched on the first use only. `node own.test.mjs` in `ui` checks the rule and the labels.

## Run

```
pip install -r requirements.txt
python server.py               # recorded answers and results, no GPU
python server.py --stand-in    # a fake model, to try the live screens
python server.py --live        # real Patram, about 32 GB of GPU memory, HF_TOKEN with access to the model
```

Then open http://127.0.0.1:8000/. Add `--key CODE` to require `?key=CODE` in the link.

Tests: `python -m pytest -q tests`

## Live link

**Modal** (starts a GPU only when someone uses the app):

```
python make_deploy.py modal deploy
cd deploy
modal run modal_app.py       # first check: downloads Patram and reads one known page
modal deploy modal_app.py    # goes online
```

It needs a Modal secret named `yathavat` with `HF_TOKEN` and `APP_KEY`. People open `ADDRESS/?key=APP_KEY`. `modal app stop yathavat` takes it offline.

**Hugging Face ZeroGPU** works on PRO, or free on an account with a verified email that is over 30 days old (choose Gradio, then ZeroGPU): `python make_deploy.py space space`, then upload that folder to a Gradio Space with a secret named `HF_TOKEN`.

**Static host** (a Hugging Face static Space, Cloudflare Pages, Netlify): `python make_static.py OUT` writes plain files with the recorded answers and results. Add `--notebook LINK` to point visitors to the notebook that runs Patram on their own page. `--live https://NAME.modal.run` lets people with `?key=APP_KEY` run live tests on the Modal server.

## Results

`data/final/`, `data/photos/`, `data/tricks/` and `data/chaos.json` hold the final run (frozen code `a361d93eeefe`). `data/pilot/` and `data/practice/` hold the development runs. `python make_ui_data.py` counts the scores again and writes them for the pages, then run `npm run build` in `ui/`. The pages under "Flagged diffs" are chosen in `recorded.py`. The final pages have been used, so don't tune the checker on them.

## Limits

Printed English text, one page per image, with the label beside the value. Uploads are kept in memory and dropped with the result. Fonts: Space Grotesk, IBM Plex Mono and Noto Sans Devanagari, under the Open Font License (see `static/fonts`).
