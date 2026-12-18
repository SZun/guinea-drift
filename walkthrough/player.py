"""Package a local keyboard-operable player and a descriptive transcript."""

import json
import zipfile
from html import escape
from pathlib import Path

shots, cues = json.loads(Path("timing.json").read_text())
from story import chapters

details = [c[2] for c in chapters]
folder = Path("renders")
html = """<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Guinea Drift · Ocean transport lab</title>
<style>body{margin:auto;max-width:60rem;padding:1rem;background:#061b2b;color:white;font:1.1rem/1.55 system-ui}video{width:100%;display:block;background:#020b13}h1{margin:0;color:#ffcb05;letter-spacing:-.04em}
nav{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr));gap:.3rem}
nav button{font-size:1rem;display:flex;gap:.65rem;align-items:center;background:#00274c;padding:.65rem;min-height:44px;color:white;text-decoration:none}
nav button:hover{background:#144468}nav span{font:1rem monospace;color:#ffcb05}
button,a{color:#b5e5ff}button{background:none;border:0;text-align:left;padding:.4rem 0;cursor:pointer;font:inherit;text-decoration:underline}button:focus-visible,video:focus-visible,a:focus-visible{outline:3px solid #ffcb05}section{max-width:43rem;border-top:1px solid #416476;margin-top:1.5rem}strong{color:#ffcb05}</style>
<main><h1>Guinea Drift</h1>
<p>Ocean transport lab · DURATION · English narration describes the charts. Captions are always visible.</p>
<video controls playsinline preload="metadata" tabindex="0" aria-label="Guinea Drift classroom film" src="Walkthrough.mp4"></video>
<div id="paused-line" style="min-height:1.6em;text-align:center;color:#ffdf60"></div>
<p>Focus the video and press Space to play or pause. Select a chapter heading to seek. <a href="Transcript.txt">Read the text transcript</a> or <a href="Walkthrough.vtt" download>download captions</a>.</p>"""
html = html.replace("DURATION", f"{shots[-1][-1] // 60} min {shots[-1][-1] % 60} s")
html += '<nav aria-label="Chapters">'
for _, title, start, _ in shots:
    stamp = f"{int(start) // 60}:{int(start) % 60:02}"
    html += f'<button data-time="{start}"><span>{stamp}</span>{escape(title)}</button>'
html += "</nav>"
plain = ["Guinea Drift — Ocean transport lab", "Descriptive transcript · English"]
for (key, title, start, end), detail in zip(shots, details, strict=True):
    label = f"{int(start) // 60}:{int(start) % 60:02}"
    plain += ["", label + "  " + title, "Visual description — " + detail]
    html += f'<section><h2><button data-time="{start}">{escape(title)}</button> <small>{label}</small></h2><p><strong>Visual description</strong> — {escape(detail)}</p>'
    for a, b, lines in cues:
        if start <= a < end:
            line = " ".join(lines).replace("- ", "-")
            plain.append(line)
            html += f'<p data-from="{a}" data-to="{b}">{escape(line)}</p>'
    html += "</section>"
html += """</main><script>
const v=document.querySelector("video");
const pausedLine=document.querySelector("#paused-line");
const captions=[...document.querySelectorAll("p[data-from]")];
function updatePausedLine(){
  const cue=captions.find(p=>+p.dataset.from<=v.currentTime && v.currentTime<+p.dataset.to);
  pausedLine.textContent=v.paused && cue ? cue.textContent : "";
}
for(const event of ["loadedmetadata","pause","play","seeked","seeking"]) v.addEventListener(event,updatePausedLine);
for(const b of document.querySelectorAll("button[data-time]")) b.onclick=()=>{
  v.currentTime=Number(b.dataset.time);
  v.focus();
};
</script></html>"""
(folder / "Watch.html").write_text(html)
(folder / "Transcript.txt").write_text("\n".join(plain) + "\n")
with zipfile.ZipFile(folder / "Guinea-Drift-Walkthrough.zip", "w") as package:
    for name in ["Watch.html", "Transcript.txt", "Walkthrough.vtt", "Walkthrough.mp4"]:
        package.write(folder / name, name)
