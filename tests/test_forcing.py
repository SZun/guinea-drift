import hashlib
import json

import numpy as np
import pytest
from pydap.model import BaseType, DatasetType, GridType
from pydap.responses.dods import DODSResponse
from requests import Response

from drift.forcing import load, prepare


@pytest.fixture
def archive(monkeypatch):
    """Serve packed DAP2 grids with the measured HYCOM profile at the seam."""
    faults = set()

    def get(url, timeout):
        if url.endswith(".das"):
            attrs = 'String units "m/s"; Int16 _FillValue -30000; Float32 scale_factor 0.001; Float32 add_offset 0.0;'
            das = f"Attributes {{ water_u {{ {attrs} }} water_v {{ {attrs} }} }}"
            das = das.replace(
                "Attributes {",
                'Attributes { depth { String units "m"; String positive "down"; } time { String units "hours since 2000-01-01 00:00:00"; }',
            )
            if "bad depth sign" in faults:
                das = das.replace("down", "up")
            response = Response()
            response.status_code = 200
            response._content = (
                das.replace("m/s", "cm/s") if "bad units" in faults else das
            ).encode()
            return response
        west = "4462:4499" in url
        index = np.arange(4462, 4500) if west else np.arange(26)
        lat = np.linspace(4, 5.52, 39)
        time = np.arange(195921, 195946, 3, dtype=float)
        depth = np.array([0.0, 10.0, 30.0])
        if "2090:2170" in url:
            lat = np.linspace(3.6, 6.8, 81)
            if not west:
                index = np.arange(126)
        if "2075:2150" in url:
            lat = np.linspace(3, 6, 76)
            t = int(url.split("[")[1].split("]")[0])
            time = np.array([195921.0 + 3 * (t - 1015)])
            depth = np.array([0.0, 2, 4, 6, 8, 10, 12, 15, 20, 25, 30, 35, 40])
        elif "2075:5:2150" in url:
            lat = np.linspace(3, 6, 16)
            time = np.arange(195921, 195970, 3, dtype=float)
            if "[12]" in url:
                depth = np.array([40.0])
        if "duplicate time" in faults:
            time[-1] = time[-2]
        if "time gap" in faults:
            time[-1] += 3
        if "reversed depth" in faults:
            depth = depth[::-1]
        lon = index * 0.08
        if "longitude gap" in faults:
            lon[1] = 1
        raw = DatasetType("HYCOM")
        for name, samples in [
            ("water_u", [63, 14, -168]),
            ("water_v", [-178, -244, -109]),
        ]:
            grid = GridType(name)
            data = np.full(
                (len(time), len(depth), len(lat), len(index)), 100, dtype=np.int16
            )
            if west and len(depth) >= 3:
                data[0, np.isin(depth, [0, 10, 30]), np.argmin(abs(lat - 4)), -1] = (
                    samples
                )
            else:
                data[:, :, 0, 1] = -30000
            if "dry" in faults:
                data[-1] = -30000
            axes = ("time", "depth", "lat", "lon")
            grid[name] = BaseType(name, data=data, dims=axes)
            for axis, values in zip(axes, (time, depth, lat, lon), strict=True):
                grid[axis] = BaseType(axis, data=values, dims=(axis,))
            raw[name] = grid
        response = Response()
        response.status_code = 200
        response._content = b"".join(DODSResponse(raw))
        if "truncated" in faults:
            response._content = response._content[:-100]
        return response

    monkeypatch.setattr("requests.get", get)
    return faults


def test_prepare_decodes_both_sides_of_greenwich(tmp_path, archive):
    ds = load(prepare(tmp_path / "test.nc"))
    assert ds.v.isel(time=0, depth=0, lat=0, lon=38) == 0.1
    assert np.isnan(ds.v.isel(time=0, depth=0, lat=0, lon=39))
    _check_profile(ds)
    np.testing.assert_allclose(ds.lat, np.linspace(4, 5.52, 39), atol=1e-6)
    np.testing.assert_array_equal(
        ds.time, np.datetime64("2022-05-08T09") + np.arange(9) * np.timedelta64(3, "h")
    )


def _check_profile(ds):
    assert ds.u.dims == ds.v.dims == ("time", "depth", "lat", "lon")
    assert ds.u.attrs["units"] == ds.v.attrs["units"] == "m/s"
    profile = (
        ds.isel(time=0).sel(lat=4, lon=-0.08, method="nearest").sel(depth=[0, 10, 30])
    )
    np.testing.assert_allclose(
        np.column_stack((profile.u, profile.v)),
        [[0.063, -0.178], [0.014, -0.244], [-0.168, -0.109]],
    )
    np.testing.assert_allclose(ds.lon, np.arange(-38, 26) * 0.08, atol=0.0001)
    for component in (ds.u, ds.v):
        assert np.isnan(component).any()
        assert abs(component).max() < 5


def test_checksum_verification(tmp_path, archive):

    path = prepare(tmp_path / "test.nc")
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    assert json.loads(path.with_suffix(".json").read_text())["sha256"] == digest
    assert load(path).attrs["sha256"] == digest
    path.write_bytes(path.read_bytes()[:-10])
    with pytest.raises(ValueError, match="checksum"):
        load(path)


@pytest.mark.parametrize(
    "defect",
    [
        "duplicate time",
        "time gap",
        "dry",
        "reversed depth",
        "longitude gap",
        "truncated",
        "bad units",
        "bad depth sign",
    ],
)
def test_reject_incomplete_download_before_replacement(tmp_path, archive, defect):
    target = prepare(tmp_path / "test.nc")
    previous = load(target).attrs["sha256"]
    archive.add(defect)
    with pytest.raises(ValueError, match="HYCOM"):
        prepare(target)
    assert load(target).attrs["sha256"] == previous


def test_historical_profile_and_grid(tmp_path, archive):
    ds = load(prepare(tmp_path / "full.nc", grid="full"))
    _check_profile(ds)
    np.testing.assert_allclose(ds.lat, np.linspace(3, 6, 76), atol=1e-6)
    np.testing.assert_array_equal(
        ds.time, np.datetime64("2022-05-08T09") + np.arange(17) * np.timedelta64(3, "h")
    )


def test_compact_subset_retains_time_window_and_profile(tmp_path, archive):
    from drift.forcing import prepare

    ds = load(prepare(tmp_path / "compact.nc", grid="compact"))
    np.testing.assert_allclose(ds.lat, np.linspace(3, 6, 16), atol=1e-6)
    np.testing.assert_array_equal(ds.depth, [0, 10, 30, 40])
    np.testing.assert_array_equal(
        ds.time, np.datetime64("2022-05-08T09") + np.arange(17) * np.timedelta64(3, "h")
    )
    np.testing.assert_allclose(
        ds.isel(time=0, lat=5, lon=37).v[:3], [-0.178, -0.244, -0.109]
    )


def test_regional_historical_grid(tmp_path, archive):
    ds = load(prepare(tmp_path / "regional.nc", grid="regional"))
    assert ds.sizes["lon"] == 164
    np.testing.assert_allclose(ds.lat.values[[0, -1]], [3.6, 6.8])
    _check_profile(ds.isel(lon=slice(0, 64)))
