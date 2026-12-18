"""Historical transport experiments with per-particle provenance."""

import numpy as np
import xarray as xr
from pyproj import Geod

from .config import Run
from .model import Tracks, schedule, simulate


def experiment(config: Run, ds: xr.Dataset) -> tuple[Tracks, dict]:
    factors = [config.current_factor]
    if config.mode == "ensemble":
        factors = (
            config.current_factor
            * (
                1
                + np.linspace(
                    -config.current_range, config.current_range, config.members
                )
            )
        ).tolist()
    count, remainder = divmod(config.count, len(factors))
    runs = [
        config.model_copy(
            update={"current_factor": factor, "count": count + int(i < remainder)}
        )
        for i, factor in enumerate(factors)
    ]
    members = [simulate(run, ds, pad_member=run.count < runs[0].count) for run in runs]
    tracks = members[0] if len(members) == 1 else _combine(config, ds, members)
    schedules = [schedule(run) for run in runs]
    source = np.concatenate([a for a, _ in schedules])
    hours = np.concatenate([b for _, b in schedules])
    extras = {
        "source_ids": source.tolist(),
        "released_hour": hours.tolist(),
        "member_ids": np.repeat(
            np.arange(len(runs)), [run.count for run in runs]
        ).tolist(),
        "member_factors": factors,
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


def _combine(c: Run, ds: xr.Dataset, members: list[Tracks]) -> Tracks:
    """Preserve the primary source's unperturbed deterministic reference."""
    if len(members) % 2:
        baseline = members[len(members) // 2]
    else:
        baseline = simulate(
            c.model_copy(
                update={
                    "count": 1,
                    "spread_m": 0,
                    "kh_m2_s": 0,
                    "kz_m2_s": 0,
                    "second_lon": None,
                    "second_lat": None,
                    "release_every_h": 0,
                    "mode": "rescue",
                }
            ),
            ds,
        )
    return Tracks(
        lon=np.hstack([member.lon for member in members]),
        lat=np.hstack([member.lat for member in members]),
        depth_m=np.hstack([member.depth_m for member in members]),
        status=np.hstack([member.status for member in members]),
        rejected=sum(member.rejected for member in members),
        reference=baseline.reference,
        reference_status=baseline.reference_status,
    )
