import pytest


def test_convergence_separates_time_integration_and_rotation_errors():
    from scripts.lab_validation import convergence

    rows = convergence()
    for method in ("euler", "rk4"):
        errors = [rows[(method, step)] for step in (300, 150, 75)]
        for case in ("rotation_m", "tide_m"):
            assert 0 < errors[2][case] < errors[1][case] < errors[0][case]
    assert rows["rk4", 150]["rotation_m"] < 1
    assert rows["euler", 150]["rotation_m"] > 100
    assert rows["rk4", 75]["tide_m"] < 0.05


def test_standard_lab_cases_conserve_mass_and_account_for_all_releases():
    from test_model import uniform

    from scripts.lab_validation import evaluate, presets

    cases = presets(213)
    assert set(cases) == {"rescue", "debris", "larvae", "ensemble"}
    for name, case in cases.items():
        assert case.count == 2000 and case.seed == 213 and case.hours == 24
        assert case.mode == name
    assert cases["debris"].windage == 0.01
    assert cases["larvae"].second_lon == -0.32
    ds = uniform().assign_coords(lat=[4.5, 5.5])
    case = cases["debris"].model_copy(
        update={"count": 20, "hours": 2, "release_every_h": 1}
    )
    result = evaluate(case, ds)
    assert result["active"] == 20
    assert result["mass_kg"] == pytest.approx(100)
    assert result["reference_distance_m"] == pytest.approx(259.6, abs=0.1)


def test_empty_forcing_member_has_no_radius():
    from test_model import uniform

    from scripts.lab_validation import evaluate, presets

    c = presets(212)["ensemble"].model_copy(
        update={
            "count": 6,
            "hours": 1,
            "lon": 0.999,
            "lat": 4,
            "spread_m": 0,
            "kh_m2_s": 0,
        }
    )
    result = evaluate(c, uniform(1))
    assert result["exited"] == 6
    assert result["member_rms_m"] == [None, None, None]
