"""Execute the shipped notebook and ROMS importer and typeset their real output."""

import io
import json
import runpy
import sys
from contextlib import redirect_stdout
from html import escape
from pathlib import Path
from tempfile import TemporaryDirectory

import xarray as xr
from pygments import highlight
from pygments.formatters import HtmlFormatter
from pygments.lexers import BashLexer, PythonLexer

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root))
from scripts.roms import main


def page(name, title, code, result="", shell=False):
    fmt = HtmlFormatter(style="native", nowrap=True)
    source = highlight(code, BashLexer() if shell else PythonLexer(), fmt)
    Path(
        "assets/" + name + ".html"
    ).write_text(f"""<!doctype html><meta charset="utf-8"><style>
    {fmt.get_style_defs(".code")}
    body{{background:#00172f;color:#fff;font:600 25px Arial;margin:0}}
    header{{background:#00274c;padding:24px 66px;color:#ffcb05}}
    pre{{margin:48px 64px;font:26px/1.49 Menlo,monospace}}
    .output{{border-left:5px solid #ffcb05;padding:4px 22px;color:#9fe7ff}}
    </style><header>{escape(title)}</header><pre class="code">{source}</pre>
    <pre class="output">{escape(result)}</pre>""")


with TemporaryDirectory() as temp:
    history = Path(temp) / "history.nc"
    output = Path(temp) / "currents.nc"
    runpy.run_path(str(root / "tests/test_roms.py"))["history"].__wrapped__().to_netcdf(
        history
    )
    main([str(history), str(output)])
    ds = xr.load_dataset(output)
    command = "python -m scripts.roms history.nc currents.nc"
    title = "Python   /   ROMS import     ·     Synthetic history file"
    page("command", title, command, shell=True)
    page(
        "converted",
        title,
        command
        + "\n\npython -c \"import xarray as xr;\nprint(xr.load_dataset('currents.nc')[['u', 'v']].sizes)\"",
        str(ds[["u", "v"]].sizes),
        True,
    )

cells = {
    c["id"]: "".join(c["source"])
    for c in json.loads((root / "notebooks/03_depth.ipynb").read_text())["cells"]
}
setup = cells["depth-2"] + "\n" + cells["depth-4"]
title = "03_depth.ipynb     /     Add a third marker"
for name, depths, hours in [
    ("original", "0, 30", 24),
    ("edited", "0, 10, 30", 24),
    ("shorter", "0, 10, 30", 12),
]:
    code = (
        cells["depth-7"]
        .replace("0, 30", depths)
        .replace("duration = 24", f"duration = {hours}")
    )
    with TemporaryDirectory() as folder:
        script = Path(folder) / "depth.py"
        script.write_text(setup + "\n" + code)
        with redirect_stdout(io.StringIO()) as buf:
            runpy.run_path(str(script))
            result = buf.getvalue().split("Depths in m")[-1].split("\n", 1)[-1]
    print(result)
    page(name, title, code)
    page(name + "Run", title, code, result)
