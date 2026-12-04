import { defineConfig, devices } from '@playwright/test'

const configuredChannel = process.env.PLAYWRIGHT_CHANNEL
const chromiumChannel =
  configuredChannel === 'bundled'
    ? undefined
    : configuredChannel ?? (process.env.CI ? undefined : 'chrome')

const production = process.env.SHOWROOM_E2E_PRODUCTION === '1'
const testPort = process.env.SHOWROOM_E2E_PORT ?? (production ? 4176 : 5173)
const basePath = production ? '/interactive-digital-showroom/' : '/'
const baseURL = `http://127.0.0.1:${testPort}${basePath}`
const hardware = process.env.SHOWROOM_E2E_GPU === 'hardware'
const cloudSoftware = Boolean(process.env.CI) && !hardware
const gpuArgs = hardware
  ? process.platform === 'win32'
    ? ['--use-angle=d3d11', '--disable-software-rasterizer']
    : ['--disable-software-rasterizer']
  : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']

export default defineConfig({
  testDir: './tests/e2e',
  testIgnore: process.env.SHOWROOM_PERF_RUN === '1' ? undefined : '**/performance/*.spec.ts',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  timeout: cloudSoftware ? 120_000 : 45_000,
  expect: {
    timeout: cloudSoftware ? 15_000 : 7_500,
  },
  reporter: [
    ['list'],
    ['html', { open: 'never' }],
  ],
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  webServer: {
    command: `npm run ${production ? 'preview' : 'dev'} -- --host 127.0.0.1 --port ${testPort} --strictPort --base ${basePath}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI && !production,
    timeout: 120_000,
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        // Keep the desktop navigation breakpoint while reducing software rasterization.
        viewport: { width: 1440, height: cloudSoftware ? 720 : 1000 },
        channel: chromiumChannel,
        launchOptions: {
          args: [
            '--enable-webgl',
            '--ignore-gpu-blocklist',
            ...gpuArgs,
          ],
        },
      },
    },
    {
      name: 'webkit',
      testMatch: /cross-browser\/.*\.spec\.ts/,
      use: {
        ...devices['Desktop Safari'],
      },
    },
    {
      name: 'firefox',
      testMatch: /cross-browser\/.*\.spec\.ts/,
      use: {
        ...devices['Desktop Firefox'],
      },
    },
  ],
})
