"""Convert a local ROMS history slice for Guinea Drift's transport reader."""

import argparse
import hashlib
from pathlib import Path

import xarray as xr

from drift.roms import currents


def _digest(path):
    with path.open("rb") as src:
        return hashlib.file_digest(src, "sha256").hexdigest()


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("history", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--grid", type=Path)
    args = parser.parse_args(argv)
    if args.output.exists():
        raise FileExistsError(args.output)
    ds = xr.load_dataset(args.history)
    if args.grid:
        grid = xr.load_dataset(args.grid)
        fields = {"angle", "lon_rho", "lat_rho", "h", "mask_rho", "mask_u", "mask_v"}
        ds = xr.merge(
            [ds, grid[sorted(fields.intersection(grid.variables))]],
            join="exact",
            compat="equals",
        )
    result = currents(ds)
    result.attrs.update(
        source=f"ROMS Vtransform={ds.Vtransform.item()}",
        history_sha256=_digest(args.history),
    )
    if args.grid:
        result.attrs["grid_sha256"] = _digest(args.grid)
    with args.output.open("xb") as output:
        output.write(result.to_netcdf(engine="scipy"))


if __name__ == "__main__":
    main()
