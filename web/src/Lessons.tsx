import { useState, useEffect, useRef } from "react";
import type { Mode, Run } from "./types";
import { settings } from "./Experiments";

type Lesson = [string, Mode, Partial<Run>, string, string, string];
const lessons: Lesson[] = [
  [
    "Stop the current",
    "ensemble",
    { current_factor: 0, kh_m2_s: 0, spread_m: 0 },
    "Will a cloud appear if both transport terms vanish?",
    "Play the stationary case, then set K to 25 m²/s. Compare the center and the radius.",
    "Random motion can produce a wide cloud around a nearly fixed center. A finite sample can shift its center.",
  ],
  [
    "Increase diffusion",
    "rescue",
    { kh_m2_s: 5, spread_m: 0 },
    "Does four times the diffusivity give four times the radius?",
    "Pin the first run. Raise K from 5 to 20 and compare at the same hour.",
    "In still water the RMS radius doubles. Shear, masking and uneven currents alter that rule.",
  ],
  [
    "One location, many paths",
    "rescue",
    { spread_m: 0 },
    "Why might two markers released together separate?",
    "Scrub back to hour zero. Compare the amber path with cyan markers. Then disable diffusion.",
    "Independent random increments separate markers. The single reference lacks those increments.",
  ],
  [
    "Count and precision",
    "rescue",
    { count: 100 },
    "Does adding markers shrink the physical cloud?",
    "Compare 100 with 2,000 particles and repeat with other seeds. Check the 75% layer.",
    "Sampling fluctuations typically shrink with N to the power −½. More markers cannot repair a biased velocity field.",
  ],
  [
    "Oscillating currents",
    "rescue",
    {},
    "Where will the marker be after a full cycle?",
    "Move the slider to 3, 6 and 12 hours. Compare signed displacement with total distance traveled.",
    "Motion reverses with current direction. Net displacement returns to zero after one period. This idealized calculation is independent of the selected current model.",
  ],
  [
    "Time step and error",
    "rescue",
    { step_s: 600, kh_m2_s: 0, spread_m: 0, method: "euler" },
    "How much does a shorter step change the endpoint?",
    "Pin the Euler run, switch to 150 s and compare. Repeat with RK4. Open Numerical checks in Research.",
    "Smaller steps often help for smooth flows. Agreement between two resolutions does not prove real-world accuracy.",
  ],
  [
    "Change the seed",
    "rescue",
    { count: 150 },
    "Will the amber path change when the seed changes?",
    "Pin the result, increase the seed by one and rerun. Compare center and spread.",
    "The random realization changes. Deterministic motion from the same center and forcing remains the same.",
  ],
  [
    "Connect populations",
    "larvae",
    {},
    "Which spawning site can reach habitat 1?",
    "Inspect the settlement table. Change readiness from 4 to 18 hours. Compare fractions.",
    "Arrival time, habitat overlap and survival all matter. The parameters are illustrative and represent no particular species.",
  ],
  [
    "Coastal accumulation",
    "debris",
    { release_every_h: 4, wind_v: 6, windage: 0.03 },
    "Can a common wind push different releases to different destinations?",
    "Choose an offshore source. Compare pulses and repeated releases. Watch missing, stranded and active mass.",
    "The first mapped shoreline contact is absorbing. Missing current cells and real resuspension complicate beaching estimates.",
  ],
  [
    "Trust and uncertainty",
    "ensemble",
    { current_range: 0.3, count: 900 },
    "What happens when every marker in a group feels a faster current?",
    "Compare the position table for a 0.3 range and zero range. Inspect active containment.",
    "Within-group spread differs from between-group sensitivity. The multipliers are illustrative and have no calibrated forecast weights.",
  ],
];
export default function Lessons({
  defaults,
  apply,
  close,
}: {
  defaults: Run;
  apply: (r: Run) => void;
  close: () => void;
}) {
  const [i, set] = useState(0),
    [phase, time] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal?.();
  }, []);
  const [, mode, params, question, steps, meaning] = lessons[i];
  return (
    <dialog
      open={
        typeof HTMLDialogElement === "undefined" ||
        !HTMLDialogElement.prototype.showModal ||
        undefined
      }
      ref={dialog}
      onCancel={() => applyClose()}
      aria-label="Guided lessons"
    >
      <h2>Guided experiments</h2>
      <label>
        Lesson
        <select value={i} onChange={(event) => set(+event.target.value)}>
          {lessons.map(([title], idx) => (
            <option key={title} value={idx}>
              {idx + 1}. {title}
            </option>
          ))}
        </select>
      </label>
      <h3>Predict</h3>
      <p>{question}</p>
      <h3>Try it</h3>
      <p>{steps}</p>
      {i === 4 && (
        <>
          <h3>Cosine tide · synthetic</h3>
          <p>East velocity = cos(2πt / 12 h) m/s. Maximum speed 1 m/s.</p>
          <label>
            Tide phase (h)
            <input
              type="range"
              min={0}
              max={12}
              step={0.25}
              value={phase}
              onChange={(ev) => time(+ev.target.value)}
            />
          </label>
          <p>
            {phase} h · East displacement{" "}
            {((43.2 / (2 * Math.PI)) * Math.sin((phase * Math.PI) / 6)).toFixed(
              2,
            )}{" "}
            km
          </p>
        </>
      )}
      <details key={i}>
        <summary>Discuss the result</summary>
        <p>{meaning}</p>
      </details>
      {i !== 4 && (
        <button
          className="primary"
          onClick={() => apply({ ...settings(defaults, mode), ...params })}
        >
          Load settings
        </button>
      )}
      <button onClick={() => applyClose()}>Close lessons</button>
    </dialog>
  );
  function applyClose() {
    dialog.current?.close?.();
    close();
  }
}
