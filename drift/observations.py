"""One hourly, undrogued Global Drifter Program case off Ghana."""

import csv
from datetime import UTC, datetime, timedelta
from io import StringIO

import numpy as np
import xarray as xr
from pyproj import Geod

from .config import Run
from .model import simulate

GEOD = Geod(ellps="WGS84")
ID = "300234066891220"
START = datetime(2022, 5, 21, 9, tzinfo=UTC)
URL = (
    "https://erddap.aoml.noaa.gov/gdp/erddap/tabledap/drifter_hourly_qc.csv?"
    "ID,time,latitude,longitude,drogue_lost_date,DrogueCenterDepth,gap"
    f"&ID=%22{ID}%22&time%3E=2022-05-21T09:00:00Z&time%3C=2022-05-22T09:00:00Z"
)


def _read(text):
    reader = csv.DictReader(StringIO(text))
    next(reader, None)  # ERDDAP units row
    points = []
    for hour, row in enumerate(reader):
        timestamp = START + timedelta(hours=hour)
        if row["ID"] != ID or datetime.fromisoformat(row["time"]) != timestamp:
            raise ValueError("Expected consecutive hourly samples of one drifter")
        if (
            not row["drogue_lost_date"]
            or datetime.fromisoformat(row["drogue_lost_date"]) >= START
        ):
            raise ValueError("Expected documented drogue loss before release")
        lon, lat = float(row["longitude"]), float(row["latitude"])
        if not (-180 <= lon <= 180 and -90 <= lat <= 90):
            raise ValueError("Invalid observation")
        points.append([lon, lat])
    if len(points) != 25:
        raise ValueError("Expected one full day")
    return points


def _km(a, b):
    return round(GEOD.inv(*a, *b)[2] / 1000, 5)


def compare(text: str, ds: xr.Dataset) -> dict:
    observed = _read(text)
    expected = np.datetime64(START.replace(tzinfo=None)) + np.arange(
        0, 25, 3
    ) * np.timedelta64(1, "h")
    if not np.array_equal(ds.time.values, expected) or ds.depth.values[0] != 0:
        raise ValueError("Expected matching surface analysis times")
    run = Run(
        lon=observed[0][0],
        lat=observed[0][1],
        start=START,
        hours=24,
        count=50,
        spread_m=0,
        kh_m2_s=16,
        seed=212,
    )
    tracks = simulate(run, ds)
    if not (
        np.all(tracks.reference_status == "active")
        and np.all(tracks.status == "active")
    ):
        raise ValueError("Incomplete model trajectory")
    frames = []
    for hour, pos in enumerate(observed):
        model = tracks.reference[hour].tolist()
        frames.append(
            {
                "hour": hour,
                "observed": pos,
                "model": model,
                "errorKm": _km(pos, model),
                "baselineKm": _km(pos, observed[0]),
                "cloud": np.column_stack([tracks.lon[hour], tracks.lat[hour]])
                .round(6)
                .tolist(),
            }
        )
    return {
        "id": ID,
        "start": START.isoformat(),
        "depth": 0,
        "source": "HYCOM GOFS 3.1 experiment 93.0",
        "url": URL,
        "note": "NOAA hourly positions are interpolated. The drifter lost its drogue in March. Surface currents omit direct wind slip. One case cannot establish forecast skill.",
        "frames": frames,
    }
