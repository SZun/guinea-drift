"""Loopback HTTP adapter. All simulation calls share the notebook interface."""

import logging
from datetime import UTC, datetime, timedelta
from importlib.metadata import version
from pathlib import Path

import numpy as np
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pyproj import Geod

from .config import Run
from .exports import netcdf
from .forcing import load
from .reader import reader
from .scenarios import experiment
from .stats import summarize

GEOD = Geod(ellps="WGS84")
ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "data/regional.nc"
if not CACHE.exists():
    CACHE = ROOT / "data/hycom.nc"


def instant(t):
    return datetime.fromtimestamp(int(t.astype("datetime64[s]").astype(int)), UTC)


def create_app(ds=None, path: Path = CACHE) -> FastAPI:
    app = FastAPI(docs_url=None, redoc_url=None)
    if ds is None and path.exists():
        try:
            ds = load(path)
        except (OSError, ValueError, KeyError, TypeError) as exc:
            logging.getLogger(__name__).warning(
                "Could not open historical cache: %s", exc
            )

    def available():
        if ds is None:
            raise HTTPException(
                503,
                "Historical cache missing or invalid. Run make prepare and restart make demo.",
            )

    @app.get("/metadata")
    def metadata():
        available()
        start, end = map(instant, ds.time.values[[0, -1]])
        defaults = Run(
            lon=-0.2,
            lat=5.16,
            start=start,
            hours=min(24, int((end - start).total_seconds() / 3600)),
            count=2000,
            spread_m=450,
            kh_m2_s=16,
            seed=212,
        )
        return {
            "start": start,
            "end": end,
            "bounds": [
                float(ds.lon.min()),
                float(ds.lat.min()),
                float(ds.lon.max()),
                float(ds.lat.max()),
            ],
            "defaults": defaults,
            "sha256": ds.attrs.get("sha256", ""),
            "depths_m": ds.depth.values.tolist(),
            "grid_step_deg": [
                round(float(np.median(np.diff(axis.values))), 4)
                for axis in (ds.lon, ds.lat)
            ],
            "engine": version("opendrift"),
            "source": "HYCOM GOFS 3.1 · 93.0",
        }

    @app.get("/metadata/current")
    def current(depth_m: float):
        """East/north pairs in row-major order, at each archived instant."""
        available()
        if not ds.depth.values[0] <= depth_m <= ds.depth.values[-1]:
            raise HTTPException(422, "Depth outside the current grid")
        grid = reader(ds)
        x, y = np.meshgrid(ds.lon.values, ds.lat.values)
        pairs = grid.sample(grid.axes[0][:, None, None], x, y, depth_m)
        return JSONResponse(
            {
                "depth": depth_m,
                "sha256": ds.attrs.get("sha256", ""),
                "times": [instant(t).isoformat() for t in ds.time.values],
                "lon": ds.lon.values.tolist(),
                "lat": ds.lat.values.tolist(),
                "uv": np.where(np.isfinite(pairs), pairs.round(6), None)
                .reshape(len(ds.time), -1)
                .tolist(),
            }
        )

    @app.get("/land.geojson")
    def land():
        return FileResponse(
            ROOT / "data/land.geojson", media_type="application/geo+json"
        )

    def compute(c: Run):
        available()
        try:
            t, details = experiment(c, ds)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc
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
            "sha256": ds.attrs.get("sha256", ""),
            "engine": version("opendrift"),
            "scheme": c.method.upper()
            + " + horizontal random walk"
            + (" + vertical mixing" if c.kz_m2_s else ""),
            "source": "HYCOM GOFS 3.1 · 93.0",
            "particle_ids": list(range(c.count)),
            "reference_depth_m": c.depth_m,
            "crs": "EPSG:4326",
            "model": "0.2.0",
        }

    @app.post("/runs")
    def runs(c: Run):
        return JSONResponse(compute(c))

    @app.post("/netcdf")
    def export_run(c: Run):
        return Response(netcdf(compute(c)), media_type="application/x-netcdf")

    if (ROOT / "web/dist").exists():
        app.mount("/", StaticFiles(directory=ROOT / "web/dist", html=True))
    return app
