"""Patram 1.5 client. Every call is a fresh conversation, saved at once and reused only for the same image, prompt and model commit."""
import hashlib
import io
import json
import time
from pathlib import Path

MODEL_ID = "bharatgenai/Patram1.5-7B"
REVISION = "02bef1fe7f87ee19288aacca852a7314567e3d96"
MAX_NEW_TOKENS = 128

LABEL = {"student_name": "student name", "dob": "date of birth", "reg_no": "registration number"}
SPELL = {"student_name": "letter for letter. Do not correct the spelling. ", "dob": "character for character. "}
CROP_PROMPT = "Copy the text in this image exactly, letter for letter. Reply with only the text."


def prompts(field, label=None):
    name = label or LABEL[field]
    return {
        "plain": f"What is the {name}?",
        "exact": f"Copy the {name} exactly as printed, {SPELL.get(field, 'character for character. ')}"
                 "Reply with only the value. If it is not printed on the page, reply NOT_FOUND.",
        "row": f"Look at the row labelled {name.title() if not label else label}. What value is printed there? "
               "Reply with only the value, or NOT_FOUND if there is none.",
    }


def png_bytes(img):
    buf = io.BytesIO()
    img.save(buf, "PNG")
    return buf.getvalue()


class Patram:
    def __init__(self, log, workdir, generate=None, revision=REVISION):
        """generate(path, prompt) -> (text, cut_off). Loads the real model on first use when not given."""
        self.log, self.dir, self.revision = Path(log), Path(workdir), revision
        self.dir.mkdir(parents=True, exist_ok=True)
        self.generate, self.saved = generate, {}
        if self.log.exists():
            self.preload(self.log)

    def preload(self, path):
        n = 0
        for line in Path(path).read_text().splitlines():
            r = json.loads(line)
            if r["revision"] == self.revision and not r["error"]:
                self.saved[r["sig"]] = r
                n += 1
        return n

    def ask(self, image, prompt):
        """Returns a dict with raw, error and seconds."""
        data = image if isinstance(image, bytes) else png_bytes(image)
        sig = hashlib.sha256(data + prompt.encode()).hexdigest()
        if sig in self.saved:
            return self.saved[sig]
        if self.generate is None:
            self.generate = load_model(self.revision)
        path = self.dir / f"{hashlib.sha256(data).hexdigest()[:20]}.png"
        path.write_bytes(data)
        t, raw, err = time.time(), None, None
        try:
            raw, cut_off = self.generate(str(path), prompt)
            err = "cut_off" if cut_off else None
        except Exception as e:                       # logged as a job error, never as an answer
            err = f"{type(e).__name__}: {e}"[:300]
        r = dict(sig=sig, revision=self.revision, prompt=prompt, raw=raw, error=err, seconds=round(time.time() - t, 2))
        self.log.parent.mkdir(parents=True, exist_ok=True)
        with self.log.open("a") as fh:
            fh.write(json.dumps(r, ensure_ascii=False) + "\n")
        if not err:
            self.saved[sig] = r
        return r


def load_model(revision=REVISION, device_map="auto"):
    import torch
    from transformers import pipeline
    pipe = pipeline("image-text-to-text", model=MODEL_ID, revision=revision, trust_remote_code=True,
                    device_map=device_map, torch_dtype=torch.bfloat16)
    off = {str(v) for v in getattr(pipe.model, "hf_device_map", {}).values()} & {"cpu", "disk"}
    if off:
        raise RuntimeError(f"Part of the model is not on a GPU: {off}")

    def generate(path, prompt):
        msgs = [{"role": "user", "content": [{"type": "image", "url": path}, {"type": "text", "text": prompt}]}]
        out = pipe(text=msgs, max_new_tokens=MAX_NEW_TOKENS, do_sample=False, return_full_text=False)[0]["generated_text"]
        text = out if isinstance(out, str) else out[-1]["content"]
        return text, len(pipe.tokenizer(text, add_special_tokens=False)["input_ids"]) >= MAX_NEW_TOKENS - 1
    return generate
