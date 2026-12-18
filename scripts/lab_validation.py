"""Reproduce the offline laboratory checks with python -m scripts.lab_validation."""

import json
from pathlib import Path

import numpy as np
import xarray as xr
from pyproj import Geod

from drift.config import Run
from drift.forcing import load
from drift.model import simulate
from drift.scenarios import experiment
from drift.stats import summarize

GEOD = Geod(ellps="WGS84")
START = "2022-05-08T09:00:00"


def _controlled(seconds, u, v):
    coords = {
        "time": np.datetime64(START) + (1000 * seconds).astype("timedelta64[ms]"),
        "depth": [0.0, 10.0],
        "lat": [3.9, 4.1],
        "lon": [-0.1, 0.1],
    }
    shape = (len(seconds), 2, 2, 2)
    return xr.Dataset(
        {
            name: (tuple(coords), np.broadcast_to(field, shape))
            for name, field in (("u", u), ("v", v))
        },
        coords,
    )


def convergence():
    """One-hour closure errors against known deterministic motion."""
    # Local east/north offsets at the corner nodes of the linear rotation grid.
    m_east = GEOD.inv(0, 4, 0.001, 4)[2] * 1000
    m_north = GEOD.inv(0, 3.9995, 0, 4.0005)[2] * 1000
    angular_speed = 2 * np.pi / 3600
    offsets = np.array([-0.1, 0.1])
    rotation = _controlled(
        np.array([0, 3600]),
        -angular_speed * m_north * offsets[:, None],
        angular_speed * m_east * offsets,
    )
    # 37.5 s spacing places every RK midpoint exactly on a time node.
    seconds = np.arange(97) * 37.5
    omega = np.pi / 7200
    tide = _controlled(seconds, 0, np.cos(omega * seconds)[:, None, None, None])
    rows = {}
    for method in ("euler", "rk4"):
        for step in (300, 150, 75):
            c = Run(
                lon=500 / m_east,
                lat=4,
                start=START + "Z",
                count=1,
                hours=1,
                spread_m=0,
                kh_m2_s=0,
                seed=212,
                method=method,
                step_s=step,
            )
            errors = {}
            for key, ds, expected in (
                ("rotation_m", rotation, 0),
                ("tide_m", tide, 1 / omega),
            ):
                track = simulate(c, ds)
                if track.reference_status[-1] != "active":
                    raise ValueError(f"Unexpected loss in {key}")
                distance = GEOD.inv(c.lon, c.lat, *track.reference[-1])[2]
                errors[key] = abs(distance - expected)
            rows[method, step] = errors
    return rows


def presets(seed: int):
    """Frozen copies of the regional UI defaults for reproducible comparisons."""
    common = {
        "lon": -0.2,
        "lat": 5.16,
        "start": START + "Z",
        "hours": 24,
        "count": 2000,
        "spread_m": 450,
        "kh_m2_s": 16,
        "seed": seed,
    }
    return {
        "rescue": Run(**common),
        "debris": Run(
            **common, mode="debris", mass_kg=100, wind_u=2, wind_v=3, windage=0.01
        ),
        "larvae": Run(
            **common,
            mode="larvae",
            second_lon=-0.32,
            second_lat=5.13,
            mortality_h=0.01,
            lifetime_h=30,
            settle_start_h=4,
            settle_probability=0.3,
            habitat_lon=0.1,
            habitat_lat=5.25,
            habitat_radius_km=8,
        ),
        "ensemble": Run(**common, mode="ensemble", members=3, current_range=0.2),
    }


def evaluate(c: Run, ds: xr.Dataset):
    t, details = experiment(c, ds)
    rows = summarize(t)
    fates = (
        "active",
        "unreleased",
        "settled",
        "expired",
        "stranded",
        "missing",
        "exited",
    )
    if len(rows) != c.hours + 1 or any(
        sum(row[key] for key in fates) != c.count for row in rows
    ):
        raise ValueError("Incorrect release accounting")
    result = rows[-1].copy()
    result["reference_distance_m"] = GEOD.inv(c.lon, c.lat, *t.reference[-1])[2]
    if c.mode == "debris":
        mass = details["weight_per_particle"] * sum(
            result[key] for key in fates if key != "unreleased"
        )
        if not np.isclose(mass, c.mass_kg):
            raise ValueError("Missing released mass")
        result["mass_kg"] = mass
    if c.mode == "larvae":
        sources = np.asarray(details["source_ids"])
        habitats = np.asarray(details["settlement_ids"])
        matrix = np.zeros((2, 2), dtype=int)
        settled = t.status[-1] == "settled"
        np.testing.assert_array_equal(settled, habitats >= 0)
        np.add.at(matrix, (sources[settled], habitats[settled]), 1)
        result["settlement_by_source"] = matrix.tolist()
    if c.mode == "ensemble":
        ids = np.asarray(details["member_ids"])
        result["member_rms_m"] = [_member_rms(t, ids == i) for i in range(c.members)]
    return result


def _member_rms(t, mask):
    from types import SimpleNamespace

    return summarize(
        SimpleNamespace(
            lon=t.lon[-1:, mask], lat=t.lat[-1:, mask], status=t.status[-1:, mask]
        )
    )[0]["rms_m"]


def main():
    ds = load(Path("data/regional.nc"))
    print(ds.attrs["sha256"])
    for (method, step), errors in convergence().items():
        print(method, step, errors, flush=True)
    radii = {}
    for seed in range(212, 217):
        for mode, config in presets(seed).items():
            result = evaluate(config, ds)
            radii.setdefault(mode, []).append(result["rms_m"])
            print(seed, mode, json.dumps(result, allow_nan=False), flush=True)
    for mode, values in radii.items():
        print(mode, "mean ± sample SD (m)", np.mean(values), np.std(values, ddof=1))


if __name__ == "__main__":
    main()
