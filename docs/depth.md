# Three markers off Accra

Open **Field lab → Depth lesson**. Predict where the 30 m marker will finish relative to the starting longitude, then press **Compare depths**. Use the arrow keys on the hour slider. Ask which marker crossed the Greenwich meridian first. The crosshair identifies the release. The solid surface path, dashed 10 m path and dotted 30 m path show three separate releases. Read the table for the positions at each hour.

The lab starts fresh simulations using the same historical data for all three markers. It keeps the main experiment intact. All three reference paths start at 0.2° W, 5.16° N at 09 UTC on 8 May 2022 and use 300 s RK4 steps with zero spread, diffusion and mixing. Only depth changes. Each run must supply 25 complete hourly positions with a matching dataset checksum. The chart uses a local equirectangular projection centered in latitude on the release.

The model returns longitude changes of +0.36316°, +0.27077° and −0.01287° respectively over 24 hours with the prepared regional cache. The small westward change at 30 m is less than the spacing of adjacent longitude grid points. Repeat the experiment at a different location before generalizing. These modeled endpoints do not establish real-world drift skill.

Download [the Python notebook](../notebooks/03_depth.ipynb) into the project folder and select the project interpreter in a notebook editor with a Python kernel. Change a depth, add an item to the loop and compare 12 hours with 24 hours. Ask a partner to rerun the notebook and check the reasoning against the worked solution. Python runs locally in the notebook editor. The web app accepts numerical inputs only for this exercise.

For an optional notebook editor, run `uv run --with jupyterlab --with ipykernel jupyter lab notebooks/03_depth.ipynb` from the repository root after preparing the cache. The first launch downloads additional dependencies. Choose the Python kernel from this environment. The [offline check](lessons.md) also runs the supplied code with the existing project dependencies.
