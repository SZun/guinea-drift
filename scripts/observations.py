"""Rebuild the static worked example. Run from repository root."""

import hashlib
import json
from pathlib import Path

import xarray as xr

from drift.forcing import SOURCE, _fetch
from drift.observations import compare

BOUNDS = "[1119:1127][0][2105:2120][4480:4499]"
QUERY = f"water_u{BOUNDS},water_v{BOUNDS}"


def main():
    cache = Path("data/observed.nc")
    if not cache.exists():
        _fetch(QUERY).to_netcdf(cache)
    ds = xr.load_dataset(cache)
    ds.coords["lon"] = ds.lon - 360
    data = Path("data/observed.csv").read_bytes()
    result = compare(data.decode(), ds)
    result.update(
        analysisUrl=SOURCE + ".dods?" + QUERY,
        csvSha256=hashlib.sha256(data).hexdigest(),
    )
    Path("web/src/observations.json").write_text(
        json.dumps(result, allow_nan=False) + "\n"
    )
    for frame in result["frames"][::6]:
        print(frame["hour"], frame["model"], frame["errorKm"], frame["baselineKm"])


if __name__ == "__main__":
    main()
