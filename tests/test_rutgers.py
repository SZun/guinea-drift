"""Check the derived Rutgers replay against independently sampled velocities."""

import hashlib
import json
from pathlib import Path

import numpy as np
import pytest
import xarray as xr

from scripts import rutgers


def test_rejects_changed_rutgers_response_before_replacing_cache(monkeypatch, tmp_path):
    path = tmp_path / "rutgers.nc"
    path.write_bytes(b"last good replay")
    monkeypatch.setattr(rutgers, "_fetch", lambda url: b"unexpected response")
    with pytest.raises(ValueError, match="Rutgers checksum"):
        rutgers.prepare(path)
    assert path.read_bytes() == b"last good replay"
    assert not path.with_suffix(".json").exists()


def test_rutgers_replay_when_prepared():
    path = Path(__file__).resolve().parents[1] / "pages/data/rutgers.nc"
    sidecar = path.with_suffix(".json")
    info = json.loads(sidecar.read_text())
    assert info["sha256"] == hashlib.sha256(path.read_bytes()).hexdigest()
    assert info["product"] == "COESSING-004"
    assert info["source"].endswith("/coessing/roms/his/his_gg_004.nc")
    field = xr.load_dataset(path)
    assert field.attrs["current_model"] == "rutgers"
    assert field.attrs["current_source"] == "Rutgers ROMS · COESSING 004"
    assert field.attrs["attribution"] == info["attribution"]
    for name in ("John Wilkin", "Rutgers University", "COESSING Summer School 2025"):
        assert name in info["attribution"]
    np.testing.assert_array_equal(
        field.time, np.array(["2024-06-15", "2024-06-16"], dtype="datetime64[D]")
    )
    np.testing.assert_array_equal(field.depth, [0, 10, 30])
    assert field.sizes["lat"] == 36 and field.sizes["lon"] == 73
    # Independent conversion of the original history file via scripts.roms.
    point = field.sel(lon=-0.2, lat=5.16, method="nearest")
    np.testing.assert_allclose(
        point.u[0], [0.43457174, 0.37580706, 0.01754138], atol=1e-7
    )
    np.testing.assert_allclose(
        point.v[1], [-0.11375732, -0.09685344, 0.04027755], atol=1e-7
    )
