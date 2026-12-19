import type { Metadata, Mode, Run } from "./types";

export const modes: Record<Mode, string> = {
  rescue: "Search and rescue",
  debris: "Marine plastic",
  larvae: "Fish larvae",
  ensemble: "Uncertainty lab",
};
export function settings(defaults: Run, mode: Mode): Run {
  const common = {
    ...defaults,
    mode,
    depth_m: 0,
    kz_m2_s: 0,
    second_lon: null,
    second_lat: null,
    release_every_h: 0,
    windage: 0,
    wind_u: 0,
    wind_v: 0,
    current_factor: 1,
    method: "rk4" as const,
  };
  switch (mode) {
    case "debris":
      return { ...common, mass_kg: 100, wind_u: 2, wind_v: 3, windage: 0.01 };
    case "larvae":
      return {
        ...common,
        second_lon: -0.32,
        second_lat: 5.13,
        mortality_h: 0.01,
        lifetime_h: 30,
        settle_start_h: 4,
        settle_probability: 0.3,
        habitat_lon: 0.1,
        habitat_lat: 5.25,
        habitat_radius_km: 8,
      };
    case "ensemble":
      return { ...common, members: 3, current_range: 0.2 };
    default:
      return common;
  }
}

type Props = {
  research: boolean;
  meta: Metadata;
  config: Run;
  edit: (values: Partial<Run>) => void;
};
export function ScenarioControls({ research, meta, config: c, edit }: Props) {
  const [w, s, e, n] = meta.bounds;
  function input(
    k: keyof Run,
    label: string,
    min: number,
    max: number,
    integer = false,
  ) {
    const v = c[k] ?? (k === "current_factor" ? 1 : undefined);
    return (
      <label>
        {label}
        <input
          required
          type="number"
          step={integer ? 1 : "any"}
          min={min}
          max={max}
          value={typeof v === "number" && Number.isFinite(v) ? v : ""}
          onChange={(event) => edit({ [k]: event.target.valueAsNumber })}
        />
      </label>
    );
  }
  const dual = c.mode === "larvae" || c.mode === "debris";
  return (
    <>
      {dual && (
        <>
          <h3>{c.mode === "debris" ? "Sources" : "Spawning sites"}</h3>
          {c.mode === "debris" && (
            <div className="rivers">
              <p>Offshore approximations for site A</p>
              {w <= 0.68 && e >= 0.68 && s <= 5.7 && n >= 5.7 && (
                <button
                  type="button"
                  onClick={() => edit({ lon: 0.68, lat: 5.7 })}
                >
                  Volta · Ada
                </button>
              )}
              {w <= 6.07 && e >= 6.07 && s <= 4.19 && n >= 4.19 && (
                <button
                  type="button"
                  onClick={() => edit({ lon: 6.07, lat: 4.19 })}
                >
                  Nun · Niger Delta
                </button>
              )}
            </div>
          )}
          <label className="check">
            <input
              type="checkbox"
              checked={c.second_lon != null}
              onChange={(ev) =>
                edit(
                  ev.target.checked
                    ? { second_lon: -0.32, second_lat: 5.13 }
                    : { second_lon: null, second_lat: null },
                )
              }
            />{" "}
            Second release location
          </label>
          {c.second_lon != null && (
            <div className="fields">
              {input("second_lat", "B latitude (°)", s, n)}
              {input("second_lon", "B longitude (°)", w, e)}
            </div>
          )}
        </>
      )}
      {c.mode === "debris" && (
        <>
          <h3>Illustrative debris</h3>
          <p>
            Total mass across all sources. Set the interval to zero for a single
            pulse, or choose hourly batches to approximate a steady release.
          </p>
          <div className="fields">
            {input("mass_kg", "Mass (kg)", 0.001, 1e9)}
            {input("release_every_h", "Interval (h)", 0, c.hours, true)}
            {input("wind_u", "Wind E (m/s)", -50, 50)}
            {input("wind_v", "Wind N (m/s)", -50, 50)}
            {input("windage", "Windage", 0, 0.1)}
          </div>
          <p>
            Wind is hypothetical. A fraction of 0.01 adds 1% of this vector.
          </p>
        </>
      )}
      {c.mode === "larvae" && (
        <>
          <h3>Illustrative biology</h3>
          <p>
            Passive drift. Enter probabilities per hour from 0 to 1. Habitat 2
            surrounds site B or, if absent, the release.
          </p>
          <div className="fields">
            {input("settle_start_h", "Ready at (h)", 0, 48, true)}
            {input("lifetime_h", "Lifetime (h)", 1, 48, true)}
            {input("mortality_h", "Mortality", 0, 1)}
            {input("settle_probability", "Settlement", 0, 1)}
            {input("habitat_lat", "Habitat 1 lat", s, n)}
            {input("habitat_lon", "Habitat 1 lon", w, e)}
            {input("habitat_radius_km", "Radius (km)", 0.01, 100)}
          </div>
        </>
      )}
      {c.mode === "ensemble" && (
        <>
          <h3>Shared currents</h3>
          <p>
            Split particles across current multipliers. A range of 0.2 perturbs
            the central value by ±20%.
          </p>
          <div className="fields">
            {input("members", "Members", 3, 9, true)}
            {input("current_range", "Range", 0, 1)}
          </div>
        </>
      )}
      {(research || c.mode === "ensemble") && (
        <div className="fields numerical">
          {input("current_factor", "Current factor", 0, 2)}
          <label>
            Integrator
            <select
              value={c.method ?? "rk4"}
              onChange={(ev) =>
                edit({ method: ev.target.value as Run["method"] })
              }
            >
              <option value="rk4">Runge–Kutta 4</option>
              <option value="euler">Euler</option>
            </select>
          </label>
        </div>
      )}
    </>
  );
}
