import io
import json
import sys
from importlib.metadata import version
from pathlib import Path

import pytest
import xarray as xr
from fastapi.testclient import TestClient
from test_model import run, uniform

from drift.api import create_app
from drift.exports import netcdf


def test_direct_calls_reproduce_http_wire_format():
    from drift import service

    ds = uniform(0.1)
    client = TestClient(create_app(ds, rutgers_path=Path("absent.nc")))
    config = run()
    metadata = service.metadata(ds)
    assert metadata["start"] == "2022-05-08T09:00:00+00:00"
    assert metadata["defaults"]["start"] == "2022-05-08T09:00:00Z"
    assert metadata["engine"] == version("opendrift")
    for direct, response in [
        (metadata, client.get("/metadata")),
        (service.current(ds, 7), client.get("/metadata/current?depth_m=7")),
        (
            service.compute(ds, config),
            client.post("/runs", json=config.model_dump(mode="json")),
        ),
    ]:
        assert json.loads(json.dumps(direct, allow_nan=False)) == response.json()


def test_invalid_requests_raise_domain_errors():
    from drift import service

    with pytest.raises(ValueError, match="Depth outside"):
        service.current(uniform(), -1)
    with pytest.raises(ValueError, match="historical period"):
        service.compute(uniform(), run(hours=5))


def test_browser_provenance_follows_export(monkeypatch):
    from drift import service

    ds = uniform()
    with monkeypatch.context() as patch:
        patch.setattr(sys, "platform", "emscripten")
        metadata = service.metadata(ds)
        payload = service.compute(ds, run())
    assert metadata["engine"] == payload["engine"] == "Guinea Drift Web 0.2.0"
    with xr.open_dataset(io.BytesIO(netcdf(payload)), engine="scipy") as saved:
        assert saved.engine == payload["engine"]
        assert saved.lon[-1].values.tolist() == payload["frames"][-1]["lon"]
