import { expect, test } from "vitest";
import { render } from "@testing-library/react";
import Depth from "./Depth";

test("linked depth chart follows active markers only and indicates missing data", () => {
  const frames = [
    { depth_m: [0, 0], status: ["active", "active"] },
    { depth_m: [7, 10], status: ["active", "exited"] },
    { depth_m: [7, 10], status: ["missing", "exited"] },
  ];
  const view = render(<Depth frames={frames} index={1} />);
  expect(view.getByRole("img").getAttribute("aria-label")).toContain(
    "7.0 m at +1 h",
  );
  view.rerender(<Depth frames={frames} index={2} />);
  expect(view.getByRole("img").getAttribute("aria-label")).toContain(
    "No active particles at +2 h",
  );
});
