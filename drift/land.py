from pathlib import Path

import numpy as np
import shapely
from shapely import Geometry, Point

LAND_PATH = Path(__file__).resolve().parents[1] / "data/land.geojson"
LAND = shapely.union_all(shapely.get_parts(shapely.from_geojson(LAND_PATH.read_text())))
shapely.prepare(LAND)


def is_land(lon, lat):
    """Classify points on the shoreline as land."""
    return shapely.intersects_xy(LAND, lon, lat)


def first_contact(a: Point, b: Point, land: Geometry = LAND) -> Point | None:
    """Find the first land point along the straight lon/lat step, including tangencies."""
    contact = first_contacts(np.asarray(a.coords), np.asarray(b.coords), land)[0]
    return None if np.isnan(contact[0]) else Point(contact)


def first_contacts(
    start: np.ndarray, end: np.ndarray, land: Geometry = LAND
) -> np.ndarray:
    """Return first contacts in (N, 2) lon/lat order, with NaN pairs for misses."""
    result = np.full(start.shape, np.nan)
    on_land = shapely.intersects_xy(land, start[:, 0], start[:, 1])
    result[on_land] = start[on_land]
    moving = np.flatnonzero(~on_land & np.any(start != end, axis=1))
    segments = shapely.linestrings(np.stack([start[moving], end[moving]], axis=1))
    hits = shapely.intersects(land, segments)
    if hits.any():
        # A straight step's earliest contact is the overlap point nearest its start.
        overlap = shapely.intersection(segments[hits], land)
        indices = moving[hits]
        paths = shapely.shortest_line(shapely.points(start[indices]), overlap)
        result[indices] = shapely.get_coordinates(shapely.get_point(paths, -1))
    return result
