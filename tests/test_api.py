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


def test_utc_overflow():
    client = TestClient(create_app(uniform()))
    for stamp in ["0001-01-01T00:00:00+01:00", "9999-12-31T23:59:00-01:00"]:
        payload = run().model_dump(mode="json") | {"start": stamp}
        assert client.post("/runs", json=payload).status_code == 422


def test_broken_cache(tmp_path):
    path = tmp_path / "hycom.nc"
    path.write_bytes(b"incomplete")
    for manifest in [None, "{", "{}", '{"sha256":"invalid"}']:
        if manifest is not None:
            path.with_suffix(".json").write_text(manifest)
        client = TestClient(create_app(path=path))
        error = client.get("/metadata")
        assert error.status_code == 503 and "restart" in error.json()["detail"]
        assert (
            client.post("/runs", json=run().model_dump(mode="json")).status_code == 503
        )


def test_debris_accounting_and_netcdf():
    import io

    import xarray as xr

    client = TestClient(create_app(uniform(1)))
    config = run(
        mode="debris",
        hours=2,
        mass_kg=25,
        release_every_h=1,
        count=10,
        current_factor=0.5,
        method="euler",
    ).model_dump(mode="json")
    result = client.post("/runs", json=config).json()
    assert result["weight_per_particle"] == 2.5
    assert result["frames"][0]["stats"]["unreleased"] == 5
    assert result["frames"][0]["vectors"][0][2] == 0.5
    assert "euler" in result["scheme"].lower()
    binary = client.post("/netcdf", json=config)
    assert binary.status_code == 200
    with xr.open_dataset(io.BytesIO(binary.content), engine="scipy") as ds:
        assert ds.sizes["particle"] == 10 and ds.sizes["time"] == 3


def test_reference_displacement_uses_release_not_cloud_centroid():
    client = TestClient(create_app(uniform(1)))
    config = run(spread_m=500, kh_m2_s=20).model_dump(mode="json")
    frames = client.post("/runs", json=config).json()["frames"]
    assert frames[0]["reference_distance_m"] == 0
    assert abs(frames[-1]["reference_distance_m"] - 3600) < 0.1
