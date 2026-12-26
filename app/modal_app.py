"""Runs the live app on Modal. The pages sit on a small CPU container. The GPU starts when someone asks for a read and stops after five idle minutes.

  modal run modal_app.py       downloads Patram once, reads one known page, and prints the answer
  modal deploy modal_app.py    puts the app online and prints its address

Needs a Modal secret named `yathavat` with HF_TOKEN and APP_KEY. Open the app as ADDRESS/?key=APP_KEY.
"""
from pathlib import Path

import modal

SITE = Path(__file__).parent / "site"
web_image = modal.Image.debian_slim(python_version="3.12").apt_install("libgl1", "libglib2.0-0", "tesseract-ocr").pip_install(
    "fastapi>=0.115", "python-multipart", "rapidocr==3.10.1", "onnxruntime", "matplotlib", "numpy", "pillow", "pypdfium2").add_local_dir(SITE, "/site")
gpu_image = modal.Image.debian_slim(python_version="3.12").pip_install(
    "torch==2.10.0", "torchvision==0.25.0", "transformers==4.57.6", "accelerate", "matplotlib", "numpy", "pillow").env(
    {"HF_HOME": "/weights"}).add_local_dir(SITE, "/site")
app, weights, secret = modal.App("yathavat"), modal.Volume.from_name("patram-weights", create_if_missing=True), modal.Secret.from_name("yathavat", required_keys=["HF_TOKEN", "APP_KEY"])


# One GPU at most, so a busy day can't run up several at once.
@app.cls(image=gpu_image, gpu="A10", memory=20480, secrets=[secret], volumes={"/weights": weights}, max_containers=1, scaledown_window=300, timeout=180, startup_timeout=1800)
class PatramGPU:
    @modal.enter()
    def start(self):
        import sys
        sys.path.insert(0, "/site")
        from yathavat.patram import REVISION, load_model
        self.read = load_model(REVISION, device_map="cuda")
        weights.commit()

    @modal.method()
    def generate(self, data: bytes, prompt: str):
        import tempfile
        with tempfile.NamedTemporaryFile(suffix=".png") as f:
            f.write(data)
            f.flush()
            return self.read(f.name, prompt)


# Jobs live in memory, so there must be exactly one web container.
@app.function(image=web_image, cpu=2, memory=2048, secrets=[secret], max_containers=1, scaledown_window=600, timeout=600)
@modal.concurrent(max_inputs=100)
@modal.asgi_app()
def web():
    import os
    import sys
    sys.path.insert(0, "/site")
    from server import create_app
    gpu = PatramGPU()

    def generate(path, prompt):
        return gpu.generate.remote(Path(path).read_bytes(), prompt)
    return create_app("live", lambda ocr: generate, key=os.environ["APP_KEY"])


@app.function(image=web_image)
def sample():
    import sys
    sys.path.insert(0, "/site")
    import recorded
    from yathavat.patram import png_bytes, prompts
    result, page, _ = recorded.case("P27B")
    return png_bytes(page), prompts("student_name")["exact"], result["printed"], result["answer"]


@app.local_entrypoint()
def main():
    import time
    data, prompt, printed, before = sample.remote()
    print("Starting Patram. The first time takes several minutes, because it downloads about 16 GB.")
    raw, cut_off = PatramGPU().generate.remote(data, prompt)
    t = time.time()
    PatramGPU().generate.remote(data, prompt)
    print(f"Printed on the page:      {printed}\nPatram on Kaggle, 24 Dec: {before}\nPatram here, now:         {raw}\nOne read took {time.time() - t:.1f} seconds. Next: modal deploy modal_app.py")
