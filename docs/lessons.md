# Ten experiments off Ghana

Open **Lessons** in Guinea Drift. Choose an experiment and write down a prediction. Select **Load settings**, inspect the controls in **Research**, then choose **Run simulation**. Lesson 5 uses its own slider. When comparing runs, choose **Pin run**, keep the start time fixed, and compare the same elapsed hour.

Record the seed, release coordinates, active count, center, and RMS radius. Save the run JSON if you need to repeat the experiment. The historical input is a HYCOM model analysis. The search and rescue exercise uses passive markers for education only. Never use these runs for emergency guidance.

## 1. Stop the current

**Objective and background.** Separate advection from random motion. A current transports a marker. Horizontal diffusivity K determines the size of its independent random steps.

**Predict.** With current factor, release spread, and K all zero, how far will the reference and cloud travel?

**Try it.** Play the stationary run. Change only K to 25 m²/s. Compare hours 0 and 6.

**Observe.** Record displacement of the center and the radius. In unbounded still water, the theoretical six-hour RMS radius is √(4 × 25 × 21,600) ≈ 1,470 m.

**Discuss.** Why can the cloud widen without a persistent direction? A finite sample can have a small residual displacement even when the expected displacement is zero.

**Limit.** Zeroing the current is an artificial experiment. The original historical water mask still constrains the run.

## 2. Increase diffusion

**Objective and background.** Test a square-root law. For each horizontal coordinate, Brownian motion has independent increments with expected value zero and variance Δt. Multiplication by √(2K) gives displacement variance 2KΔt.

**Predict.** If K rises from 5 to 20 m²/s, does the radius double or quadruple?

**Try it.** Keep initial spread at zero. Compare the two runs at 6 and 12 hours. Repeat with the current factor set to zero.

**Observe.** Divide the second RMS radius by the first. In still water, independent east and north variances add to 4Kt. Taking the square root predicts a factor of two.

**Discuss.** Explain why a nonzero initial per-axis spread σ adds 2σ² to the expected squared radius.

**Limit.** Shear, selective losses, and uneven currents can change the observed ratio. The empirical RMS uses the sample center.

## 3. One location, many paths

**Objective and background.** Describe the shape of a cloud as well as its size. In local metres, let X and Y be east and north offsets. The expected value E[X] is the average over repeated draws. Variance E[(X − E[X])²] measures scatter around that mean.

**Predict.** Can a point release develop a tilted cloud? Can a marker cross the reference path?

**Try it.** Compare the start and final frames. Select **Focus active cloud**. Open **Layers**, hide particles and trails, and enable **Density**. Repeat with K = 0.

**Observe.** Sketch the cloud. Covariance E[(X − E[X])(Y − E[Y])] is positive when deviations tend to have the same sign. A large positive covariance suggests a northeast to southwest tilt.

**Discuss.** Could two disconnected groups have the same RMS radius as a circular cloud? Which display would reveal that difference?

**Limit.** Covariance summarizes paired deviations. It cannot describe every lobe or gap. Local metric offsets avoid treating degrees as metres.

## 4. Count and precision

**Objective and background.** Distinguish Monte Carlo precision from physical spreading. For independent draws with finite variance, the standard error of a mean scales as 1/√N.

**Predict.** Will 2,000 markers make the physical cloud narrower than 100 markers?

**Try it.** Run both counts with seeds 212, 213, and 214. In **Layers**, choose **75%** containment and 1 km cells. Repeat with 2 km cells.

**Observe.** Tabulate the radius, achieved count divided by active count, and area. The map ranks equal-area cells by active count and includes ties. Separate patches stay separate.

**Discuss.** If the top three cells hold 4, 3, and 3 of ten particles, how much coverage does a 75% target achieve? Both tied cells enter, giving 100%.

**Limit.** The Lambert cylindrical equal-area grid uses a spherical Earth and a fixed origin at Greenwich and the equator. Grid spacing affects area. In-sample occupancy cannot establish confidence about an actual incident.

## 5. Oscillating currents

**Objective and background.** Distinguish path length and displacement. The synthetic slider uses an eastward velocity of cos(2πt/T) m/s with period T = 43,200 s.

**Predict.** Where is the marker after half a cycle? Has it stayed still?

**Try it.** Move **Tide phase** to 3, 6, 9, and 12 hours. Sketch signed displacement for each time.

**Observe.** Integrating gives x(t) = T sin(2πt/T)/(2π) metres. At those times the offsets are about +6.88, 0, −6.88, and 0 km.

**Discuss.** Add the absolute changes between the four turning intervals, starting at zero. The marker travels about 27.5 km and ends where it began.

**Limit.** This analytic example is separate from the historical run. It provides no estimate of local tidal amplitude or phase.

## 6. Time step and error

**Objective and background.** Estimate numerical sensitivity. Euler uses the velocity at the start of a step. Classical RK4 combines four stage velocities.

**Predict.** Which method changes its endpoint more when a step shrinks from 600 to 150 seconds?

**Try it.** Keep K and release spread at zero. Pin the coarse Euler run. Repeat at 300 and 150 seconds. Repeat the sequence with RK4.

**Observe.** Record the center gap and check the fates. The [transport notebook](../notebooks/01_transport.ipynb) measures six-hour separations in metres, including differences too small to see on screen.

**Discuss.** Why can the numerical paths agree closely while both miss a real drifter?

**Limit.** Reducing the integration step cannot recover omitted physics or new observations between three-hour current records. Agreement with finer RK4 only tests sensitivity.

## 7. Change the seed

**Objective and background.** Test which quantities depend on a particular sequence of random draws. The amber marker starts at the release center and receives no diffusion.

**Predict.** Which will change after a seed edit, the reference or the cloud?

**Try it.** Pin the 150-marker result. Add one to the seed. Rerun, then restore the original seed and rerun again.

**Observe.** Compare the final centers, radii, and amber endpoints. Keep the same dataset, software, particle count, and time step for the replay.

**Discuss.** Explain how the same distribution can produce different individual paths. Why might repeating one seed hide sampling variation?

**Limit.** New seeds sample the same model assumptions. They cannot expose systematic current errors shared by every draw.

## 8. Connect populations

**Objective and background.** Estimate potential connectivity between illustrative spawning sites and habitats. Eligibility begins at a chosen age. The model checks survival before settlement each hour.

**Predict.** Which site can reach H1 while eligible? Can a later readiness time increase arrivals at a more distant habitat?

**Try it.** Compare **Ready at** values of 4 and 18 hours. Leave mortality, radius, and settlement probability fixed. Compare the same final hour.

**Observe.** For each source, record H1 and H2 settlements divided by its spawned count. Source 1 corresponds to A and source 2 to B. Check expired and active counts too.

**Discuss.** Separate transport into a habitat from survival long enough to settle. The [scenario notebook](../notebooks/02_scenarios.ipynb) checks that each settled marker has one destination.

**Limit.** Habitat circles and probabilities are hypothetical. Hourly checks can miss short visits. Passive tracks omit swimming and species-specific behavior.

## 9. Coastal accumulation

**Objective and background.** Audit a two-source mass budget. Each marker carries the same share of the chosen mass. A positive northward wind adds a velocity proportional to the windage fraction.

**Predict.** How do later releases change exposure time under the same hypothetical wind?

**Try it.** Enable **Second release location**. Set 240 particles and 120 kg. Compare a pulse at interval zero with four-hour batches over 24 hours. Inspect **Stranding hotspots**.

**Observe.** At each hour, add active, stranded, exited, and missing mass. The sum should equal released mass. Add unreleased mass to recover 120 kg. The hotspot circles scale in area with stranded count per cell.

**Discuss.** A north wind component of +6 m/s and windage 0.03 add 0.18 m/s northward. Why can some markers encounter missing data before a mapped beach?

**Limit.** These are hypothetical input masses and winds. First contact stops a marker. There is no resuspension, degradation, or measured pollution inventory.

## 10. Trust and uncertainty

**Objective and background.** Separate current uncertainty from numerical error and independent motion. An ensemble member shares one current multiplier across its markers.

**Predict.** Will the member centers remain separated if the current range becomes zero?

**Try it.** Use 900 particles, three members, and current factor 1. Compare ranges 0.3 and zero. Check each member's mean position. Then inspect the pooled 95% region.

**Observe.** With range 0.3, the multipliers are 0.7, 1, and 1.3. The experiment pairs random draws across equal-sized members. At zero range their paths can coincide.

**Discuss.** For a coordinate X and member M, total variance equals E[Var(X | M)] + Var(E[X | M]). The first term measures variation within members. The second measures differences among their means. Compare this with changing the integration step in lesson 6.

**Limit.** The multipliers are sensitivity choices. Their pooled spread lacks calibrated probabilities. To evaluate skill, compare independent drifter observations at matched times and depths.

## Repeat the notebooks

Use a Python kernel with the repository dependencies. The first two notebooks prefer the verified local regional cache and fall back to the prepared Ghana cache. The first output records the file digest and available dates. The cached examples start at 09:00 UTC on 8 May 2022. The [methods](methods.md) explain source processing and the model limits.

To replay all cells without a notebook server, run this from the repository root.

```sh
uv run --offline --frozen python - <<'PY'
import json
from pathlib import Path

for path in sorted(Path("notebooks").glob("0[123]_*.ipynb")):
    namespace = {}
    for cell in json.loads(path.read_text())["cells"]:
        if cell["cell_type"] == "code":
            exec(compile("".join(cell["source"]), str(path), "exec"), namespace)
PY
```

The city points use [Natural Earth Populated Places](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-populated-places/). The Niger Delta label marks an approximate region. The dashed rectangle shows the available current grid. Neither land outlines nor city locations establish whether a model cell has valid velocity data.
