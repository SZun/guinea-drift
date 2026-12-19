import { useRef, useState, useImperativeHandle, type Ref } from "react";
import { DepthLab, type LabMeta } from "./DepthLab";
import { Observed } from "./Observed";
import data from "./observations.json";
import "./field.css";

export function FieldLab({
  predict,
  meta,
}: {
  predict: Ref<() => void>;
  meta?: LabMeta;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [observing, select] = useState(false);
  const [opened, show] = useState(false);
  function open() {
    show(true);
    dialog.current?.showModal();
  }
  useImperativeHandle(
    predict,
    () => () => {
      select(false);
      open();
    },
    [],
  );
  return (
    <>
      <button aria-haspopup="dialog" onClick={open}>
        Field lab
      </button>
      <dialog className="field-lab" aria-label="Field lab" ref={dialog}>
        <div className="field-tools">
          <nav aria-label="Field lab activities">
            <button aria-pressed={!observing} onClick={() => select(false)}>
              Depth lesson
            </button>
            <button aria-pressed={observing} onClick={() => select(true)}>
              Real drifter
            </button>
          </nav>
          <button onClick={() => dialog.current?.close()}>Close</button>
        </div>
        {opened && (
          <>
            <div hidden={observing}>
              <DepthLab meta={meta} />
            </div>
            <div hidden={!observing}>
              {meta?.current_model && meta.current_model !== "hycom" && (
                <p>
                  This saved comparison uses HYCOM currents for 21–22 May 2022.
                </p>
              )}
              <Observed data={data} />
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
