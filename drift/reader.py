"""Strict wet-cell sampling for OpenDrift velocity stages."""

import numpy as np
import xarray as xr
from scipy.interpolate import RegularGridInterpolator


class CurrentReader:
    def __init__(self, ds: xr.Dataset):
        self.start = ds.time.values[0]
        seconds = (ds.time.values - self.start) / np.timedelta64(1, "s")
        self.axes = (seconds, ds.depth.values, ds.lat.values, ds.lon.values)
        velocity = np.stack([ds.u, ds.v], axis=-1)
        missing = ~np.isfinite(velocity).all(axis=-1)
        # Interpolate a support flag as well, so zero-weight dry corners are harmless.
        self.interpolate = RegularGridInterpolator(
            self.axes,
            np.concatenate(
                [np.where(missing[..., None], 0, velocity), missing[..., None]], axis=-1
            ),
            bounds_error=False,
        )

    def sample(self, seconds, lon, lat, depth) -> np.ndarray:
        result = self.interpolate(tuple(np.broadcast_arrays(seconds, depth, lat, lon)))

        return np.where(result[..., 2:] == 0, result[..., :2], np.nan)


def reader(ds: xr.Dataset) -> CurrentReader:
    return CurrentReader(ds)
