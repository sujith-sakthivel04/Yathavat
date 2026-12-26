"""Is the picture of this value good enough to trust? The limits sit just outside the worst practice pages. Past them the OCR reader starts to miss
many values, so a new photo helps more than another try."""
import numpy as np

from .locate import ink_mask

LIMITS = dict(height=10, contrast=50, blur=0.25)         # worst practice page: height 17, contrast 69, blur 0.21. Shrunk crops read well down to 11.


def measure(crop):
    """height: ink height in pixels. contrast: paper minus ink, 0 to 255. blur: width of a letter edge as a share of the ink height."""
    a = np.asarray(crop.convert("L"), dtype=np.float32)
    rows = np.flatnonzero(ink_mask(crop.convert("L")).any(1))
    if len(rows) < 2 or a.shape[1] < 4:
        return dict(height=0, contrast=0.0, blur=9.0)
    height = int(rows[-1] - rows[0] + 1)
    contrast = float(np.median(a) - np.percentile(a, 1))
    calm = (a[:-2] + a[1:-1] + a[2:]) / 3 if a.shape[0] > 4 else a
    slope = float(np.percentile(np.abs(np.diff(calm, axis=1)), 99))
    return dict(height=height, contrast=round(contrast, 1), blur=round(contrast / max(slope, 0.1) / height, 3))


def problems(m):
    """Plain-language reasons to retake the photo. Empty when it is good enough."""
    out = []
    if m["height"] < LIMITS["height"]:
        out.append("the text is too small in the photo, so move closer")
    if m["contrast"] < LIMITS["contrast"]:
        out.append("the text is too faint, so use more light")
    if m["blur"] > LIMITS["blur"]:
        out.append("the text is too blurry, so hold still and refocus")
    return out
