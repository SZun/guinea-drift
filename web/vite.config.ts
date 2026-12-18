import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  server: {
    fs: { allow: [".", "../notebooks/03_depth.ipynb"] },
    proxy: { "^/(metadata|runs|netcdf|land.geojson)": "http://127.0.0.1:8000" },
  },
  test: { include: ["src/**/*.test.tsx"], environment: "jsdom" },
});
