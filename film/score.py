"""Original 96 bpm ambient score. Render locally with uv run python film/score.py."""

from pathlib import Path

import numpy as np
from scipy.io.wavfile import write
from scipy.signal import butter, sosfilt

rate = 48000
duration = 80
audio = np.zeros((duration * rate, 2))
random = np.random.default_rng(212)


def note(at, midi, length, amp, attack, decay, pan=0.5):
    k = int(at * rate)
    t = np.arange(min(len(audio) - k, int(length * rate))) / rate
    f = 440 * 2 ** ((midi - 69) / 12)
    env = (
        (1 - np.exp(-t / attack)) * np.exp(-t / decay) * np.minimum(1, (length - t) * 5)
    )
    a = 2 * np.pi * f * t
    tone = (
        np.sin(a)
        + 0.19 * np.sin(2.001 * a + 0.08 * np.sin(5 * t))
        + 0.09 * np.sin(3.005 * a)
    )
    audio[k : k + len(t)] += amp * (tone * env)[:, None] * np.sqrt([1 - pan, pan])


chords = [
    (38, 50, 57, 61, 64),
    (35, 47, 54, 57, 62),
    (31, 43, 50, 59, 62),
    (33, 45, 52, 57, 59),
]
for bar in range(32):
    chord = chords[(bar // 2) % 4] if bar < 30 else chords[0]
    start = bar * 2.5
    if bar % 2 == 0:
        for i, key in enumerate(chord):
            note(start, key, 7, 0.125 if not i else 0.056, 0.48, 4, 0.22 + i * 0.14)
    if bar % 8 == 0:
        note(start, 86, 3, 0.065, 0.002, 0.85)
    if bar < 30:
        for i, degree in enumerate(
            ([2, 4, 3, 1], [3, 2, 1, 4], [1, 3, 4, 2], [2, 3, 1, 2])[bar // 8]
        ):
            if bar % 2 == 1 and i == 2:
                continue
            note(
                start + 0.625 * i,
                chord[degree] + (12 if i in (0, 2) else 0),
                2,
                0.067,
                0.008,
                0.57,
                0.34 + 0.25 * (i % 2),
            )
        note(start, 26, 0.55, 0.19, 0.006, 0.13)
        if 8 <= bar < 30:
            note(start + 1.25, 38, 0.38, 0.12, 0.004, 0.09)
    for channel in range(2):
        size = rate * 2 + rate // 2
        wash = sosfilt(
            butter(2, [800, 4300], btype="bandpass", fs=rate, output="sos"),
            random.normal(size=size),
        )
        audio[int(start * rate) : int(start * rate) + size, channel] += (
            0.009 * wash * np.sin(np.linspace(0, np.pi, size)) ** 3
        )
for offset, vol in [(22500, 0.17), (45000, 0.09), (67500, 0.05)]:
    audio[offset:] += audio[:-offset, ::-1] * vol
audio[-3 * rate :] *= np.linspace(1, 0, 3 * rate)[:, None]
audio[:2400] *= np.linspace(0, 1, 2400)[:, None]
write(
    Path(__file__).parent / "assets" / "undertow.wav",
    rate,
    (audio * 0.78 / abs(audio).max() * 32767).astype("int16"),
)
