import { modelRoute } from "./models";
import type { CurrentModel, Metadata } from "./types";

// Pages hosts only static assets. Keep the HTTP adapter for the native server.
export const isPages = import.meta.env.MODE === "pages";
type RequestPayload = {
  route: string;
  body?: string;
  history?: File;
  grid?: File;
};
type Reply = { id: number; result: string | ArrayBuffer; error?: string };
const workerUrl = import.meta.env.BASE_URL + "runtime/worker.js";

async function prepareCache() {
  if (!("serviceWorker" in navigator)) return;
  const workers = navigator.serviceWorker;
  const registration = await workers.register(
    import.meta.env.BASE_URL + "runtime-cache.js",
  );
  const next = registration.installing ?? registration.waiting;
  if (!workers.controller || (next && next !== workers.controller)) {
    await new Promise<void>((resolve) => {
      workers.addEventListener("controllerchange", () => resolve(), {
        once: true,
      });
    });
  }
}

// Give the first visit a chance to cache the engine before starting its worker.
// Browsers without service workers can still run directly from the network.
const cacheReady =
  isPages &&
  Promise.race([
    prepareCache().catch(() => undefined),
    new Promise<void>((resolve) => setTimeout(resolve, 4000)),
  ]);

function createEngine() {
  const worker = new Worker(workerUrl);
  let sequence = 0;
  const pending = new Map<
    number,
    {
      resolve: (value: Reply["result"]) => void;
      reject: (error: Error) => void;
    }
  >();
  worker.onmessage = ({ data }: MessageEvent<Reply>) => {
    const callback = pending.get(data.id);
    pending.delete(data.id);
    if (data.error)
      callback?.reject(
        new Error(data.error.split("\n").filter(Boolean).at(-1)),
      );
    else callback?.resolve(data.result);
  };
  worker.onerror = () => {
    for (const cb of pending.values())
      cb.reject(new Error("Browser engine failed to load. Reload to retry."));
    pending.clear();
    worker.terminate();
    if (shared === engine) shared = undefined;
  };
  const engine = {
    call(payload: RequestPayload) {
      return new Promise<Reply["result"]>((resolve, reject) => {
        const id = ++sequence;
        pending.set(id, { resolve, reject });
        worker.postMessage({ ...payload, id });
      });
    },
    close: () => worker.terminate(),
  };
  return engine;
}
let shared: ReturnType<typeof createEngine> | undefined;
export async function requestData(route: string, init?: RequestInit) {
  if (!isPages) return fetch(route, init);
  await cacheReady;
  init?.signal?.throwIfAborted();
  try {
    const value = await (shared ??= createEngine()).call({
      route,
      body: init?.body as string | undefined,
    });
    init?.signal?.throwIfAborted();
    return new Response(value, {
      headers: {
        "Content-Type":
          route.split("?")[0] === "/netcdf"
            ? "application/x-netcdf"
            : "application/json",
      },
    });
  } catch (error) {
    init?.signal?.throwIfAborted();
    return Response.json({ detail: (error as Error).message }, { status: 422 });
  }
}

// Each user program gets a fresh interpreter and cannot change simulation state.
async function isolated(payload: RequestPayload) {
  const engine = createEngine();
  let timer: number | undefined;
  try {
    return await Promise.race([
      engine.call(payload),
      new Promise<never>((_, reject) => {
        timer = window.setTimeout(
          () =>
            reject(
              new Error(
                "Execution stopped after two minutes. Try a smaller example.",
              ),
            ),
          120000,
        );
      }),
    ]);
  } finally {
    window.clearTimeout(timer);
    engine.close();
  }
}
export async function executePython(
  code: string,
  model?: CurrentModel,
): Promise<string> {
  return String(
    await isolated({ route: modelRoute("python", model), body: code }),
  );
}

export async function loadRoms(file: File): Promise<Metadata> {
  if (!isPages)
    throw Error("Place converted currents in data/roms.nc and restart.");
  if (file.size > 64 * 1024 * 1024)
    throw Error("Select a smaller converted file (64 MiB maximum).");
  await cacheReady;
  const result = await (shared ??= createEngine()).call({
    route: "load-roms",
    history: file,
  });
  return JSON.parse(String(result));
}
export async function convertRoms(history: File, grid?: File): Promise<Blob> {
  return new Blob([await isolated({ route: "roms", history, grid })], {
    type: "application/x-netcdf",
  });
}
export function engineLabel(engine: string) {
  return engine.startsWith("Guinea Drift Web") ? engine : "OpenDrift " + engine;
}
