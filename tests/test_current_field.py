from fastapi.testclient import TestClient
from test_reader import field

from drift.api import create_app


def test_chart_currents_align_with_reader_and_mask_dry_cells():
    ds = field()
    ds.attrs["sha256"] = "abc"
    ds.v.values[1, 1, 1, 1] = float("nan")
    client = TestClient(create_app(ds))
    data = client.get("/metadata/current?depth_m=5").json()
    assert data["sha256"] == "abc"
    assert data["depth"] == 5
    assert data["times"] == ["2022-05-08T09:00:00+00:00", "2022-05-08T12:00:00+00:00"]
    assert data["lon"] == [-1, 1] and data["lat"] == [3, 5]
    assert data["uv"][0] == [1, -1, 9, -9, 5, -5, 13, -13]
    assert data["uv"][1][-2:] == [None, None]
    assert client.get("/metadata/current?depth_m=0").json()["uv"][1][-2:] == [13, -13]
    assert client.get("/metadata/current?depth_m=11").status_code == 422


def test_missing_current_cache(tmp_path):
    client = TestClient(create_app(path=tmp_path / "absent.nc"))
    assert client.get("/metadata/current?depth_m=0").status_code == 503
