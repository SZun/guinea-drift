"""Loopback HTTP adapter. All simulation calls share the notebook interface."""

import logging
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles

from . import service
from .config import Run
from .exports import netcdf
from .forcing import load

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "data/regional.nc"
if not CACHE.exists():
    CACHE = ROOT / "data/hycom.nc"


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
        return service.metadata(ds)

    @app.get("/metadata/current")
    def current(depth_m: float):
        available()
        try:
            return JSONResponse(service.current(ds, depth_m))
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc

    @app.get("/land.geojson")
    def land():
        return FileResponse(
            ROOT / "data/land.geojson", media_type="application/geo+json"
        )

    def compute(c: Run):
        available()
        try:
            return service.compute(ds, c)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc

    @app.post("/runs")
    def runs(c: Run):
        return JSONResponse(compute(c))

    @app.post("/netcdf")
    def export_run(c: Run):
        return Response(netcdf(compute(c)), media_type="application/x-netcdf")

    if (ROOT / "web/dist").exists():
        app.mount("/", StaticFiles(directory=ROOT / "web/dist", html=True))
    return app
