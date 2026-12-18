# Three markers off Accra

Open **Field lab → Depth lesson**. Predict where the 30 m marker will finish relative to the starting longitude, then press **Compare depths**. Use the arrow keys on the hour slider. Ask which marker crossed the Greenwich meridian first. The crosshair identifies the release. The solid surface path, dashed 10 m path and dotted 30 m path show three separate releases. Read the table for the positions at each hour.

The lab starts fresh simulations using the same historical data for all three markers. It keeps the main experiment intact. All three reference paths start at 0.2° W, 5.16° N at 09 UTC on 8 May 2022 and use 300 s RK4 steps with zero spread, diffusion and mixing. Only depth changes. Each run must supply 25 complete hourly positions with a matching dataset checksum. The chart uses a local equirectangular projection centered in latitude on the release.

The model returns longitude changes of +0.36316°, +0.27077° and −0.01287° respectively over 24 hours with the prepared regional cache. The small westward change at 30 m is less than the spacing of adjacent longitude grid points. Repeat the experiment at a different location before generalizing. These modeled endpoints do not establish real-world drift skill.

In the [browser lab](https://szun.github.io/guinea-drift/), select **Python → Compare depths**. Change the list to `depths = [0, 10, 30]`, keep `hours = 24` and select **Run Python**. Repeat with `hours = 12`. The three changes are now +0.19982°, +0.14249° and +0.00862°. Add the starting longitude of −0.200° to compare with the table in Field lab. Even the surface marker is just west of Greenwich at hour 12.

The [Python notebook](../notebooks/03_depth.ipynb) wraps the same calculation in a function and includes worked results. Use the [local setup](../README.md#run-the-notebooks) to run it with OpenDrift. Ask a partner to rerun it and explain why the sign changes at 30 m.

See the [offline checks](lessons.md#repeat-the-notebooks) to replay all three notebooks.
