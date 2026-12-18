import type { Run, Metadata } from "./types";
import { ScenarioControls } from "./Experiments";
import { LocateFixed, Play } from "lucide-react";

type Props = {
  research: boolean;
  meta: Metadata;
  config: Run;
  edit: (changes: Partial<Run>) => void;
  submit: () => void;
  busy: boolean;
};
const utcField = (iso: string) =>
  iso ? new Date(iso).toISOString().slice(0, 16) : "";
export default function Controls({
  research,
  meta,
  config,
  edit,
  submit,
  busy,
}: Props) {
  const [w, s, e, n] = meta.bounds;
  const remaining = Math.floor(
    (Date.parse(meta.end) - Date.parse(config.start)) / 3600000,
  );
  function field(
    name: Exclude<keyof Run, "start">,
    label: string,
    min: number,
    max: number,
    step: number | "any" = "any",
  ) {
    const value = config[name];
    const slider =
      name === "spread_m"
        ? "Adjust spread (m)"
        : name === "kh_m2_s"
          ? "Adjust horizontal K (m²/s)"
          : undefined;
    return (
      <div>
        <label>
          {label}
          <input
            type="number"
            required
            min={min}
            max={max}
            step={step}
            value={
              typeof value === "number" && Number.isFinite(value) ? value : ""
            }
            onChange={(event) => edit({ [name]: event.target.valueAsNumber })}
          />
        </label>
        {slider && (
          <input
            type="range"
            aria-label={slider}
            min={min}
            max={max}
            step={name === "spread_m" ? 1 : 0.1}
            value={
              typeof value === "number" && Number.isFinite(value) ? value : 0
            }
            onChange={(event) => edit({ [name]: event.target.valueAsNumber })}
          />
        )}
      </div>
    );
  }
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <h2>
        <LocateFixed />
        Release
      </h2>
      <p>Choose water on the map or enter coordinates.</p>
      <div className="fields">
        {field("lat", "Latitude (°)", s, n)}
        {field("lon", "Longitude (°)", w, e)}
        <label className="wide">
          Start (UTC)
          <input
            type="datetime-local"
            required
            min={utcField(meta.start)}
            max={utcField(
              new Date(Date.parse(meta.end) - 3600000).toISOString(),
            )}
            value={utcField(config.start)}
            onChange={(e) =>
              edit({ start: e.target.value ? e.target.value + "Z" : "" })
            }
          />
        </label>
        {field("hours", "Duration (h)", 1, Math.min(48, remaining || 48), 1)}
        {field("count", "Particles", 1, 10000, 1)}
        {field("spread_m", "Spread σ (m)", 0, 3000)}
        {field("kh_m2_s", "Horizontal K (m²/s)", 0, 100)}
        {field("seed", "Seed", 0, 2147483647, 1)}
        {research &&
          config.mode !== "debris" &&
          field("depth_m", "Depth (m)", 0, 30)}
        {research &&
          config.depth_m > 0 &&
          field("kz_m2_s", "Vertical Kz (m²/s)", 0, 0.005)}
        {research && (
          <label>
            Time step (s)
            <select
              value={config.step_s}
              onChange={(event) => edit({ step_s: +event.target.value })}
            >
              {[150, 300, 600].map((step) => (
                <option key={step}>{step}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      <ScenarioControls {...{ research, meta, config, edit }} />
      {research && config.mode !== "debris" && (
        <p>Illustrative Kz. No vertical advection.</p>
      )}
      <button className="primary" disabled={busy}>
        <Play size={15} fill="currentColor" />
        {busy ? "Computing…" : "Run simulation"}
      </button>
    </form>
  );
}
