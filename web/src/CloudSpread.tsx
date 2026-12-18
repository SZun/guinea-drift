import { useId } from "react";
import { ChartNoAxesCombined } from "lucide-react";
import type { Frame } from "./types";

export default function CloudSpread({
  frames,
  index,
}: {
  frames: Frame[];
  index: number;
}) {
  const gradient = useId();
  const duration = frames.length - 1;
  const radius = frames[index].stats.rms_m;
  const peak = Math.max(1, ...frames.map((f) => f.stats.rms_m ?? 0));
  const x = (i: number) => (240 * i) / Math.max(duration, 1);
  const y = (r: number) => 62 - (52 * r) / peak;
  const segments: { x: number; y: number }[][] = [];
  for (let i = 0; i <= index; i++) {
    const r = frames[i].stats.rms_m;
    if (r === null) continue;
    if (i === 0 || frames[i - 1].stats.rms_m === null) segments.push([]);
    segments[segments.length - 1].push({ x: x(i), y: y(r) });
  }
  return (
    <div className="measurement spread">
      <div>
        <ChartNoAxesCombined />
        Cloud spread · RMS radius
      </div>
      <strong aria-label="Cloud spread">
        {radius === null ? (
          "—"
        ) : (
          <>
            {(radius / 1000).toFixed(2)} <small>km</small>
          </>
        )}
      </strong>
      <svg
        viewBox="-4 0 248 68"
        role="img"
        aria-label={`Active RMS radius through ${index} h of ${duration} h`}
      >
        <defs>
          <linearGradient id={gradient} x2="0" y2="1">
            <stop stopColor="currentColor" stopOpacity=".36" />
            <stop offset="1" stopColor="currentColor" stopOpacity=".01" />
          </linearGradient>
        </defs>
        {[14, 38, 62].map((y) => (
          <path
            key={y}
            d={"M0 " + y + "h240"}
            stroke="var(--line)"
            strokeDasharray="3 3"
          />
        ))}
        {segments.map((segment) => {
          const first = segment[0],
            last = segment[segment.length - 1];
          const points = segment.map((p) => p.x + "," + p.y).join(" ");
          return (
            <g key={first.x}>
              {segment.length > 1 && (
                <>
                  <polygon
                    points={first.x + ",63 " + points + " " + last.x + ",63"}
                    fill={`url(#${gradient})`}
                  />
                  <polyline
                    points={points}
                    stroke="currentColor"
                    strokeWidth="2.5"
                    fill="none"
                  />
                </>
              )}
              <circle
                r={last.x === x(index) ? 4 : 2}
                cx={last.x}
                cy={last.y}
                fill="currentColor"
              />
            </g>
          );
        })}
      </svg>
      <small>
        <span>0 h</span>
        {duration > 1 && <span>{duration / 2} h</span>}
        <span>{duration} h</span>
      </small>
    </div>
  );
}
