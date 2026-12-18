# Which way will it go?

[Watch locally](renders/Watch.html) · [MP4](renders/Crossing.mp4) · [Accessible viewing package](renders/Guinea-Drift-Field-Lab.zip) · [Transcript](renders/Transcript.txt) · [Captions](renders/Crossing.vtt)

Extract the entire ZIP before opening Watch.html. Select a chapter to seek. Press Space on the video to play or pause. Captions are part of the image, so avoid loading the optional WebVTT file over the movie.

The film uses the [depth lesson](../docs/depth.md) and [observed drifter case](../docs/observations.md). The first and second examples have different dates. The reference trajectories use hourly model positions. The third notebook supplies the Python example.

## Rebuild locally

Keep the prepared app running on port 8000. From this directory on macOS with Chrome, FFmpeg, Node, the project dependencies and the Samantha system voice available, run the following. Generated audio, screenshots and exports stay local.

```sh
mkdir -p assets renders compositions
curl -fsSL https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js -o assets/gsap.min.js
node capture.mjs
../.venv/bin/python narration.py
../.venv/bin/python build.py
npm run check
npm run render -- --quality delivery --fps 30 -o renders/Crossing.mp4
../.venv/bin/python player.py
../.venv/bin/python verify.py
node playback.mjs
```

Use the same voice version when reproducing timing. Run player.py after rendering to create the chapter player and descriptive transcript. See [review notes](REVIEW.md).
