# Following an observed drifter off Ghana

Ask students to predict whether following modeled currents improves on leaving a marker at its starting point. The observed drifter moved northeast. The modeled marker traveled too far east and too little north.

| Elapsed hours | Model separation, km | Stationary separation, km |
| --- | ---: | ---: |
| 6 | 2.14 | 10.11 |
| 12 | 4.84 | 21.31 |
| 18 | 9.87 | 31.52 |
| 24 | 16.95 | 41.04 |

Each separation is the WGS84 geodesic distance to the corresponding hourly observation. The stationary baseline always stays at the first observed position. The modeled reference follows currents alone. Both begin at 1.0166665°W, 4.4727755°N on 21 May 2022 at 09 UTC. This worked example has its own time window because the original replay had no overlapping track.

## Inputs and assumptions

- [NOAA Global Drifter Program](https://doi.org/10.25921/x46c-3620), Elipot, Sykulski, Lumpkin, Centurioni and Pazos (2022), hourly product v2.01, accessed 18 December 2026. [Download the same 25 rows](https://erddap.aoml.noaa.gov/gdp/erddap/tabledap/drifter_hourly_qc.csv?ID,time,latitude,longitude,drogue_lost_date,DrogueCenterDepth,gap&ID=%22300234066891220%22&time%3E=2022-05-21T09:00:00Z&time%3C=2022-05-22T09:00:00Z) or inspect the [saved CSV](../data/observed.csv). These are quality-controlled hourly interpolated positions. Drifter 300234066891220 lost its underwater drag device on 24 March 2022. We therefore use surface currents despite the original 15 m drogue center. Direct wind slip and explicit wave drift are omitted.
- [HYCOM GOFS 3.1 GLBy0.08 analysis](https://www.hycom.org/dataserver/gofs-3pt1/analysis), experiment 93.0, Fleet Numerical Meteorology and Oceanography Center. Nine three-hourly surface current fields from 21 May 09 UTC through 22 May 09 UTC. The surface subset matched a separate larger two-depth request exactly over their shared grid. See [transport methods](methods.md) for interpolation and stepping.
- OpenDrift with RK4, 300 s integration steps, one deterministic reference and 50 additional passive markers, zero initial spread, seed 212. Cloud markers have illustrative horizontal diffusivity 16 m²/s. They visualize a modeling assumption and provide no calibrated probabilities.

One short comparison with an assimilative analysis and a simple baseline cannot establish forecast skill. Independence from observations used in assimilation is unverified. Explore other tracks, wind effects, drogue status and stronger baselines before generalizing.

## Reproduce

The [static report](../web/src/observations.json) includes the exact analysis request, NOAA URL and input CSV digest. The app can display it offline. From the project root after setup, regenerate with the following commands. The first command downloads the HYCOM subset when the local cache is absent.

```sh
uv run --frozen python -m scripts.observations
web/node_modules/.bin/prettier --write web/src/observations.json
uv run --frozen pytest -q tests/test_observations.py
```

The optional local cache is `data/observed.nc`. Keep it separate from the May 8 regional analysis. Compare the regenerated report with the checked-in result before using updated source data.
