import { ModelPicker } from "./ModelPicker";
import type { CurrentModel, Run, Metadata } from "./types";
import { modes, ScenarioControls } from "./Experiments";
import { MapPin, Calculator, SlidersHorizontal } from "lucide-react";

type Props = {
  research: boolean;
  meta: Metadata;
  config: Run;
  edit: (changes: Partial<Run>) => void;
  submit: () => void;
  busy: boolean;
  changeModel: (model: CurrentModel) => void;
  hasRoms: boolean;
  switching?: CurrentModel;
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
  changeModel,
  hasRoms,
  switching,
}: Props) {
  const mode = config.mode ?? "rescue";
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
            onInvalid={(event) =>
              event.currentTarget.closest("details")?.setAttribute("open", "")
            }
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
      <div className="eyebrow">
        <SlidersHorizontal /> Experiment setup
      </div>
      <div className="run-title">
        <h2>
          {mode === "rescue"
            ? config.depth_m
              ? "Depth drift"
              : "Surface drift"
            : modes[mode]}
        </h2>
      </div>
      <ModelPicker {...{ meta, hasRoms, switching, changeModel }} />
      <h3>
        <MapPin />
        Release point
      </h3>
      <div className="fields release">
        {field("lat", "Latitude (°)", s, n)}
        {field("lon", "Longitude (°)", w, e)}
        {config.mode !== "debris" && (
          <div
            className="wide depth-select"
            role="group"
            aria-label="Release depth"
          >
            <strong>Release depth</strong>
            <div>
              {meta.depths_m.map((depth) => (
                <button
                  key={depth}
                  type="button"
                  aria-pressed={config.depth_m === depth}
                  onClick={() => edit({ depth_m: depth })}
                >
                  {depth} m
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
      <div className="run-fields">
        {field("hours", "Duration (h)", 1, Math.min(48, remaining || 48), 1)}
        {field("count", "Particles", 1, 10000, 1)}
        {field("kh_m2_s", "Horizontal K (m²/s)", 0, 100)}
      </div>
      <details
        className="advanced"
        open={
          research ||
          !config.start ||
          !Number.isFinite(config.seed) ||
          !Number.isFinite(config.spread_m)
        }
      >
        <summary>Time, spread &amp; seed</summary>
        <div className="fields">
          <label className="wide">
            Start (UTC)
            <input
              onInvalid={(event) =>
                event.currentTarget.closest("details")?.setAttribute("open", "")
              }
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
          {field("spread_m", "Spread σ (m)", 0, 3000)}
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
      </details>
      <ScenarioControls {...{ research, meta, config, edit }} />
      {research && config.mode !== "debris" && (
        <p>Illustrative Kz. No vertical advection.</p>
      )}
      <button className="primary" disabled={busy}>
        <Calculator size={16} aria-hidden="true" />
        {busy ? "Computing…" : "Compute simulation"}
      </button>
    </form>
  );
}
