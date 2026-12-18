# Follow the ring

[Play the local MP4](renders/Guinea-Drift.mp4) on a laptop or projector. The 80-second film follows particle 0 in four separate simulations of the same historical day. The white ring resets at each chapter. Results for the cloud describe a population of 2,000 simulated particles. The soundtrack is instrumental and all explanations appear on screen.

| Start | Experiment | What to watch |
| --- | --- | --- |
| 0 s | Rescue drift | Compare the ring, the reference path and the spreading cloud. |
| 20 s | Marine plastic | Look for the assumptions about mass and windage. |
| 40 s | Larval connectivity | Compare the marked larva with settlement across the whole release. |
| 60 s | Current sensitivity | Compare spread within groups with spread after pooling groups. |

## Recreate the film

The local render and generated media stay out of Git. On a fresh checkout, follow the [app setup](../README.md) first. Start `make demo` from the repository root in another terminal. Use Chrome, the project's web dependencies, the Python environment, Node.js and FFmpeg. From this folder run the following commands.

```sh
mkdir -p assets renders
curl -fsSL https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js -o assets/gsap.min.js
node capture.mjs
../.venv/bin/python score.py
../.venv/bin/python build.py
npm run check
npm run render -- --quality delivery --fps 30 -o renders/Guinea-Drift.mp4
```

Run `npm run dev` for an editable preview. Edit captions and timing in `build.py` because rebuilding replaces the generated HTML. Recapturing replaces the stills and `measurements.json`. Review changed values and assumptions against the [scientific notes](../docs/labs-validation.md) before rendering. Each chapter uses 25 hourly samples, including both endpoints. The ring uses the app's chart projection at each sample.

[Review notes](REVIEW.md) · [Storyboard](SPEC.md)
