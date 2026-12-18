import numpy as np
from pyproj import Geod
from test_reader import field

from drift.config import Run
from drift.model import simulate


def uniform(u=0):
    ds = field()
    ds.u.values[:] = u
    ds.v.values[:] = 0
    return ds


def run(**kwargs):
    return Run(
        **(
            {
                "lon": 0,
                "lat": 4,
                "start": "2022-05-08T09:00:00Z",
                "hours": 1,
                "count": 10,
                "spread_m": 0,
                "kh_m2_s": 0,
                "seed": 14,
            }
            | kwargs
        )
    )


def test_stationary_and_uniform():
    for u in [0, 1]:
        result = simulate(run(), uniform(u))
        lon, lat, _ = Geod(ellps="WGS84").fwd(0, 4, 90, 3600 * u)
        np.testing.assert_allclose(result.lon[-1], lon, atol=1e-6)
        np.testing.assert_allclose(result.lat[-1], lat, atol=1e-6)


def test_spread_and_replay():
    c = run(count=5000, kh_m2_s=20)
    t = simulate(c, uniform())
    simulate(run(seed=12), uniform())
    np.testing.assert_array_equal(t.lon, simulate(c, uniform()).lon)
    east = t.lon[-1] * 111050
    north = (t.lat[-1] - 4) * 110580
    for v in [east, north]:
        assert abs(v.var() / 144000 - 1) < 5 * np.sqrt(2 / 4999)
    assert abs((east**2 + north**2).mean() / 288000 - 1) < 5 / np.sqrt(5000)
    assert t.reference[-1].tolist() == [0, 4]
