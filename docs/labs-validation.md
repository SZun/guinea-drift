# Guinea Drift laboratory checks

**How much does changing the currents matter?** At 24 hours, the three current multipliers produced a pooled RMS radius of 7.10 km. Each member alone had a radius between 2.55 and 2.62 km. The gap reflects the separation of the clouds under three illustrative choices of current strength. These results cannot establish real-world forecast skill.

## Reproduce the measurements

From the repository root, install the locked dependencies with `uv sync --locked`. If the regional cache is absent, run `make prepare` online. The checks below run offline.

```sh
uv run --offline --frozen pytest -q tests/test_lab_validation.py tests/test_scenarios.py
uv run --offline --frozen python -m scripts.lab_validation
```

The [script](../scripts/lab_validation.py) prints the cache digest, convergence errors, individual seed results and summary statistics. It calls the Python model directly using the [scenario presets](../web/src/Experiments.tsx) and [server defaults](../drift/service.py). The measurements below use SHA-256 `16435f45f5f9773868a0d9f5efe13f045aff552b2f70f2ad910056dcb819e3c9`.

## Historical runs

All four experiments start at 09:00 UTC on 8 May 2022 and end 24 hours later. Each uses 2,000 surface markers, a Gaussian release with 450 m standard deviation on each axis, horizontal diffusivity of 16 m²/s, 300 s RK4 steps and hourly output. Site A is 0.20°W, 5.16°N. The first table uses seed 212.

| Experiment | Active | Settled | Expired | Active centroid, °E / °N | Active RMS radius, m | Reference displacement, km |
|---|---:|---:|---:|---|---:|---:|
| Search and rescue | 2,000 | 0 | 0 | 0.1630 / 5.2530 | 2,521 | 41.54 |
| Marine plastic | 2,000 | 0 | 0 | 0.1757 / 5.2759 | 2,532 | 43.58 |
| Fish larvae | 492 | 1,177 | 331 | 0.0406 / 5.2394 | 4,083 | 41.54 |
| Uncertainty lab | 2,000 | 0 | 0 | 0.1639 / 5.2541 | 7,103 | 41.54 |

All other final fate counts were zero. The script checks that every frame accounts for all markers. RMS radius measures distances from the active centroid in a local azimuthal equidistant projection. Reference displacement measures the WGS84 distance between the initial and final reference positions. The reference starts at A without spread or diffusion and follows the central current strength.

- **Marine plastic.** A single illustrative 100 kg pulse gives 0.05 kg per marker. At 24 hours the full 100 kg remained active. A hypothetical wind of 2 m/s east and 3 m/s north with 1% windage added 0.02 and 0.03 m/s respectively.
- **Fish larvae.** Site B is 0.32°W, 5.13°N. Each site released 1,000 markers. Hourly mortality probability is 1%. Beginning at age four hours, survivors within 8 km of a habitat center have a 30% hourly settlement chance. The 30-hour lifetime exceeds this run, so all expirations reflect simulated mortality. The table counts settlement events in these illustrative habitats.

| Origin | Habitat 1 at 0.10°E, 5.25°N | Habitat 2 at B |
|---|---:|---:|
| A | 841 | 0 |
| B | 214 | 122 |

- **Uncertainty lab.** Members scale both horizontal current components by 0.8, 1.0 and 1.2. They contain 667, 667 and 666 markers respectively. The model pairs random draws across members, including the common subset of unequal groups. Their active RMS radii were 2,549, 2,596 and 2,623 m. All three derive from one HYCOM archive.

## Seed sensitivity

Each repeat changes only the seed. Values below are active RMS radii at hour 24 in metres. The final column gives the sample standard deviation across five runs.

| Experiment | 212 | 213 | 214 | 215 | 216 | Mean | SD |
|---|---:|---:|---:|---:|---:|---:|---:|
| Search and rescue | 2,520.9 | 2,553.0 | 2,538.6 | 2,572.3 | 2,555.2 | 2,548.0 | 19.3 |
| Marine plastic | 2,531.6 | 2,564.3 | 2,551.3 | 2,583.8 | 2,566.8 | 2,559.6 | 19.4 |
| Fish larvae | 4,082.6 | 4,230.7 | 3,948.3 | 3,954.2 | 3,696.1 | 3,982.4 | 197.3 |
| Uncertainty lab | 7,103.4 | 7,079.3 | 7,092.5 | 7,098.0 | 7,085.6 | 7,091.8 | 9.6 |

The larvae runs ended with 492, 512, 527, 488, 505 active markers in seed order. Mortality and settlement change both the size and composition of that group. Seed variation measures sensitivity to the random draws under the same model assumptions. It does not capture unknown currents or provide forecast confidence intervals.

## Controlled numerical checks

The controlled fields isolate advection without spread or diffusion. Both tests use the deterministic reference and measure absolute error in metres after one hour.

| Step, s | Rotation Euler | Rotation RK4 | Oscillation Euler | Oscillation RK4 |
|---:|---:|---:|---:|---:|
| 300 | 1,716.008 | 1.960881 | 146.727 | 2.338 × 10⁻⁴ |
| 150 | 616.375 | 0.122892 | 74.182 | 1.460 × 10⁻⁵ |
| 75 | 252.656 | 0.007682 | 37.295 | 9.135 × 10⁻⁷ |

**Rotation.** A local planar velocity field rotates a point 500 m east of the center at 0°E, 4°N through one turn per hour. The expected endpoint is its start. The test measures WGS84 closure error, including the discrepancy between local planar geometry and geographic stepping. Forward Euler spirals outward in this field.

**Oscillation.** Northward speed is cos(πt/7200) m/s with time in seconds. The analytic displacement after 3,600 s is 7200/π m. Forcing samples every 37.5 s place every evaluation, including RK midpoints, on a time node. Both tests show roughly sixteenfold error reduction when halving the RK4 step. Interpolated HYCOM currents, diffusion and shoreline crossings can change convergence behavior.

## Data coverage and observational limits

The [HYCOM GOFS 3.1 archive metadata](https://tds.hycom.org/thredds/dodsC/GLBy0.08/expt_93.0/uv3z/2022.das) identify experiment 93.0 and packed velocities. The [regional preparation code](../drift/forcing.py) retrieves nine three-hourly times and depths of 0, 10 and 30 m. It masks −30000 before scaling by 0.001 m/s, converts western longitudes to signed degrees and joins the two slices at Greenwich. The regional cache extends east to 10°E and covers approximately 3.04°W–10°E and 3.6–6.8°N, with 164 longitudes and 81 latitudes. Of 358,668 space-time-depth nodes, 175,446 had both velocity components. A missing velocity can terminate a trajectory.

On 18 December 2026 the [NOAA Global Drifter Program hourly quality-controlled product](https://erddap.aoml.noaa.gov/gdp/erddap/tabledap/drifter_hourly_qc.html) returned zero rows for the [24-hour window and nominal bounds](https://erddap.aoml.noaa.gov/gdp/erddap/tabledap/drifter_hourly_qc.csv?ID,time,latitude,longitude&time%3E=2022-05-08T09:00:00Z&time%3C=2022-05-09T09:00:00Z&latitude%3E=3.6&latitude%3C=6.8&longitude%3E=-3&longitude%3C=10). A [slightly wider query](https://erddap.aoml.noaa.gov/gdp/erddap/tabledap/drifter_hourly_qc.csv?ID,time,latitude,longitude&time%3E=2022-05-08T09:00:00Z&time%3C=2022-05-09T09:00:00Z&latitude%3E=3.599&latitude%3C=6.801&longitude%3E=-3.041&longitude%3C=10) included the westernmost grid point and latitude rounding. It also returned HTTP 404 with `nRows = 0`. No colocated observational trajectory was available in this product for a displacement comparison. This result applies only to the queried window, area and product. The [observed buoy comparison](observations.md) therefore uses a separate current field for 21–22 May.
