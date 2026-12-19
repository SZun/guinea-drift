"""Rebuild the frozen field with uv run --with aiohttp python -m scripts.copernicus."""

import argparse
import hashlib
import json
from datetime import UTC, datetime
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
import scipy
import xarray as xr

from drift.reader import reader

DATASET = "cmems_mod_glo_phy_my_0.083deg_P1D-m_202311"
PRODUCT = "GLOBAL_MULTIYEAR_PHY_001_030"
SOURCE = (
    "https://s3.waw3-1.cloudferro.com/mdl-arco-time-025/arco/"
    f"{PRODUCT}/{DATASET}/timeChunked.zarr"
)
CREDIT = "Generated using E.U. Copernicus Marine Service Information; https://doi.org/10.48670/moi-00021"
MEAN_DAYS = np.arange("2022-05-07", "2022-05-10", dtype="datetime64[D]")
TIMES = np.array(["2022-05-08T09", "2022-05-08T12", "2022-05-09T09"], "datetime64[ns]")
DEPTHS = [0.0, 10.0, 30.0]


def download() -> xr.Dataset:
    """Read just the cells bracketing the replay. Xarray applies CF masking and scaling."""
    with xr.open_zarr(
        SOURCE,
        zarr_format=2,
        chunks=None,
        consolidated=True,
        storage_options={"client_kwargs": {"trust_env": True}},
    ) as ocean:
        return (
            ocean[["uo", "vo"]]
            .sel(
                time=MEAN_DAYS,
                latitude=slice(3.58, 6.84),
                longitude=slice(-3.09, 10.0),
            )
            .isel(elevation=[34, 35, 41, 42, 49])
            .load()
        )


def transform(daily: xr.Dataset) -> xr.Dataset:
    """Interpolate daily means linearly between their centers on the native grid."""
    if not np.array_equal(daily.time, MEAN_DAYS):
        raise ValueError("Unexpected Copernicus daily dates")
    grids = {
        "elevation": [-34.43415, -29.44473, -11.405, -9.572997, -0.494025],
        "latitude": np.arange(43, 83) / 12,
        "longitude": np.arange(-37, 121) / 12,
    }
    for name, expected in grids.items():
        if daily.sizes[name] != len(expected) or not np.allclose(
            daily[name], expected, rtol=0, atol=0.00001
        ):
            raise ValueError(f"Unexpected Copernicus {name} grid")
    for var in [daily.uo, daily.vo]:
        if var.dims != ("time", *grids) or var.attrs.get("units") != "m s-1":
            raise ValueError("Unexpected Copernicus dimensions or velocity units")

    # ARCO labels the start of each daily mean. Sample at noon and treat
    # the shallowest model layer as the nominal surface, without extrapolation.
    native = daily.rename(
        elevation="depth", latitude="lat", longitude="lon", uo="u", vo="v"
    ).isel(depth=slice(None, None, -1))
    native = native.assign_coords(
        time=native.time + np.timedelta64(12, "h"), depth=-native.depth
    )
    seconds = (TIMES - native.time.values[0]) / np.timedelta64(1, "s")
    depth = [native.depth.values[0], *DEPTHS[1:]]
    t, z, y, x = np.meshgrid(seconds, depth, native.lat, native.lon, indexing="ij")
    velocity = reader(native).sample(t, x, y, z).astype("float32")
    if not np.isfinite(velocity).all(axis=-1).any(axis=(2, 3)).all():
        raise ValueError("Missing Copernicus velocity field")

    coords = {
        "time": TIMES,
        "depth": ("depth", DEPTHS, {"positive": "down", "units": "m"}),
        "lat": ("lat", native.lat.values, {"units": "degrees_north"}),
        "lon": ("lon", native.lon.values, {"units": "degrees_east"}),
    }
    return xr.Dataset(
        {
            key: (tuple(coords), velocity[..., i], {"units": "m/s"})
            for i, key in enumerate(("u", "v"))
        },
        coords=coords,
        attrs={
            "current_model": "copernicus",
            "current_source": "Copernicus GLORYS12V1 · daily means",
            "attribution": CREDIT,
        },
    )


def prepare(target: Path) -> Path:
    daily = download()
    field = transform(daily)
    # A missing Zarr chunk may decode as dry cells. Check the original GLORYS
    # wet-cell counts at each level of this fixed subset before replacing it.
    coverage = (np.isfinite(daily.uo) & np.isfinite(daily.vo)).sum(
        ("latitude", "longitude")
    )
    if not (coverage.values == [2843, 2891, 3139, 3165, 3317]).all():
        raise ValueError("Unexpected Copernicus wet-cell coverage")
    target.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=target.parent) as tmp:
        data = Path(tmp) / target.name
        field.to_netcdf(data, engine="scipy")
        metadata = {
            "sha256": hashlib.sha256(data.read_bytes()).hexdigest(),
            "source": SOURCE,
            "catalogue": f"https://stac.marine.copernicus.eu/metadata/{PRODUCT}/{DATASET}/dataset.stac.json",
            "product": PRODUCT,
            "dataset": DATASET,
            "query": [
                "uo, vo; daily means 2022-05-07 through 2022-05-09",
                "elevation indices 34, 35, 41, 42, 49; latitude 3.58 to 6.84; longitude -3.09 to 10",
            ],
            "prepared": datetime.now(UTC).isoformat(),
            "start": str(TIMES[0]),
            "end": str(TIMES[-1]),
            "time_basis": "ARCO 00 UTC marks the start of each daily mean. Use noon UTC as its center.",
            "time_reference": "https://help.marine.copernicus.eu/en/articles/8630590-copernicus-marine-toolbox-faq",
            "attribution": CREDIT,
            "terms_source": "https://marine.copernicus.eu/user-corner/service-commitments-and-licence",
            "processing": (
                "Mask -32767 before CF scaling to m/s. Represent 0 m with the 0.494025 m layer. "
                "Interpolate linearly to 10 and 30 m and between daily centers, preserving missing support. "
                "Keep the native 1/12 degree grid, both replay endpoints and the intervening noon. "
                "These are interpolated daily means, not subdaily model output."
            ),
            "versions": {"xarray": xr.__version__, "scipy": scipy.__version__},
        }
        manifest = data.with_suffix(".json")
        manifest.write_text(json.dumps(metadata, indent=2) + "\n")
        data.replace(target)
        manifest.replace(target.with_suffix(".json"))
    return target


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=Path("pages/data/copernicus.nc"))
    print(prepare(parser.parse_args().output))
