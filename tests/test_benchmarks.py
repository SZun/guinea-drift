"""Analytic checks on controlled fields independent of HYCOM."""

import numpy as np
import xarray as xr
from pyproj import Geod
from test_model import run, simulate


def fixture(times, x, y, u, v):
    ds = xr.Dataset(
        coords={
            "time": np.datetime64("2022-05-08T09:00:00")
            + times.astype("timedelta64[s]"),
            "lat": y,
            "lon": x,
            "depth": [0.0, 10.0],
        }
    )
    for name, data in [("u", u), ("v", v)]:
        ds[name] = (
            ("time", "depth", "lat", "lon"),
            np.broadcast_to(data, (len(times), 2, len(y), len(x))),
        )
    return ds


def test_rotation_converges():
    geod = Geod(ellps="WGS84")
    scale = geod.inv(0, 4, 1, 4)[-1]
    x = np.array([-0.05, 0.05])
    y = 4 + x
    w = 2 * np.pi / 3600
    ds = fixture(
        np.array([0, 3600]), x, y, -w * (y[:, None] - 4) * 110580, w * x * scale
    )
    errors = []
    for step in [600, 300, 150]:
        c = run(step_s=step, lon=500 / scale)
        t = simulate(c, ds)
        errors.append(geod.inv(c.lon, c.lat, *t.reference[-1])[-1])
    print("rotation error (m)", errors)
    assert errors[0] > errors[1] > errors[2] and errors[-1] < 1


def test_tide_quarter_cycle():
    times = np.arange(0, 3601, 30)
    w = np.pi / 7200
    ds = fixture(times, [-1, 1], [3, 5], np.cos(w * times)[:, None, None, None], 0)
    c = run()
    t = simulate(c, ds)
    distance = Geod(ellps="WGS84").inv(c.lon, c.lat, *t.reference[-1])[-1]
    print("tidal error (m)", distance - 1 / w)
    assert abs(distance - 1 / w) < 0.05
