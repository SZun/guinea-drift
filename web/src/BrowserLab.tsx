import PythonEditor from "./PythonEditor";
import { labArchive, type LabMeta } from "./DepthLab";
import { useRef, useState, useEffect } from "react";
import { executePython, convertRoms } from "./browserEngine";
import "./field.css";
import "./BrowserLab.css";

function exercisesFor(start: string) {
  const release = `Run(lon=-0.2, lat=5.16, start="${start}",
              hours=hours, seed=212, spread_m=0,`;
  return {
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
        "Compare diffusivities of 5 and 20 m²/s. How does the simulated radius compare with the theoretical value in still water?",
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
}

type Lesson = keyof ReturnType<typeof exercisesFor>;
function PythonExercise({ meta }: { meta?: LabMeta }) {
  const { model, source, start } = labArchive(meta);
  const exercises = exercisesFor(start);
  const [lesson, select] = useState<Lesson>("depth");
  // HYCOM and Copernicus share a release window. Keep Rutgers drafts separate.
  const draftKey = start + "/" + lesson;
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [output, setOutput] = useState<{
    model: typeof model;
    result?: string;
    error?: string;
  }>();
  const current = output?.model === model ? output : undefined;
  const exercise = exercises[lesson];
  const code = drafts[draftKey] ?? exercise.code;
  function clear() {
    setOutput(undefined);
  }
  function edit(value: string) {
    setDrafts({ ...drafts, [draftKey]: value });
    clear();
  }
  async function run() {
    setBusy(true);
    clear();
    try {
      const result = await executePython(code, model);
      setOutput({
        model,
        result: result || "Finished without printed output.",
      });
    } catch (err) {
      setOutput({ model, error: String(err) });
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
      <p>
        <strong>{source}</strong> · {exercise.prompt}
      </p>
      <PythonEditor code={code} readOnly={busy} edit={edit} />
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
      <pre role="status">
        {busy ? "Running in your browser…" : current?.result}
      </pre>
      {current?.error && <pre role="alert">{current.error}</pre>}
      <p>
        Only run code you trust. Python can access browser resources and the
        network.
      </p>
    </>
  );
}

type UseRoms = (file: File) => Promise<void>;

function RomsConverter({ onRoms }: { onRoms?: UseRoms }) {
  const [history, setHistory] = useState<File>();
  const [grid, setGrid] = useState<File>();
  const [task, setTask] = useState<"convert" | "load">();
  const busy = !!task;
  const [converted, setConverted] = useState<{ file: File; url: string }>();
  const [error, setError] = useState("");
  useEffect(
    () => () => {
      if (converted) URL.revokeObjectURL(converted.url);
    },
    [converted],
  );
  function reset() {
    setConverted(undefined);
    setError("");
  }
  async function convert() {
    if (!history) return;
    setTask("convert");
    reset();
    try {
      const file = new File([await convertRoms(history, grid)], "currents.nc", {
        type: "application/x-netcdf",
      });
      setConverted({ file, url: URL.createObjectURL(file) });
    } catch (err) {
      setError(String(err));
    } finally {
      setTask(undefined);
    }
  }
  async function load(file: File) {
    if (!onRoms) return;
    setTask("load");
    setError("");
    try {
      await onRoms(file);
    } catch (err) {
      setError(String(err));
    } finally {
      setTask(undefined);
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
        {onRoms && converted && (
          <button disabled={busy} onClick={() => load(converted.file)}>
            Use on map
          </button>
        )}
      </div>
      <div role="status">
        {task === "convert" && "Converting in your browser…"}
        {task === "load" && "Loading currents… "}
        {converted && (
          <a download="currents.nc" href={converted.url}>
            Download currents.nc
          </a>
        )}
      </div>
      {onRoms && (
        <>
          <label>
            Open converted currents.nc
            <input
              type="file"
              accept=".nc"
              disabled={busy}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void load(file);
              }}
            />
          </label>
          <p>
            Map replay needs at least one hour of currents within the Gulf of
            Guinea map area.
          </p>
        </>
      )}
      {error && <pre role="alert">{error}</pre>}
    </>
  );
}

export function BrowserLab({
  meta,
  onRoms,
}: {
  meta?: LabMeta;
  onRoms?: UseRoms;
}) {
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
          <PythonExercise meta={meta} />
        </div>
        <div hidden={!roms}>
          <RomsConverter
            onRoms={
              onRoms &&
              (async (file) => {
                await onRoms(file);
                dialog.current?.close();
              })
            }
          />
        </div>
      </dialog>
    </>
  );
}
