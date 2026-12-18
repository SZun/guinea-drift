import numpy as np
import xarray as xr

from drift.reader import reader


def field():
    coords = {
        "time": np.array(["2022-05-08T09", "2022-05-08T12"], dtype="datetime64[ns]"),
        "depth": [0.0, 10.0],
        "lat": [3.0, 5.0],
        "lon": [-1.0, 1.0],
    }
    t, z, y, x = np.indices((2, 2, 2, 2))
    a = (t + 2 * z + 4 * y + 8 * x).astype(float)
    return xr.Dataset(
        {key: (tuple(coords), b) for key, b in [("u", a), ("v", -a)]}, coords
    )


def test_linear():
    ds = field()
    np.testing.assert_allclose(reader(ds).sample(5400, [0], [4], [5]), [[7.5, -7.5]])


def test_mask():
    ds = field()
    ds.u.values[1, 1, 1, 1] = np.nan
    values = reader(ds).sample(0, [-1, 3], [3, 4], [0, 5])
    assert values[0, 0] == 0 and np.isnan(values[1]).all()
    assert np.isnan(reader(ds).sample(5400, [0], [4], [5])).all()
