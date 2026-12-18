"""Local azimuthal equidistant diagnostics for active markers."""

import numpy as np
from pyproj import Proj


def summarize(tracks) -> list[dict]:
    rows = []
    for lon, lat, status in zip(tracks.lon, tracks.lat, tracks.status, strict=True):
        active = status == "active"
        row = {
            key: int(np.sum(status == key))
            for key in (
                "active",
                "stranded",
                "missing",
                "exited",
                "unreleased",
                "settled",
                "expired",
            )
        }
        row.update(lon=None, lat=None, rms_m=None)
        if active.any():
            a, b = lon[active], lat[active]
            if len(a) == 1:
                row.update(lon=float(a[0]), lat=float(b[0]), rms_m=0.0)
            else:
                projection = Proj(
                    proj="aeqd", lon_0=a.mean(), lat_0=b.mean(), ellps="WGS84"
                )
                x, y = projection(a, b)
                cx, cy = x.mean(), y.mean()
                east, north = projection(cx, cy, inverse=True)
                row.update(
                    lon=east,
                    lat=north,
                    rms_m=float(np.sqrt(np.mean((x - cx) ** 2 + (y - cy) ** 2))),
                )
        rows.append(row)
    return rows
