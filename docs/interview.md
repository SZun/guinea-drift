# Rehearse Guinea Drift

> This archive records the original smaller grid and earlier interface. For the current demonstration use the [regional walkthrough](platform.md) and [film](../walkthrough/README.md).

Start with one question. **Would a marker 30 metres below the surface travel in the same direction?** Give the listener time to predict.

## Set up the room

1. Before the interview, run `make install` from the repository root. Run `make prepare` online if the historical cache is absent.
2. Run `make demo`. Open [Guinea Drift](http://127.0.0.1:8000/) and [the dataset metadata](http://127.0.0.1:8000/metadata) in separate tabs.
3. Check the UTC range. Match the SHA-256 digest to `data/regional.json` for a current installation or `data/hycom.json` for the original rehearsal. Keep the cache local. Check that the chart, counts, and source appear with Wi-Fi off.
4. Record the default end frame before changing settings. Capture a second frame at 30 m with vertical mixing off. On macOS, press Shift-Command-4 and select the full window. Keep the date, controls, legend, source, and educational warning visible.
5. Save the images locally as `surface.png` and `depth-30m.png`. Open both in Preview. Reload the live page to reset the experiment.

If the server fails, say that you are showing saved runs. Compare the screenshots at equal elapsed times. If you lack verified images, use the source sample below and work the arithmetic on paper. Skip claims about the final cloud. The disposable layouts contain no results.

### Keep the measured backups open

The rehearsal used the 8 May 2022 09:00 to 9 May 09:00 UTC subset. All three runs used 2,000 markers, 450 m release spread, seed 212, 300 s steps, and Kz = 0. All markers remained active. The table reports the active centroid and RMS radius after 24 hours. The links open the saved Chromium views at 1280 × 720.

| Backup | Horizontal K in m²/s | Latitude | Longitude | RMS radius |
| --- | ---: | ---: | ---: | ---: |
| [Surface](rehearsal/surface.png) | 16 | 5.253° N | 0.163° E | 2.52 km |
| [Surface without diffusion](rehearsal/surface-zero.png) | 0 | 5.253° N | 0.163° E | 0.71 km |
| [Fixed 30 m](rehearsal/depth-30m.png) | 0 | 5.159° N | 0.213° W | 0.67 km |

The surface reference moved east. At 30 m the reference ended slightly west of the release. Zoom in to separate the deep reference from the crosshair. The cache used for these screenshots has SHA-256 `00f023cf897c83dc61a77c286c0c3712eedb6dd0de70c0545ce01c56745e752e`. It contains 0, 10, and 30 m levels. For a separate mixing example, start at 10 m. Check how many particles lose data support.

### Budget time for the listener

Local macOS speech synthesis at a requested rate of 150 words per minute read the quoted pitch in 21 seconds. The three-minute script took 79 seconds of speech. Adding the two inserts gave 146 seconds for the longer script. Reserve the balance for predictions, control changes, playback, and discussion. These are speech timings only. Rehearse live with a timer before presenting.

## Give a 30-second pitch

> Would a marker below the surface follow one released above it? Guinea Drift lets students test that question off Ghana. They follow a cloud of passive markers through historical ocean currents, change one assumption, and replay the experiment. The important part is explaining where the arrows come from and why a precise-looking track can still be wrong.

## Run the three-minute demonstration

**0:00 to 0:35.** Point to Accra, the date, and the release crosshair. Invite a prediction.

> Imagine releasing two markers here at the same time. One stays at the surface. The other stays thirty metres down. Which way would each go? Before we look at the answer, tell me what information you would need.

**0:35 to 1:10.** Select **Restart**, then **Play**. Pause halfway. Read one current from the inspector.

> Each arrow shows a historical model current at a particular place and time. The east and north components give its direction and speed together. The amber diamond starts at the release center. It follows changing currents without random spreading. Each cyan point follows its own path.

**1:10 to 1:55.** Move to the last hour. Record RMS radius and active count. Change horizontal K from 16 to 0. Keep seed 212. Select **Compute simulation**.

> I changed how much unresolved spreading the model adds. The starting cloud still has width. Even without random steps, neighboring markers can encounter different currents. We should compare the radius and the number still active. Losing distant markers can shrink the radius without moving the others closer together.

**1:55 to 2:35.** In **Research**, keep horizontal K at zero. Set depth to 30 m and vertical Kz to zero. Run again. Compare the two amber endpoints using the surface image with K = 0.

> The reference isolates a change in depth. The arrows now sample currents at the new depth. Look at the direction and distance from the crosshair. Did your prediction hold? A difference here tells us about this place and time. We would need more dates to generalize.

**2:35 to 3:00.** Show the source and close.

> Every marker shares the same historical flow. A mistake in that flow can carry the entire cloud the wrong way. I would next compare the model with an independent drifter track and ask what students learned from the comparison.

## Run the five-minute demonstration

Use the same three-minute script. Insert these two minutes after the first playback. Resume the shorter script at its 1:10 cue when the room clock reaches 3:10.

**1:10 to 1:55.** Show the source sample below. Point out its coordinates and contrast them with the release.

> Here is a separate check on the input. At four degrees north, near Greenwich, the file stores sixty-three and minus one hundred seventy-eight. Multiply each by one thousandth. That gives metres per second east and north. A negative north component means south. At thirty metres the east component changes sign. That gives us a reason to test depth. It cannot tell us the whole route off Accra.

**1:55 to 2:35.** Write the constant-current displacement on paper. Open `drift/model.py` at `Stages.advect`.

> If we held the surface velocity constant for five minutes, we would move about nineteen metres east and fifty-three metres south. The software samples the current several times during a step because position and time change. Then it adds independent random displacements to the cloud. We save positions hourly, so two neighboring frames contain many integration steps.

**2:35 to 3:10.** Show the fate counts. Ask which markers contribute to the radius.

> Look at the coastline. A marker can cross land between saved frames. We check the straight segment at every integration step. A crossing stops the marker. Running out of current data is a separate outcome. Neither contributes to the active radius. Even these checks can miss motion between step endpoints.

## Explain the science at two levels

**For a beginner.** An arrow answers "Which way is the water moving here?" A track answers "Where did this marker go?" A current can turn as the marker moves. A group can stretch even if every marker follows the current exactly.

**For a numerical methods audience.** HYCOM supplies an Eulerian velocity field. Guinea Drift solves a one-way Lagrangian transport problem. Particles have no feedback on the flow. The project does not solve the momentum, temperature, or salinity equations.

### Decode one historical value

Use the [source query and metadata in the research brief](research.md#data-feasibility). HYCOM GOFS 3.1 GLBy0.08 experiment 93.0 supplies the historical analysis. At 09:00 UTC on 8 May 2022 the example point lies at 4° N and 359.92004° E, or about 0.08° W. These are model values. The inspector samples a different location near the cloud.

| Depth | East in m/s | North in m/s |
| --- | ---: | ---: |
| 0 m | +0.063 | −0.178 |
| 10 m | +0.014 | −0.244 |
| 30 m | −0.168 | −0.109 |

Mask the packed fill value −30000 first. Apply the scale 0.001 and offset zero to valid data. The surface example gives `(63, −178) × 0.001 × 300 = (18.9, −53.4)` metres in a constant-current step. The [design records the depth query](superpowers/specs/2026-12-18-guinea-drift-design.md#forcing-and-provenance).

### Derive one step

Let **U** denote east and north velocity. For local metric coordinates, the classical fourth-order Runge-Kutta approximation uses four velocity samples.

```text
k1 = U(x, t)
k2 = U(x + k1 Δt/2, t + Δt/2)
k3 = U(x + k2 Δt/2, t + Δt/2)
k4 = U(x + k3 Δt, t + Δt)
Δx_adv = Δt (k1 + 2k2 + 2k3 + k4) / 6
Δx_random = √(2 K Δt) Z
```

Explain the [solid rotation check](../tests/test_benchmarks.py). A marker in the analytic field should return to its starting point after one full turn. This test exposed a discrepancy in the installed OpenDrift 1.14.13 routine `advect_ocean_current`. It uses a half step for `dist3`. Classical RK4 evaluates the fourth velocity at a full step from the start using the third velocity. Guinea Drift implements those stage positions in `Stages.advect` and calls OpenDrift's `update_positions` with the weighted velocity.

OpenDrift advances geographic coordinates. The displayed equations describe the local approximation in metres. Each component of Z is an independent standard normal draw. With K = 16 m²/s and Δt = 300 s, the random step has a standard deviation of about 98 m per axis. The amber reference receives no random displacement.

For a point release in uniform flow without boundaries, variance per axis grows as 2Kt. Mean square radius about the population center grows as 4Kt. An independent Gaussian release with per-axis deviation σ adds 2σ² to that second moment. Quadrupling K doubles the diffusion-only RMS radius. Shear, boundaries, conditional sampling, and finite particle counts affect the empirical result.

### Walk through the code

1. Open [forcing.py](../drift/forcing.py). Follow the longitude split at Greenwich, CF decoding, validation, NetCDF write, and checksum check.
2. In [reader.py](../drift/reader.py), follow the interpolation axes in order of time, depth, latitude, and longitude. A missing neighbor with positive weight invalidates the sample. A zero-weight dry neighbor has no effect.
3. Find `release` and `_simulate` in [model.py](../drift/model.py). Wet-only resampling can bias a release near land. The final array entry carries the reference. The project controls the time loop and RK4 stages. OpenDrift supplies particle state, position updates, horizontal diffusion, and vertical mixing.
4. Follow `first_contacts` in [land.py](../drift/land.py). Compare the clipped Natural Earth polygons with the chart. A failed velocity stage can end a track before a shoreline contact resolves.
5. Check [stats.py](../drift/stats.py). It computes the active centroid and RMS distance in a local azimuthal equidistant projection. An empty active set has no center or radius.
6. Open [api.py](../drift/api.py) at `/runs`. Trace a frame into [Map.tsx](../web/src/Map.tsx). The chart draws active positions and a sample of trails. The arrows use the release depth even when particles mix.
7. Compare [the uniform flow tests](../tests/test_model.py) and [the depth tests](../tests/test_depth.py). Explain what each artificial field isolates. Run `make test` to inspect the current outcome.

## Practise twenty answers

1. **What did you build?** A local experiment that follows markers in historical currents and exposes assumptions students can change.
2. **Why Ghana?** The Gulf of Guinea connects the transport question to regional ocean modeling exercises. The release is an example, without a documented incident.
3. **What does HYCOM do?** It supplies the historical circulation analysis. Guinea Drift reads the resulting velocities.
4. **Why use OpenDrift?** Its transport kernels support geographic motion and vertical mixing. The project controls interpolation, time, and termination.
5. **What does the amber path mean?** A center release follows advection alone at the selected initial depth. In nonlinear flow the cloud centroid can follow a different path.
6. **What does spread mean?** The standard deviation of each local horizontal release coordinate in metres, before conditioning on water.
7. **How does K differ?** K controls accumulated random displacement in m²/s. Spread applies once at release.
8. **Why a seed?** It lets us replay a run with the same inputs, data, software, and draw order. Changing the seed tests sampling sensitivity.
9. **What if K is zero?** Initial spread and shear can still separate particles. Set both spread and K to zero to isolate advection at fixed depth.
10. **Why use several clocks?** The target currents are three hours apart. The default solver takes five-minute steps and saves hourly frames. Interpolation adds no new observations.
11. **Why RK4?** It samples changing velocity within each step. Interpolation, coast contact, and random motion limit accuracy. Fourth-order convergence of the full experiment is unproven.
12. **How would you test the step?** Set K and Kz to zero. Compare endpoints at 300 and 150 seconds. Check fates and repeat at a finer step.
13. **What happens at the coast?** A resolved intersection strands the marker. The map can omit small barriers. Curved paths and random excursions can cross between checks.
14. **What happens at the edge?** Leaving the horizontal domain counts as exited. Missing support counts separately. Check that all four counts sum to the release count.
15. **Is this three-dimensional?** Fixed-depth runs compare horizontal fields. Submerged mixing can change depth and therefore the next horizontal velocity. The data supply no resolved vertical advection.
16. **What is Kz?** An illustrative constant vertical diffusivity. Mixed markers reflect at the surface. Exceeding the depth support ends the track. The data limit says nothing about seabed depth.
17. **Why can the mean depth stay steady?** Upward and downward changes can cancel. The mean alone cannot measure vertical spread.
18. **Do more particles make a forecast accurate?** They reduce sampling noise under one forcing field. Shared velocity errors remain.
19. **Can this guide rescue?** No. The exercise lacks calibrated uncertainty, person-specific leeway, explicit wind and wave forcing, and operational validation.
20. **How would you assess skill?** Match drifter time, position, and drogue depth. Check assimilation overlap. Evaluate held-out separation over time against a simple baseline.

## Teach one short lesson

Give pairs two minutes to predict how a wider release differs from larger K. Give them four minutes to compare equal-time runs with one change. Have one student record active count and radius. Have the other describe the amber path. Swap roles and repeat at depth.

For the exit question, ask why the radius could fall while the active count falls. A strong answer identifies selection of the survivors and proposes checking the stranded, missing, and exited counts.

## Connect to the course

The [regional research brief](research.md#regional-evidence) links teaching materials and a ROMS example. Present this as an independent companion exercise. The exact course configuration and permission to use its outputs remain open. A transport lesson could follow a circulation lab. Students could explain what changes when they observe a fixed grid cell and then follow a moving marker.

### Choose two of these ten questions

1. What should a student be able to explain after the first modeling lab?
2. Which circulation model and grid will the class use?
3. Can students access a short, authorized velocity history and the matching grid?
4. Are velocities grid-relative or already eastward and northward?
5. Which tidal signals are resolved in the saved output?
6. What sampling interval would reveal the process you want students to see?
7. Is there a suitable regional drifter record for an independent comparison?
8. What prior programming experience should I assume?
9. Which classroom hardware and network limits should I design for?
10. What evidence would show that the exercise improved understanding?

## Describe the work honestly

Adapt this disclosure before speaking.

> I used AI assistance for research, implementation, test design, and rehearsal materials. OpenDrift supplies transport routines. HYCOM supplies the currents. I can walk through a decoded value, a numerical step, and a failure case. I would separate what I verified personally from what the automated tests cover.

Replace the final two sentences with your own verified experience. Credit Natural Earth for the coastline. Keep third-party data and library terms separate from the original code license.

## Sketch a semester plan

| Weeks | Deliverable | Evidence |
| --- | --- | --- |
| 1 to 3 | Reproducible historical lesson | Another student repeats the run and explains the units |
| 4 to 6 | Numerical sensitivity study | Report step, count, seed, and boundary sensitivity |
| 7 to 9 | Authorized regional data adapter | Check grid rotation, staggering, wet masks, tides, and depth against source samples |
| 10 to 12 | Held-out drifter comparison | Report separation and baseline error by lead time |
| 13 to 14 | Classroom pilot | Review predictions, exit answers, and accessibility with students |

## Study sheet

- **Question** Do currents change enough with depth to alter a path?
- **Release** 5.16° N, 0.20° W. Check the live defaults in `/metadata`.
- **Controls** 2,000 markers, σ = 450 m, K = 16 m²/s, seed 212. Change one input.
- **Time** Twelve default steps per saved hour. At the timeline, use the arrow keys to step and Space to play.
- **Arithmetic** 63 × 0.001 × 300 = 18.9 m east at the separate sample point.
- **Accounting** Active + stranded + exited + missing = released. Exclude the reference.
- **Depth** Positive down on screen. OpenDrift uses negative submerged z.
- **Limit** One historical flow cannot quantify all uncertainty. Never offer emergency guidance.
- **Close** Ask which teaching outcome matters most.
