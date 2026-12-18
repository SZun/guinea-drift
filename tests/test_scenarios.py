import numpy as np
import pytest
from pyproj import Geod
from test_model import run, simulate, uniform


def test_windage_and_current_factor_are_applied_to_all_stages():
    ds = uniform(1)
    for method in ("rk4", "euler"):
        c = run(
            mode="debris",
            method=method,
            current_factor=0.5,
            wind_u=10,
            wind_v=-5,
            windage=0.02,
        )
        result = simulate(c, ds)
        azimuth, _, distance = Geod(ellps="WGS84").inv(0, 4, *result.reference[-1])
        assert distance == pytest.approx(np.hypot(0.7, 0.1) * 3600, abs=0.1)
        assert azimuth == pytest.approx(np.degrees(np.arctan2(0.7, -0.1)), abs=0.01)
        np.testing.assert_allclose(result.lon[-1], result.reference[-1, 0])
    assert (ds.u == 1).all()
    ds.u.values[1] = 4
    assert simulate(run(method="euler"), ds).lon[-1, 0] < simulate(run(), ds).lon[-1, 0]


@pytest.mark.parametrize(
    "args", [{}, {"mode": "debris", "depth_m": 2}, {"mode": "larvae"}]
)
def test_windage_is_limited_to_floating_debris(args):
    with pytest.raises(ValueError, match="surface debris"):
        run(windage=0.05, **args)
