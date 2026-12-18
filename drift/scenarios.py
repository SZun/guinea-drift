"""Historical transport experiments with per-particle provenance."""

import xarray as xr

from .config import Run
from .model import Tracks, schedule, simulate


def experiment(config: Run, ds: xr.Dataset) -> tuple[Tracks, dict]:
    tracks = simulate(config, ds)
    source, hours = schedule(config)
    return tracks, {
        "source_ids": source.tolist(),
        "released_hour": hours.tolist(),
        "member_ids": [0] * config.count,
        "member_factors": [config.current_factor],
        "habitats": [],
        "settlement_ids": [-1] * config.count,
        "weight_per_particle": config.mass_kg / config.count
        if config.mode == "debris"
        else 1,
    }
