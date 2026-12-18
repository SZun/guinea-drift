"""Mix neural speech and the original score. Derive caption times from audio samples."""

import hashlib
import json
import math
import textwrap
from pathlib import Path

import numpy as np
from scipy.io.wavfile import write
from scipy.signal import resample_poly

from story import chapters

scenes = [(k, title, lines) for k, title, _, lines in chapters]
rate = 48000


def stamp(t):
    ms = round(1000 * t)
    return f"00:{ms // 60000:02}:{ms // 1000 % 60:02}.{ms % 1000:03}"


def audio(line):
    path = Path("assets") / (hashlib.sha256(line.encode()).hexdigest() + ".npy")
    return resample_poly(np.load(path), 2, 1)


def build():
    t = 2.0
    cues = [(0, 2, ["[Soft instrumental music begins]"])]
    timings = []
    voice = []
    transcript = [
        "Guinea Drift — Which way will it go?",
        "English narration with integrated descriptions",
    ]
    for key, title, lines in scenes:
        start = t if timings else 0
        transcript.append("\n" + stamp(start) + "  " + title)
        if not timings:
            transcript.append(cues[0][2][0])
        for line in lines:
            samples = audio(line)
            voice.append((t, samples))
            stop = (
                math.ceil(
                    (t + max(len(samples) / rate + 0.23, len(line) / 17, 2.0)) * 10
                )
                / 10
            )
            wrap = (
                textwrap.wrap(
                    line, max(30, min(42, len(line) // 2 + 6)), break_on_hyphens=False
                )
                if len(line) > 42
                else [line]
            )
            assert len(wrap) <= 2, wrap
            cues.append((t, stop, wrap))
            transcript.append(line)
            t = round(stop + 0.2, 1)
        t = round(t + (0.55), 1)
        timings.append([key, title, start, t])
    duration = math.ceil(t + 2)
    timings[-1][-1] = duration
    cues.append((t, duration, ["[Music fades]"]))
    transcript.append("[Music fades]")
    Path("renders/Transcript.txt").write_text("\n".join(transcript) + "\n")
    Path("renders/Walkthrough.vtt").write_text(
        "WEBVTT\n\n"
        + "\n\n".join(
            stamp(a) + " --> " + stamp(b) + "\n" + "\n".join(lines)
            for a, b, lines in cues
        )
        + "\n"
    )
    Path("timing.json").write_text(json.dumps([timings, cues], indent=2))
    mix = np.zeros((duration * rate, 2), dtype=np.float32)
    for at, clip in voice:
        offset = round(at * rate)
        mix[offset : offset + len(clip)] += clip[:, None] * min(
            0.78 / max(abs(clip)), 0.105 / np.sqrt(np.mean(clip**2))
        )

    def note(at, midi, gain, pan, decay):
        offset = round(at * rate)
        x = np.arange(min(len(mix) - offset, rate * 5)) / rate
        phase = x * (2 * np.pi * 440 * 2 ** ((midi - 69) / 12))
        wave = np.sin(phase) + 0.22 * np.sin(2.01 * phase) + 0.06 * np.sin(3 * phase)
        env = (1 - np.exp(-x * 65)) * np.exp(-x / decay)
        mix[offset : offset + len(x)] += (
            gain * (wave * env)[:, None] * np.sqrt([1 - pan, pan])
        )

    for i in range(math.ceil(duration / 0.8)):
        chord = [
            (45, 52, 59, 60),
            (41, 48, 57, 64),
            (48, 55, 59, 62),
            (43, 50, 57, 59),
        ][i // 8 % 4]
        n = chord[[0, 2, 1, 3, 0, 1, 3, 2][i % 8]]
        note(
            i * 0.8,
            n + (12 if i % 2 else 0),
            0.011 if i else 0.028,
            0.3 if i % 2 else 0.7,
            1.1,
        )
    for _, _, at, _ in timings:
        note(at, 76, 0.019, 0.5, 0.58)
    mix[-rate * 2 :] *= np.linspace(1, 0, rate * 2)[:, None]
    write("assets/sound.wav", rate, (mix * 32767).astype("int16"))
    print(duration)


if __name__ == "__main__":
    build()
