"""Derive a three-depth COESSING current field with uv run python -m scripts.rutgers."""

import argparse
import hashlib
import json
from datetime import UTC, datetime
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
import requests
import scipy
import xarray as xr
from pydap.client import StreamReader, dds_to_dataset, parse_das, unpack_dap2_data

from drift.roms import currents

BASE = "https://tds.marine.rutgers.edu/thredds"
PROJECT = "projects/wilkin/coessing/roms"
SOURCE = f"{BASE}/dodsC/{PROJECT}/his/his_gg_004.nc"
README = f"{BASE}/fileServer/{PROJECT}/README.txt"
CREDIT = (
    "John Wilkin, Rutgers University, COESSING Summer School 2025. "
    "Gulf of Guinea ROMS, run 004, 15–16 June 2024. "
    f"{SOURCE}.html"
)
# One surrounding rho cell provides the faces for the outermost output cells.
QUERY = (
    "Vtransform,hc,s_rho,Cs_r,h[344:381][329:403],lon_rho[344:381][329:403],"
    "lat_rho[344:381][329:403],angle[344:381][329:403],mask_rho[344:381][329:403],"
    "mask_u[344:381][329:402],mask_v[344:380][329:403],ocean_time[14:15],"
    "zeta[14:15][344:381][329:403],u[14:15][0:49][344:381][329:402],"
    "v[14:15][0:49][344:380][329:403]"
)
DAS_SHA = "f99ee8f2a33be171db0a03b4bb85dcebcfaf2d202042721c91b01350047aa269"
DATA_SHA = "5e63f80006732f30b4382207a16ac4f7c01ace067c8b8b477b9f24a7a775616d"


def _fetch(url):
    response = requests.get(url, timeout=120)
    response.raise_for_status()
    return response.content


def _verified(suffix, digest):
    payload = _fetch(SOURCE + suffix)
    if hashlib.sha256(payload).hexdigest() != digest:
        raise ValueError("Rutgers checksum mismatch. Recheck the source and subset.")
    return payload


def download() -> xr.Dataset:
    """Read the matching staggered velocity fields, vertical coordinates and grid."""
    meta = parse_das(_verified(".das", DAS_SHA).decode("utf-8"))
    data = _verified(".dods?" + QUERY, DATA_SHA)
    header, body = data.split(b"\nData:\n", 1)
    raw = dds_to_dataset(header.decode("ascii"))
    raw.data = unpack_dap2_data(StreamReader(BytesIO(body)), raw)
    fields = {}
    for name, var in raw.items():
        attrs = {
            key: meta[name][key]
            for key in ("units", "positive", "calendar")
            if key in meta[name]
        }
        if "_FillValue" in meta[name]:
            attrs["_FillValue"] = np.float32(meta[name]["_FillValue"])
        fields[name] = (tuple(var.dims), np.asarray(var.data), attrs)
    return xr.decode_cf(xr.Dataset(fields))


def prepare(target: Path) -> Path:
    field = currents(download())
    expected = np.array(["2024-06-15", "2024-06-16"], dtype="datetime64[D]")
    if not np.array_equal(field.time, expected):
        raise ValueError("Unexpected Rutgers replay dates")
    coverage = (np.isfinite(field.u) & np.isfinite(field.v)).sum(("lat", "lon"))
    if not (coverage.values == [2030, 2030, 1930]).all():
        raise ValueError("Unexpected Rutgers wet-cell coverage")
    field.attrs.update(
        current_model="rutgers",
        current_source="Rutgers ROMS · COESSING 004",
        attribution=CREDIT,
        source=SOURCE,
        history_sha256=DATA_SHA,
    )
    target.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=target.parent) as tmp:
        data = Path(tmp) / target.name
        field.to_netcdf(data, engine="scipy")
        metadata = {
            "sha256": hashlib.sha256(data.read_bytes()).hexdigest(),
            "source": SOURCE,
            "catalogue": f"{BASE}/catalog/{PROJECT}/his/catalog.html",
            "product": "COESSING-004",
            "dataset": "his_gg_004.nc",
            "query": [QUERY],
            "dap2_sha256": DATA_SHA,
            "das_sha256": DAS_SHA,
            "prepared": datetime.now(UTC).isoformat(),
            "start": str(field.time.values[0]),
            "end": str(field.time.values[-1]),
            "time_basis": (
                "Two daily records at 00 UTC, linearly interpolated between records. "
                "The README calls these snapshots. The file's cell_methods lists both point and mean."
            ),
            "attribution": CREDIT,
            "readme": README,
            "distribution_statement": (
                "Guinea Drift derived velocities. The source metadata and README do not specify a license for the original archive."
            ),
            "processing": (
                "4 km Gulf of Guinea ROMS run 004, with Copernicus Mercator boundary conditions and ECMWF ERA5 forcing, "
                "without tides or rivers. Decode CF fill values. Use the embedded grid, masks, "
                "Vtransform 2 and 50 levels. Interpolate on faces, center and rotate to east/north "
                "and remap onto the interior grid at 0, 10 and 30 m via drift.roms.currents."
            ),
            "versions": {"xarray": xr.__version__, "scipy": scipy.__version__},
        }
        manifest = data.with_suffix(".json")
        manifest.write_text(json.dumps(metadata, indent=2) + "\n")
        data.replace(target)
        manifest.replace(target.with_suffix(".json"))
    return target


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=Path("pages/data/rutgers.nc"))
    print(prepare(parser.parse_args().output))
