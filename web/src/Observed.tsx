import { useState } from "react";
import "./observed.css";
interface Sample {
  hour: number;
  observed: number[];
  model: number[];
  errorKm: number;
  baselineKm: number;
  cloud: number[][];
}
interface Case {
  frames: Sample[];
  id: string;
  start: string;
  depth: number;
  url: string;
  source: string;
  note: string;
}
export function Observed({ data }: { data: Case }) {
  const { frames } = data;
  const [index, setIndex] = useState(frames.length - 1);
  const current = frames[index];
  const history = frames.slice(0, index + 1);
  const [lon, lat] = frames[0].observed;
  const local = ([x, y]: number[]) => [
    (x - lon) * 111.2 * Math.cos((lat * Math.PI) / 180),
    (y - lat) * 111.2,
  ];
  const all = frames
    .flatMap((f) => [f.observed, f.model, ...f.cloud])
    .map(local);
  const xs = all.map((p) => p[0]),
    ys = all.map((p) => p[1]);
  const east = Math.max(...xs),
    west = Math.min(...xs),
    north = Math.max(...ys),
    south = Math.min(...ys);
  const scale = Math.min(
    600 / Math.max(east - west, 1),
    300 / Math.max(north - south, 1),
  );
  function point(p: number[]) {
    const [x, y] = local(p);
    return [
      350 + (x - (east + west) / 2) * scale,
      200 - (y - (north + south) / 2) * scale,
    ];
  }
  const span = 10 ** Math.floor(Math.log10(150 / scale));
  const peak = Math.max(1, ...frames.flatMap((f) => [f.errorKm, f.baselineKm]));
  return (
    <div className="observed">
      <h2>Can the model follow a real drifter?</h2>
      <p>
        <a href={data.url}>NOAA drifter {data.id}</a> ·{" "}
        {data.start.replace("T", " ").slice(0, 16)} UTC · {data.source} ·{" "}
        {data.depth} m
      </p>
      <div className="comparison">
        <div>
          <svg
            viewBox="0 0 700 400"
            role="img"
            aria-label="Observed and simulated tracks in a local projection, north up"
          >
            <defs>
              <pattern
                id="seaGrid"
                width="50"
                height="50"
                patternUnits="userSpaceOnUse"
              >
                <path d="M50 0H0V50" stroke="#234359" fill="none" />
              </pattern>
            </defs>
            <rect width="700" height="400" fill="url(#seaGrid)" />
            <g fill="#edf9ff" fontSize="18">
              <text x="20" y="32">
                ↑ N
              </text>
              <text x="20" y="373">
                ≈ {span} km
              </text>
              <path
                d={"M20 384h" + span * scale}
                stroke="white"
                strokeWidth="3"
              />
            </g>
            {current.cloud.map((p, i) => (
              <circle
                key={i}
                cx={point(p)[0]}
                cy={point(p)[1]}
                r="4"
                fill="#ffbf58"
                opacity=".42"
              />
            ))}
            {(["observed", "model"] as const).map((key, i) => {
              const [x, y] = point(current[key]);
              return (
                <g
                  key={key}
                  stroke={i ? "#ffbf58" : "#73edff"}
                  strokeWidth="4"
                  fill="#061726"
                >
                  <polyline
                    points={history
                      .map((f) => point(f[key]).join(","))
                      .join(" ")}
                    fill="none"
                    strokeDasharray={i ? "10 6" : undefined}
                  />
                  {i ? (
                    <rect x={x - 7} y={y - 7} width="14" height="14" />
                  ) : (
                    <circle cx={x} cy={y} r="8" />
                  )}
                </g>
              );
            })}
            <text
              x={point(frames[0].observed)[0]}
              y={point(frames[0].observed)[1] - 16}
              textAnchor="middle"
              fill="white"
              fontSize="17"
            >
              Start
            </text>
          </svg>
          <p>○ Solid line · Observed &nbsp; □ Dashed line · Model</p>
          <p>Dots show simulated spread at the selected hour.</p>
        </div>
        <div>
          <h3>Distance from observation</h3>
          <p>Model separation</p>
          <output aria-label="Model separation">
            {current.errorKm.toFixed(2)} km
          </output>
          <p>Stationary baseline</p>
          <output aria-label="Stationary baseline">
            {current.baselineKm.toFixed(2)} km
          </output>
          <svg
            viewBox="0 0 340 160"
            role="img"
            aria-label="Separation over 24 hours. Solid line for model, dashed for stationary baseline."
          >
            <path d="M32 15V130H318" fill="none" stroke="#96abb7" />
            {(["errorKm", "baselineKm"] as const).map((key, i) => (
              <polyline
                key={key}
                fill="none"
                stroke={i ? "white" : "#ffbf58"}
                strokeWidth="3"
                strokeDasharray={i ? "6 5" : undefined}
                points={frames
                  .map((f) =>
                    [32 + f.hour * 11.8, 130 - (f[key] / peak) * 100].join(","),
                  )
                  .join(" ")}
              />
            ))}
            <path
              d={"M" + (32 + current.hour * 11.8) + " 22v108"}
              stroke="#73edff"
              strokeWidth="2"
            />
            <g fill="white" fontSize="14">
              <text x="5" y="16">
                {peak.toFixed(1)} km
              </text>
              <text x="20" y="149">
                0 h
              </text>
              <text x="291" y="149">
                24 h
              </text>
            </g>
          </svg>
          <p>Solid · Model &nbsp; Dashed · Staying at release</p>
        </div>
      </div>
      <label>
        Hour {current.hour} of 24
        <input
          type="range"
          min="0"
          max={frames.length - 1}
          value={index}
          onChange={(e) => setIndex(+e.target.value)}
        />
      </label>
      <p>{data.note}</p>
      <p>When does the model beat staying at the start?</p>
      <details>
        <summary>Hourly positions and distances</summary>
        <table>
          <caption>Longitude and latitude in degrees, distances in km</caption>
          <thead>
            <tr>
              {["Hour", "Observed", "Model", "Error", "Stationary"].map((s) => (
                <th key={s}>{s}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {frames.map((f) => (
              <tr key={f.hour}>
                <td>{f.hour}</td>
                {[f.observed, f.model].map((p, i) => (
                  <td key={i}>{p.map((n) => n.toFixed(4)).join(", ")}</td>
                ))}
                <td>{f.errorKm.toFixed(2)}</td>
                <td>{f.baselineKm.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
