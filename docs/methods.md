# From gridded currents to trajectories

## Inputs

The [three historical replays](current-models.md) provide modeled eastward and northward currents at 0, 10 and 30 m. The [Natural Earth 1:10 million land polygons](https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-land/) were clipped for local display and collision tests. The shoreline is approximate and does not resolve every harbor or barrier.

### HYCOM

The default current field comes from [HYCOM GOFS 3.1 analysis](https://www.hycom.org/dataserver/gofs-3pt1/analysis), GLBy0.08 experiment 93.0, [velocity archive](https://tds.hycom.org/thredds/dodsC/GLBy0.08/expt_93.0/uv3z.das). This is assimilative model output. Use the [project attribution guidance](https://www.hycom.org/) and confirm redistribution terms before sharing copies.

The [regional subset](../pages/data/regional.json) spans 8 May 2022 09 UTC to 9 May 09 UTC, with nine three-hour records covering approximately 3.04° W to 10° E and 3.6° N to 6.8° N. Output spacing is 0.08° longitude and 0.04° latitude. Output spacing does not establish effective resolution. Selected depths are 0, 10 and 30 m.

The reader joins longitudes on both sides of Greenwich. Packed eastward water_u and northward water_v have scale 0.001 and offset zero in m/s. Mask −30000 before scaling.

### Copernicus Marine

The [GLORYS12V1 reanalysis](https://doi.org/10.48670/moi-00021) provides daily means on a 1/12° grid. The [preparation script](../scripts/copernicus.py) masks missing values, assigns each daily mean for 7–9 May 2022 to noon UTC, uses the shallowest layer (0.494 m) for the nominal surface and interpolates linearly to 10 and 30 m. The [derived field](../pages/data/copernicus.json) retains the HYCOM replay endpoints and the intervening noon. Linear interpolation between daily means cannot recover subdaily variability.

### Rutgers ROMS

The [Rutgers field](../pages/data/rutgers.json) uses 00 UTC records from 15 and 16 June 2024. The [run description](https://tds.marine.rutgers.edu/thredds/fileServer/projects/wilkin/coessing/roms/README.txt) calls the records snapshots, while the [file metadata](https://tds.marine.rutgers.edu/thredds/dodsC/projects/wilkin/coessing/roms/his/his_gg_004.nc.das) includes both point and mean in `cell_methods`. Guinea Drift interpolates between the two daily records. The replay cannot establish how the currents varied within the day.

The [preparation script](../scripts/rutgers.py) verifies checksums for the metadata and selected archive data. The [ROMS converter](../drift/roms.py) uses the embedded grid, wet masks, water level, bathymetry and `Vtransform=2` to reconstruct 50 vertical levels. It interpolates velocities at cell faces, uses the uppermost level at the surface, averages adjacent faces at cell centers, rotates into east and north components and remaps onto a 73 × 36 grid near Accra. See [run 004 inputs and credits](current-models.md#sources-and-contributors).

### Sampling the selected field

The decoded u and v arrays are indexed by time, positive-down depth, latitude and longitude. For each velocity component, interpolate linearly on each axis. A missing corner with positive weight invalidates the sample. A zero-weight missing neighbor has no effect. The display samples current vectors at release depth, even for mixed trajectories.

## Coastal texture

The shoreline is finer than the current grids. Near shore, especially at 30 m, the model may lack one or more neighboring velocities. To avoid a stair-step edge on the chart, the [renderer](../web/src/CurrentField.ts) makes a separate copy of the velocity grid for each depth and time. It fills missing pairs with the mean east and north components of available neighbors from the preceding pass. For HYCOM, each of six passes considers north and south neighbors. Every second pass also considers east and west neighbors because longitude spacing is twice latitude spacing. For Copernicus and ROMS, three passes each consider all four directions. No values extend outside the grid.

The chart uses this copy for the water color and texture. Faint broken streaks mark estimates. The extension can cross unresolved coastline features and cannot establish water depth, flow along the coast or whether a release is supported. Particle transport, current arrows, numerical readouts and exported velocity data retain the original mask. A chart PNG includes the visual estimates and their legend.

## Dynamics

Each marker starts with independent east and north offsets of standard deviation σ metres around the release. Reject and redraw offsets on mapped land or unsupported water. This conditions the release near shore. The reference starts at the exact center and retains the initial depth without diffusion.

For constant horizontal diffusivity K, the idealized local tangent-plane equation is

$$dX = u(X,z,t)dt + \sqrt{2K}\,dB.$$

Each independent Brownian component has variance Δt. Multiplying it by √(2K) gives variance 2KΔt in m² and summing the two coordinate variances gives expected squared radius 4Kt from an exact point in unbounded still water. A nonzero release spread adds 2σ² to that expectation. Boundaries and shear can change both center and spread. None of these formulas infer forecast skill.

The local driver evaluates k₁ at the current position, k₂ and k₃ at the half-time positions reached with the preceding velocities and k₄ at the full-time position predicted by k₃. Apply (k₁ + 2k₂ + 2k₃ + k₄)/6 for one step through OpenDrift’s WGS84 geodesic update. This local stage implementation corrects a half-distance fourth evaluation found in the installed OpenDrift 1.14.13 physics_methods.py. This is a geographic approximation without a claim of fourth-order convergence on arbitrary curved grids. OpenDrift then applies independent Gaussian horizontal displacements. The stochastic split step does not inherit deterministic RK4 accuracy.

For submerged releases with vertical mixing enabled, the native model applies 30-second vertical random walks after the horizontal update. With constant Kz each displacement is uniform on ±√(6 Kz Δt), giving variance 2 Kz Δt. Reflect at the surface. A marker exceeding the depth support is classified missing and retains its last accepted position. The forcing has no vertical velocity variable. Depth changes arise entirely from the illustrative mixing model. Surface markers remain at zero. The fixed-depth lesson sets Kz to zero. The passive rescue experiment excludes added windage, waves and tides. The [marine plastic experiment](platform.md) adds the same illustrative wind contribution to the markers and the reference.

Intersect each accepted horizontal step segment with land. Strand at the first mapped intersection. Unsupported intermediate stages can terminate before a shoreline is reached. Outside-grid markers exit. Missing or exited markers retain their last supported position. Terminal counts persist. Straight segments miss unresolved excursions. Hourly rendered paths join stored samples and are coarser than the collision checks.

Compute active positions in a local azimuthal equidistant projection. Report the projected mean transformed back to geographic coordinates and √mean(||Xᵢ − mean(X)||²). Empty active sets have no center or radius. A shared historical current field means that independent marker diffusion cannot measure shared forcing uncertainty. Initial uncertainty, parameter choices and timestep errors are separate.

## Use from Python or a notebook

After `make prepare`, run from the repository root with the project environment. This example reproduces the opening HYCOM surface experiment.

```python
from pathlib import Path
from drift.config import Run
from drift.forcing import load
from drift.scenarios import experiment
from drift.stats import summarize

data = load(Path("data/regional.nc"))
run = Run(lon=-0.2, lat=5.16, start="2022-05-08T09:00Z", hours=24,
          count=2000, spread_m=450, kh_m2_s=16, seed=212,
          step_s=300, depth_m=0, kz_m2_s=0)
tracks, _ = experiment(run, data)
print(summarize(tracks)[-1])
```

To repeat with Copernicus, use `load(Path("pages/data/copernicus.nc"), model="copernicus")`. For Rutgers ROMS, use `load(Path("pages/data/rutgers.nc"), model="rutgers")` and change the start to `"2024-06-15T00:00Z"`.

## Local HTTP interface

Use the same `model` query parameter on `/metadata`, `/metadata/current`, `/runs` and `/netcdf`. For example, send the defaults from `GET /metadata?model=rutgers` to `POST /runs?model=rutgers`. The bundled choices are `hycom` (default), `copernicus` and `rutgers`. The separate `roms` value selects an [imported current field](roms.md) saved as `data/roms.nc` before server startup.

GET /metadata returns bounds in west, south, east, north order, available UTC times, grid spacing, depths, provenance and defaults. POST /runs accepts the JSON equivalent of run.model_dump(mode="json"). Send defaults unchanged for a replay. Use a timezone-aware time and whole hours. Step seconds must divide 3600 and lie in 60–600. Mixing additionally requires a multiple of 30 and a submerged release. Limit 10,000 particles. Invalid input returns 422. A missing cache returns 503.

The response carries configuration, particle IDs, metadata and hourly frames. Each frame holds parallel arrays of longitude, latitude, depth, status, plus reference coordinates, reference status, statistics and sparse current vectors [lon, lat, u, v]. Positions use WGS84 degrees in longitude-latitude order. Save configuration, data digest, version and lockfiles together. Simulations are serialized in one process to isolate OpenDrift's NumPy random state. Use only on loopback.

## Regional integration

A new adapter must use authorized output and matching grid files. Inspect time calendars, snapshots versus averages, staggering at cell faces, grid rotation, wet masks, bathymetry, vertical coordinates, scaling, missing flags and tidal content. Reconstruct compatible physical depths and earth-relative velocities before sampling. Use grid-aware interpolation on curvilinear grids. Test against known native samples and verify any tide or wind additions independently. The [related Gulf of Guinea project](https://github.com/Ocean-Atmosphere-modeling/gulf-of-guinea) documents regional model setup. The Rutgers replay runs entirely from the prepared field.
