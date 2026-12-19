"""Run the same service functions as FastAPI inside the browser worker."""

import io
import json
from contextlib import redirect_stdout
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

import numpy as np

from drift.config import Run
from drift.exports import netcdf
from drift.forcing import load
from drift.roms import load_replay
from drift.scenarios import experiment
from drift.service import compute, current, metadata
from scripts.roms import main as convert

datasets = {"hycom": load(Path("data/regional.nc"))}


def dispatch(route, body):
    url = urlsplit(route)
    route = url.path
    params = parse_qs(url.query)
    model = params.get("model", ["hycom"])[0]
    if route == "load-roms":
        file = Path("history.nc")
        try:
            local = load_replay(file)
            result = metadata(local)
            result["rutgers_available"] = Path("data/rutgers.nc").is_file()
            datasets["roms"] = local
            return json.dumps(result, allow_nan=False)
        finally:
            file.unlink(missing_ok=True)
    if model in ("copernicus", "rutgers") and model not in datasets:
        datasets[model] = load(Path(f"data/{model}.nc"), model=model)
    if model not in datasets:
        raise ValueError("Unknown or unavailable current model")
    ds = datasets[model]
    if route == "/metadata":
        result = metadata(ds)
        result["rutgers_available"] = Path("data/rutgers.nc").is_file()
    elif route == "/metadata/current":
        result = current(ds, float(params["depth_m"][0]))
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
