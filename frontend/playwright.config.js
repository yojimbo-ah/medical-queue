import { defineConfig } from '@playwright/test'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = resolve(fileURLToPath(new URL('..', import.meta.url)))
const apiPort = process.env.MEDQUEUE_E2E_API_PORT || '8000'
const frontendPort = process.env.MEDQUEUE_E2E_FRONTEND_PORT || '5173'
const apiBaseUrl = `http://127.0.0.1:${apiPort}`
const frontendBaseUrl = `http://127.0.0.1:${frontendPort}`

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  reporter: 'list',
  use: {
    baseURL: frontendBaseUrl,
    browserName: 'chromium',
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: `uv run python manage.py migrate --noinput --settings=gl_project.settings_e2e && uv run python manage.py runserver 127.0.0.1:${apiPort} --noreload --settings=gl_project.settings_e2e`,
      cwd: projectRoot,
      url: `${apiBaseUrl}/health/`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        MEDQUEUE_E2E_FRONTEND_PORT: frontendPort,
        DJANGO_SECRET_KEY: 'e2e-only-secret-not-for-production',
        DJANGO_DEBUG: 'true',
        DJANGO_ALLOWED_HOSTS: 'localhost,127.0.0.1',
        CLOUDINARY_CLOUD_NAME: '',
        CLOUDINARY_API_KEY: '',
        CLOUDINARY_API_SECRET: '',
      },
    },
    {
      command: `npm run dev -- --host 127.0.0.1 --port ${frontendPort} --strictPort`,
      cwd: resolve(projectRoot, 'frontend'),
      url: frontendBaseUrl,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        VITE_API_BASE_URL: `${apiBaseUrl}/api`,
      },
    },
  ],
})
