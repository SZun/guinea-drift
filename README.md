# Guinea Drift

An independent student project for exploring Lagrangian transport off Ghana. Historical HYCOM model currents drive four experiments in rescue drift, marine plastic, passive larvae and forcing sensitivity. The application provides no operational rescue predictions or emergency guidance. No university, instructor or partner organization endorses this work.

**Field lab** opens a [depth prediction exercise](docs/depth.md) with simultaneous trajectories and an [editable Python notebook](notebooks/03_depth.ipynb). Choose Real drifter to examine the [NOAA comparison](docs/observations.md). The [ROMS importer](docs/roms.md) runs through Python or the command line.

[New narrated teaching film and offline player](crossing/README.md) · [Original 80-second demo and replay instructions](film/README.md) · [Four-mode walkthrough](docs/platform.md) · [Measurements](docs/labs-validation.md) · [Teaching materials](docs/lessons.md) · [Interview guide and backup views](docs/interview.md) · [Methods and API](docs/methods.md) · [Validation](docs/validation.md) · [Research and sources](docs/research.md)

## Run the prepared demo

From the project folder run `make demo` and open [Guinea Drift](http://127.0.0.1:8000/). Keep the terminal open. Stop the process with Control-C. If port 8000 is in use by this demo, open the existing URL. A cold start includes scientific imports and a real simulation.

1. Let the 24-hour run finish. Restart playback and follow the amber reference and cyan cloud across the Greenwich meridian.
2. Hold the seed and release spread fixed. Set horizontal K to zero, rerun and compare the active RMS radius. The initial spread still exists.
3. Open Research. Set depth to 30 m with zero vertical mixing to compare currents. For a mixed run start at 10 m with illustrative Kz of 0.001 m²/s. Check how many markers lose data support.
4. Select water on the map or enter coordinates. Pick an earlier start or shorten the run if it would extend past 9 May 2022 09:00 UTC. Reload for defaults.

## Prepare another machine

Use Python 3.12 via uv, Node 24, pnpm 12 and Make. The verified environment is macOS arm64. Windows operation has not been tested. Only setup needs the internet.

```sh
make install
make prepare
make demo
```

Run preparation only when the local cache is absent or needs refreshing. The archive can time out. Keep a local backup of the matching `data/regional.nc` and `data/regional.json` pair before traveling. They are excluded from Git. The browser uses local vector land, system fonts and bundled scripts. Nothing needs a cloud account or online map service during replay.

## Verify

```sh
make test
uv run ruff check drift tests scripts
uv run --offline --frozen python -m scripts.offline_check
uv run python -m scripts.benchmark
cd web
pnpm lint
pnpm build
pnpm exec playwright test
```

The Playwright test uses installed Google Chrome and a separate loopback server on port 8012. Python tests use controlled fixtures. The offline check and browser test need prepared historical data.

## Scope

The interview build covers a single regional historical period. The teaching question is how depth and unresolved dispersion affect transport. Experiments share historical currents, active containment, exports and a timeline. The next scientific steps require longer records and independent observations. See the [design](docs/superpowers/specs/2026-12-18-guinea-drift-design.md) for the original target and [validation report](docs/validation.md) for the actual scope.

Original code uses the BSD 3-Clause license. Dependencies and scientific inputs retain their own terms. See [data notes](docs/methods.md) before sharing anything.
