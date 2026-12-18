"""Produce caption-aligned local speech and an original quiet marimba score."""

import json
import math
import subprocess
import textwrap
from pathlib import Path

import numpy as np
from scipy.io.wavfile import write

scenes = [
    (
        "question",
        "Which way will it go?",
        [
            "Welcome to Guinea Drift. Let's explore the ocean off Ghana.",
            "In our model, a surface marker travels east.",
            "What if we release another marker thirty metres below it?",
            "Choose east, west, or neither. Take a moment to predict.",
        ],
    ),
    (
        "tracks",
        "One day off Accra",
        [
            "Three markers start together on May eighth, twenty twenty-two.",
            "On the chart, east is right. The surface marker moves about forty-two kilometres.",
            "At ten metres, the second marker travels about thirty kilometres.",
            "At thirty metres, the last marker ends just over one kilometre west of the start.",
        ],
    ),
    (
        "depth",
        "What changed?",
        [
            "The table shows three separate releases. Each stays at its own depth.",
            "Only depth changed. The water can flow in different directions below the surface.",
            "Would you expect the same result tomorrow?",
        ],
    ),
    (
        "code",
        "Try it in Python",
        [
            "Download the editable Python notebook from the depth lesson.",
            "Find the list of depths. Add ten between zero and thirty.",
            "Run the loop. Each pass releases a new marker.",
            "A positive change in longitude means the marker ended farther east.",
        ],
    ),
    (
        "buoy",
        "Can we follow a real buoy?",
        [
            "Now open Real Drifter. This is a different day, May twenty-first.",
            "A research buoy off Ghana gives us a track to compare with the model.",
            "Both tracks begin at the buoy's first recorded position for that day.",
        ],
    ),
    (
        "compare",
        "Where the paths split",
        [
            "The solid line shows the buoy heading northeast.",
            "The dashed track follows historical model currents.",
            "After one day the model has gone too far east and too little north.",
            "The gap between the endpoints is about seventeen kilometres.",
        ],
    ),
    (
        "error",
        "How big is that miss?",
        [
            "If we had left our marker at the start, it would miss by forty-one kilometres.",
            "The shorter bar shows the model came closer in this case.",
            "The buoy had lost its underwater anchor, called a drogue.",
            "Wind could push it in ways our current-only model leaves out.",
        ],
    ),
    (
        "finish",
        "Your turn",
        [
            "One case cannot tell us how well the model forecasts drift.",
            "In pairs, choose a new release. Predict the direction before you run it.",
            "Swap results. What observation would help you check your idea?",
            "Guinea Drift is a classroom experiment. Never use it for rescue decisions.",
        ],
    ),
]
rate = 48000


def stamp(t):
    ms = round(1000 * t)
    return f"00:{ms // 60000:02}:{ms // 1000 % 60:02}.{ms % 1000:03}"


def audio(i, line):
    path = Path(f"assets/voice{i}.aiff")
    subprocess.run(["say", "-v", "Samantha", "-r", "162", "-o", path, line], check=True)
    raw = subprocess.check_output(
        [
            "ffmpeg",
            "-loglevel",
            "error",
            "-i",
            path,
            "-ar",
            str(rate),
            "-ac",
            "1",
            "-f",
            "f32le",
            "-",
        ]
    )
    return np.frombuffer(raw, dtype="<f4")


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
            samples = audio(len(voice), line)
            voice.append((t, samples))
            stop = (
                math.ceil(
                    (t + max(len(samples) / rate + 0.23, len(line) / 17, 2.0)) * 10
                )
                / 10
            )
            wrap = textwrap.wrap(line, 42)
            assert len(wrap) <= 2, wrap
            cues.append((t, stop, wrap))
            transcript.append(line)
            t = round(stop + 0.2, 1)
        t = round(t + (2 if key == "question" else 0.4), 1)
        timings.append([key, title, start, t])
    duration = math.ceil(t + 2)
    timings[-1][-1] = duration
    cues.append((t, duration, ["[Music fades]"]))
    transcript.append("[Music fades]")
    Path("renders/Transcript.txt").write_text("\n".join(transcript) + "\n")
    Path("renders/Crossing.vtt").write_text(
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
