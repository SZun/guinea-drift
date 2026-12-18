import io
import json

import numpy as np
import xarray as xr

from drift.exports import netcdf


def example():
    return {
        "particle_ids": [7, 8],
        "config": {"seed": 21, "depth_m": 10},
        "sha256": "abc",
        "frames": [
            {
                "time": f"2022-05-08T{hour}:00:00+01:00",
                "lon": [-0.2, 1],
                "lat": [5.0, 4],
                "depth_m": [10, 10],
                "status": ["active", fate],
                "reference": [0, 4.5],
                "reference_status": "active",
            }
            for hour, fate in [(10, "unreleased"), (11, "stranded")]
        ],
    }


def test_netcdf_preserves_utc_trajectories_fates_and_replay():
    payload = example()
    with xr.open_dataset(io.BytesIO(netcdf(payload)), engine="scipy") as ds:
        assert ds.sizes == {"particle": 2, "time": 2}
        assert ds.particle.values.tolist() == [7, 8]
        assert ds.time[0] == np.datetime64("2022-05-08T09:00:00")
        assert ds.lon.dims == ("time", "particle")
        assert ds.lon.units == "degrees_east" and ds.lat.units == "degrees_north"
        assert ds.depth_m.attrs["positive"] == "down" and ds.depth_m.units == "m"
        assert ds.status[:, 1].values.tolist() == ["unreleased", "stranded"]
        assert ds.reference_lat[1] == 4.5
        assert ds.sha256 == "abc"
        assert json.loads(ds.config) == payload["config"]


def test_scenario_metadata_follows_particle_order():
    payload = example() | {
        "source_ids": [1, 2],
        "member_ids": [0, 1],
        "released_hour": [0, 1],
        "settlement_ids": [-1, 2],
        "member_factors": [1, 1.1],
        "weight_per_particle": 0.25,
        "engine": "1.14.13",
    }
    with xr.open_dataset(io.BytesIO(netcdf(payload)), engine="scipy") as ds:
        for key in ("source_ids", "member_ids", "released_hour", "settlement_ids"):
            assert ds[key].dims == ("particle",)
            assert ds[key].values.tolist() == payload[key]
        assert ds.weight_per_particle == 0.25
        assert ds.engine == "1.14.13"
        assert json.loads(ds.member_factors) == [1, 1.1]
