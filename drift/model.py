from threading import Lock
from pyproj import Geod
from .land import is_land, first_contacts
from dataclasses import dataclass
from types import SimpleNamespace
from datetime import timedelta, timezone
import numpy as np
import xarray as xr
from opendrift.models.oceandrift import OceanDrift
from opendrift.models.basemodel import Mode
from .config import Run
from .reader import reader, CurrentReader


@dataclass
class Tracks:
    lon: np.ndarray
    lat: np.ndarray
    reference: np.ndarray
    status: np.ndarray
    reference_status: np.ndarray
    rejected: int


class Stages:
    """Provide identical strict interpolation to every OpenDrift RK stage."""

    def __init__(self, currents: CurrentReader):
        self.currents = currents

    def get_environment(self, variables, time, lon, lat, z, **kwargs):
        seconds = float(
            (np.datetime64(time, "us") - self.currents.start) / np.timedelta64(1, "s")
        )
        uv = self.currents.sample(seconds, lon, lat, -z)
        self.check(uv, lon, lat)
        # A failed RK stage invalidates the entire proposed step. Keep the
        # scratch arrays finite until we restore the last accepted position.
        uv[self.status != "active"] = 0
        return (
            dict(x_sea_water_velocity=uv[:, 0], y_sea_water_velocity=uv[:, 1]),
            None,
            ~np.isfinite(uv[:, 0]),
        )

    def check(self, uv, lon, lat):
        _, _, y, x = self.currents.axes
        outside = (lon < x[0]) | (lon > x[-1]) | (lat < y[0]) | (lat > y[-1])
        self.status[outside & (self.status == "active")] = "exited"
        self.status[~np.isfinite(uv[:, 0]) & (self.status == "active")] = "missing"


def release(c, field, seconds):
    def wet(x, y):
        return (~is_land(x, y)) & np.isfinite(field.sample(seconds, x, y, 0)[..., 0])

    if not wet(c.lon, c.lat):
        raise ValueError("Select open water inside the historical current grid.")
    x = np.full(c.count + 1, c.lon)
    y = np.full(c.count + 1, c.lat)
    pending = np.arange(c.count)
    rejected = 0
    rng = np.random.default_rng(c.seed)
    if c.spread_m:
        for _ in range(40):
            dx, dy = rng.normal(0, c.spread_m, (2, len(pending)))
            x[pending], y[pending], _ = Geod(ellps="WGS84").fwd(
                np.full(len(pending), c.lon),
                np.full(len(pending), c.lat),
                np.degrees(np.arctan2(dx, dy)),
                np.hypot(dx, dy),
            )
            pending = pending[~wet(x[pending], y[pending])]
            rejected += len(pending)
            if not len(pending):
                break
        if len(pending):
            raise ValueError("Release spread exceeds available wet area")
    return x, y, rejected


def simulate(config: Run, ds: xr.Dataset) -> Tracks:
    with _lock:
        state = np.random.get_state()
        try:
            return _simulate(config, ds)
        finally:
            np.random.set_state(state)


_lock = Lock()


def _simulate(config, ds):
    o = OceanDrift(loglevel=50, seed=config.seed)
    o.set_config("drift:advection_scheme", "runge-kutta4")
    o.time = config.start.astimezone(timezone.utc).replace(tzinfo=None)
    o.time_step = timedelta(seconds=config.step_s)
    n = config.count + 1
    field = reader(ds)
    start = float((np.datetime64(o.time) - field.start) / np.timedelta64(1, "s"))
    if (
        start < 0
        or start + config.hours * 3600 > field.axes[0][-1]
        or 3600 % config.step_s
    ):
        raise ValueError("Use whole steps within the available historical period")
    x, y, rejected = release(config, field, start)
    o.elements = o.ElementType(ID=np.arange(n), lon=x, lat=y, z=np.zeros(n))
    o.elements.lon = x
    o.elements.lat = y
    stages = Stages(field)
    stages.status = np.full(n, "active", dtype="U8")
    statuses = []
    o.env.get_environment = stages.get_environment
    # We own the time loop and environment, OpenDrift owns the transport kernels.
    o.mode = Mode.Run
    frames = []
    for i in range(config.hours * 3600 // config.step_s + 1):
        e = o.elements
        if i * config.step_s % 3600 == 0:
            statuses.append(stages.status.copy())
            frames.append(np.stack([e.lon, e.lat], axis=1))
        if i * config.step_s == config.hours * 3600:
            break
        prev = np.column_stack([e.lon, e.lat])
        env, _, _ = stages.get_environment([], o.time, e.lon, e.lat, e.z)
        o.environment = SimpleNamespace(
            **env, horizontal_diffusivity=np.r_[np.full(n - 1, config.kh_m2_s), 0.0]
        )
        o.advect_ocean_current()
        o.horizontal_diffusion()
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
        end[invalid] = prev[invalid]
        e.lon, e.lat = end.T
        o.time += o.time_step
    coords = np.stack(frames)
    return Tracks(
        coords[:, :-1, 0],
        coords[:, :-1, 1],
        coords[:, -1, :],
        np.stack(statuses)[:, :-1],
        np.stack(statuses)[:, -1],
        rejected,
    )
