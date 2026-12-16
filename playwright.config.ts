import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 90_000,
  use: { baseURL: "http://localhost:3112", channel: "chrome" },
  webServer: { command: "npm run dev -- --port 3112", url: "http://localhost:3112", reuseExistingServer: true, timeout: 120_000 },
});
