"""Check delivery tracks, timing, legibility and caption coverage."""

import json
import re
import subprocess
from pathlib import Path

root = Path(__file__).parent
video = root / "renders" / "Walkthrough.mp4"
assert video.is_file(), "Missing accessible film"
streams = json.loads(
    subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_streams", "-of", "json", video]
    )
)["streams"]
v = next(s for s in streams if s["codec_type"] == "video")
a = next(s for s in streams if s["codec_type"] == "audio")
assert (v["width"], v["height"]) == (1920, 1080)
assert abs(float(a["duration"]) - float(v["duration"])) < 0.1
assert a["channels"] == 2
assert v["avg_frame_rate"] == "30/1"
assert int(a["sample_rate"]) == 48000
assert abs(float(v["duration"]) - 229) < 0.05, "Expected full platform tour"
cues = (root / "renders" / "Walkthrough.vtt").read_text().strip().split("\n\n")[1:]
transcript = (root / "renders" / "Transcript.txt").read_text()
end = 0
for cue in cues:
    times, *lines = cue.splitlines()
    assert 1 <= len(lines) <= 2 and max(map(len, lines)) <= 44, lines
    start, stop = [
        int(m) * 60 + float(s) for m, s in re.findall(r"00:(\d+):(\d+\.\d+)", times)
    ]
    assert end <= start < stop <= float(v["duration"]) + 0.05
    assert len(" ".join(lines)) / (stop - start) <= 20
    assert " ".join(lines).replace("- ", "-") in transcript
    end = stop
assert end > float(v["duration"]) - 3
print(len(cues), "cues verified")
