from fastapi.testclient import TestClient
from test_model import run, uniform

from drift.api import create_app


def test_replay(tmp_path):
    client = TestClient(create_app(uniform()))
    config = run().model_dump(mode="json")
    assert client.get("/metadata").json()["bounds"] == [-1, 3, 1, 5]
    a = client.post("/runs", json=config)
    assert a.status_code == 200
    assert a.json()["frames"][-1]["stats"]["active"] == 10
    assert a.json() == client.post("/runs", json=config).json()
    for invalid in [{"hours": 5}, {"count": 10001}, {"kz_m2_s": 0.002}]:
        assert client.post("/runs", json=config | invalid).status_code == 422
    assert (
        TestClient(create_app(path=tmp_path / "absent.nc")).get("/metadata").status_code
        == 503
    )


def test_replay_details_and_concurrency():
    from concurrent.futures import ThreadPoolExecutor

    client = TestClient(create_app(uniform()))

    def request(seed):
        return client.post(
            "/runs",
            json=run(count=3, seed=seed, depth_m=5, kz_m2_s=0.0001).model_dump(
                mode="json"
            ),
        ).json()

    with ThreadPoolExecutor(2) as pool:
        a, b = list(pool.map(request, [1, 2]))
    assert a == request(1) and b == request(2)
    assert a["frames"][-1]["depth_m"] != b["frames"][-1]["depth_m"]
    assert a["particle_ids"] == [0, 1, 2]
    assert "mixing" in a["scheme"]
    assert a["reference_depth_m"] == 5


def test_extreme_date_and_grid_metadata():
    client = TestClient(create_app(uniform()))
    assert (
        client.post(
            "/runs", json=run(start="2606-11-27T09:00:00Z").model_dump(mode="json")
        ).status_code
        == 422
    )
    meta = client.get("/metadata").json()
    assert (
        meta["depths_m"] == [0, 10]
        and meta["grid_step_deg"] == [2, 2]
        and meta["engine"]
    )
