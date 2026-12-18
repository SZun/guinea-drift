"""Replay the published teaching examples against the prepared regional field."""

import json
import runpy
from pathlib import Path

import pytest


@pytest.mark.skipif(
    not Path("data/regional.nc").exists(), reason="run make prepare first"
)
@pytest.mark.parametrize(
    ("name", "readouts"),
    [
        ("01_transport", ["5 m²/s 668 m vs 657 m", "20 m²/s 1337 m vs 1315 m"]),
        (
            "02_scenarios",
            [
                "3 h | released kg 60.0",
                "9 h | released kg 120.0",
                "Source 2 | released 120 | settlements at H1 and H2 [0, 11]",
                "Multiplier 1.20 | active 80",
            ],
        ),
        (
            "03_depth",
            [
                "24 h\n0 m 0.36316 degrees\n10 m 0.27077 degrees\n30 m -0.01287 degrees",
                "12 h\n0 m 0.19982 degrees\n10 m 0.14249 degrees\n30 m 0.00862 degrees",
            ],
        ),
    ],
)
def test_published_notebook(name, readouts, capsys, tmp_path):
    path = Path("notebooks", f"{name}.ipynb")
    cells = json.loads(path.read_text())["cells"]
    script = tmp_path / f"{name}.py"
    script.write_text(
        "\n\n".join(
            "".join(cell["source"]) for cell in cells if cell["cell_type"] == "code"
        )
    )
    runpy.run_path(str(script))
    replay = capsys.readouterr().out
    published = "".join(
        "".join(output.get("text", []))
        for cell in cells
        for output in cell.get("outputs", [])
    )
    for line in readouts:
        assert line in replay
        assert line in published
