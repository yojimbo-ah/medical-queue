import { defineConfig } from '@playwright/test'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = resolve(fileURLToPath(new URL('..', import.meta.url)))

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:5173',
    browserName: 'chromium',
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command:
        'uv run python manage.py migrate --noinput --settings=gl_project.settings_e2e && uv run python manage.py runserver 127.0.0.1:8000 --noreload --settings=gl_project.settings_e2e',
      cwd: projectRoot,
      url: 'http://127.0.0.1:8000/health/',
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        DJANGO_SECRET_KEY: 'e2e-only-secret-not-for-production',
        DJANGO_DEBUG: 'true',
        DJANGO_ALLOWED_HOSTS: 'localhost,127.0.0.1',
        CLOUDINARY_CLOUD_NAME: '',
        CLOUDINARY_API_KEY: '',
        CLOUDINARY_API_SECRET: '',
      },
    },
    {
      command: 'npm run dev -- --host 127.0.0.1 --port 5173 --strictPort',
      cwd: resolve(projectRoot, 'frontend'),
      url: 'http://127.0.0.1:5173',
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        VITE_API_BASE_URL: 'http://127.0.0.1:8000/api',
      },
    },
  ],
})
