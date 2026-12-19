import {
  coastalTexture,
  paintField,
  useCurrentGrid,
  type FieldSpec,
  type CurrentGrid,
} from "./CurrentField";
import { markerLayers } from "./MarkerLayers";
import { useLayers } from "./ChartLayers";
import { useMemo, useRef, useEffect, useState, useLayoutEffect } from "react";
import {
  Crosshair,
  Plus,
  Minus,
  ScanSearch,
  Globe2,
  Navigation2,
} from "lucide-react";
import "./map.css";
import type { Frame } from "./types";

type Point = [number, number];
interface Props {
  field?: FieldSpec;
  initialGrid?: CurrentGrid;
  onReady?: () => void;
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
function useShoreline() {
  const [land, setLand] = useState<string>();
  useEffect(() => {
    let subscribed = true;
    fetch(import.meta.env.BASE_URL + "land.geojson")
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
  return land;
}

function Shoreline({
  land,
  transform,
  scale,
}: {
  land?: string;
  transform: string;
  scale: number;
}) {
  if (land === "")
    return (
      <text role="alert" x="20" y="60">
        Shoreline unavailable
      </text>
    );
  return land ? (
    <g transform={transform}>
      <defs>
        <pattern
          id="land-grain"
          width="5"
          height="5"
          patternUnits="userSpaceOnUse"
          patternTransform={`scale(${1 / scale})`}
        >
          <rect width="1" height="1" fill="#6e6848" opacity=".18" />
        </pattern>
      </defs>
      {[22, 12, 5].map((weight) => (
        <path
          key={weight}
          d={land}
          vectorEffect="non-scaling-stroke"
          fill="none"
          stroke="#fff5d6"
          strokeOpacity=".14"
          strokeWidth={weight}
        />
      ))}
      <path
        aria-label="Natural Earth shoreline"
        d={land}
        fillRule="evenodd"
        vectorEffect="non-scaling-stroke"
        fill="#e8e3d6"
        stroke="#fff5d6"
        strokeWidth="1.3"
      />
      <path d={land} fillRule="evenodd" fill="url(#land-grain)" />
    </g>
  ) : null;
}

function ticks(center: number, span: number, scale: number) {
  const delta =
    [0.01, 0.02, 0.05, 0.1, 0.25, 0.5, 1, 2, 5].find((d) => d * scale > 92) ??
    5;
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
  field,
  initialGrid,
  onReady,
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
  const layers = useLayers(frame, !!field);
  const [attempt, retry] = useState(0);
  const { grid, failed, pending } = useCurrentGrid(field, attempt, initialGrid);
  const texture = useMemo(() => grid && coastalTexture(grid), [grid]);
  const land = useShoreline();
  useEffect(() => {
    if (land !== undefined && (grid || failed)) onReady?.();
  }, [land, grid, failed, onReady]);
  const ocean = useRef<HTMLCanvasElement>(null);
  const [oceanBuffer] = useState(() => document.createElement("canvas"));
  const factor = field?.factor,
    time = frame?.time ?? field?.time;
  const showTexture =
    layers.texture &&
    !!time &&
    !!grid &&
    Date.parse(time) >= Date.parse(grid.times[0]) &&
    Date.parse(time) <= Date.parse(grid.times[grid.times.length - 1]);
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
  const [[dx, dy], setOffset] = useState<Point>(() =>
    field && release[0] === -0.2 && release[1] === 5.16
      ? [0.175, 0.09]
      : [0, 0],
  );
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
  // A regional view can be entirely outside the smaller Rutgers grid.
  if (cx < west || cx > east || cy < south || cy > north) {
    setOffset([0, 0]);
    setZoom(1);
  }
  const base = field
    ? Math.min(height / 0.93, width / 1.1)
    : Math.min(height / 1.5, width / 2);
  const fit =
    (Math.min(width / (east - west), height / (north - south)) * 0.88) / base;
  const sy = base * zoom,
    sx = sy * Math.cos((anchorLat * Math.PI) / 180);
  const X = (lon: number) => width / 2 + (lon - cx) * sx;
  const Y = (lat: number) => height / 2 - (lat - cy) * sy;
  useLayoutEffect(() => {
    if (!ocean.current || !grid || !texture || !time || factor === undefined)
      return;
    paintField(ocean.current, oceanBuffer, grid, texture, time, factor, {
      width,
      height,
      sx,
      sy,
      cx,
      cy,
    });
  }, [
    width,
    height,
    sx,
    sy,
    cx,
    cy,
    time,
    factor,
    grid,
    layers.texture,
    texture,
    oceanBuffer,
  ]);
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
    ctx.globalAlpha = 0.54;
    frame.lon.forEach((lon, i) => {
      if (frame.status[i] !== "active") return;
      ctx.fillStyle = markers.color(i);
      ctx.beginPath();
      ctx.arc(
        X(lon),
        Y(frame.lat[i]),
        frame.lon.length < 100 ? 3 : 1.35,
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
      {showTexture && (
        <canvas
          ref={ocean}
          style={{ width, height }}
          aria-label={`Current texture at ${grid.depth} m`}
        />
      )}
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
          land={land}
          scale={sy}
          transform={`translate(${width / 2 - cx * sx},${height / 2 + cy * sy}) scale(${sx},${-sy})`}
        />
        <g className="graticule">
          {ticks(cx, width, sx).map((lon) => (
            <g key={lon} transform={`translate(${X(lon)} 0)`}>
              <path d={`M0 0V${height}`} />
              <text x={5} y={height - 10}>
                {Math.abs(lon)}°{lon < 0 ? "W" : lon > 0 ? "E" : ""}
              </text>
            </g>
          ))}
          {ticks(cy, height, sy)
            .filter((lat) => Y(lat) > 40 && Y(lat) < height - 76)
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
                  stroke="#ffbe67"
                  fill="none"
                  strokeWidth="3"
                  points={history
                    .map((f) => `${X(f.reference[0])},${Y(f.reference[1])}`)
                    .join(" ")}
                />
                {field &&
                  Math.hypot(
                    (frame.reference[0] - anchorLon) * sx,
                    (frame.reference[1] - anchorLat) * sy,
                  ) > 58 && (
                    <text
                      textAnchor="middle"
                      className="track-label"
                      x={X(frame.reference[0])}
                      y={Y(frame.reference[1]) - 33}
                    >
                      +{history.length - 1} h
                    </text>
                  )}
                <circle
                  r="6"
                  fill="#ffbe67"
                  stroke="#172b36"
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
            <circle r="7" fill="#0e3043" strokeWidth="3" />
            {field && (
              <text className="track-label" textAnchor="middle" y="30">
                Release
              </text>
            )}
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
              className={name === "Accra" ? "port accra" : "port"}
              key={name}
              transform={`translate(${X(lon)} ${Y(lat)})`}
            >
              <circle r="3" />
              <text
                textAnchor="start"
                x={10}
                y={name === "Lomé" || name === "Port Harcourt" ? 15 : -5}
              >
                {name}
              </text>
            </g>
          ))}
        <g transform={`translate(16 ${height - 56})`}>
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
      {layers.texture && failed && (
        <div className="grid-warning" role="status">
          Currents unavailable at {field?.depth} m
          <button onClick={() => retry((previous) => previous + 1)}>
            Retry currents
          </button>
        </div>
      )}
      <div className="chart-key" aria-label="Map legend">
        <span>
          <b>⊕</b> Release
        </span>
        {layers.particles && markers.legend}
        {second && <span>□ Release 2</span>}
        {habitats.length > 0 && <span>H · Habitat</span>}
        {layers.reference && (
          <span>
            <b style={{ color: "#ffbe67" }}>━</b> Reference
          </span>
        )}
        {showTexture && (
          <span>
            <b style={{ color: "#84ede8" }}>↗</b> Current · {grid.depth} m
            {pending && <span role="status">Loading {field?.depth} m…</span>}
          </span>
        )}
        {showTexture && (
          <span title="Broken streaks extend nearby currents for display only. Simulations use the original grid.">
            <b style={{ color: "#a0d7ed" }}>┄</b> Coastal estimate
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
      <div className="chart-north" aria-label="North up">
        N<Navigation2 fill="currentColor" />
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
