import io
import json
from pathlib import Path

import numpy as np
import pytest
import xarray as xr
from fastapi.testclient import TestClient

from drift.api import create_app

DATA = Path(__file__).resolve().parents[1] / "pages/data"


def test_route_never_silently_serves_hycom_for_another_model(tmp_path):
    client = TestClient(create_app(path=DATA / "regional.nc"))
    assert client.get("/metadata?model=unknown").status_code == 422
    assert client.get("/metadata?model=roms").status_code == 503
    assert client.get("/metadata").json()["current_model"] == "hycom"
    broken = TestClient(
        create_app(path=DATA / "regional.nc", copernicus_path=tmp_path / "missing.nc")
    )
    assert broken.get("/metadata").status_code == 200
    assert broken.get("/metadata?model=copernicus").status_code == 503
    wrong = TestClient(
        create_app(path=DATA / "regional.nc", copernicus_path=DATA / "regional.nc")
    )
    assert wrong.get("/metadata?model=copernicus").status_code == 503


def test_two_matching_replays_use_distinct_currents_and_export_provenance():
    client = TestClient(create_app(path=DATA / "regional.nc"))
    old = client.get("/metadata").json()
    meta = client.get("/metadata?model=copernicus").json()
    assert meta["current_model"] == "copernicus" and "GLORYS12V1" in meta["source"]
    assert meta["sha256"] != old["sha256"]
    assert meta["defaults"] == old["defaults"]
    assert meta["depths_m"] == [0, 10, 30]
    grid = client.get("/metadata/current?depth_m=10&model=copernicus").json()
    assert grid["sha256"] == meta["sha256"]
    assert grid["times"][0] == old["start"] and grid["times"][-1] == old["end"]
    assert len(grid["times"]) == 3
    config = dict(meta["defaults"], count=1, spread_m=0, kh_m2_s=0, hours=1)
    result = client.post("/runs?model=copernicus", json=config).json()
    before = client.post("/runs", json=config).json()
    assert result["sha256"] == meta["sha256"] and result["source"] == meta["source"]
    assert result["frames"][-1]["reference_status"] == "active"
    assert not np.allclose(
        result["frames"][-1]["reference"], before["frames"][-1]["reference"]
    )
    output = client.post("/netcdf?model=copernicus", json=config)
    with xr.open_dataset(io.BytesIO(output.content), engine="scipy") as ds:
        assert ds.attrs["source"] == meta["source"]
        assert ds.attrs["sha256"] == meta["sha256"]
        assert ds.reference_lon[-1] == result["frames"][-1]["reference"][0]


def test_worker_uses_same_selection_and_rejects_unknown_model(monkeypatch):
    monkeypatch.chdir(DATA.parent)
    from pages.bridge import dispatch

    def query(route):
        return json.loads(dispatch(route, ""))

    meta = query("/metadata?model=copernicus")
    assert meta["sha256"] != query("/metadata")["sha256"]
    assert (
        query("/metadata/current?depth_m=30&model=copernicus")["sha256"]
        == meta["sha256"]
    )
    assert (
        dispatch("python?model=copernicus", 'print(ds.attrs["sha256"])').strip()
        == meta["sha256"]
    )
    with pytest.raises(ValueError):
        query("/metadata?model=invalid")


def test_rutgers_mode_reports_its_own_period_and_credits():
    client = TestClient(create_app(path=DATA / "regional.nc"))
    response = client.get("/metadata?model=rutgers")
    assert response.status_code == 200
    meta = response.json()
    assert meta["current_model"] == "rutgers"
    assert "John Wilkin" in meta["attribution"]
    assert meta["start"].startswith("2024-06-15T00")
    assert meta["end"].startswith("2024-06-16T00")
    run = dict(meta["defaults"], count=1, spread_m=0, kh_m2_s=0)
    result = client.post("/runs?model=rutgers", json=run).json()
    assert result["attribution"] == meta["attribution"]
    assert result["sha256"] == meta["sha256"]
    assert result["frames"][-1]["reference_distance_m"] == pytest.approx(37190, abs=10)


def test_import_keeps_all_builtin_sources_available(tmp_path, monkeypatch):
    monkeypatch.chdir(DATA.parent)
    from pages import bridge

    monkeypatch.chdir(tmp_path)
    Path("data").mkdir()
    Path("data/rutgers.nc").touch()
    monkeypatch.setattr(bridge, "datasets", dict(bridge.datasets))
    monkeypatch.setattr(bridge, "load_replay", lambda path: bridge.datasets["hycom"])
    assert json.loads(bridge.dispatch("load-roms", ""))["rutgers_available"]


def test_default_build_includes_all_current_models(tmp_path, monkeypatch):
    from pages import bundle

    monkeypatch.setattr(bundle, "DIST", tmp_path)
    monkeypatch.setattr(bundle, "RUNTIME", tmp_path / "runtime")
    monkeypatch.setattr(bundle, "CACHE", tmp_path / "cache")
    monkeypatch.setattr(bundle, "PACKAGES", [])

    def fake_fetch(item):
        if item[0] == "pyodide-lock.json":
            (bundle.RUNTIME / item[0]).write_text('{"packages":{}}')

    monkeypatch.setattr(bundle, "fetch", fake_fetch)
    bundle.stage()
    files = json.loads((bundle.RUNTIME / "manifest.json").read_text())["files"]
    for stem in ("regional", "copernicus", "rutgers"):
        assert f"data/{stem}.nc" in files
        assert f"data/{stem}.json" in files
