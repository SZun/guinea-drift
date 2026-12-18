import pytest
import numpy as np
from test_model import run, simulate, uniform


def test_fates():
    with pytest.raises(ValueError):
        simulate(run(hours=4), uniform())
    with pytest.raises(ValueError):
        simulate(run(lon=2), uniform())
    t = simulate(run(lon=0.99), uniform(1))
    assert set(t.status[-1]) == {"exited"} and (t.lon <= 1).all()
    t = simulate(run(spread_m=400), uniform())
    assert np.std(t.lat[0]) > 0 and t.status.shape == (2, 10)
    ds = uniform()
    ds.u.values[1] = np.nan
    assert set(simulate(run(), ds).status[-1]) == {"missing"}
