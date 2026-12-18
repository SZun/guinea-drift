"""Build a seekable, captioned film from measured positions and timed speech."""

import itertools
import json
import math
from html import escape
from pathlib import Path

shots, cues = json.loads(Path("timing.json").read_text())
tracks = json.loads(Path("paths.json").read_text())
obs = json.loads(Path("../web/src/observations.json").read_text())["frames"]
assert (
    round(obs[-1]["errorKm"], 2) == 16.95 and round(obs[-1]["baselineKm"], 2) == 41.04
)
assert tracks["30"][-1][0] < -0.2
styles = """
body{margin:0;background:#061b2b;color:#f3f8fa;font:400 40px Inter,sans-serif}
.page{width:1920px;height:1080px;background:#061b2b;box-sizing:border-box;padding:52px 100px}
.mast{display:flex;justify-content:space-between;font:700 30px Inter;letter-spacing:4px;color:#82eced;border-bottom:2px solid #416476;padding-bottom:25px}
.heading{font-size:82px;letter-spacing:-3px;font-weight:700;margin:27px 0 12px}
.stage{position:absolute;left:100px;top:260px;width:1720px;height:590px;display:flex;align-items:center;gap:60px}
.stage img{object-fit:contain;width:1050px;max-height:585px}
.notes{flex:1}.note{font-size:44px;line-height:1.24;padding:20px 0;border-bottom:2px solid #36586e}
.note b{display:block;font-size:55px;color:#ffcc74;letter-spacing:-1px}
.sub{position:absolute;top:885px;left:0;width:1920px;height:195px;display:flex;align-items:center;justify-content:center;text-align:center;background:#020b13;font:700 52px/1.27 Inter;color:white}
.rule{position:absolute;top:880px;height:5px;background:#76e8ee;width:1920px;left:0;transform-origin:left}
.code{font:46px/1.9 "IBM Plex Mono";color:#c1f3f1;padding:55px;background:#021320;width:930px}
.code strong{color:#ffcc74}.rows{width:1100px}.row{margin:42px 0}.row i{display:block;height:56px;margin-top:18px;transform-origin:left}
"""


def chapter(number, shot):
    key, title, start, end = shot
    duration = round(end - start, 2)
    anim = []

    def grow(id, delay, length):
        anim.append(
            f'tl.fromTo("#{id}",{{scaleX:0}},{{scaleX:1,duration:{length},ease:"none"}},{delay});'
        )

    grow(key + "line", 0, duration)

    def notes(*pairs):
        html = '<div class="notes">'
        for i, (head, desc) in enumerate(pairs):
            id = f"{key}note{i}"
            html += f'<div id="{id}" class="note"><b>{head}</b>{desc}</div>'
            anim.append(
                f'tl.fromTo("#{id}",{{opacity:0,y:12}},{{opacity:1,y:0,duration:.45}},{round(0.25 + i * duration / len(pairs) * 0.78, 2)});'
            )
        return html + "</div>"

    def chart(paths):
        pts = [p for series in paths for p in series]
        xs, ys = zip(*pts)
        aspect = math.cos(math.radians(ys[0]))
        scale = min(925 / (max(xs) - min(xs)) / aspect, 370 / (max(ys) - min(ys)))

        def xy(p):
            return (
                round(530 + (p[0] - (max(xs) + min(xs)) / 2) * scale * aspect, 2),
                round(275 - (p[1] - (max(ys) + min(ys)) / 2) * scale, 2),
            )

        body = '<svg width="1060" height="560" viewBox="0 0 1060 560"><rect width="1060" height="560" fill="#0a293d"/>'
        body += "".join(
            f'<path d="M{x} 78v402" stroke="#204259"/>' for x in range(250, 1060, 100)
        )
        body += "".join(
            f'<path d="M210 {y}h850" stroke="#204259"/>' for y in range(100, 480, 100)
        )
        body += '<g fill="white" font-size="30"><text x="32" y="50">↑ North</text><text x="903" y="528">East →</text></g>'
        for i, series in enumerate(paths):
            color = ["#79edff", "#ffc96a", "#ffabc9"][i]
            coords = [xy(p) for p in series]
            id = key + str(i)
            body += f'<g stroke="{color}" stroke-width="7" fill="none">'
            for j, ((x, y), (u, v)) in enumerate(itertools.pairwise(coords)):
                path = f"{id}p{j}"
                body += f'<path id="{path}" d="M{x} {y}L{u} {v}" stroke-dasharray="{["none", "12 9", "3 4"][i]}"/>'
                at = round(0.5 + j * duration * 0.59 / 24, 3)
                anim.append(
                    f'tl.fromTo("#{path}",{{opacity:0}},{{opacity:1,duration:.11}},{at});'
                )
            x, y = coords[-1]
            body += (
                f'<circle id="{id}end" cx="{x}" cy="{y}" r="12" fill="#082134"/></g>'
            )
            anim.append(
                f'tl.fromTo("#{id}end",{{opacity:0}},{{opacity:1,duration:.2}},{duration * 0.62});'
            )
        x, y = xy(pts[0])
        return (
            body
            + f'<circle cx="{x}" cy="{y}" r="9" fill="white"/><text x="{x}" y="{y + 55}" fill="white" font-size="30">Start</text></svg>'
        )

    img = f'<img src="assets/{key}.png" alt="{title}"/>'
    if key == "question":
        stage = img + notes(
            ("Surface", "Eastward"), ("30 metres", "East, west or neither?")
        )
    if key == "tracks":
        stage = chart([tracks[k] for k in ("0", "10", "30")]) + notes(
            ("— Surface", "41.54 km eastward"),
            ("– – 10 metres", "30.19 km eastward"),
            ("··· 30 metres", "1.43 km westward"),
        )
    if key == "depth":
        stage = img + notes(
            ("Same start", "8 May 2022 · Accra"), ("Fixed depths", "No vertical mixing")
        )
    if key == "code":
        stage = (
            '<div class="code">depths = [0, <strong>10</strong>, 30]<br>for depth in depths:<br>&nbsp;&nbsp;print(drift(depth))</div>'
            + notes(
                ("One loop", "Three releases"), ("Positive change", "East of the start")
            )
        )
    if key == "buoy":
        stage = img + notes(
            ("21 May 2022", "Off Ghana"), ("One starting point", "NOAA buoy and model")
        )
    if key == "compare":
        stage = chart([[f[k] for f in obs] for k in ("observed", "model")]) + notes(
            ("Solid line", "Observed buoy"),
            ("Dashed line", "HYCOM currents"),
            ("16.95 km", "Gap after 24 hours"),
        )
    if key == "error":
        stage = '<div class="rows">'
        for i, (label, val, color) in enumerate(
            [
                ("Staying at the start", 41.04, "#f0f6ff"),
                ("Following the current", 16.95, "#ffcc74"),
            ]
        ):
            stage += f'<div class="row">{label} · {val} km<i id="bar{i}" style="background:{color};width:{val * 24}px"></i></div>'
            grow(f"bar{i}", 0.25 + i * 4, 0.9)
        stage += "</div>" + notes(
            ("One case", "A smaller miss"), ("Missing drogue", "Wind may matter")
        )
    if key == "finish":
        stage = chart([tracks["0"], tracks["10"], tracks["30"]]) + notes(
            ("Predict", "Choose a new release"),
            ("Compare", "Swap results"),
            ("Discuss", "How could you check?"),
        )
    page = f'<div class="mast"><span>GUINEA DRIFT</span><span>FIELD LAB &nbsp; / &nbsp; {number:02} OF 08</span></div><div class="heading">{title}</div><div class="stage">{stage}</div><div id="{key}line" class="rule"></div>'
    for i, (a, b, lines) in enumerate(cues):
        if start <= a < end:
            page += f'<div class="clip sub" id="cue{i}" data-start="{round(a - start, 2)}" data-duration="{round(b - a, 2)}" data-track-index="2"><div>{"<br>".join(map(escape, lines))}</div></div>'
    Path(
        f"compositions/{key}.html"
    ).write_text(f"""<template><div id="root" class="page" data-composition-id="{key}" data-width="1920" data-height="1080">{page}</div>
<script>(()=>{{const tl=gsap.timeline({{paused:true}});
{chr(10).join(anim)}
window.__timelines["{key}"]=tl;}})()</script></template>""")
    return f'<div class="clip" id="{key}" data-start="{start}" data-duration="{duration}" data-track-index="1" data-composition-id="{key}" data-composition-src="compositions/{key}.html" data-width="1920" data-height="1080"></div>'


hosts = [chapter(n, shot) for n, shot in enumerate(shots, 1)]
total = shots[-1][-1]
Path(
    "index.html"
).write_text(f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Which way will it go?</title><script src="assets/gsap.min.js"></script><style>{styles}</style></head>
<body><div id="root" data-composition-id="main" data-width="1920" data-height="1080" data-duration="{total}" data-start="0">
{chr(10).join(hosts)}
<audio class="clip" id="mix" data-start="0" data-duration="{total}" data-track-index="0" src="assets/sound.wav"></audio></div>
<script>window.__timelines=window.__timelines||{{}};window.__timelines.main=gsap.timeline({{paused:true}});</script></body></html>""")
