"""Stage an isolated Pages site with a pinned, same-origin Pyodide runtime."""

import hashlib
import json
import shutil
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "web/pages-dist"
RUNTIME = DIST / "runtime"
CACHE = ROOT / ".pages-cache" / "0.29.3"
BASE = "https://cdn.jsdelivr.net/pyodide/v0.29.3/full/"
PACKAGES = ["xarray", "scipy", "pydantic", "shapely", "pyproj", "netcdf4"]


def fetch(item):
    name, digest = item
    dest = CACHE / name
    if not dest.exists() or (
        digest and hashlib.sha256(dest.read_bytes()).hexdigest() != digest
    ):
        subprocess.run(
            ["curl", "-fsSL", "--retry", "4", BASE + name, "-o", str(dest)], check=True
        )
    actual = hashlib.sha256(dest.read_bytes()).hexdigest()
    if digest and digest != actual:
        raise ValueError(f"Invalid digest for {name}")
    shutil.copyfile(dest, RUNTIME / name)
    return name, actual


def stage():
    RUNTIME.mkdir(parents=True, exist_ok=True)
    CACHE.mkdir(parents=True, exist_ok=True)
    pins = json.loads((ROOT / "pages/runtime.json").read_text())
    with ThreadPoolExecutor(6) as pool:
        list(pool.map(fetch, pins.items()))
        packages = json.loads((RUNTIME / "pyodide-lock.json").read_text())["packages"]
        wheels = {}

        def add(key):
            info = packages[key.lower().replace("_", "-")]
            if info["file_name"] in wheels:
                return
            wheels[info["file_name"]] = info["sha256"]
            for dep in info["depends"]:
                add(dep)

        for name in PACKAGES:
            add(name)
        list(pool.map(fetch, wheels.items()))
    digests = {**pins, **wheels}
    files = [
        "drift/" + name + ".py"
        for name in [
            "__init__",
            "config",
            "exports",
            "forcing",
            "land",
            "model",
            "portable",
            "reader",
            "roms",
            "scenarios",
            "service",
            "stats",
        ]
    ]
    files += [
        "scripts/roms.py",
        "data/land.geojson",
        "data/copernicus.nc",
        "data/copernicus.json",
        "data/regional.nc",
        "data/regional.json",
        "pages/bridge.py",
        "data/rutgers.nc",
        "data/rutgers.json",
    ]
    for file in files:
        path = RUNTIME / file
        path.parent.mkdir(parents=True, exist_ok=True)
        source = (
            ROOT / "pages"
            if file.startswith(("data/regional.", "data/copernicus.", "data/rutgers."))
            else ROOT
        )
        shutil.copyfile(source / file, path)
        if file.startswith("data/"):
            digests[file] = hashlib.sha256(path.read_bytes()).hexdigest()
    (DIST / "runtime-cache.js").write_text(
        f"const digests = {json.dumps(digests)};\n"
        + (ROOT / "pages/runtime-cache.js").read_text()
    )
    shutil.copyfile(ROOT / "data/land.geojson", DIST / "land.geojson")
    shutil.copyfile(ROOT / "pages/worker.js", RUNTIME / "worker.js")
    (RUNTIME / "manifest.json").write_text(
        json.dumps({"files": files, "packages": PACKAGES})
    )


if __name__ == "__main__":
    stage()
