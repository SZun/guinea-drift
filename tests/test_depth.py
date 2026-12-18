import numpy as np
from test_model import run, simulate, uniform


def test_shear_and_mixing():
    ds = uniform()
    ds.u.values[:, 1] = 1
    fixed = simulate(run(depth_m=5), ds)
    assert 0.016 < fixed.lon[-1, 0] < 0.017
    assert np.all(fixed.depth_m == 5)
    mixed = simulate(run(depth_m=5, kz_m2_s=0.0001, count=2000), ds)
    assert abs(mixed.depth_m[-1].var() - 0.72) < 0.12
    shallow = simulate(run(depth_m=0.01, kz_m2_s=0.001, count=500), ds)
    assert (shallow.depth_m >= 0).all()
    assert (shallow.depth_m[-1] > 0).any()
    deep = simulate(run(depth_m=9.9, kz_m2_s=0.001, count=500), ds)
    assert "missing" in deep.status[-1]
