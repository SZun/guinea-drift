"""Check interpolation and the frozen GLORYS12V1 subset without network access."""

import hashlib
import json
from pathlib import Path

import numpy as np
import pytest
import xarray as xr

from scripts.copernicus import prepare, transform


@pytest.fixture
def daily():
    # ARCO elevations are negative, increasing from bottom to top.
    coords = {
        "time": np.arange("2022-05-07", "2022-05-10", dtype="datetime64[D]"),
        "elevation": [-34.43415, -29.44473, -11.405, -9.572997, -0.494025],
        "latitude": np.arange(43, 83) / 12,
        "longitude": np.arange(-37, 121) / 12,
    }
    t, z, y, x = np.meshgrid(np.arange(3), *list(coords.values())[1:], indexing="ij")
    velocity = t - z / 100 + x / 10 - y / 5
    return xr.Dataset(
        {
            "uo": (tuple(coords), velocity, {"units": "m s-1"}),
            "vo": (tuple(coords), -velocity, {"units": "m s-1"}),
        },
        coords=coords,
    )


def test_daily_means_at_noon_and_fixed_depths(daily):
    # No support at 10 m if the deeper neighbor is missing on a contributing day.
    daily.uo.values[0, 2, 0, 0] = np.nan
    field = transform(daily)
    np.testing.assert_array_equal(field.depth, [0, 10, 30])
    np.testing.assert_array_equal(
        field.time,
        np.array(["2022-05-08T09", "2022-05-08T12", "2022-05-09T09"], "datetime64[h]"),
    )
    assert field.u.dims == field.v.dims == ("time", "depth", "lat", "lon")
    assert field.u.attrs["units"] == field.v.attrs["units"] == "m/s"
    assert field.depth.attrs["positive"] == "down"
    assert np.isnan(field.u.values[0, 1, 0, 0])
    assert np.isfinite(field.u.values[1, 1, 0, 0])  # exact noon, May 7 has zero weight
    assert np.isfinite(field.u.values[0, 0, 0, 0])
    expected = np.array([0.875, 1, 1.875])[:, None] + np.array([0.00494025, 0.1, 0.3])
    for component, sign in [(field.u, 1), (field.v, -1)]:
        np.testing.assert_allclose(
            component.sel(lat=5, lon=0), sign * (expected - 1), atol=1e-7
        )


@pytest.mark.parametrize("fault", ["time", "elevation", "longitude", "units", "dry"])
def test_reject_invalid_source(daily, fault):
    if fault == "units":
        daily.vo.attrs["units"] = "cm s-1"
    elif fault == "dry":
        daily.vo.values[2] = np.nan
    else:
        daily = daily.isel({fault: slice(None, None, -1)})
    with pytest.raises(ValueError, match="Copernicus"):
        transform(daily)


def test_frozen_subset_matches_native_surface_sample():
    path = Path(__file__).resolve().parents[1] / "pages/data/copernicus.nc"
    manifest = json.loads(path.with_suffix(".json").read_text())
    assert manifest["sha256"] == hashlib.sha256(path.read_bytes()).hexdigest()
    assert "https://doi.org/10.48670/moi-00021" in manifest["attribution"]
    field = xr.load_dataset(path)
    assert field.attrs["current_model"] == "copernicus"
    assert field.attrs["current_source"] == "Copernicus GLORYS12V1 · daily means"
    # Original uo and vo at 0.494025 m, 1/6° W, 31/6° N on 8 May.
    point = field.sel(time="2022-05-08T12", depth=0).isel(lat=19, lon=35)
    np.testing.assert_allclose([point.u, point.v], [0.253914, 0.14282662], atol=1e-7)


def test_partial_source_chunk_cannot_replace_last_good_replay(
    daily, tmp_path, monkeypatch
):
    # The Zarr store can decode an absent chunk to missing values without raising.
    daily.uo.values[1, 4, :21] = np.nan
    monkeypatch.setattr("scripts.copernicus.download", lambda: daily)
    path = tmp_path / "copernicus.nc"
    path.write_bytes(b"last good field")
    with pytest.raises(ValueError, match="coverage"):
        prepare(path)
    assert path.read_bytes() == b"last good field"
