"""In-memory NetCDF export of the same hourly arrays as the HTTP interface."""

import json
from datetime import UTC, datetime

import xarray as xr


def netcdf(payload: dict) -> bytes:
    frames = payload["frames"]
    times = [
        datetime.fromisoformat(frame["time"]).astimezone(UTC).replace(tzinfo=None)
        for frame in frames
    ]
    ds = xr.Dataset(
        coords={"particle": payload["particle_ids"], "time": times},
        attrs={"sha256": payload["sha256"], "config": json.dumps(payload["config"])},
    )
    for name in ("source_ids", "member_ids", "released_hour", "settlement_ids"):
        if name in payload:
            ds[name] = ("particle", payload[name])
    for name in (
        "engine",
        "model",
        "source",
        "current_model",
        "attribution",
        "scheme",
        "crs",
        "weight_per_particle",
        "rejected",
        "reference_depth_m",
    ):
        if name in payload:
            ds.attrs[name] = payload[name]
    for name in ("member_factors", "habitats"):
        if name in payload:
            ds.attrs[name] = json.dumps(payload[name])
    ds.time.attrs["long_name"] = "Time (UTC)"
    for name, attrs in {
        "lon": {"units": "degrees_east"},
        "lat": {"units": "degrees_north"},
        "depth_m": {"units": "m", "positive": "down"},
        "status": {},
    }.items():
        ds[name] = (("time", "particle"), [f[name] for f in frames], attrs)
        if name in ("lon", "lat"):
            index = 0 if name == "lon" else 1
            ds[f"reference_{name}"] = (
                "time",
                [f["reference"][index] for f in frames],
                attrs,
            )
    ds["reference_status"] = ("time", [f["reference_status"] for f in frames])
    return bytes(ds.to_netcdf(engine="scipy"))
