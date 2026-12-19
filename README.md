# ![Guinea Drift — Ocean transport off the coast of Ghana. Three modeled trajectories from a common release at 0, 10 and 30 metres.](docs/media/guinea-drift.svg)

<p align="center">
  <a href="https://szun.github.io/guinea-drift/"><strong>Open Guinea Drift ↗</strong></a> &nbsp; · &nbsp;
  <a href="https://github.com/SZun/guinea-drift/raw/refs/heads/main/walkthrough/renders/Walkthrough.mp4"><strong>▶ Watch the tour · 3:49</strong></a> &nbsp; · &nbsp;
  <a href="#run-locally"><strong>Run locally</strong></a> &nbsp; · &nbsp;
  <a href="#research-workflow"><strong>Research</strong></a> &nbsp; · &nbsp;
  <a href="#try-the-depth-lesson"><strong>Teaching</strong></a> &nbsp; · &nbsp;
  <a href="docs/methods.md"><strong>Methods</strong></a>
</p>

**Where do 2,000 markers go in a day off the coast of Ghana?** Guinea Drift is an interactive ocean transport lab. Follow a release near Accra using historical currents from **HYCOM**, **Copernicus Marine** or **Rutgers ROMS**. Change the physics and compare a HYCOM simulation with a NOAA drifter.

Run all four experiments, edit Python exercises and convert ROMS files without an account or installation. The first visit downloads about 45 MB. Later visits reuse the [cached runtime and data](docs/browser.md#what-runs-where) when browser storage is available. Your device starts Python and computes the opening replay on each visit.

![Guinea Drift showing the release off Accra, 2,000 simulated markers, the reference trajectory and the 24-hour timeline.](docs/media/workspace.png)

*HYCOM · 8–9 May 2022 · A single reference follows modeled currents. The surrounding cloud also reflects the initial release spread and horizontal diffusion.*

> [!IMPORTANT]
> This independent educational project uses historical model output. It provides no operational forecasts, rescue guidance, or emergency advice.

[Film chapters and offline player](walkthrough/README.md) &nbsp; · &nbsp; [Descriptive transcript](walkthrough/renders/Transcript.txt) &nbsp; · &nbsp; [English captions](walkthrough/renders/Walkthrough.vtt)

## Four experiments, three current models

In **Experiment setup → Current model**, switch from **HYCOM** to **Copernicus** to rerun the same experiment on 8–9 May 2022. Choose **ROMS** to explore John Wilkin’s regional simulation for the 2025 COESSING summer school. It covers **15–16 June 2024** near Accra. The date change matters when interpreting differences between tracks. See [current models and credits](docs/current-models.md).

| Experiment | Question for the group | What to change |
| --- | --- | --- |
| Passive rescue drift | How can a cloud widen while its center moves east? | Release spread and diffusivity |
| Marine plastic | How much of a hypothetical release remains afloat? | Windage, source location and release interval |
| Fish larvae | Which spawning sites connect to each habitat? | Settlement timing and mortality |
| Uncertainty | How much spread comes from changing the current strength? | Range of current multipliers |

[Four-mode walkthrough](docs/platform.md) · [Ten classroom activities](docs/lessons.md) · [Measured results](docs/labs-validation.md)

The map shows current streaks as soon as the opening replay appears. Switching experiments clears the previous tracks and measurements. Select **Compute simulation** to calculate the new tracks. The water colors and streaks describe currents at the displayed time and depth. Faint broken streaks mark [coastal estimates](docs/methods.md#coastal-texture). These fill gaps on the chart only. Simulations and measurements use the selected field with its original gaps.

<details>
<summary>See the coastal texture at 30 m</summary>

![The map off Accra at 30 m. Faint broken streaks fill gaps between the modeled current field and the shoreline. The legend marks them as coastal estimates.](docs/media/coastal-estimate.png)

Select **30 m** under **Release depth** to see this view. Compare the faint broken streaks along the shore with the continuous streaks farther offshore. The coastline is more detailed than the current grid.

</details>

## Research workflow

In **Explore**, use the [chart controls](docs/interface.md) to set a release and replay it hour by hour. Switch to **Research** to inspect the source grid, change the integration method and time step, or examine how the cloud spreads along each axis.

### What changes when the water mixes vertically?

1. Run the default HYCOM surface experiment. Select **Pin run** in Measurements.
2. Select **Research**. Set **Depth** to 10 m and **Vertical Kz** to 0.001 m²/s. Keep seed 212 and run again.
3. Compare both clouds at hour 24. Their centers are **12.58 km apart**. The root mean square radius grows from 2.52 km to 6.61 km among active markers.

This comparison changes both depth and mixing. To isolate mixing, pin the 10 m run, set Kz to zero and repeat at 10 m.

| To investigate | Open |
| --- | --- |
| How the integration step affects error | Research → Numerical checks · [Controlled tests](docs/validation.md) |
| How far the cloud spreads east and north | Research → Spatial covariance · [Model assumptions](docs/methods.md) |
| How to share a reproducible run | Save & export → Run JSON · [Track and field exports](docs/platform.md#replay-and-export) |
| How to use your own ROMS output | [Browser converter](docs/browser.md#start-with-a-question) · [Python importer](docs/roms.md) |

## Try the depth lesson

1. Select **HYCOM** and open **Field lab → Depth lesson**. Predict which side of the release point the deepest marker will reach.
2. Select **Compare depths**. Drag the timeline back to the first hour, then watch the three paths separate.
3. Check the longitude table. Which markers crossed the Greenwich meridian? What stayed constant across the runs?

<details>
<summary><strong>Reveal the 24-hour result and teaching notes</strong></summary>

All three markers started at 0.200° W, 5.160° N on 8 May at 09 UTC. Each stayed at a fixed depth with diffusion and vertical mixing switched off.

| Release depth | Final longitude | Net displacement | Direction |
| --- | ---: | ---: | --- |
| Surface | 0.163° E | 41.54 km | Mostly east |
| 10 m | 0.071° E | 30.19 km | Mostly east |
| 30 m | 0.213° W | 1.43 km | Slightly west |

The 30 m marker’s small westward displacement is less than the distance between neighboring longitude grid points. Try another location before drawing a regional conclusion.

[Reproduce the experiment](docs/depth.md) · [Edit the notebook](notebooks/03_depth.ipynb)

</details>

### Run the Python shown in the tour

In the [browser lab](https://szun.github.io/guinea-drift/), select **HYCOM** and open **Python → Compare depths**. In the highlighted editor, change the first line to `depths = [0, 10, 30]` and select **Run Python**. Then change `hours = 24` to `hours = 12` and run again.

<details>
<summary>See the highlighted Python editor and the 24-hour output</summary>

![The Compare depths editor with the 10 m marker added. Run Python prints two positive longitude changes and a negative change at 30 m.](docs/media/python-editor.png)

</details>

| Change in longitude | Surface | 10 m | 30 m |
| --- | ---: | ---: | ---: |
| 24 hours | +0.36316° | +0.27077° | −0.01287° |
| 12 hours | +0.19982° | +0.14249° | +0.00862° |

All three markers finish east of the release after 12 hours. By hour 24, the deepest marker finishes west of it. The editor prints **changes**. Add each change to −0.200° to recover the **longitude** shown in Field lab. The [depth notebook](notebooks/03_depth.ipynb) works through both runs.

For a second experiment, select **Measure diffusion** and run the supplied loop. Compare the simulated and theoretical radii with the [transport notebook](notebooks/01_transport.ipynb).

## Compare the model with a real drifter

**Field lab → Real drifter** uses a separate, saved HYCOM comparison. It follows [NOAA buoy 300234066891220](data/observed.csv) off Ghana on 21–22 May 2022. Start the simulated marker at the first observed position. At each hour, compare its distance from the buoy with the distance you would get by leaving it at the start.

![Distance to the observed drifter over 24 hours. The surface model finishes 16.95 km away and the stationary baseline 41.04 km away.](docs/media/separation.svg)

| Distance from the observed buoy | 6 hours | 12 hours | 24 hours |
| --- | ---: | ---: | ---: |
| Following HYCOM surface currents | 2.14 km | 4.84 km | **16.95 km** |
| Staying at the release point | 10.11 km | 21.31 km | 41.04 km |

The model came closer than the stationary baseline, but it carried the marker too far east and too little north. The buoy had lost its underwater drag device. Direct wind slip could matter here. One track cannot establish forecast skill, and independence from the assimilated observations is unverified.

[Observation sources and reproduction steps](docs/observations.md) · [Hourly comparison data](web/src/observations.json)

## Browser or native Python?

| | [GitHub Pages](https://szun.github.io/guinea-drift/) | [Local installation](#run-locally) |
| --- | --- | --- |
| Simulation engine | Guinea Drift Web in a Pyodide worker | OpenDrift with FastAPI |
| Explore, Research, Field lab and lessons | All four experiments | All four experiments |
| Python | Edit and run depth and diffusion exercises | Run the full notebooks and scripts |
| Current models | HYCOM, Copernicus and Rutgers ROMS | Same three models |
| Your own ROMS file | Convert a local history file and use it on the map | Save converted currents as `data/roms.nc` and restart the app |
| Save and share | JSON, CSV, GeoJSON, PNG, report and NetCDF | Same formats |

The engines share the historical data and experiment logic. They use separate implementations of the transport kernels. Reopen run JSON with the engine and dataset that created it. [Read about browser verification and limitations](docs/browser.md).

## Run locally

Use Python 3.12 through uv, Node.js 24, pnpm 12, Git and Make. The tested platform is macOS on Apple silicon. Windows has not been verified.

```sh
git clone https://github.com/SZun/guinea-drift.git
cd guinea-drift
make install
make prepare
make demo
```

Open [127.0.0.1:8000](http://127.0.0.1:8000/) and keep the terminal running. Press Control-C to stop. On later visits, run just `make demo`.

**Preparing for an offline class?** The first two Make targets need internet access. Preparation downloads a regional HYCOM subset. Keep the generated `data/regional.nc` and `data/regional.json` together. The local cache is excluded from Git. The browser build includes a separate [HYCOM copy](pages/data/regional.json). Both builds use the [bundled Copernicus and Rutgers fields](docs/current-models.md#reproduce-the-replays). If the archive times out, retry `make prepare` before class. Run `uv run --offline --frozen python -m scripts.offline_check` to check the prepared model without network access.

### Run the notebooks

After `make prepare`, open the notebooks with the project Python environment. To start JupyterLab from the repository root, run `uv run --with jupyterlab --with ipykernel jupyter lab notebooks/03_depth.ipynb`. The first launch downloads the notebook tools. Run cells in order. To [verify the examples offline](docs/lessons.md#repeat-the-notebooks), use `uv run --offline --frozen pytest -q tests/test_notebooks.py`.

## Explore the science and code

Guinea Drift reads gridded velocities from the selected model and uses OpenDrift for its native reference calculations. All three replays sample 0, 10 and 30 m. The application does not solve the regional ocean circulation. The plastic, biology and current-strength parameters are illustrative.

| I want to… | Start here |
| --- | --- |
| Follow a velocity sample into a trajectory | [Transport notebook](notebooks/01_transport.ipynb) |
| Compare scenarios in Python | [Scenario notebook](notebooks/02_scenarios.ipynb) |
| Teach a first Python loop | [Depth notebook](notebooks/03_depth.ipynb) |
| Use a local ROMS history file | [Python and command-line importer](docs/roms.md) |
| Inspect numerical assumptions and data processing | [Methods and API](docs/methods.md) · [Verification](docs/validation.md) |
| Save and exchange experiments | [JSON, CSV, GeoJSON, NetCDF and chart exports](docs/platform.md#replay-and-export) |

<details>
<summary><strong>Developer checks</strong></summary>

Run these from the repository root after setup. Browser tests use installed Google Chrome and a local server on port 8012.

```sh
make test
uv run ruff check drift tests scripts
uv run --offline --frozen python -m scripts.offline_check
uv run python -m scripts.benchmark
cd web
pnpm lint
pnpm build
pnpm exec playwright test --workers=1
```

See [Contributing](CONTRIBUTING.md) and the [glossary](GLOSSARY.md).

</details>

---

**Data credits** · [HYCOM](https://www.hycom.org/dataserver/gofs-3pt1/analysis) · [Copernicus Marine](https://doi.org/10.48670/moi-00021) · [John Wilkin, Rutgers University and COESSING collaborators](docs/current-models.md#sources-and-contributors) · [NOAA Global Drifter Program](https://doi.org/10.25921/x46c-3620) · [Natural Earth](https://www.naturalearthdata.com/)

Generated using E.U. Copernicus Marine Service Information.

Original code is available under the [BSD 3-Clause license](LICENSE). Scientific inputs and dependencies retain their own terms. This is an independent student project with no institutional endorsement.
