import numpy as np
import pytest
from pyproj import Geod
from test_model import run, simulate, uniform


def test_windage_and_current_factor_are_applied_to_all_stages():
    ds = uniform(1)
    for method in ("rk4", "euler"):
        c = run(
            mode="debris",
            method=method,
            current_factor=0.5,
            wind_u=10,
            wind_v=-5,
            windage=0.02,
        )
        result = simulate(c, ds)
        azimuth, _, distance = Geod(ellps="WGS84").inv(0, 4, *result.reference[-1])
        assert distance == pytest.approx(np.hypot(0.7, 0.1) * 3600, abs=0.1)
        assert azimuth == pytest.approx(np.degrees(np.arctan2(0.7, -0.1)), abs=0.01)
        np.testing.assert_allclose(result.lon[-1], result.reference[-1, 0])
    assert (ds.u == 1).all()
    ds.u.values[1] = 4
    assert simulate(run(method="euler"), ds).lon[-1, 0] < simulate(run(), ds).lon[-1, 0]


@pytest.mark.parametrize(
    "args", [{}, {"mode": "debris", "depth_m": 2}, {"mode": "larvae"}]
)
def test_windage_is_limited_to_floating_debris(args):
    with pytest.raises(ValueError, match="surface debris"):
        run(windage=0.05, **args)


def test_debris_sources_release_in_cohorts_with_conserved_mass():
    from drift.scenarios import experiment
    from drift.stats import summarize

    c = run(
        mode="debris",
        hours=3,
        count=13,
        mass_kg=26,
        second_lon=0.25,
        second_lat=4.1,
        release_every_h=1,
    )
    t, info = experiment(c, uniform(1))
    assert t.status.shape == t.lon.shape == t.depth_m.shape == (4, 13)
    assert info["weight_per_particle"] == 2
    assert info["member_ids"] == [0] * 13
    assert info["settlement_ids"] == [-1] * 13
    assert info["habitats"] == []
    for h, row in enumerate(summarize(t)):
        pending = np.array(info["released_hour"]) > h
        np.testing.assert_array_equal(t.status[h] == "unreleased", pending)
        assert row["unreleased"] == pending.sum()
        assert row["active"] + row["unreleased"] == 13
        assert row["expired"] == row["settled"] == 0
        for source, lon in enumerate((0, 0.25)):
            released = (np.array(info["source_ids"]) == source) & (
                np.array(info["released_hour"]) == h
            )
            if h < 3:
                assert released.any()
                np.testing.assert_allclose(t.lon[h, released], lon)
    assert t.reference[0].tolist() == [0, 4]
    assert t.reference[-1, 0] == pytest.approx(0.0972, abs=0.001)


@pytest.mark.parametrize(
    "args",
    [
        {"second_lon": 0.1},
        {"second_lat": 4.1},
        {"count": 1, "second_lon": 0.1, "second_lat": 4.1},
        {"hours": 3, "count": 2, "release_every_h": 1},
    ],
)
def test_reject_incomplete_release_schedule(args):
    with pytest.raises(ValueError, match="source"):
        run(**args)


def test_larval_settlement_is_source_specific_and_terminal():
    from drift.scenarios import experiment

    c = run(
        mode="larvae",
        hours=3,
        second_lon=0.25,
        second_lat=4,
        habitat_lon=0,
        habitat_lat=4,
        habitat_radius_km=5,
        settle_start_h=1,
        settle_probability=1,
        lifetime_h=2,
    )
    t, info = experiment(c, uniform(1))
    assert info["habitats"] == [[0, 4, 5], [0.25, 4, 5]]
    assert info["source_ids"] == info["settlement_ids"]
    assert (t.status[0] == "active").all()
    assert (t.status[1:] == "settled").all()
    assert (t.lon[1:] == t.lon[1]).all()
    assert t.reference[-1, 0] > t.reference[1, 0]


def test_larval_lifetime_and_mortality_follow_each_release_age():
    from drift.scenarios import experiment

    c = run(
        mode="larvae",
        hours=3,
        count=6,
        release_every_h=1,
        lifetime_h=2,
        settle_start_h=2,
        settle_probability=1,
    )
    t, info = experiment(c, uniform())
    assert info["habitats"][-1][:2] == [0, 4]
    assert t.status[:, 1].tolist() == ["unreleased", "active", "active", "expired"]
    assert info["settlement_ids"] == [-1] * 6
    dead, _ = experiment(c.model_copy(update={"mortality_h": 1}), uniform(1))
    assert dead.status[:, 2].tolist() == [
        "unreleased",
        "unreleased",
        "active",
        "expired",
    ]
    assert dead.lon[-1, 0] == dead.lon[1, 0]


def test_seeded_larval_fates_replay_and_preserve_transport_losses():
    from drift.scenarios import experiment

    c = run(
        mode="larvae",
        hours=3,
        count=500,
        mortality_h=0.25,
        settle_start_h=1,
        settle_probability=0.25,
    )
    t, info = experiment(c, uniform())
    again, repeat = experiment(c, uniform())
    np.testing.assert_array_equal(t.status, again.status)
    assert info == repeat
    assert set(t.status[-1]) == {"active", "settled", "expired"}
    exited, _ = experiment(c.model_copy(update={"lon": 0.999}), uniform(1))
    assert (exited.status[-1] == "exited").all()


def test_ensemble_paired_releases_isolate_current_effect():
    from drift.scenarios import experiment

    c = run(
        mode="ensemble", count=12, current_range=0.5, members=3, spread_m=100, kh_m2_s=1
    )
    t, info = experiment(c, uniform(1))
    assert info["member_factors"] == [0.5, 1.0, 1.5]
    assert info["member_ids"] == [0] * 4 + [1] * 4 + [2] * 4
    for field in (t.lon, t.lat):
        np.testing.assert_array_equal(field[0, :4], field[0, 4:8])
        np.testing.assert_array_equal(field[0, :4], field[0, 8:])
    assert (np.diff(t.lon[-1].reshape(3, 4), axis=0) > 0.015).all()
    baseline = simulate(run(count=4, spread_m=100, kh_m2_s=1), uniform(1))
    np.testing.assert_array_equal(t.reference, baseline.reference)
    np.testing.assert_array_equal(t.lon[:, 4:8], baseline.lon)


def test_ensemble_preserves_remainder_and_cohort_provenance():
    from drift.scenarios import experiment

    c = run(
        mode="ensemble",
        count=17,
        hours=2,
        release_every_h=1,
        members=4,
        second_lon=0.2,
        second_lat=4.1,
        current_range=0.2,
    )
    t, info = experiment(c, uniform(1))
    assert t.status.shape == (3, 17)
    assert np.bincount(info["member_ids"]).tolist() == [5, 4, 4, 4]
    assert (
        len(
            set(
                zip(
                    info["member_ids"],
                    info["source_ids"],
                    info["released_hour"],
                    strict=True,
                )
            )
        )
        == 16
    )
    np.testing.assert_allclose(
        t.reference, simulate(run(hours=2), uniform(1)).reference
    )
    with pytest.raises(ValueError, match="member"):
        run(mode="ensemble", members=4, count=3)


def test_unequal_ensemble_sizes_still_pair_release_and_diffusion_draws():
    from drift.scenarios import experiment

    config = run(mode="ensemble", count=11, spread_m=100, kh_m2_s=5, current_range=0)
    t, info = experiment(config, uniform(1))
    assert info["member_ids"][-3:] == [2, 2, 2]
    for field in (t.lon, t.lat):
        np.testing.assert_array_equal(field[:, :3], field[:, -3:])
