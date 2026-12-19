import { engineLabel } from "./browserEngine";
import type { Run, Result, Metadata, Frame } from "./types";
import {
  ChartNoAxesCombined,
  Route,
  MoveRight,
  LocateFixed,
} from "lucide-react";
import Exchange from "./Exchange";
import { Outcomes, Comparison } from "./Outcomes";
import CloudSpread from "./CloudSpread";
import Depth from "./Depth";
import "./inspector.css";

function coordinate(n: number | null, axis: string) {
  return n === null
    ? "—"
    : Math.abs(n).toFixed(3) + "° " + axis[Number(n >= 0)];
}
function ReferenceDistance({ frame, config }: { frame: Frame; config: Run }) {
  const east =
    (frame.reference[0] - config.lon) * Math.cos((config.lat * Math.PI) / 180);
  const north = frame.reference[1] - config.lat;
  const bearing = Math.atan2(-north, east);
  const directions = [
    "East",
    "Southeast",
    "South",
    "Southwest",
    "West",
    "Northwest",
    "North",
    "Northeast",
  ];
  const label =
    east || north
      ? directions[(Math.round((bearing * 4) / Math.PI) + 8) % 8]
      : "";
  return (
    <div className="measurement displacement">
      <div>
        <Route />
        Distance from release
      </div>
      <strong aria-label="Distance from release">
        {frame.reference_distance_m == null ? (
          "—"
        ) : (
          <>
            {(frame.reference_distance_m / 1000).toFixed(2)} <small>km</small>
          </>
        )}
      </strong>
      <div className="direction">
        {frame.reference_status !== "active" ? (
          "Last position · " + frame.reference_status
        ) : label ? (
          <>
            <MoveRight
              style={{
                transform: "rotate(" + bearing + "rad)",
              }}
            />
            {label} of release
          </>
        ) : (
          "At release"
        )}
      </div>
    </div>
  );
}
function ReferencePosition({ frame }: { frame: Frame }) {
  return (
    <div className="reference-position">
      <h3>
        <LocateFixed />
        Reference position
      </h3>
      <dl>
        <dt>Latitude</dt>
        <dd>{coordinate(frame.reference[1], "SN")}</dd>
        <dt>Longitude</dt>
        <dd>{coordinate(frame.reference[0], "WE")}</dd>
        <dt>Active</dt>
        <dd>{frame.stats.active.toLocaleString("en-US")}</dd>
      </dl>
    </div>
  );
}
export default function Inspector({
  pinned,
  pin,
  restore,
  meta,
  config,
  result,
  index,
  research,
}: {
  pinned?: Result;
  pin: (r?: Result) => void;
  restore: (c: Run) => void;
  meta: Metadata;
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
        Measurements
      </h2>
      {result && <Outcomes result={result} index={index} />}
      {frame && (
        <>
          <ReferenceDistance frame={frame} config={config} />
          <CloudSpread frames={result.frames} index={index} />
          <ReferencePosition frame={frame} />
        </>
      )}
      <Exchange {...{ result, meta, index, restore }} />
      <Comparison {...{ result, index, pinned, pin }} />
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
      {research && (
        <details>
          <summary>Method &amp; data</summary>
          <h3>Historical currents</h3>
          <p>
            {meta.source}
            <br />
            {meta.start.slice(0, 16).replace("T", " ")} to{" "}
            {meta.end.slice(0, 16).replace("T", " ")} UTC
          </p>
          <p>
            {meta.current_model === "rutgers" && (
              <>
                John Wilkin, Rutgers University. COESSING run 004 uses
                Copernicus boundary conditions without tides or rivers. The
                replay interpolates between two daily records.{" "}
              </>
            )}
            {meta.current_model === "copernicus" && (
              <>
                Daily means are interpolated in time. Surface uses the top layer
                (0.49 m). Generated using{" "}
                <a
                  href="https://doi.org/10.48670/moi-00021"
                  target="_blank"
                  rel="noreferrer"
                >
                  E.U. Copernicus Marine Service Information
                </a>
                .{" "}
              </>
            )}
            Grid spacing{" "}
            {meta.grid_step_deg
              .map((step) => step.toFixed(3) + "°")
              .join(" × ")}{" "}
            (longitude × latitude). Depths {meta.depths_m.join(", ")} m. Arrows
            sample the release depth.
          </p>
          <h3>Horizontal motion</h3>
          <p>Δx = ū Δt + √(2KΔt) Z</p>
          <p>
            On each horizontal axis, displacement (m) combines mean current
            (m/s) over Δt seconds with an independent standard normal draw Z
            scaled by diffusivity K (m²/s).
          </p>
          <p>
            {engineLabel(meta.engine)} moves markers on WGS84.{" "}
            {config.method === "euler"
              ? "Euler uses velocity at the start of each step."
              : "The local RK4 calculation places the last velocity sample a full step ahead, correcting the half-step placement in version 1.14.13."}
          </p>
          <h3>Depth and support</h3>
          <p>
            With Kz above zero, a vertical random walk uses uniform draws every
            30 s and reflects at the surface. The gold reference stays at
            release depth without diffusion.
          </p>
          <p>
            Gaussian releases are resampled until supported by water and
            currents. Missing interpolation support stops a track. Cloud
            statistics include active particles only. A straight step can miss a
            curved path across land.
          </p>
        </details>
      )}
      {research && (
        <details>
          <summary>Numerical checks</summary>
          <p>
            Controlled tests · 500 m rotation radius. One orbit with
            fourth-order Runge–Kutta.
          </p>
          <table>
            <thead>
              <tr>
                <th>Step</th>
                <th>End error</th>
              </tr>
            </thead>
            <tbody>
              {[
                [600, 30.528],
                [300, 1.957],
                [150, 0.119],
              ].map(([s, m]) => (
                <tr key={s}>
                  <td>{s} s</td>
                  <td>{m} m</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            Recorded regression results, December 2026. No observational
            validation.
          </p>
          <p>
            Still-water prediction for this K, from one point after {index} h ·
            √(4Kt) ={" "}
            {(Math.sqrt(4 * config.kh_m2_s * index * 3600) / 1000).toFixed(2)}{" "}
            km RMS. Real runs can include initial spread and shear.
          </p>
        </details>
      )}
      {stats && result && frame ? (
        <>
          <dl>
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
            <dt className="gold">◆ Reference</dt>
            <dd>{frame.reference_status}</dd>
          </dl>
          {research && stats.variance_e_m2 != null && (
            <details>
              <summary>Spatial covariance</summary>
              <p>
                Active population moments in local east and north coordinates.
                Positive covariance means the offsets tend to share a sign.
              </p>
              <dl>
                <dt>East variance</dt>
                <dd>{(stats.variance_e_m2 / 1e6).toFixed(3)} km²</dd>
                <dt>North variance</dt>
                <dd>{(stats.variance_n_m2! / 1e6).toFixed(3)} km²</dd>
                <dt>Covariance</dt>
                <dd>{(stats.covariance_en_m2! / 1e6).toFixed(3)} km²</dd>
              </dl>
            </details>
          )}
          {sample && (
            <>
              <h3>
                {(config.current_factor ?? 1) === 1
                  ? "Sampled current"
                  : "Scaled current"}{" "}
                · {config.depth_m} m
              </h3>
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
