"""Shared payloads for the HTTP API and in-browser simulation worker."""

import sys
from datetime import UTC, datetime, timedelta
from importlib.metadata import version

import numpy as np
from pyproj import Geod

from .config import Run
from .reader import reader
from .scenarios import experiment
from .stats import summarize

GEOD = Geod(ellps="WGS84")

MODEL_VERSION = "0.2.0"
SOURCE = "HYCOM GOFS 3.1 · 93.0"


def engine():
    if sys.platform == "emscripten":
        return f"Guinea Drift Web {MODEL_VERSION}"
    return version("opendrift")


def instant(t):
    return datetime.fromtimestamp(int(t.astype("datetime64[s]").astype(int)), UTC)


def provenance(ds):
    return {
        "attribution": ds.attrs.get("attribution", ""),
        "current_model": ds.attrs.get("current_model", "hycom"),
        "source": ds.attrs.get("current_source", SOURCE),
        "sha256": ds.attrs.get("sha256", ""),
    }


def metadata(ds) -> dict:
    start, end = map(instant, ds.time.values[[0, -1]])
    defaults = Run(
        lon=ds.attrs.get("release_lon", -0.2),
        lat=ds.attrs.get("release_lat", 5.16),
        start=start,
        hours=min(24, int((end - start).total_seconds() / 3600)),
        count=2000,
        spread_m=450,
        kh_m2_s=16,
        seed=212,
    )
    return {
        "start": start.isoformat(),
        "end": end.isoformat(),
        "bounds": [
            float(ds.lon.min()),
            float(ds.lat.min()),
            float(ds.lon.max()),
            float(ds.lat.max()),
        ],
        "defaults": defaults.model_dump(mode="json"),
        "depths_m": ds.depth.values.tolist(),
        "grid_step_deg": [
            round(float(np.median(np.diff(axis.values))), 4)
            for axis in (ds.lon, ds.lat)
        ],
        "engine": engine(),
        **provenance(ds),
    }


def current(ds, depth_m: float) -> dict:
    """East/north pairs in row-major order, at each archived instant."""
    if not ds.depth.values[0] <= depth_m <= ds.depth.values[-1]:
        raise ValueError("Depth outside the current grid")
    grid = reader(ds)
    x, y = np.meshgrid(ds.lon.values, ds.lat.values)
    pairs = grid.sample(grid.axes[0][:, None, None], x, y, depth_m)
    return {
        "depth": depth_m,
        "sha256": ds.attrs.get("sha256", ""),
        "times": [instant(t).isoformat() for t in ds.time.values],
        "lon": ds.lon.values.tolist(),
        "lat": ds.lat.values.tolist(),
        "uv": np.where(np.isfinite(pairs), pairs.round(6), None)
        .reshape(len(ds.time), -1)
        .tolist(),
    }


def compute(ds, c: Run) -> dict:
    t, details = experiment(c, ds)
    grid = reader(ds)
    x, y = np.meshgrid(ds.lon.values[::3], ds.lat.values[::5])
    x, y = x.ravel(), y.ravel()
    frames = []
    for i, row in enumerate(summarize(t, details["member_ids"])):
        time = c.start.astimezone(UTC) + timedelta(hours=i)
        uv = grid.sample(
            (time - instant(ds.time.values[0])).total_seconds(), x, y, c.depth_m
        )
        uv *= c.current_factor
        arrows = np.column_stack([x, y, uv])[np.isfinite(uv[:, 0])]
        frames.append(
            {
                "time": time.isoformat(),
                "lon": t.lon[i].tolist(),
                "lat": t.lat[i].tolist(),
                "depth_m": t.depth_m[i].tolist(),
                "status": t.status[i].tolist(),
                "reference": t.reference[i].tolist(),
                "reference_distance_m": (
                    GEOD.inv(c.lon, c.lat, *t.reference[i])[2]
                    if t.reference_status[i] in ("active", "stranded")
                    else None
                ),
                "reference_status": str(t.reference_status[i]),
                "stats": row,
                "vectors": arrows.tolist(),
            }
        )
    return {
        **details,
        "config": c.model_dump(mode="json"),
        "frames": frames,
        "rejected": t.rejected,
        "engine": engine(),
        "scheme": c.method.upper()
        + " + horizontal random walk"
        + (" + vertical mixing" if c.kz_m2_s else ""),
        **provenance(ds),
        "particle_ids": list(range(c.count)),
        "reference_depth_m": c.depth_m,
        "crs": "EPSG:4326",
        "model": MODEL_VERSION,
    }
