# Designing a chart for the classroom

The workspace keeps release settings next to the chart. Give the simulated track, its spread and the observation distinct visual roles. A newcomer should be able to find the release, play one day and describe where the marker went before opening Research.

## Four useful precedents

| Interface | Relevant interaction | Application to Guinea Drift |
| --- | --- | --- |
| [Copernicus MyOcean Pro](https://help.marine.copernicus.eu/en/articles/6482737-introduction-to-myocean-pro-viewer) | Links geographic selections to plots of time and depth. | Keep the inspected hour and depth consistent across chart, slider and measurements. |
| [NOAA WebGNOME](https://gnome.orr.noaa.gov/doc/uncertainty.html) | Gives uncertainty its own trajectory display. | Visually separate the reference line and the dispersed cloud. Our spread comes from different assumptions and provides no operational search region. |
| [Ocean Navigator](https://www.oceannavigator.ca/public/) | Offers dataset comparison, depth selection and controls for vector density. | Put the depth choice near the release. Keep optional current layers under one labelled control. |
| [Earth](https://earth.nullschool.net/) | Offers animation controls and ocean current layers on a map. | Use a quiet directional texture beneath the simulated paths. Make its visibility independent of playback. |

## What the class should be able to read

- **At a glance** — location, UTC time, depth, a visible release and a distinguishable endpoint. Keep land and water distinct in a bright room.
- **When switching models** — the map and measurements keep showing the labeled replay until the new currents and tracks are ready. Select the original model again to cancel a pending switch.
- **After changing settings** — select **Compute simulation** to update tracks and measurements. The current field remains visible between experiments. Select **Play** on the timeline to watch the simulation hour by hour.
- **In a discussion** — identify displacement from the start separately from spread about the active centroid. Show the stationary baseline beside model error on the observed case.
- **With a keyboard** — tab to settings, move the hour slider with arrow keys, and return focus to the launcher when closing a lesson. Put exact values in text beside graphics.

## Reading the workspace

The left panel sets the release. The right panel reports measurements at the selected hour. Navy and maize frame the controls, while ivory land separates the coastline from the water. Color within the chart encodes scientific information. In the depth lesson, line styles also distinguish the tracks.

Current streaks show modeled water velocity at the displayed time and the depth in the map legend. When you change depth, the chart keeps the previous currents visible and labels the requested depth as loading. Once the data arrives, the streaks, water colors and legend update together. If the request fails, choose **Retry currents**. Read direction toward the brighter end. The **Coastal estimate** legend identifies faint broken streaks where nearby currents are extended into gaps for display. These estimates do not supply velocities for marker motion or current arrows. The number of streaks is a display choice. Use the numerical measurements to compare speeds. Neither streak length nor streak count gives the distance or number of markers transported.

[Open the browser workspace](https://szun.github.io/guinea-drift/) to edit the Python exercises or convert a ROMS file. Follow the [local setup instructions](../README.md#run-locally) to use OpenDrift and the notebooks.
