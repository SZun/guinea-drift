import { test, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { Observed } from "./Observed";
test("scrubbing a stationary model compares it to the stationary baseline at that hour", () => {
  const frames = Array.from({ length: 25 }, (_, hour) => ({
    hour,
    observed: [0, hour / 111],
    model: [0, 0],
    errorKm: hour,
    baselineKm: hour,
    cloud: [[0, 0]],
  }));
  render(
    <Observed
      data={{
        frames,
        id: "101",
        source: "Test",
        note: "Depth uncertain",
        depth: 0,
        url: "https://example.org",
        start: "2022-01-01T00:00:00Z",
      }}
    />,
  );
  expect(screen.getByText("Depth uncertain")).toBeTruthy();
  expect(screen.getByLabelText("Model separation").textContent).toContain(
    "24.00 km",
  );
  fireEvent.change(screen.getByRole("slider"), { target: { value: "6" } });
  expect(screen.getByLabelText("Stationary baseline").textContent).toContain(
    "6.00 km",
  );
  expect(screen.getByRole("img", { name: /tracks/i }).outerHTML).not.toMatch(
    /NaN|Infinity/,
  );
});
