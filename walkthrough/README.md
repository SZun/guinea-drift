# Guinea Drift · Full application tour

[Download the film](renders/Walkthrough.mp4) · [Read the descriptive transcript](renders/Transcript.txt) · [Get English captions](renders/Walkthrough.vtt)

For an offline screening, keep the four files in [renders](renders) together and open **Watch.html** in a browser. Press Tab to focus the video, then Space to start or pause. The 17 chapter buttons jump to specific moments. When paused, the current line also appears below the video. The captions are part of the picture, so loading the separate WebVTT track during playback will duplicate them.

The map and lab views come from Chrome running the production app. Playwright advances the app clock and moves both lesson sliders hour by hour. At 0:13 the presentation view shows faint broken streaks near shore. These [coastal estimates](../docs/methods.md#coastal-texture) affect only the chart. The edit compresses wait times, magnifies chart details and adds a pointer to guide attention. The Python chapters show the browser editor, keystrokes, Run Python output and the ROMS converter using a synthetic history file. The May 8 depth experiment and the May 21 buoy comparison are separate cases.

## Choose a chapter

| Time | Chapter |
| --- | --- |
| 0:00 | Explore the Gulf of Guinea |
| 0:16 | Search and rescue |
| 0:32 | Research controls |
| 0:46 | Check the numerics |
| 0:59 | Pin and compare runs |
| 1:14 | Marine plastic |
| 1:31 | Fish larvae |
| 1:45 | Uncertainty lab |
| 1:57 | Save and reproduce |
| 2:06 | Bring in another ocean model |
| 2:14 | Ten guided experiments |
| 2:29 | An idealized tide |
| 2:38 | Make a prediction |
| 2:47 | Compare three depths |
| 3:00 | A buoy off Ghana |
| 3:07 | Where the paths split |
| 3:25 | Run your own Python experiment |

## Rebuild locally

Build and serve the [GitHub Pages version](../docs/browser.md#reproduce-the-static-build) on port 8321. Keep that server running for the captures. Use the repository Python environment, Chrome, Node, FFmpeg with ffprobe and HyperFrames CLI 0.10.46. Install kokoro-onnx 0.6.1 in a separate Python environment with eSpeak NG available. Set KOKORO_DIR to a folder containing [kokoro-v1.0.onnx and voices-v1.0.bin](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0) and VOICE_PYTHON to that environment's Python executable.

Run these commands from this directory.

```sh
mkdir -p assets compositions renders
curl -fL https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js -o assets/gsap.min.js
node capture.mjs
node tour.mjs
../.venv/bin/python -m unittest test_tour verify_capture
../.venv/bin/python examples.py
node examples.mjs
"$VOICE_PYTHON" voice.py "$KOKORO_DIR"
../.venv/bin/python mix.py
../.venv/bin/python build.py
hyperframes check
hyperframes snapshot --review
hyperframes render --quality delivery --fps 30 -o assets/master.mp4
ffmpeg -i assets/master.mp4 -c:v libx264 -preset fast -crf 19 -pix_fmt yuv420p -c:a copy -movflags +faststart renders/Walkthrough.mp4
../.venv/bin/python player.py
../.venv/bin/python verify.py
node playback.mjs
```

The synthetic US English voice uses Kokoro's af_heart preset. The speech input specifies “boo-ee” for “buoy” and “co-VAIR-ee-ance” for “covariance”. The captions preserve the standard spellings. The instrumental score is synthesized in mix.py. The cue lengths come from speech samples. If you change the narration, review the action times in build.py against timing.json before rendering. The player script also creates a portable ZIP locally.
