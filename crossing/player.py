"""Package a local keyboard-operable player and a descriptive transcript."""

import json
import zipfile
from html import escape
from pathlib import Path

shots, cues = json.loads(Path("timing.json").read_text())
details = [
    "The Field lab asks for a prediction before revealing three modeled paths.",
    "Net displacements over 24 hours are 41.54 km mostly east at the surface, 30.19 km mostly east at 10 m and 1.43 km slightly west at 30 m. The cross-track differences apply to this day only.",
    "The depth lesson shows three fixed depths for the same release off Accra on 8 May 2022. Mixing and diffusion are off.",
    "The notebook uses depths = [0, 10, 30]. The loop calls drift(depth) once for each depth.",
    "The second example follows NOAA drifter 300234066891220 from 21 May 2022 at 09 UTC. The observed positions are hourly interpolations.",
    "The north-up chart puts the observed buoy northwest of the simulated endpoint. The solid path is observed and the dashed path uses HYCOM currents.",
    "The bar lengths compare a 41.04 km stationary error with a 16.95 km model error. Direct wind slip is omitted.",
    "The three depth tracks reappear beside a prompt to predict, compare and discuss. This is an independent educational project.",
]
folder = Path("renders")
html = """<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Which way will it go? · Guinea Drift</title>
<style>body{margin:auto;max-width:60rem;padding:1rem;background:#061b2b;color:white;font:1.1rem/1.55 system-ui}video{width:100%;display:block;background:#020b13}button,a{color:#82eced}button{background:none;border:0;text-align:left;padding:.4rem 0;cursor:pointer;font:inherit;text-decoration:underline}button:focus-visible,video:focus-visible,a:focus-visible{outline:3px solid #ffcc74}section{max-width:43rem;border-top:1px solid #416476;margin-top:1.5rem}strong{color:#ffcc74}</style>
<main><h1>Which way will it go?</h1>
<p>Guinea Drift · 2 min 14 s · English narration describes the charts. Captions are always visible.</p>
<video controls playsinline preload="metadata" tabindex="0" aria-label="Guinea Drift classroom film" src="Crossing.mp4"></video>
<p>Focus the video and press Space to play or pause. Select a chapter heading to seek. <a href="Transcript.txt">Read the text transcript</a> or <a href="Crossing.vtt" download>download captions</a>.</p>"""
plain = ["Guinea Drift — Which way will it go?", "Descriptive transcript · English"]
for (key, title, start, end), detail in zip(shots, details, strict=True):
    label = f"{int(start) // 60}:{int(start) % 60:02}"
    plain += ["", label + "  " + title, "Visual description — " + detail]
    html += f'<section><h2><button data-time="{start}">{title}</button> <small>{label}</small></h2><p><strong>Visual description</strong> — {escape(detail)}</p>'
    for a, _, lines in cues:
        if start <= a < end:
            line = " ".join(lines).replace("- ", "-")
            plain.append(line)
            html += f"<p>{escape(line)}</p>"
    html += "</section>"
html += '</main><script>const v=document.querySelector("video"); for(const b of document.querySelectorAll("button"))b.onclick=()=>{v.currentTime=Number(b.dataset.time);v.focus()}</script></html>'
(folder / "Watch.html").write_text(html)
(folder / "Transcript.txt").write_text("\n".join(plain) + "\n")
with zipfile.ZipFile(folder / "Guinea-Drift-Field-Lab.zip", "w") as package:
    for name in ["Watch.html", "Transcript.txt", "Crossing.vtt", "Crossing.mp4"]:
        package.write(folder / name, name)
