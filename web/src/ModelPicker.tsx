import { useRef } from "react";
import type { CurrentModel, Metadata } from "./types";
import "./ModelPicker.css";

const choices = [
  ["hycom", "HYCOM"],
  ["copernicus", "Copernicus"],
  ["rutgers", "ROMS"],
] as const;

function creditsSummary(meta: Metadata) {
  switch (meta.current_model) {
    case "rutgers":
      return "15–16 Jun 2024 · John Wilkin, Rutgers";
    case "copernicus":
      return "8–9 May 2022 · GLORYS12V1";
    case "roms":
      return "Imported ROMS · " + meta.start.slice(0, 10);
    default:
      return "8–9 May 2022 · U.S. Naval Research Lab";
  }
}

function Credits() {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        type="button"
        className="open-credits"
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        Credits
      </button>
      <dialog
        className="field-lab model-credits"
        ref={dialog}
        aria-label="Model credits"
      >
        <div className="field-tools">
          <h2>Model credits</h2>
          <button type="button" onClick={() => dialog.current?.close()}>
            Close
          </button>
        </div>
        <h3>Rutgers ROMS</h3>
        <p>
          <a
            href="https://marine.rutgers.edu/team/john-wilkin/"
            target="_blank"
            rel="noreferrer"
          >
            John Wilkin
          </a>
          , Rutgers University, provided the{" "}
          <a
            href="https://tds.marine.rutgers.edu/thredds/catalog/projects/wilkin/coessing/roms/his/catalog.html"
            target="_blank"
            rel="noreferrer"
          >
            Gulf of Guinea simulation
          </a>{" "}
          for the 2025 Coastal Ocean Environment Summer School in Nigeria and
          Ghana (COESSING).
        </p>
        <p>
          <a
            href="https://tds.marine.rutgers.edu/thredds/fileServer/projects/wilkin/coessing/roms/README.txt"
            target="_blank"
            rel="noreferrer"
          >
            Run 004
          </a>{" "}
          uses a 4 km grid with Copernicus Mercator boundary conditions and
          ECMWF ERA5 atmospheric forcing. It excludes tides and rivers. Guinea
          Drift derives horizontal currents at three depths and interpolates
          between two daily records from 15–16 June 2024. The other two replays
          cover May 2022.
        </p>
        <p>
          Ocean model by{" "}
          <a
            href="https://github.com/myroms/roms"
            target="_blank"
            rel="noreferrer"
          >
            The ROMS Group
          </a>
          . The related{" "}
          <a
            href="https://github.com/Ocean-Atmosphere-modeling/gulf-of-guinea/blob/main/python/Old_Files/README.md"
            target="_blank"
            rel="noreferrer"
          >
            Gulf of Guinea preparation scripts
          </a>{" "}
          were created by Elias Hunter and adapted by John Wilkin, Becca
          Horwitz, Cody Benton and Sean Devine. Suman Shekhar initialized the
          project repository.
        </p>
        <p>
          Brian Arbic, University of Michigan, and the{" "}
          <a href="https://www.coessing.org/" target="_blank" rel="noreferrer">
            COESSING team
          </a>{" "}
          lead the summer school collaboration.
        </p>
        <h3>Copernicus Marine</h3>
        <p>
          Generated using E.U. Copernicus Marine Service Information.{" "}
          <a
            href="https://doi.org/10.48670/moi-00021"
            target="_blank"
            rel="noreferrer"
          >
            GLORYS12V1
          </a>{" "}
          by Mercator Ocean International. We interpolate daily means and use
          the shallowest layer (0.49 m) for the surface.
        </p>
        <h3>HYCOM</h3>
        <p>
          <a
            href="https://www.hycom.org/dataserver/gofs-3pt1/analysis"
            target="_blank"
            rel="noreferrer"
          >
            GOFS 3.1, experiment 93.0
          </a>{" "}
          from the U.S. Naval Research Laboratory and Fleet Numerical
          Meteorology and Oceanography Center. Currents sampled every three
          hours.
        </p>
        <h3>Guinea Drift</h3>
        <p>
          Independent educational visualization. The trajectory calculations and
          field conversions are part of Guinea Drift. Shoreline by Natural
          Earth. Drifter observations from the NOAA Global Drifter Program.
        </p>
      </dialog>
    </>
  );
}
export function ModelPicker({
  meta,
  hasRoms,
  switching,
  changeModel,
}: {
  meta: Metadata;
  hasRoms: boolean;
  switching?: CurrentModel;
  changeModel: (model: CurrentModel) => void;
}) {
  const active = meta.current_model ?? "hycom";
  return (
    <div className="model-control">
      <div className="model-heading">
        Current model <Credits />
      </div>
      <div
        className="model-pill"
        role="group"
        aria-label="Current model"
        aria-busy={!!switching}
      >
        {choices.map(([key, label]) =>
          key === "rutgers" && !meta.rutgers_available ? null : (
            <button
              key={key}
              type="button"
              data-model={key}
              aria-pressed={active === key}
              onClick={() => {
                if ((switching ?? active) !== key) changeModel(key);
              }}
            >
              {label}
            </button>
          ),
        )}
      </div>
      <div className="model-note" aria-live="polite">
        {switching ? "Loading currents…" : creditsSummary(meta)}
      </div>
      {hasRoms && (
        <button
          type="button"
          className="local-roms"
          onClick={() => changeModel("roms")}
          aria-pressed={active === "roms"}
        >
          Imported ROMS
        </button>
      )}
    </div>
  );
}
