"""Compare the Pages transport kernels with native OpenDrift under the same seed."""

import numpy as np
import pytest
from test_model import run, uniform
from test_reader import field

from drift import model
from drift.scenarios import experiment


@pytest.mark.parametrize(
    "options",
    [
        {"count": 1, "method": "euler", "kh_m2_s": 0, "spread_m": 0},
        {"seed": 0, "depth_m": 0.1, "kz_m2_s": 0.001, "step_s": 150},
        {"depth_m": 9, "kz_m2_s": 0.005, "step_s": 600},
        {
            "mode": "debris",
            "release_every_h": 1,
            "second_lon": 0.15,
            "second_lat": 4.01,
            "wind_u": 2,
            "wind_v": -3,
            "windage": 0.01,
        },
        {
            "mode": "larvae",
            "settle_start_h": 0,
            "mortality_h": 0.05,
            "habitat_radius_km": 50,
        },
        {"mode": "ensemble", "members": 5},
    ],
)
def test_portable_matches_native(options, monkeypatch):
    settings = run(
        **({"hours": 3, "count": 47, "spread_m": 100, "kh_m2_s": 16} | options)
    )
    ds = field()
    native, info = experiment(settings, ds)
    from drift.portable import PortableOcean

    monkeypatch.setattr(model, "_engine", PortableOcean)
    actual, details = experiment(settings, ds)
    for key in vars(native):
        np.testing.assert_array_equal(
            getattr(actual, key), getattr(native, key), err_msg=key
        )
    assert details == info


def test_portable_rejects_surface_mixing(monkeypatch):
    from drift.portable import PortableOcean

    monkeypatch.setattr(model, "_engine", PortableOcean)
    with pytest.raises(ValueError, match="submerged markers"):
        model.simulate(run(kz_m2_s=0.001), uniform())
