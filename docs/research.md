# Guinea Drift | Interview research brief

18 December 2026 · Independent student project · Preliminary recommendations pending design review

**Teaching question.** If a current carries a marker east, can the possible positions spread north and south too? Ask for a prediction, show a single path next to a cloud and change one assumption. This lets a beginner reason about direction and spread before seeing an equation.

## Regional evidence

[Brian Arbic’s profile](https://clasp.engin.umich.edu/people/arbic-brian/) and [group](https://arbic.earth.lsa.umich.edu/) highlight tides, internal waves, eddies and energetics. [Caspar-Cohen et al. (2025)](https://doi.org/10.1038/s41598-025-92662-w), including Arbic, combined drifters and simulations to study internal tides. A classroom extension could compare hourly and daily sampling of the same idealized oscillation. A daily average can hide motion even when the net displacement is small.

[COESSING teaching materials](https://coessing.org/wp-content/uploads/2019/08/joseph_ansong_ocean_modeling_2019.pdf) include Joseph Ansong’s modeling introduction. A [prior MITgcm/ECCO exercise](https://coessing.org/wp-content/uploads/2018/08/gulfguineamitgcm.pdf) and a [Rutgers 2026 modeling class](https://github.com/Ocean-Atmosphere-modeling) illustrate why model identity matters. The latter hosts a [COESSING forecast project](https://github.com/Ocean-Atmosphere-modeling/gulf-of-guinea) using ROMS. Its [workflow](https://github.com/Ocean-Atmosphere-modeling/gulf-of-guinea/blob/main/WORKFLOW.md) describes a roughly 4 km grid, 16°W–13.5°E and 11°S–8°N, masks, NetCDF history, Copernicus ocean inputs, ECMWF weather and TPXO tides.

**Unresolved.** The [course listing](https://webapps.lsa.umich.edu/cg/cg_detail.aspx?content=2620HONORS212001&termArray=w_27_2620) returned Michigan sign-in. The course description comes from the student. I could not confirm an exact Ocean’s 26 or HONORS 212 configuration, a redistributable output archive, or the relationship of [Arbic’s listed grants](https://arbic.earth.lsa.umich.edu/funding-history/) to this forecast. Ask which configuration students will run and whether a matching grid and short velocity history are available for teaching.

## Data feasibility

**Measured access.** An anonymous [HYCOM GOFS analysis query](https://tds.hycom.org/thredds/dodsC/GLBy0.08/expt_93.0/uv3z.ascii?water_u%5B10000%5D%5B0%5D%5B2100%5D%5B4499%5D,water_v%5B10000%5D%5B0%5D%5B2100%5D%5B4499%5D) returned 63 and −178 at 0 m, 4°N, 359.92004°E (about 0.08°W). The [metadata](https://tds.hycom.org/thredds/dodsC/GLBy0.08/expt_93.0/uv3z.das) give a scale of 0.001, offset zero and time in hours since 2000. Thus east and north components were +0.063 and −0.178 m/s on 8 May 2022 at 09:00 model time. This verifies one historical model sample only. Mask −30000 before decoding. Split longitude requests across Greenwich and stitch in geographic order.

All global sources below cover the region in principle. Apart from the point query, local completeness, sustained availability and download performance remain untested.

| Source | Sampling and variables | Access and proposed use |
|---|---|---|
| [HYCOM GLBy analysis](https://www.hycom.org/data/glby0pt08) | 0.08° longitude × 0.04° latitude output grid, surface u/v available in NetCDF | First candidate for a two-day subset. Verify exact time spacing, gaps and reuse terms. Output spacing differs from effective resolution. |
| [GOFS 3.1 reanalysis](https://www.hycom.org/dataserver/gofs-3pt1/reanalysis) | 1994–2015, nominal 1/12°, three-hourly currents, temperature, salinity and sea level | Separate [anonymous open AWS archive](https://registry.opendata.aws/hycom-gofs-3pt1-reanalysis/). Check gaps and subset NetCDF before bundling. |
| [Copernicus GLORYS12V1](https://data.marine.copernicus.eu/product/GLOBAL_MULTIYEAR_PHY_001_030/description) | From 1993, 1/12°, 50 levels, daily/monthly mean currents and hydrography | [Free registration](https://help.marine.copernicus.eu/en/articles/4220332-how-to-register-for-copernicus-marine-service), [credit requirements](https://help.marine.copernicus.eu/en/articles/4444611-citing-copernicus-marine-products-and-services). Subset surface NetCDF for longer experiments. |
| [NASA OSCAR Final v2](https://podaac.jpl.nasa.gov/dataset/OSCAR_L4_OC_FINAL_V2.0) | From 1993, daily 0.25° NetCDF, satellite-derived mixed-layer currents | Plan for Earthdata Login and verify redistribution terms. Too coarse for shoreline detail. |
| [NOAA Global Drifter Program via ERDDAP](https://www.aoml.noaa.gov/phod/gdp/hourly_data.php) | [Since 1987](https://www.ncei.noaa.gov/metadata/granule/geoportal/rest/metadata/item/AOML-GDP-1HR.0248584/html), hourly interpolated positions, velocities and temperatures | [Open with credit and modifications identified](https://registry.opendata.aws/noaa-oar-hourly-gdp/). Select regional tracks as NetCDF or text. Check drogue status, overlap and assimilation before claiming independent validation. |
| [GEBCO 2025](https://www.gebco.net/data-products-gridded-bathymetry-data/gebco2025-grid) and [Natural Earth land](https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-land/) | Static 15″ elevations and 1:10 million polygons | Public downloads. Credit GEBCO and mark changes. Clip [public-domain land](https://www.naturalearthdata.com/about/) for a consistent approximate display and collision mask. Small barriers may be absent. |

Cache source, version, query, checksum, timestamps, units, license, mask and processing history. Require a complete local replay before enabling historical mode.

## Proposed method and limits

An Eulerian circulation model solves for fields. Guinea Drift would sample those fields along moving trajectories. For a short offshore experiment use local east/north metres with a documented projection and bounded distortion. Transform geographic inputs and verify distances against geodesics.

For each step use **ΔX = u(X,t) Δt + √(2K Δt) Z**, with independent standard normals in each axis, particle and step. This Euler–Maruyama baseline assumes constant isotropic K in m²/s and velocity in m/s. With zero flow and a point release, axis variance is 2Kt and mean squared radius is 4Kt. Quadrupling K doubles RMS radius. Test statistically across seeds. Keep initial spread separate. [Parcels diffusion notes](https://docs.oceanparcels.org/en/latest/user_guide/example_diffusion.html) explain why variable K needs extra drift for Fickian diffusion.

Compare a deterministic center release with K = 0. Euler is exact for constant velocity but spirals outward in solid rotation. Compare midpoint or RK4 against analytic rotation and sinusoidal tides before using variable fields. Halve steps, check convergence and resolve forcing intervals, cell widths and diffusion lengths. Intersect whole segments with land, stop at first modeled contact and count exits separately. Discrete steps can miss Brownian crossings.

- **Rescue lesson** — Passive markers only. Object-specific crosswind and downwind leeway require evidence and 10 m wind. See [Breivik et al.](https://arxiv.org/abs/1111.0750) and [OpenDrift Leeway](https://opendrift.github.io/_modules/opendrift/models/leeway.html). No emergency guidance.
- **Debris** — Track source and weights through release and stranding. [Onink et al.](https://research-portal.uu.nl/files/96862772/Onink_2021_Environ._Res._Lett._16_064053.pdf) motivate sensitivity to resuspension. Compare [NOAA GNOME/PyGNOME](https://gnome.orr.noaa.gov/doc/pygnome/tech_notes.html) for windage.
- **Larvae** — Passive arrivals indicate potential connections only. [OpenDrift’s example](https://opendrift.github.io/gallery/example_larvae.html) illustrates biological and vertical processes that would be omitted.
- **Ensembles** — Change shared currents between runs and independent noise within runs. [ECMWF](https://www.ecmwf.int/en/about/media-centre/focus/2017/fact-sheet-ensemble-weather-forecasting) illustrates forcing uncertainty. More particles reduce sampling noise without fixing biased currents.

For later containment, rank equal-area cells by active count, include ties through 50/75/95%, preserve disconnected patches and report achieved fraction, denominator, cell size and excluded fates. Test multimodal samples, empty sets, grid shifts and held-out particles. In-sample occupancy describes the simulation only.

## Software and display tradeoffs

Use a small vectorized NumPy teaching engine with one run interface for notebooks and local FastAPI. Benchmark before adding Numba. Compare [OpenDrift](https://opendrift.github.io/choosing_a_model.html) for specialized scenarios and [Parcels](https://docs.oceanparcels.org/en/latest/user_guide/fieldsets_grids.html) for complex grids. For regular wet cells use bilinear space and linear time interpolation, rejecting missing support. For [ROMS](https://github.com/myroms/roms) or [MITgcm](https://mitgcm.readthedocs.io/en/latest/algorithm/c-grid.html), inspect staggering, grid angle, wet masks, depth, calendar, averaging, [CF velocity names](https://cfconventions.org/Data/cf-standard-names/3/build/cf-standard-name-table.html) and units before transforming to east/north. Never add tides to already tide-resolving currents.

For React/TypeScript, compare local [MapLibre GeoJSON](https://maplibre.org/maplibre-gl-js/docs/API/classes/GeoJSONSource/) with a simple projected vector map and Canvas particles. [deck.gl](https://deck.gl/next/docs/developer-guide/using-layers) is an option if measured frame rates warrant it. Bundle all assets. Test cold launch with external networking blocked, playback, controls, console and projector contrast.

Take layer and time cues from [Worldview](https://worldview.earthdata.nasa.gov/), [MyOcean](https://data.marine.copernicus.eu/viewer) and [nowCOAST](https://oceanservice.noaa.gov/facts/nowcoast.html), and narrative context from [Earth Observatory](https://science.nasa.gov/earth/earth-observatory/winds-connect-snow-to-sea/). Keep [Earth](https://earth.nullschool.net/about) and [Windy](https://www.windy.com/) style flow animation distinct from actual particle histories. Prefer static current arrows, cyan particles, amber reference path, distinct shapes and a labeled [cividis](https://matplotlib.org/3.8.1/users/prev_whats_new/whats_new_2.2.html) scale for future density.
