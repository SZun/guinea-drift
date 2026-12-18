import { useRef, useState, useImperativeHandle, type Ref } from "react";
import { DepthLab } from "./DepthLab";
import { Observed } from "./Observed";
import data from "./observations.json";
import "./field.css";

export function FieldLab({ predict }: { predict: Ref<() => void> }) {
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
              <DepthLab />
            </div>
            <div hidden={!observing}>
              <Observed data={data} />
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
