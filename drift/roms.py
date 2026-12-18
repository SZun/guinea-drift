"""Convert a regional ROMS Vtransform 1 or 2 history slice to fixed-depth currents."""

import numpy as np
import xarray as xr
from scipy.spatial import Delaunay

from .forcing import AXES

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
