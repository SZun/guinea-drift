# Running Guinea Drift on GitHub Pages

[Open the browser lab](https://szun.github.io/guinea-drift/) · [Build status](https://github.com/SZun/guinea-drift/actions/workflows/pages.yml) · [Native setup](../README.md#run-locally)

## Start with a question

Use **Experiment setup → Current model** to switch among **HYCOM**, **Copernicus** and **ROMS**. HYCOM and Copernicus cover 8–9 May 2022. The Rutgers ROMS replay covers 15–16 June 2024 on a smaller grid near Accra. See [current models and credits](current-models.md) for the time sampling and provenance.

Choose **Research**, select a 10 m release, set the duration to six hours and run the model. Change horizontal diffusivity and repeat with the first run pinned. The timeline lets you compare the two clouds at the same elapsed hour.

**Python → Compare depths** exposes the model loop. The Python exercises and Field lab depth lesson use the selected historical model. Select HYCOM to reproduce the tour. The editor highlights Python syntax. [Compare 24 hours with 12 hours](../README.md#run-the-python-shown-in-the-tour) using **Run Python**. Each exercise keeps its edits while you switch between them. **Measure diffusion** compares the cloud radius with the still-water prediction. Code executes in a fresh worker with NumPy, the release class, the experiment function and the historical dataset available as `np`, `Run`, `experiment` and `ds`. Each execution starts over and has a two-minute limit. Run only code you trust. The worker can access browser APIs. Keep a copy of edits before reloading.

**Python → ROMS** converts a small trusted history file and an optional grid to fixed-depth NetCDF in browser memory. Select **Convert currents** and then **Use on map**, or use **Open converted currents.nc** to load a previous conversion. The replay needs at least one hour of currents inside the map area. Download `currents.nc` to keep it for later or use it in the [Python simulation workflow](roms.md).

**Imported ROMS** appears separately from Rutgers ROMS. Switching into or out of an imported file resets the experiment and clears the pinned run. While an imported file drives the map, the Python exercises and depth lesson use HYCOM because the file may lack the full day off Accra. **Real drifter** always shows the saved HYCOM comparison for 21–22 May 2022.

## What runs where

GitHub Pages serves static assets. A Web Worker loads the bundled Pyodide runtime and scientific packages. The main interface sends settings to the worker and receives hourly positions, status, currents and diagnostics. Files selected in the converter stay on the device. There is no application database. Keep exported run JSON to repeat an experiment.

On the first visit, the browser downloads about 45 MB. A service worker stores the scientific packages, Python runtime and historical data in browser storage and checks each cached file against the build’s SHA-256 digest. A reload still starts Python and computes the replay on your device. Changed or missing files download again. Clearing site data, private browsing, storage restrictions or browser eviction can require a new download. Opening the site still requires a connection.

The native installation uses OpenDrift. The browser uses [portable kernels](../drift/portable.py) for WGS84 position updates and horizontal and vertical random walks. Both paths share the interpolation, release scheduling, integration stages, shoreline handling, experiment rules, statistics, validation and export code. The two engines have distinct identifiers. Import a saved run with the matching engine and dataset. To compare across engines, enter the same parameters and seed explicitly.

The standard build includes three derived NetCDF fields and their [HYCOM](../pages/data/regional.json), [Copernicus](../pages/data/copernicus.json) and [Rutgers](../pages/data/rutgers.json) manifests. Each manifest identifies its source and checksum. Replays work without contacting the upstream archives. The build checks runtime files against [pinned hashes](../pages/runtime.json) and each wheel against the Pyodide package index. All packages are served from the project site.

## Reproduce the static build

Use the Node and pnpm versions in the [setup guide](../README.md#run-locally), plus Python 3 and curl. From the repository root run the following.

```sh
cd web
pnpm install --frozen-lockfile
pnpm run build:pages
cd ..
mkdir -p .pages-cache/site
ln -sfn "$PWD/web/pages-dist" .pages-cache/site/guinea-drift
python3 -m http.server 8321 --bind 127.0.0.1 --directory .pages-cache/site
```

Open [the local static preview](http://127.0.0.1:8321/guinea-drift/). In another terminal at the repository root, run `node pages/verify.mjs` with Chrome installed. Run `node pages/verify-startup.mjs` to check the first visible map and confirm a reload reuses the scientific files with the ordinary HTTP cache disabled. The main verification script blocks requests outside the project and exercises all four modes, downloads, replay and the Field lab. Run `node pages/verify-lab.mjs` with the native development environment installed to check edited Python and compare a converted ROMS fixture with the native result.

[Kernel tests](../tests/test_portable.py) compare trajectories and particle states with native OpenDrift on controlled inputs. Identical results in these cases do not guarantee bitwise agreement across all platforms or forecasts of real ocean behavior.

## Browser comparison for the initial release

At [release 129cd39](https://github.com/SZun/guinea-drift/commit/129cd39), a Chrome worker and the native reference model ran the same bundled HYCOM field for 24 hours. For each case, start with the service defaults, set the count to 117 and the seed to 9273, and apply the following overrides. The table uses configuration field names so the settings can be reproduced in Python.

| Mode | Overrides |
| --- | --- |
| `rescue` | `depth_m=10, kz_m2_s=0.001` |
| `debris` | `windage=0.01, wind_u=2, wind_v=3, release_every_h=4` |
| `larvae` | `second_lon=-0.32, second_lat=5.13, mortality_h=0.01` |
| `ensemble` | `members=5` |

All 25 hourly particle and reference status arrays matched. The absolute differences in latitude and longitude were below 3 × 10⁻¹³ degrees and in depth below 3 × 10⁻¹³ metres. This measures numerical agreement between implementations. The [NOAA drifter comparison](observations.md) addresses a separate question about how well a particular simulation follows an observation.
