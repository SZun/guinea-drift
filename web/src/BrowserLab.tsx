import { useRef, useState, useEffect } from "react";
import { executePython, convertRoms } from "./browserEngine";
import "./field.css";
import "./BrowserLab.css";

const release = `Run(lon=-0.2, lat=5.16, start="2022-05-08T09:00:00Z",
              hours=hours, seed=212, spread_m=0,`;
const exercises = {
  depth: {
    name: "Compare depths",
    prompt:
      "Add 10 m between 0 and 30. Try 12 hours. A positive longitude change means east.",
    code: `depths = [0, 30]
hours = 24
for depth in depths:
    run = ${release}
              count=1, depth_m=depth, kh_m2_s=0)
    tracks, _ = experiment(run, ds)
    if tracks.reference_status[-1] == "active":
        change = tracks.reference[-1, 0] - run.lon
        print(depth, "m", round(change, 5), "degrees")
    else:
        print(depth, "m", tracks.reference_status[-1])`,
  },
  spread: {
    name: "Measure diffusion",
    prompt:
      "Change diffusivity from 5 to 20 m²/s. How does the simulated radius compare with the theoretical value in still water?",
    code: `from drift.stats import summarize

hours = 6
for k in [5, 20]:
    run = ${release}
              count=500, current_factor=0, kh_m2_s=k)
    tracks, _ = experiment(run, ds)
    radius = summarize(tracks)[-1]["rms_m"]
    theory = np.sqrt(4 * k * hours * 3600)
    print(k, "m²/s", round(radius), "m vs", round(theory), "m")`,
  },
};

type Lesson = keyof typeof exercises;
function PythonExercise() {
  const [lesson, select] = useState<Lesson>("depth");
  const [drafts, setDrafts] = useState<Partial<Record<Lesson, string>>>({});
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const exercise = exercises[lesson];
  const code = drafts[lesson] ?? exercise.code;
  function clear() {
    setResult("");
    setError("");
  }
  function edit(value: string) {
    setDrafts({ ...drafts, [lesson]: value });
    clear();
  }
  async function run() {
    setBusy(true);
    clear();
    try {
      setResult(
        (await executePython(code)) || "Finished without printed output.",
      );
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <label>
        Exercise
        <select
          disabled={busy}
          value={lesson}
          onChange={(e) => {
            select(e.target.value as Lesson);
            clear();
          }}
        >
          {Object.entries(exercises).map(([key, ex]) => (
            <option key={key} value={key}>
              {ex.name}
            </option>
          ))}
        </select>
      </label>
      <p>{exercise.prompt}</p>
      <label>
        Python code
        <textarea
          value={code}
          spellCheck={false}
          readOnly={busy}
          onChange={(e) => edit(e.target.value)}
        />
      </label>
      <div className="python-actions">
        <button
          className="primary"
          disabled={busy || !code.trim()}
          onClick={run}
        >
          Run Python
        </button>
        <button disabled={busy} onClick={() => edit(exercise.code)}>
          Reset code
        </button>
      </div>
      <pre role="status">{busy ? "Running in your browser…" : result}</pre>
      {error && <pre role="alert">{error}</pre>}
      <p>
        Only run code you trust. Python can access browser resources and the
        network.
      </p>
    </>
  );
}

function RomsConverter() {
  const [history, setHistory] = useState<File>();
  const [grid, setGrid] = useState<File>();
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  function reset() {
    setUrl("");
    setError("");
  }
  async function convert() {
    if (!history) return;
    setBusy(true);
    reset();
    try {
      setUrl(URL.createObjectURL(await convertRoms(history, grid)));
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <h2>Convert a ROMS history file</h2>
      <p>
        Select a small, trusted NetCDF subset with at least two time records.
        Include a separate grid file if the history lacks grid coordinates.
      </p>
      <label>
        History file
        <input
          type="file"
          accept=".nc,.nc4,.cdf"
          disabled={busy}
          onChange={(e) => {
            reset();
            setHistory(e.target.files?.[0]);
          }}
        />
      </label>
      <label>
        Grid file (optional)
        <input
          type="file"
          accept=".nc,.nc4,.cdf"
          disabled={busy}
          onChange={(e) => {
            reset();
            setGrid(e.target.files?.[0]);
          }}
        />
      </label>
      <div className="python-actions">
        <button
          className="primary"
          disabled={!history || busy}
          onClick={convert}
        >
          Convert currents
        </button>
      </div>
      <div role="status">
        {busy
          ? "Converting in your browser…"
          : url && (
              <a download="currents.nc" href={url}>
                Download currents.nc
              </a>
            )}
      </div>
      {error && <pre role="alert">{error}</pre>}
      <p>
        Use the converted currents in Python. The main map continues to use the
        historical HYCOM dataset.
      </p>
    </>
  );
}

export function BrowserLab() {
  const [roms, setRoms] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        aria-label="Python & ROMS"
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        Python
      </button>
      <dialog
        className="field-lab browser-lab"
        aria-label="Python and ROMS"
        ref={dialog}
      >
        <div className="field-tools">
          <nav aria-label="Browser tools">
            <button aria-pressed={!roms} onClick={() => setRoms(false)}>
              Python exercises
            </button>
            <button aria-pressed={roms} onClick={() => setRoms(true)}>
              ROMS
            </button>
          </nav>
          <button onClick={() => dialog.current?.close()}>Close</button>
        </div>
        <div hidden={roms}>
          <PythonExercise />
        </div>
        <div hidden={!roms}>
          <RomsConverter />
        </div>
      </dialog>
    </>
  );
}
