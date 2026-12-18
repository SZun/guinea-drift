import json
from pathlib import Path

import numpy as np
import pytest
import xarray as xr

from drift.observations import compare

CSV = Path("data/observed.csv").read_text()


def stationary():
    coords = {
        "time": np.arange("2022-05-21T09", "2022-05-22T10", 3, dtype="datetime64[h]"),
        "depth": [0.0, 10.0],
        "lat": [4.0, 5.0],
        "lon": [-2.0, 0.0],
    }
    zeros = (tuple(coords), np.zeros((9, 2, 2, 2)))
    return xr.Dataset({"u": zeros, "v": zeros}, coords)


def test_matching_noaa_stationary_reference():
    frames = compare(CSV, stationary())["frames"]
    assert len(frames) == 25
    assert frames[0]["observed"] == [-1.0166665, 4.4727755]
    assert frames[0]["errorKm"] == 0
    assert frames[-1]["baselineKm"] == pytest.approx(41, abs=0.2)
    for hour, frame in enumerate(frames):
        assert frame["hour"] == hour
        assert frame["errorKm"] == pytest.approx(frame["baselineKm"])
        assert len(frame["cloud"]) == 50


@pytest.mark.parametrize(
    "bad",
    [
        CSV.replace("T13:00", "T14:00"),
        CSV.replace("2022-03-24", "2022-06-24"),
        CSV.replace("4.569335", "NaN"),
        CSV.replace("300234066891220", "1", 1),
    ],
)
def test_rejects_bad_or_drogued_records(bad):
    with pytest.raises(ValueError):
        compare(bad, stationary())


def test_wrong_model_period():
    with pytest.raises(ValueError):
        compare(CSV, stationary().isel(time=slice(1, None)))


def test_published_frames_reproduce_observations_and_geodesic_separation():
    from csv import reader
    from math import dist

    from pyproj import Geod

    report = json.loads(Path("web/src/observations.json").read_text())
    rows = list(reader(CSV.splitlines()))[2:]
    assert report["id"] == rows[0][0]
    assert report["depth"] == 0
    frames = report["frames"]
    assert dist(frames[0]["model"], frames[0]["observed"]) < 1e-7
    assert frames[-1]["model"] != frames[0]["model"]
    geod = Geod(ellps="WGS84")
    for row, frame in zip(rows, frames, strict=True):
        point = [float(row[3]), float(row[2])]
        assert point == frame["observed"]
        for key, location in [
            ("errorKm", frame["model"]),
            ("baselineKm", frames[0]["observed"]),
        ]:
            assert abs(geod.inv(*location, *point)[2] - frame[key] * 1000) < 0.01
