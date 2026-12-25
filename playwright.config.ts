import { defineConfig, devices } from "@playwright/test";

/** Set BASE_URL to test a deployed site. Without it, the tests build and start the app here. */
const deployed = process.env.BASE_URL;
const port = 3100;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: deployed ?? `http://localhost:${port}`,
    timezoneId: "Asia/Hebron",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  // Most people have iPhones, so Safari's engine comes first.
  projects: [
    { name: "iphone", use: { ...devices["iPhone 15"] } },
    { name: "android", use: { ...devices["Pixel 7"] } },
    { name: "laptop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
  ],
  webServer: deployed
    ? undefined
    : { command: `npm run build && npx next start -p ${port}`, port, reuseExistingServer: !process.env.CI, timeout: 180_000 },
});
