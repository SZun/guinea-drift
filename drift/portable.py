"""Browser transport for Guinea Drift's passive markers and constant diffusivities.

The native engine supplies the numerical reference. All particles, including the
unreleased and reference rows, consume their draws to keep the same seed pairing.
"""

from datetime import timedelta
from types import SimpleNamespace

import numpy as np
from pyproj import Geod


class PortableOcean:
    def __init__(self, config, x, y, levels):
        self.elements = SimpleNamespace(
            lon=x, lat=y, z=np.full_like(x, -config.depth_m)
        )
        self.time_step = timedelta(seconds=config.step_s)
        self._geod = Geod(ellps="WGS84")
        self._rng = np.random.RandomState(config.seed)
        self._vertical_scale = np.sqrt(config.kz_m2_s * 30 * 2 / (1 / 3))

    def update_positions(self, east, north):
        e = self.elements
        distance = np.sqrt(east**2 + north**2) * self.time_step.total_seconds()
        bearing = np.degrees(np.arctan2(east, north))
        e.lon, e.lat, _ = self._geod.fwd(e.lon, e.lat, bearing, distance)

    def horizontal_diffusion(self):
        k = self.environment.horizontal_diffusivity
        if np.any(k):
            velocities = self._rng.normal(size=(2, len(k))) * np.sqrt(
                2 * k / self.time_step.total_seconds()
            )
            self.update_positions(*velocities)

    def vertical_mixing(self, *, store_depths):
        """Reflect at the surface and return every substep for support checks."""
        e = self.elements
        path = np.empty((int(self.time_step.total_seconds()) // 30, len(e.z)))
        for row in path:
            dz = (2 * self._rng.random(len(e.z)) - 1) * self._vertical_scale
            e.z = -np.abs(e.z + dz)
            row[:] = e.z
        return path
