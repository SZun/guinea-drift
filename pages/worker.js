/* Classic worker so Pyodide can load its WebAssembly runtime with importScripts. */
const root = new URL("./", self.location.href).href;
async function get(name) {
  const response = await fetch(root + name);
  if (!response.ok) throw Error("Could not load " + name);
  return response;
}
async function startup() {
  importScripts(root + "pyodide.js");
  const manifest = await (await get("manifest.json")).json();
  const py = await loadPyodide({ indexURL: root });
  py.FS.mkdirTree("/app");
  py.FS.chdir("/app");
  await Promise.all([
    py.loadPackage(manifest.packages),
    ...manifest.files.map(async (name) => {
      const bytes = await (await get(name)).arrayBuffer();
      py.FS.mkdirTree("/app/" + name.split("/")[0]);
      py.FS.writeFile(name, new Uint8Array(bytes));
    }),
  ]);
  py.runPython(
    "import sys; sys.path.insert(0, '/app'); from pages.bridge import dispatch",
  );
  return { dispatch: py.globals.get("dispatch"), fs: py.FS };
}
let engine;
async function handle({ data: { id, route, body, history, grid } }) {
  try {
    const { dispatch, fs } = await (engine ??= startup());
    if (history) {
      fs.writeFile("history.nc", new Uint8Array(await history.arrayBuffer()));
      if (grid)
        fs.writeFile("grid.nc", new Uint8Array(await grid.arrayBuffer()));
    }
    const result = dispatch(route, body ?? "");
    if (typeof result === "string") self.postMessage({ id, result });
    else {
      try {
        const bytes = result.toJs();
        self.postMessage({ id, result: bytes }, [bytes.buffer]);
      } finally {
        result.destroy();
      }
    }
  } catch (error) {
    self.postMessage({ id, error: String(error.message || error) });
  }
}
let queue = Promise.resolve();
self.onmessage = (event) => {
  queue = queue.then(() => handle(event));
};
