import { requestData } from "./browserEngine";
import { useRef, useState } from "react";
import type { Metadata, Result } from "./types";
import { modelRoute } from "./models";
import "./DepthLab.css";
import notebook from "../../notebooks/03_depth.ipynb?url";

const levels = [0, 10, 30];
const colors = ["#79edff", "#ffc96a", "#ffabc9"];
const origin = [-0.2, 5.16];
type Point = [number, number];

export type LabMeta = Pick<
  Metadata,
  "current_model" | "source" | "sha256" | "start"
>;

export function labArchive(meta?: LabMeta) {
  // An imported file may not cover the Accra release and full day of the exercises.
  const archive = meta?.current_model === "roms" ? undefined : meta;
  const start = new Date(archive?.start ?? "2022-05-08T09:00:00Z");
  return {
    model: archive?.current_model ?? "hycom",
    source: archive?.source ?? "HYCOM GOFS 3.1",
    start: start.toISOString().replace(".000Z", "Z"),
    sha256: archive?.sha256,
  };
}
type Archive = ReturnType<typeof labArchive>;

async function compare({ model, start, sha256: expected }: Archive) {
  const runs = await Promise.all(
    levels.map(async (depth_m) => {
      const response = await requestData(modelRoute("/runs", model), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lon: origin[0],
          lat: origin[1],
          start,
          hours: 24,
          depth_m,
          count: 1,
          spread_m: 0,
          seed: 212,
          kh_m2_s: 0,
          kz_m2_s: 0,
          step_s: 300,
        }),
      });
      if (!response.ok) throw Error();
      return (await response.json()) as Result;
    }),
  );
  return runs.map(({ frames, sha256, config }, i) => {
    if (
      !sha256 ||
      sha256 !== (expected ?? runs[0].sha256) ||
      config.depth_m !== levels[i] ||
      frames.length !== 25
    )
      throw Error();
    return frames.map(({ reference, reference_status, time }, hour) => {
      if (
        reference_status !== "active" ||
        reference.length !== 2 ||
        !reference.every(Number.isFinite) ||
        Date.parse(time) !== Date.parse(start) + hour * 3600000
      )
        throw Error();
      return reference;
    });
  });
}
const coord = (value: number, pos: string, neg: string) =>
  Math.abs(value).toFixed(3) + "° " + (value < 0 ? neg : pos);
function Chart({ paths, hour }: { paths: Point[][]; hour: number }) {
  const all = paths.flat();
  const left = Math.min(...all.map((p) => p[0])),
    bottom = Math.min(...all.map((p) => p[1]));
  const width = Math.max(...all.map((p) => p[0])) - left,
    height = Math.max(...all.map((p) => p[1])) - bottom;
  const aspect = Math.cos((origin[1] * Math.PI) / 180);
  const scale = Math.min(
    600 / (aspect * width || 1e-6),
    150 / (height || 1e-6),
  );
  function project([lon, lat]: Point) {
    return [
      340 + (lon - left - width / 2) * scale * aspect,
      109 - (lat - bottom - height / 2) * scale,
    ];
  }
  const [x, y] = project(paths[0][0]);
  return (
    <svg
      role="img"
      aria-label={
        "Three fixed-depth tracks through hour " +
        hour +
        ". Coordinates follow in the table."
      }
      viewBox="0 0 680 220"
    >
      <path
        d={"M0 " + y + "H680 M" + x + " 0V220"}
        stroke="#6f91a4"
        strokeDasharray="3 6"
      />
      <g fill="currentColor" fontSize="16">
        <text x="12" y="22">
          ↑ North
        </text>
        <text x="668" y="210" textAnchor="end">
          East →
        </text>
      </g>
      {paths.map((path, i) => {
        const [cx, cy] = project(path[hour]);
        return (
          <g key={i} stroke={colors[i]} fill="none" strokeWidth="4">
            <polyline
              points={path
                .slice(0, hour + 1)
                .map((p) => project(p).join(","))
                .join(" ")}
              strokeDasharray={["none", "12 5", "3 4"][i]}
            />
            <circle cx={cx} cy={cy} r="5" />
            {hour === 24 && (
              <text
                x={cx}
                y={cy - 13}
                textAnchor="middle"
                stroke="#051b2b"
                strokeWidth="5"
                paintOrder="stroke"
                fontSize="18"
                fill={colors[i]}
              >
                {levels[i]} m
              </text>
            )}
          </g>
        );
      })}
      <circle cx={x} cy={y} r="4" fill="white" />
    </svg>
  );
}
export function DepthLab({ meta }: { meta?: LabMeta }) {
  return <DepthExercise key={meta?.sha256} archive={labArchive(meta)} />;
}

function DepthExercise({ archive }: { archive: Archive }) {
  const release = new Date(archive.start).toLocaleString("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  const title = useRef<HTMLHeadingElement>(null);
  const [prediction, predict] = useState("");
  const [paths, setPaths] = useState<Point[][]>([]);
  const [hour, setHour] = useState(24);
  const [state, setState] = useState<"ready" | "busy" | "error">("ready");
  async function run() {
    title.current?.focus();
    setState("busy");
    try {
      setPaths(await compare(archive));
      setState("ready");
    } catch {
      setState("error");
    }
  }
  const direction = paths.length
    ? paths[2][24][0] > origin[0]
      ? "East"
      : paths[2][24][0] < origin[0]
        ? "West"
        : "Neither"
    : "";
  return (
    <div className="depth-lab">
      <h3 tabIndex={-1} ref={title}>
        Does the current change with depth?
      </h3>
      <p>
        Off Accra · {release} UTC · {archive.source}
      </p>
      {!paths.length ? (
        <>
          <p>
            Release three markers at the same spot, at the surface and at 10 and
            30 metres. Each stays at its original depth.
          </p>
          <fieldset disabled={state === "busy"}>
            <legend>
              After 24 hours, where will the deeper marker end up relative to
              the release?
            </legend>
            {["East", "West", "Neither"].map((answer) => (
              <label key={answer}>
                <input
                  type="radio"
                  name="prediction"
                  checked={prediction === answer}
                  onChange={() => predict(answer)}
                />
                {answer}
              </label>
            ))}
          </fieldset>
          <button disabled={!prediction || state === "busy"} onClick={run}>
            Compare depths
          </button>
          {state === "error" && (
            <p role="alert">
              Couldn't load all three tracks. Check the historical cache and try
              again.
            </p>
          )}
        </>
      ) : null}
      <div role="status">
        {state === "busy"
          ? "Computing three fixed-depth tracks…"
          : paths.length
            ? "Your prediction was " +
              prediction.toLowerCase() +
              ". At 30 m the marker finished " +
              (direction === "Neither"
                ? "at the same longitude"
                : direction.toLowerCase() + " of the release") +
              " after 24 hours."
            : ""}
      </div>
      {paths.length > 0 && (
        <>
          <div className="depth-grid">
            <div>
              <Chart paths={paths} hour={hour} />
              <label>
                Hour {hour} of 24
                <input
                  type="range"
                  min="1"
                  max="24"
                  value={hour}
                  onChange={(e) => setHour(+e.target.value)}
                />
              </label>
            </div>
            <div>
              <table>
                <caption>Marker positions at hour {hour}</caption>
                <thead>
                  <tr>
                    <th>Depth</th>
                    <th>Longitude</th>
                    <th>Latitude</th>
                  </tr>
                </thead>
                <tbody>
                  {paths.map((path, i) => (
                    <tr key={i}>
                      <th scope="row" style={{ color: colors[i] }}>
                        {levels[i]} m
                      </th>
                      <td>{coord(path[hour][0], "E", "W")}</td>
                      <td>{coord(path[hour][1], "N", "S")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p>White dot · Release at 0.200° W, 5.160° N</p>
            </div>
          </div>
          <p>
            At different depths, the water can flow in different directions.
            Each line follows a separate marker with mixing and diffusion off.
            Would this pattern repeat tomorrow?
          </p>
          <button
            onClick={() => {
              title.current?.focus();
              predict("");
              setPaths([]);
              setHour(24);
            }}
          >
            Start over
          </button>
        </>
      )}
      <p>
        <a download="03_depth.ipynb" href={notebook}>
          Download editable Python exercises
        </a>{" "}
        · The notebook uses the local HYCOM archive and project Python kernel.
      </p>
    </div>
  );
}
