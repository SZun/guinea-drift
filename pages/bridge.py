"""Run the same service functions as FastAPI inside the browser worker."""

import io
import json
from contextlib import redirect_stdout
from pathlib import Path

import numpy as np

from drift.config import Run
from drift.exports import netcdf
from drift.forcing import load
from drift.scenarios import experiment
from drift.service import compute, current, metadata
from scripts.roms import main as convert

ds = load(Path("data/regional.nc"))


def dispatch(route, body):
    if route == "/metadata":
        result = metadata(ds)
    elif route.startswith("/metadata/current?depth_m="):
        result = current(ds, float(route.split("=")[1]))
    elif route in ("/runs", "/netcdf"):
        result = compute(ds, Run.model_validate_json(body))
        if route == "/netcdf":
            return netcdf(result)
    elif route == "roms":
        args = ["history.nc", "output.nc"]
        if Path("grid.nc").exists():
            args += ["--grid", "grid.nc"]
        convert(args)
        return Path("output.nc").read_bytes()
    elif route == "python":
        output = io.StringIO()
        with redirect_stdout(output):
            exec(  # noqa: S102 - explicit local Python exercise in a disposable worker
                compile(body, "<exercise>", "exec"),
                {"np": np, "Run": Run, "experiment": experiment, "ds": ds},
            )
        return output.getvalue()
    else:
        raise ValueError("Unknown browser request")
    return json.dumps(result, allow_nan=False, separators=(",", ":"))
