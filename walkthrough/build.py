"""Compose the production app recordings and measured pointer positions."""

import json
from html import escape
from pathlib import Path

shots, cues = json.loads(Path("timing.json").read_text())
targets = json.loads(Path("targets.json").read_text())
targets.update(json.loads(Path("assets/editor-targets.json").read_text()))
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

    # Cut on the spoken cue. Move from the complete workspace to the relevant panel.
    beats = [
        a for a, _, lines in cues if start <= a < end and not lines[0].startswith("[")
    ]
    full = (1.5, 0, 0)
    left = (2.15, 0, -320)
    centre = (2.15, -409, -216)

    def show(t, image, view=full, target=(635, 320), transition=0):
        frame(t, image)
        cam(t, transition, *view)
        point(t, transition, target)

    if key == "map":
        show(start, "map", full, (580, 346))
        point(beats[1] - 0.9, 0.95, "play")
        for i in range(25):
            frame(beats[1] + 0.3 + i * 0.305, f"map{i}")
        point(beats[1] + 0.45, 1, (566, 352))
        cam(beats[2] - 0.8, 1.4, 2.02, -376, -146)
        point(beats[2], 2.5, (718, 325))
        cam(beats[3] - 1.6, 1.15, *full)
        point(beats[3] - 1.5, 1.3, (1248, 31))
        show(beats[3], "present", full, (575, 190))
        point(beats[3] + 0.4, 1.8, (397, 261))
    elif key == "layers":
        show(start, "home", full, (750, 315))
        point(start + 0.6, 1.2, (318, 94))
        show(beats[1], "layerMenu", (2.11, -476, -79), (388, 165), 0.75)
        point(beats[1] + 1.7, 1, (423, 379))
        show(beats[2], "density", full, (656, 308), 0.7)
        cam(beats[2] + 0.9, 1.6, 2.39, -621, -259)
        cam(beats[3], 1.5, *full)
        point(end - 1.65, 1.2, (264, 31))
    elif key == "research":
        show(start, "researchHome", full, (268, 31))
        cam(start + 1, 1.3, *left)
        point(start + 0.6, 1.4, (148, 240))
        point(beats[1], 1.3, (119, 425))
        cam(beats[2] - 1.5, 1.45, *full)
        show(beats[2], "method", full, (1114, 140), 0.6)
        cam(beats[2] + 0.6, 1.4, 2.7, -1536, -237)
    elif key == "checks":
        show(start, "checks", (2.7, -1536, -364), (1130, 209))
        point(start + 0.5, 1.7, (1155, 344))
        show(beats[1], "covariance", (2.6, -1408, -603), (1141, 342))
        point(beats[1] + 1, 1.4, (1131, 442))
        show(beats[2], "sample", (2.6, -1408, -699), (1144, 508), 0.7)
        cam(end - 1.4, 1.3, *full)
    elif key == "compare":
        show(start, "pin", full, (1132, 379))
        cam(start + 0.35, 1.1, 2.15, -832, -279)
        cam(beats[1] - 1.25, 1.17, *full)
        show(beats[1], "settings", left, (185, 288), 0.7)
        point(beats[2] - 1.3, 0.93, (121, 523))
        show(beats[2], "mixed", full, (725, 357), 0.65)
        show(beats[3], "comparison", (2.3, -1024, -296), (1134, 405), 1.1)
        cam(end - 1.45, 1.28, *full)
    elif key == "debris":
        show(start, "sources", full, (372, 30))
        cam(start + 0.48, 1.3, 2.3, 0, -250)
        point(start + 0.3, 1.2, (48, 323))
        show(beats[1], "wind", left, (180, 308), 0.7)
        point(beats[1] + 1, 1, (100, 416))
        point(beats[2] - 1, 0.8, (133, 498))
        show(beats[2], "early", full, (367, 527), 0.6)
        for i in range(4, 25, 4):
            frame(beats[2] + i * 0.12, "batch" + str(i))
        point(beats[2] + 0.72, 2.1, (919, 532))
        cam(beats[3], 1.25, 2.6, -1408, -135)
        point(beats[3], 1.5, (1154, 219))
        cam(end - 1.3, 1.2, *full)
    elif key == "larvae":
        show(start, "biology", full, (374, 30))
        point(start + 0.3, 1, (72, 340))
        cam(start + 0.25, 1.15, *left)
        show(beats[1], "connect", full, (629, 351), 0.65)
        cam(beats[1] + 0.9, 1.32, 2.56, -1356, -112)
        point(beats[1] + 0.8, 1.6, (1101, 201))
        point(beats[2], 1, (1101, 229))
        cam(beats[2] + 1.4, 1.57, *full)
    elif key == "ensemble":
        show(start, "factors", full, (375, 30))
        cam(start + 0.25, 1.2, *left)
        point(start + 0.3, 1.2, (90, 402))
        show(beats[1], "members", full, (705, 312), 0.75)
        cam(beats[1] + 1, 1.45, 2.35, -942, -222)
        cam(beats[2], 1.3, 2.65, -1472, -95)
        point(beats[2], 1.3, (1130, 180))
        cam(end - 1.45, 1.2, *full)
    elif key == "exchange":
        show(start, "files", full, (1103, 266))
        cam(start + 0.15, 1.28, 2.8, -1664, -494)
        point(start + 0.7, 1.3, (1181, 332))
        show(beats[1], "json", (2.8, -1664, -494), (1101, 294), 0.45)
        point(beats[1] + 0.6, 0.8, (1102, 402))
        show(beats[1] + 1.8, "restore", full, (1102, 155), 0.68)
        frame(beats[1] + 2.65, "restored")
    elif key == "roms":
        show(start, "pythonMenu", full, "openPython")
        show(start + 1.0, "original", (1.9, -255, -136), "romsTab", 0.6)
        show(start + 2.3, "command", (1.94, -280, -321), (352, 393), 0.6)
        point(beats[1] + 0.3, 0.85, "convert")
        show(beats[1] + 1.8, "converted", (2.35, -488, -596), "downloadRoms", 0.7)
    elif key == "lessons":
        show(start, "guide", centre, (735, 214))
        show(beats[1], "discuss", centre, (604, 393), 0.75)
        point(beats[2] - 0.9, 0.7, (639, 437))
        show(beats[2], "loaded", full, (120, 523), 0.5)
        frame(beats[2] + 1.1, "exercise")
        point(beats[2] + 1.1, 1.4, (1121, 218))
        show(beats[3], "experiment20", (2.22, -922, -122), (1157, 239), 0.87)
        frame(beats[3] + 2.1, "testResult")
        point(beats[3] + 2.1, 0.55, (1143, 365))
    elif key == "tide":
        show(start, "tide0", centre, (461, 436))
        for i in range(2, 25, 2):
            t = (start + 1.35 if i <= 12 else beats[1] + 0.4) + ((i - 2) % 12) * 0.18
            frame(t, "tide" + str(i))
            point(t, 0, (461 + i * 7.6, 436))
    elif key == "question":
        show(start, "home", full, (692, 318))
        point(start + 0.95, 1.15, "field")
        show(start + 2.6, "question", (1.65, -96, -336), (433, 476))
        point(beats[1] + 0.33, 1.35, "east")
        frame(beats[1] + 2.04, "guess")
        point(end - 1.4, 1, "run")
    elif key == "depth":
        show(start, "result", (1.68, -100, -200), "run")
        drag("depth", 24, 1, start + 0.75, 1.4, "depth")
        drag("depth", 1, 24, beats[1] - 0.55, 4.05, "depth")
        cam(beats[1] - 0.9, 1.5, 2.45, -185, -686)
        cam(beats[2], 1.41, 3.7, -300, -1330)
        point(beats[2], 1.2, (148, 559))
        cam(end - 1.65, 1.37, 1.66, -105, -190)
    elif key == "buoy":
        show(start, "depth24", (1.66, -105, -190), (150, 556))
        point(start + 0.13, 0.94, "real")
        show(start + 1.37, "case", (1.64, -75, -390), (524, 397))
        point(beats[1] - 0.5, 0.97, (1164, 745))
        drag("hour", 24, 0, beats[1] + 0.7, 2.55, "hour")
    elif key == "paths":
        cam(start, 0, 1.64, -75, -390)
        drag("hour", 0, 6, start, 1.1, "hour")
        drag("hour", 7, 24, beats[1], beats[2] - beats[1] - 0.24, "hour")
        cam(beats[1], 1, 2.18, -343, -590)
        cam(beats[2] - 0.5, 1.2, 1.64, -75, -390)
        point(beats[2] + 0.5, 0.95, (824, 353))
        cam(beats[3] - 0.15, 1.15, 2.42, -1170, -566)
        point(beats[3], 0.9, (825, 460))
        cam(beats[4] - 0.6, 1.15, 1.7, -135, -531)
        point(beats[4], 1.1, (283, 807))
        cam(end - 1.5, 1.35, 1.6, -64, -50)
        point(end - 1.4, 1.28, "lesson")
    elif key == "python":
        code = (2.33, -500, -642)
        output = (3.45, -746, -1518)
        show(start, "pythonMenu", full, "openPython")
        show(start + 1.1, "original", (1.95, -288, -201), (493, 220), 0.6)
        cam(start + 2.15, 0.95, *code)
        point(start + 2.2, 0.8, (450, 335))
        for i in range(4):
            frame(beats[1] + 0.21 + i * 0.15, "insert" + str(i))
        point(beats[1] + 0.96, 0.8, "execute")
        frame(beats[1] + 1.94, "editedRunBusy")
        cam(beats[1] + 1.98, 0.83, *output)
        frame(beats[2] - 0.15, "editedRun")
        point(beats[2], 1.4, (480, 668))
        cam(beats[3] - 0.6, 0.8, *code)
        point(beats[3] - 0.6, 0.8, (368, 311))
        frame(beats[3] + 0.4, "selectHours")
        frame(beats[3] + 1.1, "firstHourDigit")
        frame(beats[3] + 1.33, "shorter")
        point(beats[3] + 1.35, 1.15, "execute")
        frame(beats[3] + 2.75, "shorterRunBusy")
        cam(beats[3] + 2.83, 1.0, *output)
        frame(beats[4] - 0.4, "shorterRun")
        point(beats[4] - 0.36, 1.1, (480, 668))
        show(end - 2.26, "home", full, (714, 337))
    else:
        raise ValueError(key)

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
