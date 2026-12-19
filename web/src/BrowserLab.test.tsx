import type { ComponentProps } from "react";
import { afterEach, expect, test, vi } from "vitest";
import {
  render,
  fireEvent,
  screen,
  cleanup,
  waitFor,
} from "@testing-library/react";
import { BrowserLab } from "./BrowserLab";
import { executePython, convertRoms } from "./browserEngine";

vi.mock("./browserEngine", () => ({
  executePython: vi.fn(),
  convertRoms: vi.fn(),
}));

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});
function openLab(props: ComponentProps<typeof BrowserLab> = {}) {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value: function (this: HTMLDialogElement) {
      this.open = true;
    },
  });
  const { rerender } = render(<BrowserLab {...props} />);
  fireEvent.click(screen.getByRole("button", { name: "Python & ROMS" }));
  return rerender;
}
test("a student can edit, run, switch lessons and recover the original depth loop", async () => {
  openLab();
  const editor = screen.getByRole<HTMLTextAreaElement>("textbox", {
    name: "Python code",
  });
  const start = editor.value;
  expect(start).toContain("for depth in depths");
  expect(executePython).not.toHaveBeenCalled();
  fireEvent.change(editor, { target: { value: "print(12)" } });
  vi.mocked(executePython).mockResolvedValue("12");
  fireEvent.click(screen.getByText("Run Python"));
  expect(await screen.findByText("12")).toBeTruthy();
  expect(executePython).toHaveBeenCalledWith("print(12)", "hycom");
  const lesson = screen.getByLabelText("Exercise");
  fireEvent.change(lesson, { target: { value: "spread" } });
  expect(screen.queryByText("12")).toBeNull();
  expect(editor.value).toContain("kh_m2_s");
  fireEvent.change(lesson, { target: { value: "depth" } });
  expect(editor.value).toBe("print(12)");
  fireEvent.click(screen.getByText("Reset code"));
  expect(editor.value).toBe(start);
});
test("on a Python error keep edits available for correction", async () => {
  openLab();
  vi.mocked(executePython).mockRejectedValue(new Error("SyntaxError"));
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "print(" },
  });
  fireEvent.click(screen.getByText("Run Python"));
  expect((await screen.findByRole("alert")).textContent).toContain(
    "SyntaxError",
  );
  expect(screen.getByRole<HTMLTextAreaElement>("textbox").value).toBe("print(");
  expect(screen.getByText("Run Python").hasAttribute("disabled")).toBe(false);
});
test("ROMS conversion uses selected files, retries failed reads and offers a downloadable NetCDF file", async () => {
  const onRoms = vi
    .fn()
    .mockRejectedValueOnce(new Error("Outside Gulf of Guinea"))
    .mockResolvedValue(undefined);
  openLab({ onRoms });
  fireEvent.click(screen.getByRole("button", { name: "ROMS" }));
  const convert = screen.getByRole("button", { name: "Convert currents" });
  expect(convert.hasAttribute("disabled")).toBe(true);
  const file = new File(["demo"], "history.nc");
  fireEvent.change(screen.getByLabelText("History file"), {
    target: { files: [file] },
  });
  vi.mocked(convertRoms).mockRejectedValueOnce(new Error("Missing longitude"));
  fireEvent.click(convert);
  expect((await screen.findByRole("alert")).textContent).toContain(
    "Missing longitude",
  );
  expect(convertRoms).toHaveBeenCalledWith(file, undefined);
  const grid = new File(["demo"], "grid.nc");
  fireEvent.change(screen.getByLabelText(/Grid file/), {
    target: { files: [grid] },
  });
  expect(screen.queryByRole("alert")).toBeNull();
  const blob = new Blob(["data"]);
  vi.mocked(convertRoms).mockResolvedValue(blob);
  const revoke = vi.fn();
  vi.stubGlobal("URL", {
    createObjectURL: vi.fn(() => "blob:converted"),
    revokeObjectURL: revoke,
  });
  fireEvent.click(convert);
  const link = await screen.findByRole("link", {
    name: "Download currents.nc",
  });
  expect(link.getAttribute("href")).toBe("blob:converted");
  expect(link.getAttribute("download")).toBe("currents.nc");
  expect(convertRoms).toHaveBeenCalledWith(file, grid);
  const use = screen.getByRole("button", { name: "Use on map" });
  fireEvent.click(use);
  expect((await screen.findByRole("alert")).textContent).toContain(
    "Outside Gulf of Guinea",
  );
  expect(onRoms.mock.calls[0][0]).toMatchObject({
    name: "currents.nc",
    size: blob.size,
  });
  expect(screen.getByRole("link")).toBe(link);
  const close = vi.fn();
  screen.getByRole<HTMLDialogElement>("dialog").close = close;
  fireEvent.click(use);
  await waitFor(() => expect(close).toHaveBeenCalledOnce());
  fireEvent.change(screen.getByLabelText("History file"), {
    target: { files: [] },
  });
  expect(screen.queryByRole("link")).toBeNull();
  expect(revoke).toHaveBeenCalledWith("blob:converted");
});

test("Python syntax follows edits and preserves quotes, whitespace and markup as text", () => {
  openLab();
  const editor = screen.getByRole("textbox", { name: "Python code" });
  const source = 'for n in [10]:\n    print("<tag>", n)  # sample\n';
  fireEvent.change(editor, { target: { value: source } });
  const highlighted = document.querySelector(".browser-lab code");
  expect(highlighted?.textContent).toBe(source);
  expect(highlighted?.querySelector("tag")).toBeNull();
  const tokens = Array.from(highlighted!.querySelectorAll("span"));
  const colors = ["for", "10", '"<tag>"', "# sample"].map(
    (text) => tokens.find((token) => token.textContent === text)?.className,
  );
  expect(colors.every(Boolean)).toBe(true);
  expect(new Set(colors).size).toBe(4);
  fireEvent.change(editor, { target: { value: "print(" } });
  expect(highlighted?.textContent).toBe("print(");
});

test("exercises preserve edits but never display results for another current model", async () => {
  const rerender = openLab({
    meta: {
      current_model: "copernicus",
      start: "2022-05-08T09:00:00+00:00",
      source: "Copernicus GLORYS12V1",
      sha256: "abc",
    },
  });
  const editor = screen.getByRole<HTMLTextAreaElement>("textbox");
  fireEvent.change(editor, { target: { value: "print(ds)" } });
  vi.mocked(executePython)
    .mockResolvedValueOnce("Copernicus output")
    .mockResolvedValueOnce("HYCOM output");
  fireEvent.click(screen.getByText("Run Python"));
  await screen.findByText("Copernicus output");
  expect(executePython).toHaveBeenCalledWith("print(ds)", "copernicus");
  rerender(
    <BrowserLab
      meta={{
        current_model: "roms",
        source: "Local ROMS",
        sha256: "def",
        start: "2019-01-01T00:00:00Z",
      }}
    />,
  );
  expect(screen.queryByText("Copernicus output")).toBeNull();
  expect(screen.getByRole<HTMLTextAreaElement>("textbox").value).toBe(
    "print(ds)",
  );
  expect(screen.getByText(/HYCOM/)).toBeTruthy();
  fireEvent.click(screen.getByText("Run Python"));
  await screen.findByText("HYCOM output");
  expect(executePython).toHaveBeenLastCalledWith("print(ds)", "hycom");
});

test("open previously converted ROMS currents without a second conversion", async () => {
  const onRoms = vi.fn().mockResolvedValue(undefined);
  openLab({ onRoms });
  fireEvent.click(screen.getByRole("button", { name: "ROMS" }));
  const dialog = screen.getByRole<HTMLDialogElement>("dialog");
  dialog.close = vi.fn();
  const file = new File(["test"], "currents.nc");
  fireEvent.change(screen.getByLabelText("Open converted currents.nc"), {
    target: { files: [file] },
  });
  await waitFor(() => expect(dialog.close).toHaveBeenCalledOnce());
  expect(onRoms).toHaveBeenCalledWith(file);
  expect(convertRoms).not.toHaveBeenCalled();
});

test("Rutgers exercises use their own release date and keep separate edits", async () => {
  const rutgers = {
    current_model: "rutgers",
    source: "Rutgers ROMS · COESSING 004",
    start: "2024-06-15T00:00:00+00:00",
    sha256: "rutgers",
  } as const;
  const rerender = openLab();
  const editor = screen.getByRole<HTMLTextAreaElement>("textbox");
  fireEvent.change(editor, { target: { value: "# May 2022 edit" } });
  rerender(<BrowserLab meta={rutgers} />);
  expect(screen.getByText(rutgers.source)).toBeTruthy();
  const template = editor.value;
  expect(template).toContain('start="2024-06-15T00:00:00Z"');
  vi.mocked(executePython).mockResolvedValue("June output");
  fireEvent.click(screen.getByText("Run Python"));
  await screen.findByText("June output");
  expect(executePython).toHaveBeenCalledWith(template, "rutgers");
  fireEvent.change(editor, { target: { value: "# June 2024 edit" } });
  rerender(<BrowserLab />);
  expect(editor.value).toBe("# May 2022 edit");
  rerender(<BrowserLab meta={rutgers} />);
  expect(editor.value).toBe("# June 2024 edit");
  fireEvent.click(screen.getByText("Reset code"));
  expect(editor.value).toBe(template);
  fireEvent.change(screen.getByLabelText("Exercise"), {
    target: { value: "spread" },
  });
  expect(editor.value).toContain('start="2024-06-15T00:00:00Z"');
});
