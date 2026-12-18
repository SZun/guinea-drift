"""Synthesize the narration locally using Kokoro ONNX 0.6.1."""

import sys
from pathlib import Path

import numpy as np
from kokoro_onnx import Kokoro
from pronunciation import clip_path, spoken
from story import chapters

folder = Path(sys.argv[1])
model = Kokoro(str(folder / "kokoro-v1.0.onnx"), str(folder / "voices-v1.0.bin"))
for key, _, _, lines in chapters:
    for line in lines:
        path = clip_path(line)
        if path.exists():
            continue
        speech = line
        override = "buoy" in line.lower()
        if override:
            speech = spoken(model.tokenizer.phonemize(line, "en-us"))
            assert "bˈuːi" in speech, speech
            print(speech, flush=True)
        audio, rate = model.create(
            speech, is_phonemes=override, voice="af_heart", speed=0.99, lang="en-us"
        )
        assert rate == 24000 and np.isfinite(audio).all() and len(audio) > rate
        print(key, round(len(audio) / rate, 1), line, flush=True)
        np.save(path, audio)
