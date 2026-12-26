"""Entry point for a Hugging Face ZeroGPU Space. make_space.py copies it there as app.py."""
import spaces                                         # must come before anything that touches the GPU
from spaces.zero import ZeroGPUMiddleware
from spaces.zero.context import ZeroGPUContext, set_context_var

import uvicorn

from server import create_app
from yathavat.patram import REVISION, load_model

read = load_model(REVISION, device_map="cuda")


@spaces.GPU(duration=30)
def generate(path, prompt):
    return read(path, prompt)


# Each job runs under its visitor's own daily GPU allowance.
app = create_app("live", load=lambda ocr: generate, around=lambda headers: set_context_var(ZeroGPUContext(headers=headers)))
app.add_middleware(ZeroGPUMiddleware)

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=7860, log_level="warning")
