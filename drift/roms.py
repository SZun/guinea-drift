"""Convert a regional ROMS Vtransform 1 or 2 history slice to fixed-depth currents."""

import hashlib
import re
from pathlib import Path

import numpy as np
import xarray as xr
from scipy.spatial import Delaunay

from .forcing import AXES
from .land import is_land

DEPTHS = [0.0, 10.0, 30.0]


def _faces(a, axis):
    lo = np.arange(a.shape[axis] - 1)
    return (a.take(lo, axis) + a.take(lo + 1, axis)) / 2


def _level(d, v, target):
    # Center depths increase from the uppermost level down.
    high = (d < target).sum(axis=0).clip(1, len(d) - 1)
    i, j = np.indices(high.shape)
    a, b = (high - 1, i, j), (high, i, j)
    fraction = ((target - d[a]) / (d[b] - d[a])).clip(0, 1)
    result = np.where(
        fraction == 0,
        v[a],
        np.where(fraction == 1, v[b], (1 - fraction) * v[a] + fraction * v[b]),
    )
    return np.where(target > d[-1], np.nan, result)


def _remapper(ds):
    x = (ds.lon_rho.values[1:-1, 1:-1] + 180) % 360 - 180
    y = ds.lat_rho.values[1:-1, 1:-1]
    lat = np.linspace(y.min(), y.max(), y.shape[0])
    lon = np.linspace(x.min(), x.max(), x.shape[1])
    mesh = Delaunay(np.column_stack((x.ravel(), y.ravel())))
    points = np.stack(np.meshgrid(lon, lat), axis=-1)
    k = mesh.find_simplex(points)
    vertices = mesh.simplices[k]
    i, j = np.unravel_index(vertices, x.shape)
    valid = (k >= 0) & (np.ptp(i, axis=-1) <= 1) & (np.ptp(j, axis=-1) <= 1)
    transform = mesh.transform[k]
    w = np.einsum("...ij,...j->...i", transform[:, :, :2], points - transform[:, :, 2])
    weights = np.concatenate((w, 1 - w.sum(axis=-1, keepdims=True)), axis=-1)

    def remap(a):
        values = a[i, j]
        return np.where(
            valid,
            np.where(abs(weights) < 1e-10, 0, values * weights).sum(axis=-1),
            np.nan,
        )

    return lat, lon, remap


def currents(ds: xr.Dataset) -> xr.Dataset:
    _validate(ds)
    lat, lon, remap = _remapper(ds)
    coords = {"time": ds.ocean_time.values, "depth": DEPTHS, "lat": lat, "lon": lon}
    east, north = np.empty((2, *(len(v) for v in coords.values())))
    h = ds.h.values
    hc = ds.hc.item()
    s = ds.s_rho.values[::-1, None, None]
    c = ds.Cs_r.values[::-1, None, None]
    if ds.Vtransform.item() == 1:
        if np.any((ds.mask_rho.values == 1) & (h < hc)):
            raise ValueError("Vtransform 1 requires hc at or above the bed")
        sigma = -(hc * (s - c) / np.where(h > 0, h, np.nan) + c)
    else:
        sigma = -(hc * s + h * c) / (hc + h)
    angle = ds.angle.values[1:-1, 1:-1]
    cos, sin = np.cos(angle), np.sin(angle)
    for t in range(len(ds.ocean_time)):
        frame = ds.isel(ocean_time=t)
        water = h + frame.zeta.values
        wet = (ds.mask_rho.values == 1) & (h > 0) & (water > 0) & np.isfinite(water)
        fu = _wet_faces(frame, wet, "u", 1)
        fv = _wet_faces(frame, wet, "v", 0)
        depth = sigma * water
        du, dv = _faces(depth, 2), _faces(depth, 1)
        for z, target in enumerate(DEPTHS):
            u = _faces(_level(du, fu, target), 1)[1:-1]
            v = _faces(_level(dv, fv, target), 0)[:, 1:-1]
            # A face can be deeper than the rho center over a local shoal.
            supported = depth[-1, 1:-1, 1:-1] >= target
            east[t, z] = remap(np.where(supported, cos * u - sin * v, np.nan))
            north[t, z] = remap(np.where(supported, sin * u + cos * v, np.nan))
    if not (np.isfinite(east[:, 0]) & np.isfinite(north[:, 0])).any(axis=(1, 2)).all():
        raise ValueError("Every frame must have some wet surface support")
    result = xr.Dataset(
        {"u": (AXES, east, {"units": "m/s"}), "v": (AXES, north, {"units": "m/s"})},
        coords=coords,
    )
    result.depth.attrs.update(units="m", positive="down")
    result.lon.attrs.update(units="degrees_east")
    result.lat.attrs.update(units="degrees_north")
    return result


def _validate(ds):
    required = [
        "ocean_time",
        "u",
        "v",
        "h",
        "zeta",
        "angle",
        "mask_rho",
        "lon_rho",
        "lat_rho",
        "Vtransform",
        "hc",
        "s_rho",
        "Cs_r",
    ]
    for name in required:
        if name not in ds:
            raise ValueError(f"Missing ROMS field {name}")
    for name in ds.variables:
        if name.startswith("wetdry_mask"):
            raise ValueError(f"Moving coastlines unsupported ({name})")
    if ds.Vtransform.item() not in (1, 2) or not (0 <= ds.hc.item() < np.inf):
        raise ValueError("Require Vtransform 1 or 2 and nonnegative finite hc")
    t = ds.ocean_time.values
    if (
        t.dtype.kind != "M"
        or len(t) < 2
        or not np.all(np.diff(t) > np.timedelta64(0, "s"))
    ):
        raise ValueError("Require increasing CF ocean_time")
    for name in ["s_rho", "Cs_r"]:
        a = ds[name].values
        if (
            ds[name].dims != ("s_rho",)
            or len(a) < 2
            or not (-1 <= a[0] < a[-1] < 0 and np.all(np.diff(a) > 0))
        ):
            raise ValueError(f"Expected increasing negative {name}")
    m, n = ds.h.shape
    if min(m, n) < 4:
        raise ValueError("Need a grid of at least 4 by 4")
    rho = ("eta_rho", "xi_rho")
    for name in ["angle", "h", "mask_rho", "lon_rho", "lat_rho"]:
        if ds[name].dims != rho:
            raise ValueError(f"Expected {name} on rho grid")
    if ds.zeta.dims != ("ocean_time", *rho):
        raise ValueError("Invalid zeta dimensions")
    for name, shape in [("u", (m, n - 1)), ("v", (m - 1, n))]:
        a = ds[name]
        if (
            a.dims != ("ocean_time", "s_rho", f"eta_{name}", f"xi_{name}")
            or a.shape[2:] != shape
        ):
            raise ValueError(f"Expected native staggered {name}")
        mask = f"mask_{name}"
        if mask in ds and ds[mask].dims != a.dims[2:]:
            raise ValueError(f"Invalid {mask} dimensions")
    speed = {"m/s", "meter second-1", "meters second-1", "m s-1", "m s^-1"}
    metres = {"m", "meter", "meters"}
    degrees = {"degree", "degrees", None}
    for name, allowed in [
        ("hc", metres | {None}),
        (
            "lon_rho",
            degrees
            | {
                "degrees_east",
                "degree_east",
                "degrees_E",
                "degree_E",
                "degreesE",
                "degreeE",
            },
        ),
        (
            "lat_rho",
            degrees
            | {
                "degrees_north",
                "degree_north",
                "degrees_N",
                "degree_N",
                "degreesN",
                "degreeN",
            },
        ),
        ("u", speed),
        ("v", speed),
        ("h", metres),
        ("zeta", metres),
        ("angle", {"radian", "radians", "rad"}),
    ]:
        if ds[name].attrs.get("units") not in allowed:
            raise ValueError(f"Unsupported {name} units")
    for name, bound in [("lon_rho", 540), ("lat_rho", 90)]:
        if not np.all(np.abs(ds[name].values) <= bound):
            raise ValueError(f"Invalid {name} grid")
    if np.ptp((ds.lon_rho.values + 180) % 360) > 180:
        raise ValueError("Antimeridian grids unsupported")


def _wet_faces(ds, wet, name, axis):
    valid = _faces(wet.astype(float), axis) == 1
    mask = f"mask_{name}"
    if mask in ds:
        valid &= ds[mask].values == 1
    return np.where(valid, ds[name].values[::-1], np.nan)


def load_replay(path: Path) -> xr.Dataset:
    """Load a converted ROMS subset for the chart, never a raw history or grid."""
    with xr.open_dataset(path) as raw:
        source = str(raw.attrs.get("source", ""))
        history_sha = str(raw.attrs.get("history_sha256", ""))
        if not re.fullmatch(
            r"ROMS Vtransform=[12](?:\.0)?", source
        ) or not re.fullmatch(r"[a-f0-9]{64}", history_sha):
            raise ValueError("Select currents.nc from the Guinea Drift ROMS converter")
        for name in ("u", "v"):
            if (
                name not in raw
                or raw[name].dims != AXES
                or raw[name].dtype.kind != "f"
                or raw[name].attrs.get("units") != "m/s"
            ):
                raise ValueError(
                    f"Expected ROMS {name} on time, depth, lat, lon in m/s"
                )
        for axis, units in (
            ("depth", "m"),
            ("lon", "degrees_east"),
            ("lat", "degrees_north"),
        ):
            if (
                axis not in raw.coords
                or raw[axis].dims != (axis,)
                or raw[axis].attrs.get("units") != units
                or raw[axis].dtype.kind not in "fiu"
                or not np.isfinite(raw[axis].values).all()
                or not (raw[axis].values[1:] > raw[axis].values[:-1]).all()
            ):
                raise ValueError(f"Invalid ROMS {axis} grid or units")
        if raw.depth.attrs.get("positive") != "down" or not np.array_equal(
            raw.depth, DEPTHS
        ):
            raise ValueError("Expected ROMS levels of 0, 10 and 30 m positive down")
        t = raw.time.values
        if (
            raw.time.dims != ("time",)
            or t.dtype.kind != "M"
            or t.size < 2
            or not (t == t.astype("datetime64[s]")).all()
            or not (np.diff(t) > np.timedelta64(0, "s")).all()
            or t[-1] - t[0] < np.timedelta64(1, "h")
        ):
            raise ValueError(
                "Need increasing ROMS timestamps spanning at least one hour"
            )

        # Limit collision checks to the mapped region and bound worker memory.
        ds = raw[["u", "v"]].sel(lon=slice(-3.04, 10), lat=slice(3.6, 6.8))
        if min(ds.lon.size, ds.lat.size) < 2:
            raise ValueError("Select a ROMS subset covering the Gulf of Guinea chart")
        if ds.time.size * ds.lat.size * ds.lon.size > 1_000_000:
            raise ValueError("Select a smaller ROMS region or shorter time window")
        ds.load()

    lon, lat = _release_point(ds)
    with path.open("rb") as src:
        digest = hashlib.file_digest(src, "sha256").hexdigest()
    ds.attrs.update(
        current_model="roms",
        current_source="ROMS · local history",
        sha256=digest,
        release_lon=float(lon),
        release_lat=float(lat),
    )
    return ds


def _release_point(ds):
    """Require a wet cell through the first interval for a spread release."""
    wet = np.isfinite(ds.u.values[:, 0]) & np.isfinite(ds.v.values[:, 0])
    if not wet.any(axis=(1, 2)).all():
        raise ValueError("Missing ROMS surface currents in the chart area")
    valid = wet[0] & wet[1]
    cells = valid[:-1, :-1] & valid[1:, :-1] & valid[:-1, 1:] & valid[1:, 1:]
    x, y = ds.lon.values, ds.lat.values
    i, j = np.searchsorted(x, -0.2) - 1, np.searchsorted(y, 5.16) - 1
    if 0 <= i < len(x) - 1 and 0 <= j < len(y) - 1 and cells[j, i]:
        return -0.2, 5.16
    rows, cols = np.nonzero(cells)
    lon = (x[cols] + x[cols + 1]) / 2
    lat = (y[rows] + y[rows + 1]) / 2
    water = ~is_land(lon, lat)
    if not water.any():
        raise ValueError("No supported open-water release in the ROMS subset")
    distance = np.hypot(lon - (x[0] + x[-1]) / 2, lat - (y[0] + y[-1]) / 2)
    k = np.argmin(np.where(water, distance, np.inf))
    return lon[k], lat[k]
