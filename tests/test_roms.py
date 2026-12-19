import hashlib

import numpy as np
import pytest
import xarray as xr

from drift.roms import currents, load_replay


@pytest.fixture
def history():
    y, x = np.mgrid[:7, :7]
    axes = ("eta_rho", "xi_rho")
    return xr.Dataset(
        {
            "lon_rho": (axes, 359.7 + x * 0.1),
            "lat_rho": (axes, 4 + y * 0.1),
            "mask_rho": (axes, np.ones_like(x)),
            "angle": (
                axes,
                np.full_like(x, np.pi / 2, dtype=float),
                {"units": "radian"},
            ),
            "h": (axes, np.full_like(x, 100), {"units": "meter"}),
            "zeta": (
                ("ocean_time", *axes),
                np.stack([x * 0, x * 0 + 10]),
                {"units": "meter"},
            ),
            "u": (
                ("ocean_time", "s_rho", "eta_u", "xi_u"),
                np.broadcast_to(
                    np.arange(6)[None, None, None, :]
                    + np.array([0.5, 0.1])[None, :, None, None],
                    (2, 2, 7, 6),
                ).copy(),
                {"units": "meter second-1"},
            ),
            "v": (
                ("ocean_time", "s_rho", "eta_v", "xi_v"),
                np.zeros((2, 2, 6, 7)),
                {"units": "m/s"},
            ),
            "Vtransform": 2,
            "hc": 5.0,
            "Cs_r": ("s_rho", [-0.5, -0.1]),
        },
        coords={
            "s_rho": [-0.5, -0.1],
            "ocean_time": np.array(
                ["2020-01-02", "2020-01-03"], dtype="datetime64[ns]"
            ),
        },
    )


def test_rotation_staggering_and_depth_follow_free_surface(history):
    ds = currents(history)
    assert ds.u.dims == ("time", "depth", "lat", "lon")
    center = ds.sel(lat=4.3, lon=0, method="nearest")
    np.testing.assert_allclose(center.u, 0, atol=1e-10)
    np.testing.assert_allclose(center.v, [[2.6, 2.6, 2.8], [2.6, 2.6, 2.5 + 30 / 110]])
    np.testing.assert_array_equal(ds.time, history.ocean_time)


def test_dry_neighbors_and_shallow_bottom_have_no_support(history):
    history.mask_rho.values[3, 4] = 0
    history.h.values[:, :3] = 40
    history["mask_v"] = (("eta_v", "xi_v"), np.ones((6, 7)))
    history.mask_v.values[1, 2] = 0
    ds = currents(history)
    assert ds.u.isel(lon=2, lat=2).isnull().all()
    assert ds.v.isel(lon=1, lat=1).isnull().all()
    assert ds.u.isel(lon=0, lat=3, depth=-1).isnull().all()
    assert ds.v.isel(lon=0, lat=3, depth=0).notnull().all()


@pytest.mark.parametrize(
    "field",
    ["ocean_time", "Vtransform", "u", "angle", "mask_rho", "wetdry_mask_rho", "s_rho"],
)
def test_unsupported_input_rejected(history, field):
    if field in ("ocean_time", "s_rho"):
        history = history.isel({field: slice(None, None, -1)})
    elif field == "Vtransform":
        history[field] = 3
    elif field == "mask_rho":
        del history[field]
    elif field == "wetdry_mask_rho":
        history[field] = history.mask_rho
    else:
        history[field].attrs["units"] = "invalid"
    with pytest.raises(ValueError, match=field):
        currents(history)


def test_cli_regional_curved_grid_to_transport(history, tmp_path):
    from drift.config import Run
    from drift.model import simulate
    from scripts.roms import main

    history.lon_rho.values[:] += (history.lat_rho.values - 4.3) ** 2 * 0.05
    grid = ["h", "angle", "lon_rho", "lat_rho", "mask_rho"]
    history[grid].to_netcdf(tmp_path / "grid.nc")
    history.drop_vars(grid).to_netcdf(tmp_path / "history.nc")
    out = tmp_path / "currents.nc"
    args = list(
        map(str, [tmp_path / "history.nc", out, "--grid", tmp_path / "grid.nc"])
    )
    main(args)
    ds = load_replay(out)
    assert ds.attrs["current_model"] == "roms"
    assert ds.attrs["current_source"] == "ROMS · local history"
    assert ds.attrs["sha256"] == hashlib.sha256(out.read_bytes()).hexdigest()
    assert -0.2 < ds.attrs["release_lon"] < 0.2
    assert 4.1 < ds.attrs["release_lat"] < 4.5
    assert len(ds.attrs["history_sha256"]) == 64
    assert len(ds.attrs["grid_sha256"]) == 64
    tracks = simulate(
        Run(
            lon=0,
            lat=4.3,
            start="2020-01-02T00:00Z",
            hours=1,
            count=1,
            spread_m=0,
            kh_m2_s=0,
            seed=2,
        ),
        ds,
    )
    assert tracks.reference[-1, 1] > 4.38
    assert tracks.reference[-1, 0] == pytest.approx(0, abs=1e-6)
    with pytest.raises(FileExistsError):
        main(args)


def test_completely_missing_frame_rejected(history):
    history.u.values[-1] = np.nan
    with pytest.raises(ValueError, match="support"):
        currents(history)


def test_transform_one_vertical_stretching(history):
    history["Vtransform"] = 1
    history["hc"] = 20.0
    history.Cs_r.values[:] = [-0.75, -0.05]
    ds = currents(history)
    # Depths below surface are 70 and 6 m.
    expected = 2.6 + 0.4 * (30 - 6) / 64
    assert ds.v.values[0, 2, 2, 2] == pytest.approx(expected)


def test_transform_one_critical_depth_above_bed_required(history):
    history["Vtransform"] = 1
    history["hc"] = 101.0
    with pytest.raises(ValueError, match="bed"):
        currents(history)


@pytest.mark.parametrize("transform", [1, 2])
def test_shoal_rejects_borrowed_velocity_from_deep_neighbor(history, transform):
    history["Vtransform"] = transform
    history.h.values[3, 3] = 5
    ds = currents(history)
    for component in (ds.u, ds.v):
        assert component.values[:, 0, 2, 2].shape == (2,)
        assert np.isfinite(component.values[:, 0, 2, 2]).all()
        assert np.isnan(component.values[:, 1:, 2, 2]).all()
        assert np.isfinite(component.values[:, 1, 2, 3]).all()


@pytest.mark.parametrize(
    ("field", "units"), [("lon_rho", "radians"), ("lat_rho", "radian"), ("hc", "cm")]
)
def test_explicit_incompatible_grid_units_rejected(history, field, units):
    history[field].attrs["units"] = units
    with pytest.raises(ValueError, match=field):
        currents(history)


@pytest.fixture
def converted(history):
    ds = currents(history)
    ds.attrs.update(source="ROMS Vtransform=2", history_sha256="a" * 64)
    return ds


def test_replay_clips_to_chart_and_preserves_accra_when_wet(converted, tmp_path):
    path = tmp_path / "currents.nc"
    converted = converted.assign_coords(
        lon=("lon", [-4, -1, 0, 1, 11], converted.lon.attrs),
        lat=("lat", [3, 4, 5, 6, 7], converted.lat.attrs),
    )
    converted.to_netcdf(path, engine="scipy")
    ds = load_replay(path)
    np.testing.assert_array_equal(ds.lon, [-1, 0, 1])
    np.testing.assert_array_equal(ds.lat, [4, 5, 6])
    assert ds.attrs["release_lon"] == -0.2
    assert ds.attrs["release_lat"] == 5.16


@pytest.mark.parametrize(
    "invalid",
    [
        "history",
        "digest",
        "speed",
        "depth",
        "time",
        "bounds",
        "latitude",
        "dry",
        "land",
        "shape",
        "isolated",
    ],
)
def test_replay_rejects_unusable_currents(converted, tmp_path, invalid):
    ds = converted
    if invalid == "history":
        ds.attrs.clear()
    elif invalid == "digest":
        ds.attrs["history_sha256"] = "x" * 64
    elif invalid == "speed":
        ds.u.attrs["units"] = "cm/s"
    elif invalid == "depth":
        ds.depth.attrs["positive"] = "up"
    elif invalid == "time":
        ds = ds.assign_coords(
            time=ds.time.values[0] + np.arange(2) * np.timedelta64(59, "m")
        )
    elif invalid == "bounds":
        ds = ds.assign_coords(lon=("lon", ds.lon.values - 50, ds.lon.attrs))
    elif invalid == "latitude":
        ds = ds.isel(lat=slice(None, None, -1))
    elif invalid == "dry":
        ds.v.values[-1, 0] = np.nan
    elif invalid == "isolated":
        ds.u.values[:, 0, ::2] = np.nan
    elif invalid == "land":
        ds = ds.assign_coords(lat=("lat", ds.lat.values + 2.1, ds.lat.attrs))
    elif invalid == "shape":
        ds["v"] = ds.v.transpose("time", "depth", "lon", "lat")
    path = tmp_path / "invalid.nc"
    ds.to_netcdf(path, engine="scipy")
    with pytest.raises(ValueError):
        load_replay(path)
