"""Historical current caches. Network access is confined to prepare."""

import hashlib
import json
from datetime import UTC, datetime
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory

import netCDF4
import numpy as np
import xarray as xr

SOURCE = "https://tds.hycom.org/thredds/dodsC/GLBy0.08/expt_93.0/uv3z/2022"
AXES = ("time", "depth", "lat", "lon")
DEPTHS = np.array([0, 2, 4, 6, 8, 10, 12, 15, 20, 25, 30, 35, 40])


def _fetch(query: str) -> xr.Dataset:
    import requests
    from pydap.client import StreamReader, dds_to_dataset, unpack_dap2_data

    r = requests.get(SOURCE + ".dods?" + query, timeout=330)
    r.raise_for_status()
    header, payload = r.content.split(b"\nData:\n", 1)
    raw = dds_to_dataset(header.decode("ascii"))
    try:
        raw.data = unpack_dap2_data(StreamReader(BytesIO(payload)), raw)
    except (ValueError, IndexError, EOFError, StopIteration) as exc:
        raise ValueError("Incomplete HYCOM response") from exc
    packed = {}
    coords = {}
    for name in ("u", "v"):
        field = raw["water_" + name]
        for axis in AXES:
            values = field[axis].data
            if axis in coords and not np.array_equal(coords[axis], values):
                raise ValueError("Mismatched HYCOM component grids")
            coords[axis] = values
        packed[name] = (
            AXES,
            field.array.data.astype(np.int16),
            {"units": "m/s", "scale_factor": 0.001, "_FillValue": -30000},
        )
    ds = xr.Dataset(packed, coords=coords)
    ds.lon.attrs["units"] = "degrees_east"
    ds.time.attrs["units"] = "hours since 2000-01-01 00:00:00"
    ds.depth.attrs.update(units="m", positive="down")
    ds.lat.attrs["units"] = "degrees_north"
    return xr.decode_cf(ds)


def prepare(target: Path, *, grid: str = "native") -> Path:
    """Default to the native 24-hour window to stay within archive read limits."""
    import requests
    from pydap.client import parse_das

    regions = {
        "regional": ["[1015:1023][0:5:10][2090:2170]"],
        "native": ["[1015:1023][0:5:10][2100:2138]"],
        "compact": [f"[1015:1031][{d}][2075:5:2150]" for d in ("0:5:10", "12")],
        "full": [f"[{i}][0:12][2075:2150]" for i in range(1015, 1032)],
    }
    response = requests.get(SOURCE + ".das", timeout=30)
    response.raise_for_status()
    metadata = parse_das(response.text)
    if (
        metadata["depth"]["positive"],
        metadata["depth"]["units"],
        metadata["time"]["units"],
    ) != ("down", "m", "hours since 2000-01-01 00:00:00"):
        raise ValueError("Unexpected HYCOM depth or time convention")
    for name in ("water_u", "water_v"):
        attrs = metadata[name]
        if (
            attrs["units"],
            attrs["_FillValue"],
            attrs["scale_factor"],
            attrs["add_offset"],
        ) != ("m/s", -30000, 0.001, 0.0):
            raise ValueError("Unexpected HYCOM units or packing")
    queries = []
    parts = []
    for region in regions[grid]:
        sides = []
        for lon in ("4462:4499", "0:125" if grid == "regional" else "0:25"):
            bounds = f"{region}[{lon}]"
            query = f"water_u{bounds},water_v{bounds}"
            queries.append(query)
            sides.append(_fetch(query))
        west, east = sides
        west.coords["lon"] = west.lon - 360
        parts.append(xr.concat([west, east], dim="lon", join="exact"))
    ds = xr.concat(parts, dim="depth" if grid == "compact" else "time", join="exact")
    ds.lon.attrs["units"] = "degrees_east"
    return _save(ds, target, grid, queries)


def _save(ds: xr.Dataset, target: Path, grid, queries) -> Path:
    _validate(ds, grid)
    target.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=target.parent) as tmp:
        data = Path(tmp) / target.name
        ds.to_netcdf(data, engine="netcdf4")
        metadata = {
            "sha256": hashlib.sha256(data.read_bytes()).hexdigest(),
            "source": SOURCE,
            "query": queries,
            "prepared": datetime.now(UTC).isoformat(),
            "start": str(ds.time.values[0]),
            "end": str(ds.time.values[-1]),
            "time_basis": "UTC by CF 1.6 section 4.4 (no explicit offset)",
            "attribution": "HYCOM GOFS 3.1 GLBy0.08 experiment 93.0, Fleet Numerical Meteorology and Oceanography Center",
            "distribution_statement": "Approved for public release. Distribution unlimited.",
            "terms_source": SOURCE + ".das",
            "processing": "Mask -30000 before scaling by 0.001 m/s. Subtract 360 degrees from western longitudes, then concatenate west to east.",
            "versions": {"xarray": xr.__version__, "netCDF4": netCDF4.__version__},
        }
        manifest = data.with_suffix(".json")
        manifest.write_text(json.dumps(metadata, indent=2) + "\n")
        data.replace(target)
        manifest.replace(target.with_suffix(".json"))
    return target


def load(path: Path, *, model: str = "hycom") -> xr.Dataset:
    manifest = json.loads(path.with_suffix(".json").read_text())
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    if manifest["sha256"] != digest:
        raise ValueError(f"{model.upper()} checksum mismatch")
    ds = xr.load_dataset(path)
    products = {"copernicus": "GLOBAL_MULTIYEAR_PHY_001_030", "rutgers": "COESSING-004"}
    if ds.attrs.get("current_model", "hycom") != model or (
        model in products and manifest.get("product") != products[model]
    ):
        raise ValueError("Historical current source mismatch")
    if "attribution" in manifest:
        ds.attrs["attribution"] = manifest["attribution"]
    ds.attrs["sha256"] = digest
    return ds


def _validate(ds: xr.Dataset, grid) -> None:
    expected_time = np.datetime64("2022-05-08T09") + np.arange(
        9 if grid in ("native", "regional") else 17
    ) * np.timedelta64(3, "h")
    if not np.array_equal(ds.time, expected_time):
        raise ValueError("Incomplete HYCOM time axis")
    if ds.depth.attrs.get("positive") != "down" or ds.depth.attrs.get("units") != "m":
        raise ValueError("Expected HYCOM depths in metres positive down")
    expected = {
        "lat": np.linspace(3.6, 6.8, 81)
        if grid == "regional"
        else np.linspace(4, 5.52, 39)
        if grid == "native"
        else np.linspace(3, 6, 16 if grid == "compact" else 76),
        "lon": np.arange(-38, 126 if grid == "regional" else 26) * 0.08,
        "depth": DEPTHS
        if grid == "full"
        else np.array([0, 10, 30, 40] if grid == "compact" else [0, 10, 30]),
    }
    for axis, values in expected.items():
        if ds.sizes[axis] != len(values) or not np.allclose(
            ds[axis], values, atol=0.0001
        ):
            raise ValueError(f"Unexpected HYCOM {axis} grid")
    for var in (ds.u, ds.v):
        if var.dims != AXES or var.attrs.get("units") != "m/s":
            raise ValueError("Unexpected HYCOM dimensions or units")
    wet = np.isfinite(ds.u) & np.isfinite(ds.v)
    if not wet.any(("lat", "lon")).all():
        raise ValueError("Missing HYCOM velocity field")
