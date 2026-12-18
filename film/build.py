"""Assemble four 20-second HyperFrames chapters from the local capture log."""

import json
import os
from html import escape
from pathlib import Path

os.chdir(Path(__file__).parent)
runs = json.loads(Path("measurements.json").read_text())
assert len({r["sha256"] for r in runs.values()}) == 1
assert all(len(r["frames"]) == 25 for r in runs.values())
assert all(r["config"]["count"] == 2000 for r in runs.values())
arrival = next(
    i for i, f in enumerate(runs["larvae"]["frames"]) if f["marker"][2] == "settled"
)
assert arrival == 15
rescue = runs["rescue"]["frames"][-1]["stats"]
larvae = runs["larvae"]["frames"][-1]["stats"]
ensemble = runs["ensemble"]["frames"][-1]["stats"]
beats = [
    (
        "Search and rescue",
        "01",
        [
            (
                "Where will it drift?",
                "The white ring follows one of 2,000 markers released off Accra.",
            ),
            (
                "One day at sea",
                "The amber path follows the current. Random motion spreads the cloud around it.",
            ),
            (
                f"{rescue['rms_m'] / 1000:.2f} km",
                "RMS radius measures simulated spread. It cannot tell rescuers where to search.",
            ),
        ],
    ),
    (
        "Marine plastic",
        "02",
        [
            (
                "Same release. New cargo.",
                "Replay the day with 100 kg of hypothetical plastic. Each marker represents 50 grams.",
            ),
            (
                "A push from the wind",
                "Add 1% of an illustrative wind blowing northeast. Watch the ring move farther north.",
            ),
            (
                "100 kg afloat",
                "All markers remain in the water in this run. Try a different wind to test shoreline contact.",
            ),
        ],
    ),
    (
        "Fish larvae",
        "03",
        [
            (
                "Two spawning sites",
                "Now the ring follows a passive larva. Green circles mark possible habitats.",
            ),
            (
                "A chance to settle",
                "From hour four, surviving larvae in a habitat have a 30% chance to settle each hour.",
            ),
            (
                "Hour 15",
                "Our marker settles in H1. By day’s end, "
                + format(larvae["settled"], ",")
                + " of 2,000 have settled across both habitats.",
            ),
        ],
    ),
    (
        "Uncertainty lab",
        "04",
        [
            (
                "How sure are we?",
                "Replay the release in three groups. The ring follows the group with 20% slower currents.",
            ),
            (
                f"{ensemble['within_m'] / 1000:.2f} km",
                "Within-group RMS spread at 24 hours. Changing the current moves whole groups apart.",
            ),
            (
                f"{ensemble['rms_m'] / 1000:.2f} km",
                "Pooling the groups widens the cloud. Our current assumptions changed the answer.",
            ),
        ],
    ),
]
styles = """
*{box-sizing:border-box;margin:0}
body,html,#root{width:1920px;height:1080px;overflow:hidden;background:#061a2a;color:#ebf6fa;font-family:Inter,sans-serif}
.film-page{position:absolute;inset:0;background:#061a2a}
.mast,.base{position:absolute;left:98px;right:98px;display:flex;align-items:center;justify-content:space-between}
.mast{top:87px;height:76px;border-bottom:1px solid #436378;padding-bottom:22px}
.brand{font-size:43px;font-weight:700;letter-spacing:-1.4px}
.chap{font-size:32px;font-weight:700}
.num{font:24px 'IBM Plex Mono',monospace;color:#7aebf9;margin-right:28px}
.base{top:928px;font-size:23px;color:#c3d8df}
.source{font-family:'IBM Plex Mono',monospace;font-size:21px}
.product{position:absolute;left:98px;top:190px;width:1250px;height:703.125px}
.product img{position:absolute;inset:0;width:1250px;height:703.125px}
.thought{position:absolute;left:1396px;top:192px;width:418px;height:700px;display:flex;align-items:center}
.thought h2{font:700 60px/1.08 Inter,sans-serif;letter-spacing:-2px;color:#ffc470;margin-bottom:35px}
.thought p{font:400 35px/1.34 Inter,sans-serif;letter-spacing:-.65px}
.progress{position:absolute;top:906px;height:4px;left:98px;width:1724px;background:#153951}
.progress b{display:block;width:100%;height:100%;background:#7aebf9;transform-origin:left center}
"""
hosts = []
for chapter, (key, (heading, number, copy)) in enumerate(zip(runs, beats, strict=True)):
    hosts.append(
        f'<div id="{key}" class="clip" data-composition-id="{key}" data-composition-src="compositions/{key}.html" data-start="{chapter * 20}" data-duration="20" data-track-index="1" data-track-kind="graphics" data-width="1920" data-height="1080"></div>'
    )
    parts = [
        f'''<template>
<div id="root" class="film-page" data-composition-id="{key}" data-width="1920" data-height="1080">
<div class="mast"><div class="brand">GUINEA DRIFT</div><div class="chap"><span class="num">{number} / 04</span>{heading}</div></div>
<div class="product">'''
    ]
    for hour in range(25):
        at = 0 if hour == 0 else 2.5 + hour * 0.5
        length = 3 if hour == 0 else 5.5 if hour == 24 else 0.5
        src = f"assets/stills/{key}-{hour:02}.png"
        assert Path(src).exists()
        parts.append(
            f'<img class="clip" id="{key}-hour-{hour}" data-start="{at}" data-duration="{length}" data-track-index="0" src="{src}" alt="{heading} at hour {hour}">'
        )
    parts.append("</div>")
    motion = []
    for j, ((title, body), (at, duration)) in enumerate(
        zip(copy, [(0, 6.5), (6.5, 8), (14.5, 5.5)], strict=True)
    ):
        block = f"{key}-note-{j}"
        parts.append(f'''<div id="{block}" class="clip thought" data-start="{at}" data-duration="{duration}" data-track-index="2">
<div id="{block}-ink"><h2>{escape(title)}</h2><p>{escape(body)}</p></div></div>''')
        motion.append(
            f'tl.fromTo("#{block}-ink",{{y:16,opacity:0}},{{y:0,opacity:1,ease:"power2.out",duration:0.4}},{at});'
        )
    label = [
        "Education only · Passive markers",
        "Illustrative mass and wind",
        "Illustrative biology and habitats",
        "Sensitivity experiment · No forecast probabilities",
    ][chapter]
    parts.append(f'''<div class="progress"><b id="{key}-bar"></b></div>
<div class="base"><span class="source">HYCOM GOFS 3.1   /   8–9 MAY 2022   /   GHANA</span><span>{label}</span></div>
</div>
<script>
(()=>{{
const tl=gsap.timeline({{paused:true}});
tl.fromTo("#{key}-bar",{{scaleX:0}},{{scaleX:1,ease:"none",duration:20}},0);
{chr(10).join(motion)}
window.__timelines["{key}"]=tl;
}})()
</script></template>''')
    Path(f"compositions/{key}.html").write_text("\n".join(parts) + "\n")
Path("index.html").write_text(f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Guinea Drift • Follow the ring</title>
<meta name="viewport" content="width=1920,height=1080">
<script src="assets/gsap.min.js"></script><style>{styles}</style></head>
<body><div id="root" data-composition-id="main" data-start="0" data-duration="80" data-width="1920" data-height="1080">
{chr(10).join(hosts)}
<audio class="clip" id="score" data-start="0" data-duration="80" data-track-index="0" src="assets/undertow.wav"></audio>
</div><script>window.__timelines=window.__timelines||{{}};window.__timelines.main=gsap.timeline({{paused:true}});</script></body></html>\n""")
