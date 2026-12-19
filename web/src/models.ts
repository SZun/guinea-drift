import type { CurrentModel } from "./types";

// No parameter preserves existing HYCOM requests, including older saved runs.
export function modelRoute(route: string, model: CurrentModel = "hycom") {
  if (model === "hycom") return route;
  return route + (route.includes("?") ? "&" : "?") + "model=" + model;
}
