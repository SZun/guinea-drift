import type { Frame } from "./types";

const palette = [
  "#a2fbff",
  "#e3a3ff",
  "#fff19b",
  "#9af8ad",
  "#ffaf96",
  "#8db4ff",
  "#fc92bc",
  "#f9ce85",
  "#98ffe2",
];
const fates = [
  ["stranded", "#ff956a", "■", "m-3 -3h6v6h-6Z"],
  ["settled", "#87f6ad", "▲", "m0 -4 4 7h-8Z"],
  ["expired", "#ffabc7", "×", "m-3 -3 6 6m0 -6 -6 6"],
  ["exited", "#eee", "▹", "m-3 -3 6 3 -6 3Z"],
  ["missing", "#d4c7fe", "+", "m-4 0h8m-4 -4v8"],
];

export function markerLayers(
  frame: Frame | undefined,
  comparison: Frame | undefined,
  sourceIds: number[],
  memberIds: number[],
  X: (v: number) => number,
  Y: (v: number) => number,
) {
  const members = memberIds.some((id) => id !== memberIds[0]);
  const group = members ? memberIds : sourceIds;
  const ids = [...new Set(group)].sort((a, b) => a - b);
  const color = (i: number) => palette[(group[i] ?? 0) % palette.length];
  const key =
    ids.length > 1 ? (
      ids.map((id) => (
        <span key={id}>
          <b style={{ color: palette[id % palette.length] }}>●</b>
          {members ? "Member" : "Source"} {id + 1}
        </span>
      ))
    ) : (
      <span className="active-key">
        <b>●</b>Active
      </span>
    );

  const outcomes = fates
    .map(([status, color, symbol, shape]) => {
      const paths: string[] = [];
      frame?.status.forEach((value, i) => {
        if (value === status)
          paths.push(`M${X(frame.lon[i])} ${Y(frame.lat[i])}${shape}`);
      });
      return { status, color, symbol, paths };
    })
    .filter(({ paths }) => paths.length);
  const pinned: string[] = [];
  comparison?.status.forEach((status, i) => {
    if (status === "active")
      pinned.push(
        `M${X(comparison.lon[i])} ${Y(comparison.lat[i])}m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0`,
      );
  });
  const overlay = (
    <>
      {pinned.length > 0 && (
        <path
          aria-label={`Pinned cloud · ${pinned.length} active`}
          d={pinned.join("")}
          stroke="#ff91bc"
          fill="none"
          opacity=".85"
        />
      )}
      {outcomes.map(({ status, color, paths }) => (
        <path
          key={status}
          d={paths.join("")}
          aria-label={`${paths.length} ${status} marker${paths.length > 1 ? "s" : ""}`}
          fill={status === "exited" ? "none" : color}
          stroke={color}
          strokeWidth="1.5"
        />
      ))}
    </>
  );
  const legend = (
    <>
      {key}
      {comparison && (
        <span>
          <b style={{ color: "#ff91bc" }}>○</b>Pinned · {pinned.length} active
        </span>
      )}
      {outcomes.map(({ status, color, symbol }) => (
        <span key={status}>
          <b style={{ color }}>{symbol}</b>
          {status}
        </span>
      ))}
    </>
  );
  return { color, overlay, legend };
}
