# Guinea Drift Interview Release Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Demonstrate historical Ghana drift, reproducible spread and depth sensitivity offline before 6 PM Central.

**Architecture:** A local Python model reads a verified historical cache. FastAPI exposes the same run interface used by scripts to a bundled browser client.

**Tech Stack:** OpenDrift, Xarray, Shapely, PyProj, uv, FastAPI, React, TypeScript, Vite, pnpm, pytest, Vitest and Playwright.

**Spec:** [Approved design](../specs/2026-12-18-guinea-drift-design.md)

## Global constraints

Use parallel agents for independent tasks 1, 2 and 8, then scientific and interface work against agreed fixtures. Review each increment. Never ship synthetic replacements, remote dependencies, unsupported controls or rescue predictions. Preserve the surface milestone before optional depth changes. Freeze features by 4 PM Central. Defer optional containment, additional scenarios and exports until release checks and rehearsal are secure. No publication or paid services.

Run configuration keys are lon, lat, start (ISO time), hours, count, spread_m, kh_m2_s, seed and step_s. Tracks arrays use time then particle. Status values are active, stranded, exited and missing. Pin framework and dependency versions. Check all approved design constraints during each review.

## Review focus

- Greenwich seam must not reverse currents or duplicate nodes (1).
- A thin land barrier must strand a particle despite wet endpoints (2, 5).
- Missing interpolation support must never imply calm water (3).
- Empty active sets must not produce invalid statistics (6).
- Late responses must not overwrite newer experiments (9).

### Task 1 — Historical forcing

**Files:** drift/forcing.py, pyproject.toml, uv.lock. Test with tests/test_forcing.py.

**Interface:** prepare(target: Path) -> Path and load(path: Path) -> xr.Dataset with u,v(time,depth,lat,lon) in m/s.

- [ ] Decode the three reference pairs in the spec. Assert continuous Greenwich ordering, unique timestamps, three-hour spacing, fill masking before scaling and rejection of corrupt hashes or incomplete downloads.
- [ ] Run `uv run pytest -q tests/test_forcing.py` and confirm failure for the missing behavior before implementing each increment.
- [ ] Cache 8–10 May 2022 from 09:00, 3°W–2°E and 3–6°N through at least 40 m. Write atomic NetCDF and query, checksum, license and processing manifest. Verify time basis. Retry smaller historical subsets if needed.
- [ ] Rerun the same command to green and refactor with passing tests.
- [ ] Review and commit only the scoped files.

### Task 2 — Shoreline

**Files:** drift/land.py, data/land.geojson. Test with tests/test_land.py.

**Interface:** first_contact(a: Point, b: Point) -> Point | None in longitude and latitude.

- [ ] Cross a narrow island with both endpoints wet, graze a cape and miss land entirely. Assert first intersection in travel order.
- [ ] Run `uv run pytest -q tests/test_land.py` and confirm failure for the missing behavior before implementing each increment.
- [ ] Clip credited Natural Earth land once for both rendering and Shapely collision checks.
- [ ] Rerun the same command to green and refactor with passing tests.
- [ ] Review and commit only the scoped files.

### Task 3 — Framework reader

**Files:** drift/reader.py. Test with tests/test_reader.py.

**Interface:** reader(ds: xr.Dataset) -> BaseReader using load output.

- [ ] Match a linear four-dimensional fixture at fractional coordinates and the HYCOM profile. Reject masked positive-weight neighbors and out-of-range lookups, but accept exact valid nodes.
- [ ] Run `uv run pytest -q tests/test_reader.py` and confirm failure for the missing behavior before implementing each increment.
- [ ] Try OpenDrift with uv on Python 3.12. Check positive-down to negative-z conversion. Disable automatic network sources and fallback currents. If installation or reader fails after 30 minutes of repair, verify Parcels against the same contract and document the switch.
- [ ] Rerun the same command to green and refactor with passing tests.
- [ ] Review and commit only the scoped files.

### Task 4 — Surface transport

**Files:** drift/model.py, drift/config.py. Test with tests/test_model.py.

**Interface:** simulate(config: Run, ds: xr.Dataset) -> Tracks with time, particle IDs, lon, lat, depth_m, status, reference and replay metadata.

- [ ] Check zero flow, uniform displacement against geodesics, rotation, sinusoid, convergence on halving step, seeded replay across interleaved runs, and 2Kt axis variances and 4Kt radial second moment within five sampling standard errors for independent point releases.
- [ ] Run `uv run pytest -q tests/test_model.py` and confirm failure for the missing behavior before implementing each increment.
- [ ] Run the framework with reader(ds), horizontal diffusion and separate deterministic center path. Start with RK4, 300 s steps and hourly frames. Record actual integrator, draws, seed, version, data hash and cadence. Validate step size against grid displacement.
- [ ] Rerun the same command to green and refactor with passing tests.
- [ ] Review and commit only the scoped files.

### Task 5 — Fates and releases

**Files:** drift/model.py, drift/config.py. Test with tests/test_fates.py.

**Interface:** simulate with first_contact on each accepted step.

- [ ] Reject land centers, invalid spreads and unsupported dates. Test wet-conditioned Gaussian sampling, early exits, intervening shoreline and missing support. Require totals equal releases at every frame.
- [ ] Run `uv run pytest -q tests/test_fates.py` and confirm failure for the missing behavior before implementing each increment.
- [ ] Draw horizontal spread in local metres, disclose wet conditioning and rejected draws. Freeze first terminal fate and stop coordinates at contact. Distinguish missing data from open exits.
- [ ] Rerun the same command to green and refactor with passing tests.
- [ ] Review and commit only the scoped files.

### Task 6 — Diagnostics

**Files:** drift/stats.py. Test with tests/test_stats.py.

**Interface:** summarize(tracks: Tracks) -> list[FrameStats].

- [ ] Check symmetric clouds of known radius, one active marker, all markers lost, and mixed fates.
- [ ] Run `uv run pytest -q tests/test_stats.py` and confirm failure for the missing behavior before implementing each increment.
- [ ] Compute metric active centroid, RMS radius and fate counts. Return null for undefined values.
- [ ] Rerun the same command to green and refactor with passing tests.
- [ ] Review and commit only the scoped files.

### Task 7 — Local API

**Files:** drift/api.py, Makefile. Test with tests/test_api.py.

**Interface:** GET /metadata and POST /runs accepting Run and returning Tracks plus FrameStats.

- [ ] Test replay, concurrent seeds, invalid dates, missing cache and oversized requests. Assert finite JSON and actionable errors.
- [ ] Run `uv run pytest -q tests/test_api.py` and confirm failure for the missing behavior before implementing each increment.
- [ ] Serialize runs, constrain duration to available forcing and particle count to measured limits up to 10000. Bind loopback only. Serve built static files and local metadata.
- [ ] Rerun the same command to green and refactor with passing tests.
- [ ] Review and commit only the scoped files.

### Task 8 — Interface prototypes

**Files:** web/prototypes.html, docs/interface.md. Test with visual inspection.

**Interface:** Two disposable layouts with common historical provenance and model warnings.

- [ ] Compare instrument layout with collapsible side panels against a full-width map with bottom inspector at laptop and large screen sizes.
- [ ] Use frontend-design and prototype skills. Present both for evaluation before production frontend. Label previews and omit invented results.
- [ ] Verify against the approved design and resolve review findings.
- [ ] Review and commit only the scoped files.

### Task 9 — Historical map and controls

**Files:** web/src/App.tsx, web/src/Map.tsx, web/src/style.css, web/index.html, web/src/main.tsx, web/tsconfig.json, web/vite.config.ts, web/package.json, web/pnpm-lock.yaml. Test with web/src/App.test.tsx.

**Interface:** React client of /metadata and /runs.

- [ ] Test coordinate click round trip, stale results arriving after a new run, rejected runs, valid time bounds, parameter edits and keyboard playback. Switching views must preserve the current frame.
- [ ] Run `pnpm --dir web exec vitest run src/App.test.tsx` and confirm failure for the missing behavior before implementing each increment.
- [ ] Render local land, sampled arrows, amber reference, cyan particles, time, scale and legend. Connect release, spread, K, count, duration, seed, timeline, inspector, presentation and Explore/Research controls. Show dates, source and educational warning throughout.
- [ ] Rerun the same command to green and refactor with passing tests.
- [ ] Review and commit only the scoped files.

### Task 10 — Depth experiment

**Files:** drift/model.py, drift/config.py, web/src/Depth.tsx. Test with tests/test_depth.py, web/src/Depth.test.tsx.

**Interface:** Run adds depth_m and kz_m2_s for lab only. Tracks retains positive-down depths.

- [ ] Check fixed-depth shear, zero mixing, mixed vertical variance away from boundaries, surface reflection, masked depths and lower data limits. Verify linked plot time and surface-only rescue.
- [ ] Run `uv run pytest -q tests/test_depth.py && pnpm --dir web exec vitest run src/Depth.test.tsx` and confirm failure for the missing behavior before implementing each increment.
- [ ] Use framework vertical mixing with illustrative constant Kz for submerged tracers. Disable resolved vertical advection. Label fixed-depth runs separately. Expose only verified modes.
- [ ] Rerun the same command to green and refactor with passing tests.
- [ ] Review and commit only the scoped files.

### Task 11 — Offline release

**Files:** web/playwright.config.ts, web/tests/e2e/demo.spec.ts, scripts/benchmark.py, README.md, docs/validation.md. Test with web/tests/e2e/demo.spec.ts.

**Interface:** make demo launches cached build on loopback.

- [ ] Start cold with external requests blocked. Fail on external dependency, console error, unresponsive control or incorrect replay. Inspect 1280×720 and 2560×1440 screenshots.
- [ ] Run `pnpm --dir web exec playwright test tests/e2e/demo.spec.ts` and confirm failure for the missing behavior before implementing each increment.
- [ ] Run Playwright and agent-browser on Mac. Measure 100, 1000, 5000 and 10000 particles at 6 and 24 h. Record actual timing, errors, versions, tolerances and limitations. Run locked install, lint, type checks, builds, all suites, independent code review and verification before tagging verified release.
- [ ] Rerun the same command to green and refactor with passing tests.
- [ ] Review and commit only the scoped files.

### Task 12 — Interview handoff

**Files:** docs/interview.md, AGENTS.md, CONTRIBUTING.md, LICENSE, docs/methods.md. Test with rehearsal against tagged build.

**Interface:** README links to reproducible installation, configuration, data, API and scientific documentation.

- [ ] Time both scripts and trace every claim to running software or primary sources. Flag any mismatch.
- [ ] Cover 30-second pitch, three- and five-minute scripts, math, novice and expert explanations, provenance, circulation versus transport, course fit, 20 answers, 10 questions, limitations, lesson, code walkthrough, AI disclosure, study sheet, backup screenshots and semester roadmap. Separate original BSD-3-Clause code and third-party terms.
- [ ] Verify against the approved design and resolve review findings.
- [ ] Review and commit only the scoped files.
