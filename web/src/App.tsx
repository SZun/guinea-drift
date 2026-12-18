import { requestData, isPages } from "./browserEngine";
import { BrowserLab } from "./BrowserLab";
import { FieldLab } from "./FieldLab";
import { useEffect, useState, useRef } from "react";
import type { Metadata, Run, Result } from "./types";
import {
  Waves,
  Maximize,
  Minimize,
  Clock3,
  BookOpen,
  ChevronRight,
} from "lucide-react";
import Timeline from "./Timeline";
import Inspector from "./Inspector";
import Controls from "./Controls";
import { modes, settings } from "./Experiments";
import type { Mode } from "./types";
import Lessons from "./Lessons";
import Map from "./Map";

function timestamp(iso: string) {
  return (
    new Date(iso).toLocaleString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "UTC",
    }) + " UTC"
  );
}
async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await requestData(url, init);
  const data = await res.json();
  if (!res.ok)
    throw new Error(
      typeof data.detail === "string"
        ? data.detail
        : "Check the release settings and try again.",
    );
  return data;
}

export default function App() {
  const predict = useRef<(() => void) | null>(null);
  const [lesson, showLesson] = useState(false);
  const [research, setResearch] = useState(false);
  const [present, setPresent] = useState(false);
  const [meta, setMeta] = useState<Metadata>();
  const [config, setConfig] = useState<Run>();
  const [pinned, pin] = useState<Result>();
  const [result, setResult] = useState<Result>();
  const [starting, setStarting] = useState(isPages);
  const [previewTime, setPreviewTime] = useState<string>();
  const [index, setIndex] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);
  function edit(changes: Partial<Run>) {
    pending.current?.abort();
    setConfig({
      ...config!,
      ...changes,
      ...(changes.depth_m === 0 ? { kz_m2_s: 0 } : {}),
    });
    // Keep the displayed currents while discarding obsolete particle results.
    setPreviewTime(
      changes.start !== undefined && changes.start !== config?.start
        ? undefined
        : fieldTime,
    );
    setIndex(0);
    setResult(undefined);
    setError("");
    setBusy(false);
  }
  async function run(settings: Run) {
    const controller = new AbortController();
    pending.current = controller;
    const { signal } = controller;
    setError("");
    setBusy(true);
    try {
      const data = await request<Result>("/runs", {
        signal,
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      if (signal.aborted) return;
      setResult(data);
      setIndex(data.frames.length - 1);
    } catch (err) {
      if (!signal.aborted) {
        setPresent(false);
        setStarting(false);
        setError((err as Error).message);
      }
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }
  useEffect(() => {
    request<Metadata>("/metadata")
      .then((metadata) => {
        setMeta(metadata);
        setConfig(metadata.defaults);
        return run(metadata.defaults);
      })
      .catch((err) =>
        setError(
          err.message || "Cannot load local data. Check the server and reload.",
        ),
      );
  }, []);
  const startup = (
    <div className="startup" role="status">
      <Waves size={38} />
      <h1>Guinea Drift</h1>
      <p>
        {meta ? "Preparing the 24-hour replay…" : "Starting the Python engine…"}
      </p>
      <small>Simulations run on this device.</small>
    </div>
  );
  if (!meta || !config)
    return error ? (
      <p role="alert">{error}</p>
    ) : isPages ? (
      startup
    ) : (
      <p>Loading historical data…</p>
    );
  const frame = result?.frames[index];
  const fieldTime = frame?.time || previewTime || config.start || meta.start;
  return (
    <>
      {starting && !error && startup}
      <header>
        <h1>
          <Waves />
          Guinea Drift
        </h1>
        <nav>
          {["Explore", "Research"].map((mode) => (
            <button
              key={mode}
              aria-pressed={research === (mode === "Research")}
              onClick={() => setResearch(mode === "Research")}
            >
              {mode}
            </button>
          ))}
        </nav>
        <select
          className="mode"
          aria-label="Experiment"
          value={config.mode ?? "rescue"}
          onChange={(event) => {
            setPresent(false);
            edit(settings(meta.defaults, event.target.value as Mode));
          }}
        >
          {Object.entries(modes).map(([key, title]) => (
            <option value={key} key={key}>
              {title}
            </option>
          ))}
        </select>
        <span className="experiment">
          {config.mode && config.mode !== "rescue"
            ? "Illustrative experiment"
            : config.depth_m
              ? "Depth lab"
              : "Search and rescue · Passive surface markers"}
        </span>
        <FieldLab predict={predict} />
        {isPages && <BrowserLab />}
        <button onClick={() => showLesson(true)}>Lessons</button>
        {lesson && (
          <Lessons
            defaults={meta.defaults}
            close={() => showLesson(false)}
            apply={(r) => {
              edit(r);
              setResearch(true);
              setPresent(false);
              showLesson(false);
            }}
          />
        )}
        <span className="archive">Historical replay</span>
        <time>
          <Clock3 aria-hidden="true" />
          {timestamp(fieldTime)}
        </time>
        <button
          className="expand"
          title={present ? "Exit presentation" : "Present"}
          aria-label={present ? "Exit presentation" : "Present"}
          onClick={() => setPresent(!present)}
        >
          {present ? <Minimize /> : <Maximize />}
        </button>
      </header>
      <main className={present ? "present" : ""}>
        {!present && (
          <aside className="setup">
            <Controls
              research={research}
              meta={meta}
              config={config}
              edit={edit}
              submit={() => run(config)}
              busy={busy}
            />
            <button className="predict" onClick={() => predict.current?.()}>
              <BookOpen /> Try a prediction <ChevronRight />
            </button>
            {error && <p role="alert">{error}</p>}
          </aside>
        )}
        <div className="viewer">
          <div className="ocean">
            <Map
              onReady={starting && frame ? () => setStarting(false) : undefined}
              field={{
                time: fieldTime,
                depth: config.depth_m,
                factor: config.current_factor ?? 1,
                digest: meta.sha256,
              }}
              comparison={
                pinned && result && pinned !== result
                  ? pinned.frames[index]
                  : undefined
              }
              second={
                config.second_lon != null && config.second_lat != null
                  ? [config.second_lon, config.second_lat]
                  : undefined
              }
              habitats={result?.habitats}
              memberIds={
                config.mode === "ensemble" ? result?.member_ids : undefined
              }
              sourceIds={
                config.second_lon != null ? result?.source_ids : undefined
              }
              frame={frame}
              history={result?.frames.slice(0, index + 1) ?? []}
              bounds={meta.bounds}
              release={[
                Number.isFinite(config.lon) ? config.lon : meta.defaults.lon,
                Number.isFinite(config.lat) ? config.lat : meta.defaults.lat,
              ]}
              onRelease={(lon, lat) => {
                setPresent(false);
                edit({ lon, lat });
              }}
            />
          </div>
          {result ? (
            <Timeline
              index={index}
              end={result.frames.length - 1}
              seek={setIndex}
            />
          ) : (
            <div className="timeline">
              {busy
                ? "Running simulation…"
                : "Run a simulation to enable playback."}
            </div>
          )}
        </div>
        {!present && (
          <Inspector
            pinned={pinned}
            pin={pin}
            restore={(c) => {
              edit(c);
              setResearch(true);
              void run(c);
            }}
            meta={meta}
            config={config}
            result={result}
            index={index}
            research={research}
          />
        )}
      </main>
      <footer>
        <span title={meta.sha256}>
          Historical {meta.source}
          {config.current_factor !== undefined &&
            config.current_factor !== 1 && (
              <strong> · Current ×{config.current_factor}</strong>
            )}
          {config.mode === "debris" && (
            <strong>
              {" "}
              · Illustrative windage{" "}
              {Number(((config.windage ?? 0) * 100).toFixed(2))}%
            </strong>
          )}
          {config.mode === "ensemble" && (
            <strong>
              {" "}
              · Flow ±{Number(((config.current_range ?? 0) * 100).toFixed(2))}%
            </strong>
          )}
          {config.mode === "larvae" && <strong> · Illustrative biology</strong>}
        </span>
        <span>
          {config.depth_m || 0} m ·{" "}
          {config.kz_m2_s
            ? "Illustrative Kz " +
              config.kz_m2_s +
              " m²/s · No vertical advection"
            : "No vertical mixing"}
        </span>
        <span>Educational use only · No rescue guidance</span>
      </footer>
    </>
  );
}
