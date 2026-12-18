# Bring a ROMS history slice into Guinea Drift

Use a trusted, local NetCDF subset small enough to fit in memory. Ask the project team for a regional history file with at least two CF time stamps and permission to use it. The [Rutgers workflow](https://github.com/Ocean-Atmosphere-modeling/gulf-of-guinea/blob/main/WORKFLOW.md) motivates this adapter. Compatibility with that specific setup still needs a representative file.

For the browser workflow in the tour, open [Guinea Drift](https://szun.github.io/guinea-drift/), choose **Python → ROMS**, select the history file and any separate grid, then choose **Convert currents**. Save the download as `currents.nc` for the Python example below. The tour uses a [synthetic fixture](../walkthrough/examples.py). Conversion leaves the map on HYCOM.

### Reproduce the tour

After [local setup](../README.md#run-locally), create the same synthetic file from the repository root.

```sh
mkdir -p walkthrough/assets
(cd walkthrough && ../.venv/bin/python examples.py)
```

Select `walkthrough/assets/history.nc` in the browser converter. This file includes its own grid. For the equivalent local conversion, use `uv run --offline --frozen python -m scripts.roms walkthrough/assets/history.nc currents.nc`.

### Use your own history and grid

For the command line, run the following from the repository root. Omit `--grid grid.nc` if the history includes the grid. Choose an unused output filename. The CLI refuses to overwrite files and embeds input SHA-256 digests.

```sh
uv run --offline --frozen python -m scripts.roms history.nc currents.nc --grid grid.nc
```

### Follow a marker in the converted currents

Open a Python session in the project environment. The release below works with the synthetic file. After one hour, its reference reaches 4.28464° N at longitude 0°. This is a test of the conversion. For your own file, choose a supported wet location in the Gulf of Guinea and check that the file spans at least one hour. The application shoreline is clipped to this region. Use the Python interface because the browser's cached demonstration has HYCOM-specific provenance.

```python
import xarray as xr
from drift.config import Run
from drift.model import simulate

ds = xr.load_dataset("currents.nc")
print(ds, ds.attrs)
run = Run(lon=0.0, lat=4.2, start=ds.time[0].values.astype("datetime64[s]").item().isoformat() + "Z",
          hours=1, count=1, spread_m=0, kh_m2_s=0, seed=212)
tracks = simulate(run, ds)
print(tracks.reference, tracks.reference_status)
```

## Supported subset and assumptions

- Native staggered grid-relative u and v in m/s on ocean_time, s_rho, eta_u, xi_u and ocean_time, s_rho, eta_v, xi_v respectively. Supply increasing Gregorian UTC instants. The importer does not interpret tidal constituent metadata, establish whether tides are present, or recover oscillations removed by time averaging. Check source sampling gaps before transport because the reader interpolates linearly in time.
- Provide Vtransform 1 or 2, hc in metres, increasing negative s_rho and Cs_r, h and zeta in metres, lon_rho and lat_rho in degrees, angle in radians counterclockwise from east, and static mask_rho. Absent hc and coordinate units default to metres and geographic degrees. Optional mask_u and mask_v further restrict face support. Dynamic wetting and drying, antimeridian crossings and already rotated velocities are outside scope.
- Following the [ROMS transformation equations, appendix B](https://www.govinfo.gov/content/pkg/GOVPUB-I-4d0ce32f32f5032059d7d85bcd701b12/pdf/GOVPUB-I-4d0ce32f32f5032059d7d85bcd701b12.pdf#page=140), for transform 2 depth below the instantaneous free surface is −(h + ζ)(hc s + h Cs)/(hc + h). [Transform 1](https://docs.xarray.dev/en/v2025.10.1/examples/ROMS_ocean_model.html) uses −(h + ζ)(hc(s − Cs)/h + Cs) with hc no deeper than the shallowest wet bed. Average adjacent center depths onto velocity faces, then interpolate each velocity vertically to 0, 10 and 30 m. Above the top center use the top value. Below the deepest center return missing. Check this at each velocity face and again at each rho point before remapping, including isolated shoals.
- Average opposing faces onto interior rho points. Require both neighboring water cells for every face. Rotate into east and north, then interpolate on local triangles onto a regular longitude and latitude grid spanning the interior with the same row and column counts. Ignore zero-weight corners and exclude triangles spanning nonadjacent indices. The boundary ring and coastal cells can lose support. This approximation does not conserve transport flux.
- Check the resulting wet mask, depths, time spacing and arrow directions against the source before interpretation. Synthetic tests cover a rotated grid and full CLI-to-transport execution. Run `uv run --offline --frozen pytest -q tests/test_roms.py` to repeat them.

## Public file check

Converted a metadata-corrected copy of the [xroms Texas and Louisiana Shelf example](https://github.com/xoceanmodel/xroms/blob/main/xroms/data/ROMS_example_full_grid.nc) with Vtransform 1, 30 levels and two records at 12 and 16 UTC on 19 November 2009. SHA-256 of the source was `ca75b41d3681022bfd8c8524dbbbe7a4141617c3dda5996bc03a8d664608427c`. The source incorrectly labels geographic rho coordinates as metres. The CLI rejects this mismatch. For this specific file, treating the coordinates as degrees reproduces the Texas shelf location and independently agrees with the reciprocal grid metrics. WGS84 distances multiplied by the corresponding pm and pn give median ratios of 1.001 and 0.995. The steps below correct the two coordinate labels in a separate copy only after checking the exact file digest. The resulting 189 × 298 grid had 26,721 supported surface points at both times. This checks file compatibility only. The example is outside the app's coastline region. No external data files are bundled.

```sh
curl -fsSL https://raw.githubusercontent.com/xoceanmodel/xroms/main/xroms/data/ROMS_example_full_grid.nc -o example-roms.nc
uv run --offline --frozen python - <<'PYTHON'
import hashlib
from pathlib import Path
import xarray as xr

src = Path("example-roms.nc")
if hashlib.sha256(src.read_bytes()).hexdigest() != "ca75b41d3681022bfd8c8524dbbbe7a4141617c3dda5996bc03a8d664608427c":
    raise ValueError("Recheck the grid before changing coordinate labels")
ds = xr.load_dataset(src)
ds.lon_rho.attrs["units"] = "degrees_east"
ds.lat_rho.attrs["units"] = "degrees_north"
ds.to_netcdf("example-geographic.nc")
PYTHON
uv run --offline --frozen python -m scripts.roms example-geographic.nc example-currents.nc
```
