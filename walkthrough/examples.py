"""Create the small synthetic ROMS history file used in the browser tour."""

import runpy
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root))
history = runpy.run_path(str(root / "tests/test_roms.py"))["history"].__wrapped__()
history.to_netcdf("assets/history.nc")
