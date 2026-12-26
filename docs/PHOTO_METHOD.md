# Evaluation methodology: real phone photos

- **Pages:** 30 sheets, printed on ordinary paper. They are undamaged versions of 30 name pages from the frozen final set (manifest `1619ef8e2eedbea2`), three pairs in each of five fonts. All people and institutions are fictional.
- **Camera:** OnePlus Nord 6, one photo of each sheet, 25 December 2026, 19:32 to 19:41 IST. The checker (code `a361d93eeefe`) was frozen before the photos were taken.
- **Rotation:** Three photos were taken in the wrong orientation. The entrant rotated them on the phone before scoring: `IMG_20261225_194428.jpg` (F013A), `IMG_20261225_194443.jpg` (F013B) and `IMG_20261225_194457.jpg` (F016A). Rotating saved them again as JPEG, at 2304 x 4094 pixels instead of 2304 x 4096. The entrant reports no other editing of these three.
- **Nothing left out:** All 30 photos are scored. One is badly shaken (`IMG20261225194016.jpg`) and was kept on purpose.
- **Matching photos to sheets:** Page numbers were read by eye from the footer before scoring. The shaken photo's footer can't be read. It was matched to F017A because the other 29 sheets were accounted for.
- **Before scoring:** Neither Patram nor OCR was run on the photos. The notebook checks a SHA-256 fingerprint of every photo (photo list `51ee25d405d39701`).
- **Scoring:** One run on Kaggle with `Yathavat_2_Photo_Run.ipynb`. Photos are shrunk to at most 1,800 pixels on the longest side, as the app does. The result is kept whatever it says.
- **Limits:** One phone, one person and one setting, with 30 photos. This is a small check on real photos, and it is reported separately from the 150-page final score because the sheets repeat 30 of those pages.
