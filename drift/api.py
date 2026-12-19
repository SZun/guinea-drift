"""Loopback HTTP adapter. All simulation calls share the notebook interface."""

import logging
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles

from . import service
from .config import Run
from .exports import netcdf
from .forcing import load
from .roms import load_replay

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "data/regional.nc"
if not CACHE.exists():
    CACHE = ROOT / "data/hycom.nc"


Model = Literal["hycom", "copernicus", "rutgers", "roms"]


def create_app(
    ds=None,
    path: Path = CACHE,
    copernicus_path: Path = ROOT / "pages/data/copernicus.nc",
    rutgers_path: Path = ROOT / "pages/data/rutgers.nc",
    roms_path: Path = ROOT / "data/roms.nc",
) -> FastAPI:
    app = FastAPI(docs_url=None, redoc_url=None)
    # Load once on startup. Two tabs can select different sources concurrently.
    datasets = {"hycom": ds} if ds is not None else {}
    for key, file in (
        ("hycom", path),
        ("copernicus", copernicus_path),
        ("rutgers", rutgers_path),
        ("roms", roms_path),
    ):
        if key in datasets or not file.is_file():
            continue
        try:
            datasets[key] = (
                load_replay(file) if key == "roms" else load(file, model=key)
            )
        except (OSError, ValueError, KeyError, TypeError) as exc:
            logging.getLogger(__name__).warning("Could not open %s: %s", key, exc)

    def selected(model):
        if model not in datasets:
            message = {
                "hycom": "Historical cache missing or invalid. Run make prepare and restart make demo.",
                "copernicus": "Restore pages/data/copernicus.nc and its matching manifest, then restart.",
                "rutgers": "To enable the Rutgers replay, run python -m scripts.rutgers and restart.",
                "roms": "Save converted currents as data/roms.nc and restart make demo.",
            }
            raise HTTPException(503, message[model])
        return datasets[model]

    @app.get("/metadata")
    def metadata(model: Model = "hycom"):
        result = service.metadata(selected(model))
        if "rutgers" in datasets:
            result["rutgers_available"] = True
        if "roms" in datasets:
            result["roms_available"] = True
        return result

    @app.get("/metadata/current")
    def current(depth_m: float, model: Model = "hycom"):
        try:
            return JSONResponse(service.current(selected(model), depth_m))
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc

    @app.get("/land.geojson")
    def land():
        return FileResponse(
            ROOT / "data/land.geojson", media_type="application/geo+json"
        )

    def compute(c: Run, model: Model):
        try:
            return service.compute(selected(model), c)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc

    @app.post("/runs")
    def runs(c: Run, model: Model = "hycom"):
        return JSONResponse(compute(c, model))

    @app.post("/netcdf")
    def export_run(c: Run, model: Model = "hycom"):
        return Response(netcdf(compute(c, model)), media_type="application/x-netcdf")

    if (ROOT / "web/dist").exists():
        app.mount("/", StaticFiles(directory=ROOT / "web/dist", html=True))
    return app
