import { afterEach, expect, test, vi } from "vitest";
import { render, fireEvent, screen, cleanup } from "@testing-library/react";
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
function openLab() {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value: function (this: HTMLDialogElement) {
      this.open = true;
    },
  });
  render(<BrowserLab />);
  fireEvent.click(screen.getByRole("button", { name: "Python & ROMS" }));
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
  expect(executePython).toHaveBeenCalledWith("print(12)");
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
  openLab();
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
