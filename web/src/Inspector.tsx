import type { Run, Result } from "./types";
import { ChartNoAxesCombined } from "lucide-react";
import Depth from "./Depth";

function coordinate(n: number | null, axis: string) {
  return n === null
    ? "—"
    : Math.abs(n).toFixed(3) + "° " + axis[Number(n >= 0)];
}
export default function Inspector({
  config,
  result,
  index,
  research,
}: {
  config: Run;
  result?: Result;
  index: number;
  research: boolean;
}) {
  const frame = result?.frames[index];
  const stats = frame?.stats;
  const lon = stats?.lon ?? config.lon,
    lat = stats?.lat ?? config.lat;
  const distance = ([x, y]: number[]) => Math.hypot(x - lon, y - lat);
  const sample = frame?.vectors.length
    ? frame.vectors.reduce((a, b) => (distance(a) < distance(b) ? a : b))
    : undefined;
  const mode = !config.depth_m
    ? "Surface"
    : config.kz_m2_s
      ? "Vertical mixing"
      : "Fixed depth";
  return (
    <aside className="inspector">
      <h2>
        <ChartNoAxesCombined />
        Inspector
      </h2>
      <p>
        {mode} · {config.depth_m || 0} m release
        {research && result && (
          <span
            className="draws"
            title="Draws outside supported water were resampled."
          >
            {result.rejected} rejected draws
          </span>
        )}
      </p>
      {stats && result && frame ? (
        <>
          <dl>
            <dt>Active</dt>
            <dd className="active">{stats.active.toLocaleString()}</dd>
            <dt>Stranded</dt>
            <dd>{stats.stranded}</dd>
            <dt>Exited</dt>
            <dd>{stats.exited}</dd>
            <dt>Missing data</dt>
            <dd>{stats.missing}</dd>
          </dl>
          {research ? <Depth frames={result.frames} index={index} /> : null}
          <h3>Active cloud</h3>
          <dl>
            <dt>Center</dt>
            <dd>
              {coordinate(stats.lat, "SN")}
              <br />
              {coordinate(stats.lon, "WE")}
            </dd>
            <dt>RMS radius</dt>
            <dd>
              {stats.rms_m === null
                ? "—"
                : (stats.rms_m / 1000).toFixed(2) + " km"}
            </dd>
            <dt className="gold">◆ Reference</dt>
            <dd>{frame.reference_status}</dd>
          </dl>
          {sample && (
            <>
              <h3>Sampled current · {config.depth_m} m</h3>
              <p>
                {coordinate(sample[1], "SN")} · {coordinate(sample[0], "WE")}
              </p>
              <dl>
                <dt>Eastward</dt>
                <dd>{sample[2].toFixed(3)} m/s</dd>
                <dt>Northward</dt>
                <dd>{sample[3].toFixed(3)} m/s</dd>
              </dl>
            </>
          )}
        </>
      ) : (
        <p>Run the simulation to inspect the cloud.</p>
      )}
    </aside>
  );
}
