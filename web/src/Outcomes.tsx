import type { Result, Frame } from "./types";
function km(m: number | null) {
  return m === null ? "—" : (m / 1000).toFixed(2) + " km";
}
function distance(a: number[], b: number[]) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b[1] - a[1]) * rad) / 2) ** 2 +
    Math.cos(a[1] * rad) *
      Math.cos(b[1] * rad) *
      Math.sin(((b[0] - a[0]) * rad) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(h));
}

export function Outcomes({ result, index }: { result: Result; index: number }) {
  const f = result.frames[index],
    c = result.config;
  const groups = Array.from(new Set(result.source_ids ?? [0]));
  const sources = groups.map((id) =>
    f.status.flatMap((_, i) =>
      (result.source_ids?.[i] ?? 0) === id ? [i] : [],
    ),
  );
  const name = (id: number) => (id === 0 ? "A" : "B");
  if (c.mode === "debris") {
    const mass = (n: number) =>
      (n * (result.weight_per_particle ?? 0)).toFixed(2) + " kg";
    return (
      <>
        <h3>Illustrative mass</h3>
        <dl>
          <dt>Released mass</dt>
          <dd>{mass(f.status.length - (f.stats.unreleased ?? 0))}</dd>
          {(
            ["active", "stranded", "missing", "exited", "unreleased"] as const
          ).map((key) => (
            <div className="pair" key={key}>
              <dt>{key}</dt>
              <dd>{mass(f.stats[key] ?? 0)}</dd>
            </div>
          ))}
        </dl>
        <p>
          Average over run · {((c.mass_kg ?? 0) / c.hours).toFixed(2)} kg/h
          including pulses
        </p>
        <table>
          <caption>Mass by source</caption>
          <thead>
            <tr>
              <th>Site</th>
              <th>Released</th>
              <th>Stranded</th>
            </tr>
          </thead>
          <tbody>
            {sources.map((indices, j) => (
              <tr key={j}>
                <th>{name(j)}</th>
                <td>
                  {mass(
                    indices.filter((i) => f.status[i] !== "unreleased").length,
                  )}
                </td>
                <td>
                  {mass(
                    indices.filter((i) => f.status[i] === "stranded").length,
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </>
    );
  }
  if (c.mode === "larvae")
    return (
      <>
        <h3>Connectivity</h3>
        <table>
          <caption>Settled / spawned by habitat</caption>
          <thead>
            <tr>
              <th>Site</th>
              <th>H1</th>
              <th>H2</th>
            </tr>
          </thead>
          <tbody>
            {sources.map((indices, j) => (
              <tr key={j}>
                <th>{name(j)}</th>
                {indices.every((i) => f.status[i] === "unreleased") ? (
                  <>
                    <td>—</td>
                    <td>—</td>
                  </>
                ) : (
                  [0, 1].map((h) => (
                    <td key={h}>
                      {
                        indices.filter(
                          (i) =>
                            f.status[i] === "settled" &&
                            result.settlement_ids?.[i] === h,
                        ).length
                      }{" "}
                      /{" "}
                      {
                        indices.filter((i) => f.status[i] !== "unreleased")
                          .length
                      }
                    </td>
                  ))
                )}
              </tr>
            ))}
          </tbody>
        </table>
        <dl>
          <dt>Settled</dt>
          <dd>{f.stats.settled}</dd>
          <dt>Expired</dt>
          <dd>{f.stats.expired}</dd>
        </dl>
        <p>
          Mortality and end of lifetime both count as expired. Settlement is
          checked hourly.
        </p>
      </>
    );
  if (c.mode === "ensemble")
    return (
      <>
        <h3>Forcing members</h3>
        <dl>
          <dt>Within RMS</dt>
          <dd>{km(f.stats.within_m ?? null)}</dd>
          <dt>Between RMS</dt>
          <dd>{km(f.stats.between_m ?? null)}</dd>
        </dl>
        <table>
          <caption>Mean active position (°)</caption>
          <thead>
            <tr>
              <th>Flow</th>
              <th>Lat</th>
              <th>Lon</th>
            </tr>
          </thead>
          <tbody>
            {result.member_factors?.map((factor, j) => {
              const ids = f.status.flatMap((state, i) =>
                state === "active" && result.member_ids?.[i] === j ? [i] : [],
              );
              const avg = (xs: number[]) =>
                ids.length
                  ? (ids.reduce((a, i) => a + xs[i], 0) / ids.length).toFixed(3)
                  : "—";
              return (
                <tr key={j}>
                  <th>{factor.toFixed(2)}×</th>
                  <td>{avg(f.lat)}</td>
                  <td>{avg(f.lon)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p>
          The current changes for a whole group. Diffusion separates markers
          within each group. Draws are paired between groups. Arrows show the
          central current. The two squared radii sum to total mean squared
          spread.
        </p>
      </>
    );
  return null;
}

export function Comparison({
  result,
  index,
  pinned,
  pin,
}: {
  result?: Result;
  index: number;
  pinned?: Result;
  pin: (r?: Result) => void;
}) {
  const f = result?.frames[index];
  const previous = pinned?.frames[index];
  const path = result?.frames
    .slice(0, index + 1)
    .reduce(
      (sum, frame, i, frames) =>
        sum + (i ? distance(frames[i - 1].reference, frame.reference) : 0),
      0,
    );
  return (
    <section className="compare">
      {path !== undefined && (
        <p>
          Reference path · {km(path)} <small>(hourly chords)</small>
        </p>
      )}
      {pinned && (
        <>
          <h3>Pinned seed {pinned.config.seed}</h3>
          {pinned.source && (
            <p>
              {pinned.source} · {pinned.config.start.slice(0, 10)}
            </p>
          )}
          {previous &&
            f &&
            Date.parse(previous.time) !== Date.parse(f.time) && (
              <p>Different dates. Comparing elapsed time only.</p>
            )}
          <p>
            {pinned.config.mode ?? "rescue"} · K {pinned.config.kh_m2_s} m²/s ·{" "}
            {pinned.config.depth_m} m
          </p>
          {previous && f ? (
            <ComparisonDetails a={previous} b={f} hour={index} />
          ) : (
            <p>Choose a shared elapsed hour.</p>
          )}
          <button onClick={() => pin(undefined)}>Clear comparison</button>
        </>
      )}
      {result && pinned !== result && (
        <button onClick={() => pin(result)}>
          {pinned ? "Replace pin" : "Pin run"}
        </button>
      )}
    </section>
  );
}
function ComparisonDetails({
  a,
  b,
  hour,
}: {
  a: Frame;
  b: Frame;
  hour: number;
}) {
  const delta =
    a.stats.lat === null || b.stats.lat === null
      ? null
      : distance([a.stats.lon!, a.stats.lat], [b.stats.lon!, b.stats.lat]);
  return (
    <dl>
      <dt>Pinned RMS +{hour} h</dt>
      <dd>{km(a.stats.rms_m)}</dd>
      <dt>Center gap</dt>
      <dd>{km(delta)}</dd>
    </dl>
  );
}
