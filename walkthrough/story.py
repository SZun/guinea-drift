"""Each chapter pairs spoken cues with a description of the browser interaction."""

chapters = [
    (
        "map",
        "Follow the current",
        "The cursor presses Play on the map off Accra. The time counter advances and a group of simulated markers moves to the right.",
        [
            "See that little cloud off the coast of Ghana?",
            "I'll hit play in Guinea Drift. Watch which way it moves.",
            "Over one day, the surface current carries it east.",
            "Would a marker thirty metres down go the same way?",
        ],
    ),
    (
        "question",
        "Make a prediction",
        "The Field lab button opens the Depth lesson. The narrator selects East and presses Compare depths.",
        [
            "Let's open the field lab and make a prediction.",
            "East, west, or neither? What would you pick?",
            "I'll go with east. Now I'll click Compare depths.",
        ],
    ),
    (
        "depth",
        "Three releases",
        "The hour slider moves back to hour one and advances again. The chart and coordinate table update together.",
        [
            "I'll pull the slider back so we can see how the paths split.",
            "Same starting point, same day. All we've changed is the depth.",
            "The solid line is the surface marker. It heads east.",
            "At ten metres, the dashed line goes east too, but not as far.",
        ],
    ),
    (
        "west",
        "Check the result",
        "The view moves closer to the white release point and the 30 m marker, then across to the longitude table.",
        [
            "Now look just left of the white dot. There's the third marker.",
            "At thirty metres, it actually ended up west of where we started.",
            "So my guess was wrong. How could we check the model itself?",
        ],
    ),
    (
        "buoy",
        "A buoy off Ghana",
        "Real drifter opens a separate 21 May 2022 case. The slider returns to the shared starting point.",
        [
            "I'll switch to Real Drifter. This is a different day off Ghana.",
            "Here we have positions from a real research buoy.",
            "Let's start the model exactly where the buoy was.",
        ],
    ),
    (
        "paths",
        "Where the paths split",
        "The slider advances through hours 6, 12 and 24. The solid observed track finishes northwest of the dashed simulated track.",
        [
            "Six hours in, the two positions are only about two kilometres apart.",
            "Keep an eye on the solid line. That's the buoy.",
            "See how it bends north? The dashed model track keeps going east.",
            "By the end of the day, they're nearly seventeen kilometres apart.",
        ],
    ),
    (
        "baseline",
        "Measure the miss",
        "The distance panel reads 16.95 km for model separation and 41.04 km for the stationary baseline. The note below describes the missing drogue.",
        [
            "Is that any good? Let's compare it with leaving the marker at the start.",
            "That would put us forty-one kilometres away.",
            "The model came closer. But there's a catch.",
            "The buoy had lost its underwater drag device.",
            "Wind could push it in ways this simulation doesn't capture.",
        ],
    ),
    (
        "try",
        "Try another depth",
        "The cursor returns to the Depth lesson, downloads 03_depth.ipynb and resets the prediction form. The main map remains available.",
        [
            "Back in the depth lesson, I'll download the Python exercise.",
            "Try adding ten metres to the list of depths.",
            "Before you run it, ask a partner where the marker will end up.",
            "What would you change to test that prediction on another day?",
        ],
    ),
]
