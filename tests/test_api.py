from fastapi.testclient import TestClient
from drift.api import create_app
from test_model import uniform, run


def test_replay(tmp_path):
    client = TestClient(create_app(uniform()))
    config = run().model_dump(mode="json")
    assert client.get("/metadata").json()["bounds"] == [-1, 3, 1, 5]
    a = client.post("/runs", json=config)
    assert a.status_code == 200
    assert a.json()["frames"][-1]["stats"]["active"] == 10
    assert a.json() == client.post("/runs", json=config).json()
    for invalid in [dict(hours=5), dict(count=10001), dict(kz_m2_s=0.002)]:
        assert client.post("/runs", json=config | invalid).status_code == 422
    assert (
        TestClient(create_app(path=tmp_path / "absent.nc")).get("/metadata").status_code
        == 503
    )
