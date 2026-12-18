import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 90000,
  use: {
    baseURL: "http://127.0.0.1:8012",
    channel: "chrome",
    serviceWorkers: "block",
  },
  webServer: {
    command:
      "cd .. && uv run --offline --frozen uvicorn drift.api:create_app --factory --host 127.0.0.1 --port 8012",
    url: "http://127.0.0.1:8012/metadata",
    timeout: 60000,
  },
});
