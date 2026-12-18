from types import SimpleNamespace

import numpy as np

from drift.stats import summarize


def test_active_stats():
    t = SimpleNamespace(
        lon=np.tile([-0.01, 0.01, 9], (3, 1)),
        lat=np.zeros((3, 3)),
        status=np.array(
            [
                ["active", "active", "exited"],
                ["active", "missing", "stranded"],
                ["missing"] * 3,
            ]
        ),
    )
    a, b, c = summarize(t)
    assert abs(a["lon"]) < 1e-10 and abs(a["rms_m"] - 1113.195) < 0.01
    assert b["active"] == 1 and b["rms_m"] == 0
    assert c["lon"] is None and c["missing"] == 3 and c["rms_m"] is None
