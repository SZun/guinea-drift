# Which way will it go?

[Download the film](renders/Walkthrough.mp4) · [Read the descriptive transcript](renders/Transcript.txt) · [Get English captions](renders/Walkthrough.vtt)

For an offline screening, keep the four files in [renders](renders) together and open **Watch.html** in a browser. Press Tab to focus the video, then Space to start or pause. The eight chapter buttons jump to specific moments. The captions are part of the picture, so loading the separate WebVTT track during playback will duplicate them.

The map and lab views come from Chrome running the production app. Playwright advances the app clock and moves both lesson sliders hour by hour. The edit compresses wait times, magnifies chart details and adds a pointer based on measured control positions. The May 8 depth experiment and the May 21 buoy comparison are separate cases.

## Rebuild locally

Start [Guinea Drift](../README.md#run-locally) on port 8000. Use the repository Python environment, Chrome, Node, FFmpeg with ffprobe and HyperFrames CLI 0.10.46. Install kokoro-onnx 0.6.1 in a separate Python environment with eSpeak NG available. Set KOKORO_DIR to a folder containing [kokoro-v1.0.onnx and voices-v1.0.bin](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0) and VOICE_PYTHON to that environment's Python executable.

Run these commands from this directory.

```sh
mkdir -p assets compositions renders
curl -fL https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js -o assets/gsap.min.js
node capture.mjs
"$VOICE_PYTHON" voice.py "$KOKORO_DIR"
../.venv/bin/python mix.py
../.venv/bin/python build.py
hyperframes check
hyperframes snapshot --review
hyperframes render --quality delivery --fps 30 -o renders/Walkthrough.mp4
../.venv/bin/python player.py
../.venv/bin/python verify.py
node playback.mjs
```

The synthetic US English voice uses Kokoro's af_heart preset. The instrumental score is synthesized in mix.py. The cue lengths come from speech samples. If you change the narration, review the action times in build.py against timing.json before rendering. The player script also creates a portable ZIP locally.
