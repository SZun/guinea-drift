# Three current models in Guinea Drift

In **Experiment setup → Current model**, choose **HYCOM**, **Copernicus** or **ROMS**. The app reruns your experiment with the selected currents. Open **Credits** for contributors or **Research → Method & data** for the active dataset. Each model provides horizontal currents at 0, 10 and 30 m.

| Model and data manifest | Replay window (UTC) | What drives the markers |
| --- | --- | --- |
| [HYCOM GOFS 3.1, experiment 93.0](../pages/data/regional.json) | 8 May 2022 09:00 to 9 May 09:00 | Nine three-hourly records from the [U.S. Navy analysis](https://www.hycom.org/dataserver/gofs-3pt1/analysis), produced by the U.S. Naval Research Laboratory and Fleet Numerical Meteorology and Oceanography Center. |
| [Copernicus Marine GLORYS12V1](../pages/data/copernicus.json) | 8 May 2022 09:00 to 9 May 09:00 | Daily means from Mercator Ocean International, interpolated between noon centers. The 0.49 m layer represents the surface. |
| [Rutgers ROMS, COESSING run 004](../pages/data/rutgers.json) | 15 June 2024 00:00 to 16 June 00:00 | Two daily records from a 4 km Gulf of Guinea simulation. The replay covers a smaller area around Accra, from 1.5° W to 1.5° E. |

**Only HYCOM and Copernicus cover the same day.** Pin the default HYCOM run and switch to Copernicus to compare the tracks at hour 24. Even on matching dates, grid spacing and time sampling differ. Guinea Drift interpolates currents between records and displays positions hourly. The comparison cannot establish forecast skill.

Switching to Rutgers preserves elapsed time from the start of the replay. A release two hours into the May replay starts at 02:00 UTC on 15 June. Differences in tracks can reflect the different ocean conditions on those dates. If your release falls outside the Rutgers grid, move it closer to Accra and try again.

## Sources and contributors

Generated using E.U. Copernicus Marine Service Information. [GLORYS12V1, product GLOBAL_MULTIYEAR_PHY_001_030](https://doi.org/10.48670/moi-00021) is a global reanalysis by Mercator Ocean International. See the [Copernicus Marine licence](https://marine.copernicus.eu/user-corner/service-commitments-and-licence).

[John Wilkin](https://marine.rutgers.edu/team/john-wilkin/) of Rutgers University provided the [Gulf of Guinea simulation](https://tds.marine.rutgers.edu/thredds/catalog/projects/wilkin/coessing/roms/his/catalog.html) for the 2025 Coastal Ocean Environment Summer School in Nigeria and Ghana (COESSING). Brian Arbic, University of Michigan, and the [COESSING team](https://www.coessing.org/) lead the summer school collaboration.

[The ROMS Group](https://github.com/myroms/roms) develops the Regional Ocean Modeling System. [Run 004](https://tds.marine.rutgers.edu/thredds/fileServer/projects/wilkin/coessing/roms/README.txt) uses [Copernicus Mercator](https://data.marine.copernicus.eu/products) initial conditions, boundary conditions and climatology, along with [ECMWF ERA5](https://www.ecmwf.int/en/forecasts/dataset/ecmwf-reanalysis-v5) atmospheric forcing. It excludes tides and rivers. Elias Hunter created the related [Gulf of Guinea preparation scripts](https://github.com/Ocean-Atmosphere-modeling/gulf-of-guinea/blob/main/python/Old_Files/README.md). John Wilkin, Becca Horwitz, Cody Benton and Sean Devine adapted them. Suman Shekhar initialized the [project repository](https://github.com/Ocean-Atmosphere-modeling/gulf-of-guinea/blob/main/WORKFLOW.md#23-credit-where-it-is-due).

Guinea Drift distributes its [derived velocity fields](methods.md#inputs) and computes the trajectories. The original Rutgers history files remain on the Rutgers server. The [source metadata](https://tds.marine.rutgers.edu/thredds/dodsC/projects/wilkin/coessing/roms/his/his_gg_004.nc.das) and run README give no explicit redistribution terms for that archive. Guinea Drift’s code license applies only to its original software.

## Reproduce the replays

The [standard browser build](browser.md#reproduce-the-static-build) includes all three NetCDF files and their matching JSON manifests from [pages/data](../pages/data/). Each manifest records the source, processing steps, attribution and SHA-256 digest. The [native app](../README.md#run-locally) reads the same Copernicus and Rutgers files and uses `make prepare` for its local HYCOM cache.

To regenerate the Copernicus and Rutgers fields from the upstream services, run the following from the repository root after setup. These optional commands need internet access and replace the corresponding file pairs in `pages/data`.

```sh
uv run --with aiohttp python -m scripts.copernicus
uv run --frozen python -m scripts.rutgers
uv run --offline --frozen pytest -q tests/test_copernicus.py tests/test_rutgers.py tests/test_current_models.py
```

To try a different ROMS history file, use the [browser converter](browser.md#start-with-a-question) or the [command-line importer](roms.md). The app labels that separate data source **Imported ROMS**.
