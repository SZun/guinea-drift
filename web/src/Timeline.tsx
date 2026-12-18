import { useEffect, useState } from "react";
import {
  Play,
  Pause,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

export default function Timeline({
  index,
  end,
  seek,
}: {
  index: number;
  end: number;
  seek: (i: number) => void;
}) {
  const [playing, play] = useState(false);
  function move(i: number) {
    play(false);
    seek(Math.min(end, Math.max(0, i)));
  }
  function toggle() {
    if (index === end) seek(0);
    play(!playing);
  }
  useEffect(() => {
    if (!playing) return;
    if (index >= end) {
      play(false);
      return;
    }
    const id = setTimeout(() => seek(index + 1), 350);
    return () => clearTimeout(id);
  }, [playing, index, end, seek]);
  return (
    <section className="timeline" aria-label="Playback">
      <button aria-label="Restart" onClick={() => move(0)}>
        <RotateCcw />
      </button>
      <button
        aria-label="Previous hour"
        disabled={!index}
        onClick={() => move(index - 1)}
      >
        <ChevronLeft />
      </button>
      <button
        className="play"
        aria-label={playing ? "Pause" : "Play"}
        onClick={toggle}
      >
        {playing ? <Pause /> : <Play />}
      </button>
      <button
        aria-label="Next hour"
        disabled={index === end}
        onClick={() => move(index + 1)}
      >
        <ChevronRight />
      </button>
      <input
        type="range"
        style={{
          background:
            "linear-gradient(to right, var(--cyan) " +
            (index / Math.max(1, end)) * 100 +
            "%, #7793ab 0)",
        }}
        aria-label="Elapsed hours"
        value={index}
        max={end}
        onChange={(event) => move(+event.target.value)}
        onKeyDown={(event) => {
          const keys: Record<string, () => void> = {
            ArrowLeft: () => move(index - 1),
            ArrowRight: () => move(index + 1),
            " ": toggle,
          };
          if (Object.hasOwn(keys, event.key)) {
            event.preventDefault();
            keys[event.key]();
          }
        }}
      />
      <b>
        +{index} / {end} h
      </b>
    </section>
  );
}
