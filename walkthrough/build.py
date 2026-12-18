"""Compose the production app recordings and measured pointer positions."""

import json
from html import escape
from pathlib import Path

shots, cues = json.loads(Path("timing.json").read_text())
targets = json.loads(Path("targets.json").read_text())
styles = """
body{margin:0;background:#00172f;color:white}
.page,.screen,.cue,.viewport,.camera,.pointer,.progress{position:absolute;top:0;left:0}
.page{width:1920px;height:1080px;background:#00172f;overflow:hidden}
.viewport{width:1920px;height:900px;overflow:hidden}
.camera,.screen{width:1280px;transform-origin:0 0}
.pointer{z-index:10;overflow:visible}
.progress{top:894px;width:1920px;height:6px;background:#ffcb05;transform-origin:0 0}
.cue{top:900px;width:1920px;height:180px;display:flex;align-items:center;justify-content:center;text-align:center;font:bold 50px/1.18 Arial,sans-serif}
"""


def chapter(shot):
    key, _, start, end = shot
    duration = round(end - start, 3)
    events = []
    anim = []

    def at(t):
        assert start <= t <= end
        return round(t - start, 4)

    def frame(t, name):
        assert Path(f"assets/{name}.png").exists(), name
        events.append((at(t), name))

    def move(item, t, d, **kw):
        options = json.dumps(dict(kw, duration=d, ease="power2.inOut"))
        anim.append(f'tl.to("#{key}-{item}",{options},{at(t)});')

    def cam(t, d, s, x, y):
        move("camera", t, d, scale=s, x=x, y=y)

    def point(t, d, target):
        x, y = targets[target][:2] if isinstance(target, str) else target
        move("pointer", t, d, x=x, y=y)

    def drag(name, first, last, t, length, prefix):
        x, y, w, _ = targets[name]
        for i in range(abs(last - first) + 1):
            h = first + i * (1 if last > first else -1)
            time = t + length * i / abs(last - first)
            frame(time, prefix + str(h))
            point(time, 0, (round(x + (h / 24 - 0.5) * (w - 18)), y))

    if key == "map":
        frame(start, "map")
        cam(start, 0, 1.5, 0, 0)
        point(start, 0, (563, 327))
        point(4, 0.95, "play")
        for i in range(25):
            frame(5.35 + i * 0.315, f"map{i}")
        point(5.6, 1, (610, 363))
        cam(6, 2, 2.15, -450, -175)
        cam(12, 2, 1.5, 0, 0)
    elif key == "question":
        frame(start, "map24")
        cam(start, 0, 1.5, 0, 0)
        point(start, 0, (610, 363))
        point(15.6, 0.85, "field")
        frame(16.8, "question")
        cam(16.8, 0, 1.65, -96, -336)
        point(16.8, 0, (404, 494))
        point(20.7, 0.85, "east")
        frame(21.8, "guess")
        point(23.3, 0.9, "run")
    elif key == "depth":
        frame(start, "result")
        cam(start, 0, 1.68, -100, -200)
        point(start, 0, "run")
        point(25.3, 1, (768, 600))
        drag("depth", 24, 1, 26.5, 1.9, "depth")
        drag("depth", 1, 24, 29, 8.9, "depth")
        cam(30, 2, 2.45, -185, -686)
        point(38.5, 1, (402, 562))
    elif key == "west":
        frame(start, "depth24")
        cam(start, 0, 2.45, -185, -686)
        point(start, 0, (402, 562))
        cam(41.2, 1.7, 3.7, -300, -1330)
        point(41.5, 1.6, (148, 558))
        cam(45.8, 2.1, 1.66, -105, -190)
        point(47.6, 1.3, "longitude")
        point(51.7, 1.3, "real")
    elif key == "buoy":
        frame(start, "depth24")
        cam(start, 0, 1.66, -105, -190)
        point(start, 0, "real")
        frame(54.6, "case")
        cam(54.6, 0, 1.6, -64, -50)
        point(55.2, 1.6, (556, 389))
        cam(57.4, 2, 1.64, -75, -390)
        point(59, 1.5, (1164, 745))
        drag("hour", 24, 0, 60.7, 2.8, "hour")
    elif key == "paths":
        cam(start, 0, 1.64, -75, -390)
        drag("hour", 0, 6, start, 1.55, "hour")
        drag("hour", 7, 24, 69, 7.35, "hour")
        cam(69, 1.7, 2.32, -350, -672)
        cam(75, 1.6, 1.64, -75, -390)
        point(76.8, 1.3, (824, 353))
    elif key == "baseline":
        frame(start, "hour24")
        cam(start, 0, 1.64, -75, -390)
        point(start, 0, (824, 353))
        cam(81.3, 1.7, 2.55, -1210, -587)
        point(83, 1.1, (825, 460))
        cam(89, 1.8, 1.7, -135, -531)
        point(90, 1.2, (290, 805))
        cam(96, 2, 1.6, -64, -50)
        point(96.8, 1.6, "lesson")
    else:
        frame(start, "hour24")
        cam(start, 0, 1.6, -64, -50)
        point(start, 0, "lesson")
        frame(99.5, "link")
        cam(99.5, 0, 1.66, -99, -493)
        point(99.5, 0, (546, 526))
        point(99.7, 1.6, "download")
        point(102.7, 1.3, (827, 483))
        point(107, 1.45, "reset")
        frame(108.9, "again")
        cam(108.9, 0, 1.65, -96, -336)
        point(109.2, 1.3, (388, 556))

    def clip(i, cls, track, a, b, content):
        assert a < b
        return f'<{content[0]} class="clip {cls}" id="{key}-{cls}{i}" data-track-index="{track}" data-start="{a}" data-duration="{round(b - a, 4)}" {content[1]}'

    images = "".join(
        clip(
            i,
            "screen",
            0,
            a,
            b,
            ("img", f'data-layout-allow-overflow src="assets/{name}.png" alt="">'),
        )
        for i, ((a, name), (b, _)) in enumerate(
            zip(events, events[1:] + [(duration, None)])
        )
    )
    captions = "".join(
        clip(
            i,
            "cue",
            2,
            at(a),
            at(b),
            ("div", ">" + "<br>".join(map(escape, lines)) + "</div>"),
        )
        for i, (a, b, lines) in enumerate(cues)
        if start <= a < end
    )
    anim.append(
        f'tl.fromTo("#{key}-bar",{{scaleX:{start / total}}},{{scaleX:{end / total},duration:{duration},ease:"none"}},0);'
    )
    page = f"""<div class="viewport"><div class="camera" id="{key}-camera" data-layout-allow-overflow>{images}
<svg class="pointer" id="{key}-pointer" width="32" height="32"><circle r="16" fill="#ffcb05" fill-opacity=".5" stroke="#00274c"/><path d="M0 0L4 24L10 18L16 29L21 26L15 15L24 14Z" stroke="#00274c" stroke-width="2" fill="white"/></svg></div></div>
<div class="progress" id="{key}-bar"></div>{captions}"""
    Path(
        f"compositions/{key}.html"
    ).write_text(f"""<template><div id="root" class="page" data-composition-id="{key}" data-width="1920" data-height="1080">{page}</div>
<script>(()=>{{const tl=gsap.timeline({{paused:true}});
{chr(10).join(anim)}
window.__timelines["{key}"]=tl;}})()</script></template>""")
    return f'<div class="clip" id="{key}" data-start="{start}" data-duration="{duration}" data-track-index="1" data-composition-id="{key}" data-composition-src="compositions/{key}.html" data-width="1920" data-height="1080"></div>'


total = shots[-1][-1]
hosts = [chapter(shot) for shot in shots]
Path(
    "index.html"
).write_text(f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Which way will it go?</title><script src="assets/gsap.min.js"></script><style>{styles}</style></head>
<body><div id="root" data-composition-id="main" data-width="1920" data-height="1080" data-duration="{total}" data-start="0">
{chr(10).join(hosts)}
<audio class="clip" id="mix" data-start="0" data-duration="{total}" data-track-index="0" src="assets/sound.wav"></audio></div>
<script>window.__timelines=window.__timelines||{{}};window.__timelines.main=gsap.timeline({{paused:true}});</script></body></html>""")
