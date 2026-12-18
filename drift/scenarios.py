"""Historical transport experiments with per-particle provenance."""

import numpy as np
import xarray as xr
from pyproj import Geod

from .config import Run
from .model import Tracks, schedule, simulate


def experiment(config: Run, ds: xr.Dataset) -> tuple[Tracks, dict]:
    tracks = simulate(config, ds)
    source, hours = schedule(config)
    extras = {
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
    if config.mode == "larvae":
        habitats = [
            [config.habitat_lon, config.habitat_lat, config.habitat_radius_km],
            [
                config.second_lon if config.second_lon is not None else config.lon,
                config.second_lat if config.second_lat is not None else config.lat,
                config.habitat_radius_km,
            ],
        ]
        extras["habitats"] = habitats
        extras["settlement_ids"] = _larval_fates(
            config, tracks, hours, habitats
        ).tolist()
    return tracks, extras


def _larval_fates(
    c: Run, t: Tracks, released: np.ndarray, habitats: list
) -> np.ndarray:
    """Evaluate hourly, after transport. Death precedes nearest-habitat settlement."""
    rng = np.random.default_rng([c.seed, 1])
    geod = Geod(ellps="WGS84")
    settled = np.full(c.count, -1)
    for hour in range(c.hours + 1):
        age = hour - released
        mortality, settlement = rng.random((2, c.count))
        active = t.status[hour] == "active"
        expired = active & (
            (age >= c.lifetime_h) | ((age > 0) & (mortality < c.mortality_h))
        )
        t.status[hour:, expired] = "expired"
        candidates = np.flatnonzero(
            active
            & ~expired
            & (age >= c.settle_start_h)
            & (settlement < c.settle_probability)
        )
        if candidates.size:
            x, y = t.lon[hour, candidates], t.lat[hour, candidates]
            distances = np.stack(
                [
                    geod.inv(x, y, np.full_like(x, lon), np.full_like(y, lat))[2]
                    for lon, lat, _ in habitats
                ]
            )
            within = distances.min(axis=0) <= 1000 * c.habitat_radius_km
            accepted = candidates[within]
            settled[accepted] = distances.argmin(axis=0)[within]
            t.status[hour:, accepted] = "settled"
        stopped = active & (t.status[hour] != "active")
        for field in (t.lon, t.lat, t.depth_m):
            field[hour + 1 :, stopped] = field[hour, stopped]
    return settled
