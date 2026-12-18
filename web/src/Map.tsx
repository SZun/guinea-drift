import { markerLayers } from "./MarkerLayers";
import { useLayers } from "./ChartLayers";
import { useRef, useEffect, useState, useLayoutEffect } from "react";
import { Crosshair, Plus, Minus, ScanSearch, Globe2 } from "lucide-react";
import "./map.css";
import type { Frame } from "./types";

type Point = [number, number];
interface Props {
  comparison?: Frame;
  second?: Point;
  habitats?: [number, number, number][];
  sourceIds?: number[];
  memberIds?: number[];
  frame: Frame | undefined;
  history: Frame[];
  bounds: number[];
  release: Point;
  onRelease: (lon: number, lat: number) => void;
}

// Natural Earth 1:10m Populated Places, simple point coordinates.
// https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-populated-places/
const places: [string, number, number][] = [
  ["Accra", -0.218662, 5.55198],
  ["Lomé", 1.220811, 6.133883],
  ["Cotonou", 2.404355, 6.36298],
  ["Lagos", 3.389585, 6.445208],
  ["Port Harcourt", 7.008055, 4.811948],
  ["Douala", 9.708045, 4.062356],
  ["Cape Coast", -1.249986, 5.110372],
  ["Tema", 0.010015, 5.640365],
  ["Winneba", -0.63005, 5.350434],
  ["Sekondi", -1.704015, 4.943276],
  ["Calabar", 8.330024, 4.960407],
  ["Warri", 5.76, 5.519959],
];
function Shoreline({ transform }: { transform: string }) {
  const [land, setLand] = useState<string>();
  useEffect(() => {
    let subscribed = true;
    fetch("/land.geojson")
      .then((response) => response.json())
      .then(
        (payload: { features: { geometry: { coordinates: Point[][] } }[] }) => {
          const path = payload.features
            .flatMap((feature) => feature.geometry.coordinates)
            .map((ring) => "M" + ring.join("L") + "Z")
            .join("");
          if (subscribed) setLand(path);
        },
      )
      .catch(() => {
        if (subscribed) setLand("");
      });
    return () => {
      subscribed = false;
    };
  }, []);
  if (land === "")
    return (
      <text role="alert" x="20" y="60">
        Shoreline unavailable
      </text>
    );
  return land ? (
    <path
      aria-label="Natural Earth shoreline"
      d={land}
      transform={transform}
      fillRule="evenodd"
      vectorEffect="non-scaling-stroke"
      fill="#426775"
      stroke="#9bbec2"
      strokeWidth="1.5"
    />
  ) : null;
}

function ticks(center: number, span: number, scale: number) {
  const delta =
    [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5].find((d) => d * scale > 92) ?? 5;
  const start = Math.ceil((center - span / 2 / scale) / delta);
  return Array.from({ length: Math.ceil(span / (delta * scale)) }, (_, index) =>
    Number(((start + index) * delta).toFixed(2)),
  );
}
function signed(n: number) {
  return n.toFixed(2).replace("-", "−");
}

export default function Map({
  release,
  onRelease,
  bounds,
  frame,
  history,
  comparison,
  second,
  habitats = [],
  sourceIds = [],
  memberIds = [],
}: Props) {
  const layers = useLayers(frame);
  const [west, south, east, north] = bounds;
  const container = useRef<HTMLDivElement>(null);
  const [[width, height], setSize] = useState<Point>([800, 500]);
  useLayoutEffect(() => {
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width && height) setSize([width, height]);
    });
    observer.observe(container.current!);
    return () => observer.disconnect();
  }, []);
  const [[dx, dy], setOffset] = useState<Point>([0, 0]);
  // A numeric field can temporarily contain a pole or an out-of-domain value.
  // Keep the chart projection in the current grid until the edit is valid.
  const anchorLon =
    release[0] >= west && release[0] <= east ? release[0] : (west + east) / 2;
  const anchorLat =
    release[1] >= south && release[1] <= north
      ? release[1]
      : (south + north) / 2;
  const valid = release[0] === anchorLon && release[1] === anchorLat;
  const cx = anchorLon + dx,
    cy = anchorLat + dy;
  const [zoom, setZoom] = useState(1);
  const base = Math.min(height / 1.5, width / 2);
  const fit =
    (Math.min(width / (east - west), height / (north - south)) * 0.88) / base;
  const sy = base * zoom,
    sx = sy * Math.cos((anchorLat * Math.PI) / 180);
  const X = (lon: number) => width / 2 + (lon - cx) * sx;
  const Y = (lat: number) => height / 2 - (lat - cy) * sy;
  const markers = markerLayers(frame, comparison, sourceIds, memberIds, X, Y);
  const km =
    [100, 50, 20, 10, 5, 2, 1, 0.5, 0.2].find((d) => (d * sy) / 111.2 <= 96) ??
    0.1;
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const el = canvas.current;
    if (!frame || !el || typeof CanvasRenderingContext2D === "undefined")
      return;
    const ratio = window.devicePixelRatio || 1;
    el.width = Math.round(width * ratio);
    el.height = Math.round(height * ratio);
    const ctx = el.getContext("2d");
    if (!ctx) return;
    ctx.scale(ratio, ratio);
    ctx.globalAlpha = 0.76;
    frame.lon.forEach((lon, i) => {
      if (frame.status[i] !== "active") return;
      ctx.fillStyle = markers.color(i);
      ctx.beginPath();
      ctx.arc(
        X(lon),
        Y(frame.lat[i]),
        frame.lon.length < 100 ? 3 : 1.7,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    });
  });
  const drag = useRef<{ x: number; y: number; dx: number; dy: number } | null>(
    null,
  );
  const occupied = new Set<string>();
  const moved = useRef(false);
  return (
    <div className="chart" data-chart="" ref={container}>
      <svg
        width="100%"
        height="100%"
        role="img"
        aria-label="Gulf of Guinea release chart"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture?.(event.pointerId);
          drag.current = { x: event.clientX, y: event.clientY, dx, dy };
          moved.current = false;
        }}
        onPointerMove={(event) => {
          const start = drag.current;
          if (!start) return;
          const x = event.clientX - start.x,
            y = event.clientY - start.y;
          if (Math.hypot(x, y) < 4 && !moved.current) return;
          moved.current = true;
          setOffset([
            Math.max(
              west - anchorLon,
              Math.min(east - anchorLon, start.dx - x / sx),
            ),
            Math.max(
              south - anchorLat,
              Math.min(north - anchorLat, start.dy + y / sy),
            ),
          ]);
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onClick={(event) => {
          if (moved.current) {
            moved.current = false;
            return;
          }
          const rect = event.currentTarget.getBoundingClientRect();
          const lon = cx + (event.clientX - rect.left - width / 2) / sx;
          const lat = cy - (event.clientY - rect.top - height / 2) / sy;
          if (lon >= west && lon <= east && lat >= south && lat <= north)
            onRelease(lon, lat);
        }}
      >
        <Shoreline
          transform={`translate(${width / 2 - cx * sx},${height / 2 + cy * sy}) scale(${sx},${-sy})`}
        />
        <g className="graticule">
          {ticks(cx, width, sx).map((lon) => (
            <g key={lon} transform={`translate(${X(lon)} 0)`}>
              <path d={`M0 0V${height}`} />
              <text x={5} y={19}>
                {Math.abs(lon)}°{lon < 0 ? "W" : lon > 0 ? "E" : ""}
              </text>
            </g>
          ))}
          {ticks(cy, height, sy)
            .filter((lat) => Y(lat) > 20 && Y(lat) < height - 43)
            .map((lat) => (
              <g key={lat} transform={`translate(0 ${Y(lat)})`}>
                <path d={`M0 0H${width}`} />
                <text x={10} y={-5}>
                  {Math.abs(lat)}°{lat < 0 ? "S" : "N"}
                </text>
              </g>
            ))}
        </g>
        <path
          fill="none"
          stroke="#aec9d5"
          strokeDasharray="5 5"
          d={`M${X(west)} ${Y(north)}H${X(east)}V${Y(south)}H${X(west)}Z`}
        />
        {habitats.map(([lon, lat, radius], i) => (
          <g
            key={i}
            transform={`translate(${X(lon)} ${Y(lat)})`}
            aria-label={`Habitat ${i + 1} · ${radius} km radius`}
          >
            <circle
              r={(radius * sy) / 111.2}
              stroke="#92ffa6"
              strokeDasharray="4 3"
              fill="#92ffa625"
            />
            <text y={(-radius * sy) / 111.2 - 4} textAnchor="middle">
              H{i + 1}
            </text>
          </g>
        ))}
        {second && (
          <g
            aria-label="Second release"
            transform={`translate(${X(second[0])} ${Y(second[1])})`}
          >
            <rect
              width="16"
              height="16"
              x="-8"
              y="-8"
              fill="none"
              stroke="#e3a3ff"
              strokeWidth="2"
            />
            <text x="11" y="-5">
              2
            </text>
          </g>
        )}
        {frame && (
          <>
            {layers.overlay(X, Y)}
            {layers.currents && (
              <g
                className="velocities"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                {frame.vectors.map(([lon, lat, u, v]) => {
                  const x = X(lon),
                    y = Y(lat),
                    speed = Math.hypot(u, v);
                  if (speed === 0 || x < 0 || x > width || y < 0 || y > height)
                    return null;
                  const key = Math.floor(x / 38) + "," + Math.floor(y / 38);
                  if (occupied.has(key)) return null;
                  occupied.add(key);
                  const length = 60 * speed;
                  return (
                    <g
                      key={lon + "," + lat}
                      transform={`translate(${x} ${y}) rotate(${(Math.atan2(-v, u) * 180) / Math.PI})`}
                    >
                      <title>{`East ${signed(u)}, North ${signed(v)} m/s`}</title>
                      <path d={`M0 0H${length}m-4 -3 4 3 -4 3`} />
                    </g>
                  );
                })}
              </g>
            )}
            {layers.trails && (
              <g
                aria-label="Sampled particle trajectories"
                fill="none"
                stroke="#67eaff"
                strokeOpacity=".34"
              >
                {Array.from(
                  { length: Math.min(frame.lon.length, 24) },
                  (_, i) => {
                    const id = Math.floor(
                      (i * frame.lon.length) / Math.min(frame.lon.length, 24),
                    );
                    if (frame.status[id] === "unreleased") return null;
                    return (
                      <polyline
                        stroke={markers.color(id)}
                        key={id}
                        points={history
                          .filter((f) => f.status[id] !== "unreleased")
                          .map((f) => `${X(f.lon[id])},${Y(f.lat[id])}`)
                          .join(" ")}
                      />
                    );
                  },
                )}
              </g>
            )}
            {layers.particles && (
              <foreignObject
                x="0"
                y="0"
                width={width}
                height={height}
                pointerEvents="none"
              >
                <canvas
                  ref={canvas}
                  aria-label={`${frame.stats.active} active particle positions`}
                  style={{ width, height }}
                />
              </foreignObject>
            )}
            {layers.particles && markers.overlay}
            {layers.reference && (
              <>
                <polyline
                  aria-label="Reference trajectory"
                  stroke="#ffbf58"
                  fill="none"
                  strokeWidth="2.5"
                  points={history
                    .map((f) => `${X(f.reference[0])},${Y(f.reference[1])}`)
                    .join(" ")}
                />
                <path
                  d="M0 -8L8 0 0 8 -8 0Z"
                  fill="#ffbf58"
                  stroke="#462908"
                  strokeWidth="1.5"
                  transform={`translate(${X(frame.reference[0])} ${Y(frame.reference[1])})`}
                />
              </>
            )}
          </>
        )}
        {valid && (
          <g
            transform={`translate(${X(anchorLon)} ${Y(anchorLat)})`}
            stroke="#fff"
            strokeWidth="1.6"
            fill="none"
          >
            <circle r="10" />
            <path d="M-15 0h8M7 0h8M0 -15v8M0 7v8" />
          </g>
        )}
        <text x={X(6.07)} y={Y(5.12)} textAnchor="middle" fontStyle="italic">
          Niger Delta
        </text>
        {places
          .filter(
            ([, lon, lat], index) =>
              index < 6 ||
              places
                .slice(0, index)
                .every(
                  ([, x, y]) =>
                    Math.abs(X(x) - X(lon)) > 86 ||
                    Math.abs(Y(y) - Y(lat)) > 27,
                ),
          )
          .map(([name, lon, lat]) => (
            <g
              className="port"
              key={name}
              transform={`translate(${X(lon)} ${Y(lat)})`}
            >
              <circle r="3" />
              <text
                textAnchor={name === "Lagos" ? "start" : "end"}
                x={name === "Lagos" ? 6 : -6}
                y={name === "Lomé" || name === "Port Harcourt" ? 15 : -5}
              >
                {name}
              </text>
            </g>
          ))}
        <g transform={`translate(16 ${height - 18})`}>
          <path
            stroke="#f5ffff"
            fill="none"
            strokeWidth="2"
            d={`M0 -6V0H${(km * sy) / 111.2}V-6`}
          />
          <text y="-10">{km} km</text>
        </g>
      </svg>
      {layers.controls}
      <div className="chart-key" aria-label="Map legend">
        <span>
          <b>⊕</b> Release
        </span>
        {layers.particles && markers.legend}
        {second && <span>□ Release 2</span>}
        {habitats.length > 0 && <span>H · Habitat</span>}
        {layers.reference && (
          <span>
            <b style={{ color: "#ffbf58" }}>◆</b> Reference
          </span>
        )}
        {layers.currents && (
          <span>
            <svg aria-hidden="true" width="32" height="12">
              <path
                stroke="#a9d5e5"
                strokeWidth="1.6"
                fill="none"
                d="M1 6H31m-4 -3 4 3 -4 3"
              />
            </svg>{" "}
            Current 0.5 m/s
          </span>
        )}
        {frame && layers.legend}
      </div>
      <div className="chart-tools">
        <button
          type="button"
          aria-label="Zoom in"
          disabled={zoom >= 32}
          onClick={() => setZoom(Math.min(32, zoom * 2))}
        >
          <Plus />
        </button>
        <button
          type="button"
          aria-label="Zoom out"
          disabled={zoom <= fit}
          onClick={() => setZoom(Math.max(fit, zoom / 2))}
        >
          <Minus />
        </button>
        <button
          type="button"
          aria-label="Fit current grid"
          title="Fit current grid"
          onClick={() => {
            setOffset([
              (east + west) / 2 - anchorLon,
              (north + south) / 2 - anchorLat,
            ]);
            setZoom(fit);
          }}
        >
          <Globe2 />
        </button>
        <button
          title="Center on release"
          type="button"
          aria-label="Center on release"
          onClick={() => {
            setOffset([0, 0]);
            setZoom(1);
          }}
        >
          <Crosshair />
        </button>
        <button
          type="button"
          title="Focus active cloud"
          aria-label="Focus active cloud"
          disabled={!frame?.stats.active}
          onClick={() => {
            const stats = frame?.stats;
            if (!stats || stats.lon === null || stats.lat === null) return;
            setOffset([stats.lon - anchorLon, stats.lat - anchorLat]);
            const target = Math.max(
              1,
              Math.min(32, 20000 / Math.max(1, stats.rms_m ?? 1)),
            );
            setZoom(2 ** Math.round(Math.log2(target)));
          }}
        >
          <ScanSearch />
        </button>
      </div>
    </div>
  );
}
