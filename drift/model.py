import sys
from dataclasses import dataclass
from datetime import UTC, timedelta
from threading import Lock
from types import SimpleNamespace

import numpy as np
import xarray as xr
from pyproj import Geod

from .config import Run
from .land import first_contacts, is_land
from .reader import CurrentReader, reader


@dataclass
class Tracks:
    lon: np.ndarray
    lat: np.ndarray
    reference: np.ndarray
    status: np.ndarray
    reference_status: np.ndarray
    rejected: int
    depth_m: np.ndarray


class Stages:
    """Provide identical strict interpolation to every OpenDrift RK stage."""

    def __init__(self, currents: CurrentReader, config: Run):
        self.currents = currents
        self.config = config
        self.wind = config.windage * np.array([config.wind_u, config.wind_v])

    def velocity(self, time, lon, lat, z):
        seconds = float(
            (np.datetime64(time, "us") - self.currents.start) / np.timedelta64(1, "s")
        )
        uv = self.currents.sample(seconds, lon, lat, -z)
        uv *= self.config.current_factor
        uv += self.wind
        self.check(uv, lon, lat)
        # A failed RK stage invalidates the entire proposed step. Keep the
        # scratch arrays finite until we restore the last accepted position.
        uv[self.status != "active"] = 0
        return uv

    def advect(self, ocean):
        """Classical RK4 stage positions on WGS84.

        In OpenDrift 1.14.13 advect_ocean_current uses dt/2 for dist3.
        The last stage needs a full dt displacement for classical RK4.
        """
        e = ocean.elements
        dt = ocean.time_step
        geod = Geod(ellps="WGS84")

        def stage(velocity, fraction):
            u, v = velocity.T
            angle = np.degrees(np.arctan2(u, v))
            lon, lat, _ = geod.fwd(
                e.lon, e.lat, angle, np.hypot(u, v) * dt.total_seconds() * fraction
            )
            return self.velocity(ocean.time + fraction * dt, lon, lat, e.z)

        k1 = self.velocity(ocean.time, e.lon, e.lat, e.z)
        if self.config.method == "euler":
            ocean.update_positions(*k1.T)
            return
        k2 = stage(k1, 0.5)
        k3 = stage(k2, 0.5)
        k4 = stage(k3, 1.0)
        ocean.update_positions(*((k1 + 2 * k2 + 2 * k3 + k4) / 6).T)

    def check(self, uv, lon, lat):
        _, _, y, x = self.currents.axes
        outside = (lon < x[0]) | (lon > x[-1]) | (lat < y[0]) | (lat > y[-1])
        self.status[outside & (self.status == "active")] = "exited"
        self.status[~np.isfinite(uv[:, 0]) & (self.status == "active")] = "missing"


def schedule(c: Run) -> tuple[np.ndarray, np.ndarray]:
    """Allocate in round-robin order across sources, then release hours."""
    index = np.arange(c.count)
    sources = 1 if c.second_lon is None else 2
    hours = np.arange(0, c.hours, c.release_every_h or c.hours)
    return index % sources, hours[(index // sources) % len(hours)]


def release(c, field, seconds, retained):
    def wet(t, x, y):
        return (~is_land(x, y)) & np.isfinite(field.sample(t, x, y, c.depth_m)[..., 0])

    source, hours = schedule(c)
    x = np.full(c.count + 1, c.lon)
    y = np.full(c.count + 1, c.lat)
    second = np.flatnonzero(source)
    if second.size:
        x[second], y[second] = c.second_lon, c.second_lat
    times = seconds + 3600 * hours
    if not wet(times, x[:-1], y[:-1]).all():
        raise ValueError("Select open water inside the historical current grid.")
    origin_x, origin_y = x.copy(), y.copy()
    pending = np.arange(c.count)
    rejected = 0
    rng = np.random.default_rng(c.seed)
    if c.spread_m:
        for _ in range(40):
            dx, dy = rng.normal(0, c.spread_m, (2, len(pending)))
            x[pending], y[pending], _ = Geod(ellps="WGS84").fwd(
                origin_x[pending],
                origin_y[pending],
                np.degrees(np.arctan2(dx, dy)),
                np.hypot(dx, dy),
            )
            pending = pending[~wet(times[pending], x[pending], y[pending])]
            rejected += int(np.count_nonzero(pending < retained))
            if not len(pending):
                break
        if len(pending):
            raise ValueError("Release spread exceeds available wet area")
    return x, y, rejected, hours


def simulate(config: Run, ds: xr.Dataset, *, pad_member: bool = False) -> Tracks:
    """Pad a smaller ensemble member by one to pair draws with larger members.

    Padding contributes neither trajectories nor rejected draws to the result.
    """
    with _lock:
        state = np.random.get_state()
        try:
            return _simulate(config, ds, pad_member)
        finally:
            np.random.set_state(state)


_lock = Lock()


def _native(config, x, y, levels):
    from opendrift.models.basemodel import Mode
    from opendrift.models.oceandrift import OceanDrift

    n = len(x)
    o = OceanDrift(loglevel=50, seed=config.seed)
    o.time_step = timedelta(seconds=config.step_s)
    o.elements = o.ElementType(ID=np.arange(n), lon=x, lat=y, z=np.zeros(n))
    o.elements.lon = x
    o.elements.lat = y
    o.elements.z = np.full(n, -config.depth_m, dtype=float)
    if config.kz_m2_s:
        o.set_config("drift:vertical_mixing", True)
        o.set_config("drift:vertical_mixing_at_surface", True)
        o.set_config("vertical_mixing:timestep", 30)
        o.set_config("vertical_mixing:diffusivitymodel", "constant")
        o.set_config("environment:fallback:ocean_vertical_diffusivity", config.kz_m2_s)
        o.environment_profiles = {
            "z": -levels,
            "ocean_vertical_diffusivity": np.full((len(levels), n), config.kz_m2_s),
        }
    o.mode = Mode.Run
    return o


if sys.platform == "emscripten":
    from .portable import PortableOcean as _engine
else:
    _engine = _native


def _simulate(config, ds, pad_member):
    start_time = config.start.astimezone(UTC).replace(tzinfo=None)
    retained = config.count
    if pad_member:
        config = config.model_copy(update={"count": retained + 1})
    n = config.count + 1
    field = reader(ds)
    start = float(
        (np.datetime64(start_time, "us") - field.start.astype("datetime64[us]"))
        / np.timedelta64(1, "s")
    )
    if (
        start < 0
        or start + config.hours * 3600 > field.axes[0][-1]
        or 3600 % config.step_s
    ):
        raise ValueError("Use whole steps within the available historical period")
    x, y, rejected, released = release(config, field, start, retained)
    if config.kz_m2_s and (not config.depth_m or config.step_s % 30):
        raise ValueError(
            "Mixing requires submerged markers and steps divisible by 30 s"
        )
    o = _engine(config, x, y, field.axes[1])
    o.time = start_time
    depths = []
    stages = Stages(field, config)
    stages.status = np.full(n, "active", dtype="U10")
    release_seconds = np.r_[released * 3600, 0]
    stages.status[release_seconds > 0] = "unreleased"
    statuses = []
    frames = []
    for i in range(config.hours * 3600 // config.step_s + 1):
        e = o.elements
        if i * config.step_s % 3600 == 0:
            stages.status[release_seconds == i * config.step_s] = "active"
            depths.append(-e.z[:retained])
            statuses.append(stages.status.copy())
            frames.append(np.stack([e.lon, e.lat], axis=1))
        if i * config.step_s == config.hours * 3600:
            break
        prev = np.column_stack([e.lon, e.lat])
        o.environment = SimpleNamespace(
            horizontal_diffusivity=np.r_[np.full(n - 1, config.kh_m2_s), 0.0]
        )
        stages.advect(o)
        o.horizontal_diffusion()
        old_z = e.z.copy()
        if config.kz_m2_s:
            # No seafloor forcing. Terminate below data support instead of reflecting there.
            o.environment.sea_floor_depth_below_sea_level = np.full(n, np.inf)
            o.environment.sea_surface_height = np.zeros(n)
            o.environment.ocean_mixed_layer_thickness = np.full(n, field.axes[1][-1])
            path = o.vertical_mixing(store_depths=True)
            e.z[-1] = old_z[-1]
            unsupported = (-path).max(axis=0) > field.axes[1][-1]
            unsupported[-1] = False
            stages.status[unsupported & (stages.status == "active")] = "missing"
            e.z[stages.status != "active"] = old_z[stages.status != "active"]
        end = np.column_stack([e.lon, e.lat])
        end[stages.status != "active"] = prev[stages.status != "active"]
        end[np.abs(end - prev) < 1e-13] = prev[np.abs(end - prev) < 1e-13]
        hits = first_contacts(prev, end)
        contact = np.isfinite(hits[:, 0]) & (stages.status == "active")
        stages.status[contact] = "stranded"
        end[contact] = hits[contact]
        uv = field.sample(start + (i + 1) * config.step_s, end[:, 0], end[:, 1], -e.z)
        stages.check(uv, end[:, 0], end[:, 1])
        invalid = np.isin(stages.status, ["exited", "missing"])
        e.z[invalid] = old_z[invalid]
        end[invalid] = prev[invalid]
        e.lon, e.lat = end.T
        o.time += o.time_step
    coords = np.stack(frames)
    return Tracks(
        coords[:, :retained, 0],
        coords[:, :retained, 1],
        coords[:, -1, :],
        np.stack(statuses)[:, :retained],
        np.stack(statuses)[:, -1],
        rejected,
        np.stack(depths),
    )
