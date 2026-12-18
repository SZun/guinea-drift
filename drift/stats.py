"""Local azimuthal equidistant diagnostics for active markers."""

import numpy as np
from pyproj import Proj


def summarize(tracks, member_ids=None) -> list[dict]:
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
        empty = None if not active.any() else 0.0
        row.update(
            variance_e_m2=empty,
            variance_n_m2=empty,
            covariance_en_m2=empty,
            between_m=empty,
            within_m=empty,
        )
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
                labels = (
                    np.asarray(member_ids)[active]
                    if member_ids is not None
                    else np.zeros(len(a), dtype=int)
                )
                positions = np.column_stack([x, y])
                _, group = np.unique(labels, return_inverse=True)
                centers = np.column_stack(
                    [np.bincount(group, weights=v) / np.bincount(group) for v in (x, y)]
                )
                offsets = positions - centers[group]
                separation = centers[group] - [cx, cy]
                row.update(
                    variance_e_m2=float(x.var()),
                    variance_n_m2=float(y.var()),
                    covariance_en_m2=float(np.mean((x - cx) * (y - cy))),
                    within_m=float(np.sqrt(np.mean(np.sum(offsets**2, axis=1)))),
                    between_m=float(np.sqrt(np.mean(np.sum(separation**2, axis=1)))),
                )
                east, north = projection(cx, cy, inverse=True)
                row.update(
                    lon=east,
                    lat=north,
                    rms_m=float(np.sqrt(np.mean((x - cx) ** 2 + (y - cy) ** 2))),
                )
        rows.append(row)
    return rows
