import { useMemo } from "react";
import type { Frame } from "./types";

type Sample = Pick<Frame, "status" | "depth_m">;
function mean(frame: Sample) {
  let total = 0,
    count = 0;
  frame.status.forEach((status, i) => {
    if (status === "active") {
      total += frame.depth_m[i];
      count++;
    }
  });
  return count ? total / count : null;
}

export default function Depth({
  frames,
  index,
}: {
  frames: Sample[];
  index: number;
}) {
  const means = useMemo(() => frames.map(mean), [frames]);
  const end = frames.length - 1;
  const limit = Math.max(
    10,
    Math.ceil(Math.max(...means.map((m) => m ?? 0)) / 10) * 10,
  );
  const x = (i: number) => 32 + (i * 182) / Math.max(1, end);
  const y = (m: number) => 12 + (70 * m) / limit;
  const current = means[index];
  const value =
    current === null ? "No active particles" : current.toFixed(1) + " m";
  return (
    <section className="depth">
      <h3>Mean active depth</h3>
      <svg
        viewBox="0 0 230 106"
        role="img"
        aria-label={value + " at +" + index + " h"}
      >
        {[0, limit / 2, limit].map((m) => (
          <g key={m}>
            <text y={y(m) + 4}>{m} m</text>
            <path stroke="#365369" d={"M32 " + y(m) + "h182"} />
          </g>
        ))}
        <text x={32} y={101}>
          0 h
        </text>
        <text x={214} y={101} textAnchor="end">
          {end} h
        </text>
        <path
          stroke="#73edff"
          strokeWidth={2}
          fill="none"
          d={means
            .map((m, i) =>
              m === null
                ? ""
                : (means[i - 1] == null ? "M" : "L") + x(i) + " " + y(m),
            )
            .join(" ")}
        />
        <path
          stroke="#ffbf58"
          strokeDasharray="3 2"
          d={"M" + x(index) + " 5v83"}
        />
        {current !== null && (
          <circle fill="#ffbf58" cx={x(index)} cy={y(current)} r={4} />
        )}
      </svg>
      <strong>
        {value} at +{index} h
      </strong>
    </section>
  );
}
