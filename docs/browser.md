# Running Guinea Drift on GitHub Pages

[Open the browser lab](https://szun.github.io/guinea-drift/) · [Build status](https://github.com/SZun/guinea-drift/actions/workflows/pages.yml) · [Native setup](../README.md#run-locally)

## Start with a question

Choose **Research**, select a 10 m release, set the duration to six hours and run the model. Change horizontal diffusivity and repeat with the first run pinned. The timeline lets you compare the two clouds at the same elapsed hour.

**Python → Compare depths** exposes the model loop. The editor highlights Python syntax. [Compare 24 hours with 12 hours](../README.md#run-the-python-shown-in-the-tour) using **Run Python**. Each exercise keeps its edits while you switch between them. **Measure diffusion** compares the cloud radius with the still-water prediction. Code executes in a fresh worker with NumPy, the release class, the experiment function and the historical dataset available as `np`, `Run`, `experiment` and `ds`. Each execution starts over and has a two-minute limit. Run only code you trust. The worker can access browser APIs. Keep a copy of edits before reloading.

**Python → ROMS** converts a small trusted history file and an optional grid to fixed-depth NetCDF in browser memory. Download the result for the [Python simulation workflow](roms.md). The chart uses the bundled historical HYCOM field. The converter has been tested on a synthetic fixture. A representative file from a particular regional ROMS configuration still needs validation.

## What runs where

GitHub Pages serves static assets. A Web Worker loads the bundled Pyodide runtime and scientific packages. The main interface sends settings to the worker and receives hourly positions, status, currents and diagnostics. Files selected in the converter stay on the device. There is no application database. Keep exported run JSON to repeat an experiment.

On the first visit, the browser downloads about 45 MB. A service worker stores the scientific packages, Python runtime and historical data in browser storage and checks each cached file against the build’s SHA-256 digest. A reload still starts Python and computes the replay on your device. Changed or missing files download again. Clearing site data, private browsing, storage restrictions or browser eviction can require a new download. Opening the site still requires a connection.

The native installation uses OpenDrift. The browser uses [portable kernels](../drift/portable.py) for WGS84 position updates and horizontal and vertical random walks. Both paths share the interpolation, release scheduling, integration stages, shoreline handling, experiment rules, statistics, validation and export code. The two engines have distinct identifiers. Import a saved run with the matching engine and dataset. To compare across engines, enter the same parameters and seed explicitly.

The [regional manifest](../pages/data/regional.json) identifies the public HYCOM subset and its checksum. The deployment uses a frozen copy so that class exercises remain reproducible when the archive is unavailable. The build checks runtime files against [pinned hashes](../pages/runtime.json) and each wheel against the Pyodide package index. All packages are served from the project site.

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

At [release 129cd39](https://github.com/SZun/guinea-drift/commit/129cd39), a Chrome worker and the native reference model ran the same bundled field for 24 hours. For each case, start with the service defaults, set the count to 117 and the seed to 9273, and apply the following overrides. The table uses configuration field names so the settings can be reproduced in Python.

| Mode | Overrides |
| --- | --- |
| `rescue` | `depth_m=10, kz_m2_s=0.001` |
| `debris` | `windage=0.01, wind_u=2, wind_v=3, release_every_h=4` |
| `larvae` | `second_lon=-0.32, second_lat=5.13, mortality_h=0.01` |
| `ensemble` | `members=5` |

All 25 hourly particle and reference status arrays matched. The absolute differences in latitude and longitude were below 3 × 10⁻¹³ degrees and in depth below 3 × 10⁻¹³ metres. This measures numerical agreement between implementations. The [NOAA drifter comparison](observations.md) addresses a separate question about how well a particular simulation follows an observation.
