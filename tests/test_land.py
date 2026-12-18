import numpy as np
from shapely import Point, box

from drift import land


def test_first_contact_follows_travel_order_across_thin_island():
    island = box(1, -1, 1.01, 1)
    west, east = Point(0, 0), Point(3, 0)
    assert land.first_contact(west, east, island) == Point(1, 0)
    assert land.first_contact(east, west, island) == Point(1.01, 0)


def test_grazing_a_cape_counts_but_a_near_miss_does_not():
    cape = box(0, 0, 1, 1)
    assert land.first_contact(Point(-1, 1), Point(1, -1), cape) == Point(0, 0)
    assert land.first_contact(Point(-1, 1), Point(1, -1.01), cape) is None


def test_release_mask_matches_first_contact_on_regional_map():
    # Offshore Gulf of Guinea, inland Ghana, inland Nigeria and the Accra coast.
    np.testing.assert_array_equal(
        land.is_land([0, -1, 6], [4, 6, 7]), [False, True, True]
    )
    contact = land.first_contact(Point(-0.2, 5), Point(-0.2, 6))
    assert 5.45 < contact.y < 5.6


def test_batch_preserves_order_and_handles_stationary_steps():
    start = np.array([[3, 0], [0, 0], [1, 0], [0, 1], [1.005, 0]])
    end = np.array([[0, 0], [0, 0], [1, 0], [2, 1], [3, 0]])
    contacts = land.first_contacts(start, end, box(1, -1, 1.01, 1))
    np.testing.assert_allclose(
        contacts, [[1.01, 0], [np.nan, np.nan], [1, 0], [1, 1], [1.005, 0]]
    )


def test_stationary_contact_includes_shoreline():
    point = Point(1, 0)
    assert land.first_contact(point, point, box(1, -1, 2, 1)) == point
