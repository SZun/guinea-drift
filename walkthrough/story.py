"""Narration, accessible descriptions and chapter names for the full tour."""

chapters = [
    (
        "map",
        "Explore the Gulf of Guinea",
        "Explore shows a release off Accra. The clock advances from zero to 24 hours. A presentation view expands the map. Faint broken streaks extend nearby currents toward shore for display only.",
        [
            "Where will two thousand markers go in a day?",
            "Here in Guinea Drift, I'll press play off the coast of Ghana.",
            "The gold path follows historical currents. The cloud spreads east.",
            "Broken coastal streaks are visual estimates.",
        ],
    ),
    (
        "layers",
        "Search and rescue",
        "In this teaching simulation, the Layers menu enables arrows, trails, density and hotspots. Focus active cloud enlarges a half-kilometre grid.",
        [
            "How much ground does that cloud cover?",
            "I'll turn on trails and density, then ask for seventy-five percent.",
            "The highlighted cells contain at least that share of active markers.",
            "This is a classroom exercise. Never use it to guide a rescue.",
        ],
    ),
    (
        "research",
        "Research controls",
        "Research exposes release time, spread, random seed, depth, time step, current factor and a choice of integrator. Method and data identifies the current archive.",
        [
            "Switch to Research. On the left we control the experiment.",
            "Choose a time step and a method for calculating each new position.",
            "On the right, we can trace the currents to the model that produced them.",
        ],
    ),
    (
        "checks",
        "Check the numerics",
        "Numerical checks lists errors for a controlled circular orbit. Spatial covariance reports east and north variances. A nearby velocity sample has two components.",
        [
            "Here a test particle makes one orbit. Shorter steps reduce the error.",
            "Spatial covariance tells us how east and north offsets vary together.",
            "Below it, we can read the current in both directions.",
        ],
    ),
    (
        "compare",
        "Pin and compare runs",
        "The surface run stays pinned. The next run starts at 10 metres with vertical diffusivity of 0.001 square metres per second. The comparison shows the same hour.",
        [
            "I'll pin the surface run so we can compare it with another release.",
            "Let's start ten metres down and allow vertical mixing.",
            "The new cloud spreads over a wider area.",
            "After a day, the two centres are nearly thirteen kilometres apart.",
        ],
    ),
    (
        "debris",
        "Marine plastic",
        "The Volta preset and a second release share 100 illustrative kilograms. A four-hour interval produces batches. The table separates stranded mass from missing data.",
        [
            "Now switch to marine plastic. I'll use two sources near Ghana.",
            "A hundred kilograms enter in batches, with a small push from wind.",
            "Watch the released mass climb every four hours.",
            "Only a fifth of a kilogram stranded. Missing data count separately.",
        ],
    ),
    (
        "larvae",
        "Fish larvae",
        "Biological settings include settlement readiness, mortality, lifetime and habitat size. The connectivity table has spawning sites in rows and habitats in columns.",
        [
            "For fish larvae, we can change when settlement becomes possible.",
            "Follow the first row. Most larvae from site A settle in habitat one.",
            "Far fewer get there from site B. These are illustrative rules.",
        ],
    ),
    (
        "ensemble",
        "Uncertainty lab",
        "Three groups experience 80, 100 and 120 percent of the historical current. The table reports the mean position of each group.",
        [
            "What if the current were twenty percent weaker, or stronger?",
            "The three groups separate. Each group also spreads by itself.",
            "Here the separation between groups is bigger than the spread within.",
        ],
    ),
    (
        "exchange",
        "Save and reproduce",
        "Save and export offers CSV, GeoJSON, PNG, a report, NetCDF and run JSON. Loading the saved JSON restores the experiment settings.",
        [
            "Save the chart, export tracks, or take the data into Python.",
            "I'll save the run settings and load them back into Guinea Drift.",
        ],
    ),
    (
        "roms",
        "Bring in another ocean model",
        "In the browser, the Python menu opens the ROMS converter. A synthetic history file is selected and Convert currents produces a NetCDF download.",
        [
            "Open Python, then choose the ROMS converter.",
            "Here it converts a small synthetic test case from the ROMS format.",
        ],
    ),
    (
        "lessons",
        "Ten guided experiments",
        "Lessons opens a selector with ten experiments. Increase diffusion includes a prediction and a discussion prompt. The radius rises from 1.35 to 2.71 kilometres after increasing diffusivity.",
        [
            "For a class, choose from ten guided experiments.",
            "Would four times the diffusivity give four times the radius?",
            "Load the settings, run the model, and test that idea.",
            "Going from five to twenty roughly doubles the radius here.",
        ],
    ),
    (
        "tide",
        "An idealized tide",
        "The phase slider advances from zero through three to six hours. Eastward displacement rises and returns to zero in a separate idealized tide.",
        [
            "Lesson five isolates a tide. Slide forward three hours.",
            "The marker moved east. Three hours later it's back at the start.",
        ],
    ),
    (
        "question",
        "Make a prediction",
        "Field lab opens the Depth lesson. The narrator picks East and presses Compare depths.",
        [
            "Now let's return to that cloud off Ghana. Open the field lab.",
            "Does the current go east thirty metres down? I'll predict yes.",
        ],
    ),
    (
        "depth",
        "Compare three depths",
        "The chart animates from hour one. A solid surface path and a dashed 10 metre path extend right. The 30 metre marker finishes just left of the release.",
        [
            "Same place, same day. All we're changing here is depth.",
            "The surface marker heads east. At ten metres it travels less far.",
            "Look left of the white dot. The deepest marker actually went west.",
        ],
    ),
    (
        "buoy",
        "A buoy off Ghana",
        "Real drifter loads the NOAA observations from May 21, 2022. The model and the observed track start together.",
        [
            "Can we check the model against a real buoy?",
            "This is a different day. I'll start at the observed position.",
        ],
    ),
    (
        "paths",
        "Where the paths split",
        "The solid observed track bends north of the dashed model track. Final separation is 16.95 kilometres compared with a stationary baseline of 41.04 kilometres.",
        [
            "Six hours in, they're about two kilometres apart.",
            "The buoy bends north. The model keeps going east.",
            "The final gap is nearly seventeen kilometres.",
            "Leaving the marker at the start would miss by forty-one.",
            "The buoy had lost its drag device, so wind could matter here.",
        ],
    ),
    (
        "python",
        "Run your own Python experiment",
        "The browser’s Python editor opens Compare depths. The narrator adds 10 between 0 and 30 and selects Run Python. At 24 hours, two longitude changes are positive and one is negative. At 12 hours, all three are positive.",
        [
            "Open Python and choose Compare depths in the editor.",
            "I'll add ten metres to the list and run the loop.",
            "Two positive changes and one negative. We reproduced the reversal.",
            "Now change the duration. Does the answer hold after just twelve hours?",
            "All three are east. When you stop the clock changes the answer.",
        ],
    ),
]
