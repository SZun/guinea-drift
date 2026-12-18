"""Synthesize the narration locally using Kokoro ONNX 0.6.1."""

import hashlib
import sys
from pathlib import Path

import numpy as np
from kokoro_onnx import Kokoro

from story import chapters

folder = Path(sys.argv[1])
model = Kokoro(str(folder / "kokoro-v1.0.onnx"), str(folder / "voices-v1.0.bin"))
for key, _, _, lines in chapters:
    for line in lines:
        path = Path("assets") / (hashlib.sha256(line.encode()).hexdigest() + ".npy")
        if path.exists():
            continue
        audio, rate = model.create(line, voice="af_heart", speed=0.99, lang="en-us")
        assert rate == 24000 and np.isfinite(audio).all() and len(audio) > rate
        print(key, round(len(audio) / rate, 1), line, flush=True)
        np.save(path, audio)
