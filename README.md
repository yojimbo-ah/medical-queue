# DZ-MedQueue

[![CI](https://github.com/OWNER/REPOSITORY/actions/workflows/ci.yml/badge.svg)](https://github.com/OWNER/REPOSITORY/actions/workflows/ci.yml)

DZ-MedQueue helps patients find a clinic and doctor, reserve a consultation ticket, and follow their estimated place in the queue. Clinic staff manage consultation days, ticket progress, and their clinic’s public profile image and photo gallery through role-protected screens.

The project is a small monorepo: Django REST Framework provides the API and queue services, and React/Vite provides the web client. Local development uses SQLite by default; PostgreSQL and Cloudinary are optional integrations configured through environment variables.

## Project information

- **Team members:** Member 1 — [name]; Member 2 — [name]; Member 3 — [name].
- **Frontend URL:** Not deployed yet — [add the URL after deployment].
- **Backend API URL:** Not deployed yet — [add the URL after deployment].
- **Swagger UI:** Not deployed yet — available at `/docs/` when the backend is deployed; locally, see the URL in [Run the application](#run-the-application).
- **Public Kanban board:** [add the GitHub Projects or Trello URL].
- **CI badge:** Replace `OWNER/REPOSITORY` in the badge above with the public GitHub owner and repository.

Demo account usernames after running `seed_demo`:

| Role | Username | Password |
| --- | --- | --- |
| Patient | `demo.patient` | Set locally with `MEDQUEUE_DEMO_PASSWORD`; do not commit or publish it. |
| Secretary | `demo.secretary` | Set locally with `MEDQUEUE_DEMO_PASSWORD`; do not commit or publish it. |
| Doctor | `demo.doctor` | Set locally with `MEDQUEUE_DEMO_PASSWORD`; do not commit or publish it. |

For implementation and workflow details, see the [project guide](docs/PROJECT_GUIDE.md), [deployment guide](docs/DEPLOYMENT.md), [architecture decisions](docs/ADR.md), [Sprint 1 report](docs/SPRINT_1.md), [Sprint 2 report](docs/SPRINT_2.md), and [defense preparation](docs/DEFENSE_PREP.md). The printable [technical dossier](docs/DZ-MedQueue_Course_Dossier.pdf) and its [editable LaTeX source](docs/DZ-MedQueue_Course_Dossier.tex) include the technology/library inventory, six core UML diagrams, five additional functional workflow diagrams, API/configuration/test appendices, and a glossary. Deployment has not yet been performed; the guide describes the intended setup, not live services.

## Requirements

- Python 3.10 or newer
- [`uv`](https://docs.astral.sh/uv/)
- Node.js 20 or newer, with npm
- Git (to clone the repository)

## Local setup

Run these commands from the repository root in PowerShell.

1. Install the locked Python and frontend dependencies:

   ```powershell
   uv sync --locked
   npm ci --prefix frontend
   ```

2. Create the backend environment file and generate a local Django secret:

   ```powershell
   Copy-Item .env.example .env
   uv run python -c "from django.core.management.utils import get_random_secret_key; print(get_random_secret_key())"
   ```

   Put the generated value in `DJANGO_SECRET_KEY` in `.env`. The example file enables `DEBUG` and allows the standard local Vite origins. Never commit `.env` or use the example secret outside local development.

3. Apply database migrations:

   ```powershell
   uv run python manage.py migrate
   ```

   Local development uses `db.sqlite3` unless `DATABASE_URL` is set. To use a PostgreSQL database, set `DATABASE_URL` in `.env` to the connection URL supplied by your provider before migrating.

4. Optionally add demo users, a demo clinic, specialties, and an open consultation day. Set a local password in `.env` first:

   ```dotenv
   MEDQUEUE_DEMO_PASSWORD=choose-a-strong-local-password
   ```

   Then run:

   ```powershell
   uv run python manage.py seed_demo
   ```

   The demo usernames are `demo.patient`, `demo.secretary`, and `demo.doctor`; use the password you set. Running this command resets those demo users to the configured password. Patients can also register from the login screen without demo seeding.

## Run the application

Start the backend and frontend in separate PowerShell terminals, both from the repository root.

Backend terminal:

```powershell
uv run python manage.py runserver 127.0.0.1:8000
```

Frontend terminal:

```powershell
npm run --prefix frontend dev
```

Open the frontend at <http://127.0.0.1:5173/>. The API is at <http://127.0.0.1:8000/>, Swagger UI is at <http://127.0.0.1:8000/docs/>, the OpenAPI schema is at <http://127.0.0.1:8000/api/schema/>, and the health endpoint is <http://127.0.0.1:8000/health/>.

The frontend defaults to `http://127.0.0.1:8000/api`. If the API runs at another address, copy `frontend/.env.example` to `frontend/.env` and set `VITE_API_BASE_URL` to that API's `/api` URL. This variable is public client configuration; do not put credentials or secrets in `VITE_` variables.

## Environment variables

Backend variables belong in the repository-root `.env` file. Frontend configuration belongs in `frontend/.env` when the default API address is not suitable.

| Variable | Required | Purpose |
| --- | --- | --- |
| `DJANGO_SECRET_KEY` | Yes | Django signing key; generate a random value for local development. |
| `DJANGO_DEBUG` | No | Enables Django debug mode; the example sets it to `true` for local use. |
| `DJANGO_ALLOWED_HOSTS` | No | Comma-separated allowed host names; defaults to `localhost,127.0.0.1`. |
| `CORS_ALLOWED_ORIGINS` | No | Comma-separated browser origins allowed to call the API; local Vite origins are included by default. |
| `CSRF_TRUSTED_ORIGINS` | Production/browser admin use | Exact trusted HTTPS origins for Django CSRF-protected browser requests. |
| `DJANGO_SECURE_SSL_REDIRECT` | Production | Set to `true` after the host's HTTPS ingress is configured. |
| `DJANGO_SECURE_HSTS_SECONDS` | Production after HTTPS verification | HSTS lifetime in seconds; enable only when HTTPS is stable (for example, `31536000`). |
| `DJANGO_SECURE_HSTS_INCLUDE_SUBDOMAINS` | Optional after review | Enable only if every subdomain is served exclusively over HTTPS. |
| `DJANGO_SECURE_HSTS_PRELOAD` | Optional after review | Enable only if intentionally requesting browser HSTS preload and all requirements are met. |
| `DJANGO_TRUST_X_FORWARDED_PROTO` | Only behind a trusted TLS proxy | Set to `true` only when the ingress overwrites `X-Forwarded-Proto` before forwarding requests. |
| `DATABASE_URL` | No | PostgreSQL connection URL; leave unset to use local SQLite. |
| `MEDQUEUE_DEMO_PASSWORD` | Only for demo seeding | Password assigned to the three demo users by `seed_demo`. |
| `CLOUDINARY_CLOUD_NAME` | Only for media uploads | Cloudinary cloud name for profile photos and clinic application attachments. |
| `CLOUDINARY_API_KEY` | Only for media uploads | Cloudinary API key. |
| `CLOUDINARY_API_SECRET` | Only for media uploads | Cloudinary API secret; keep it private. |
| `VITE_API_BASE_URL` | No | Frontend API base URL; defaults to `http://127.0.0.1:8000/api`. |

Cloudinary stores uploaded media only, including patient profile photos, approved clinic profile/gallery images, and private clinic-application attachments; it does not host the Django API or React application. Leave the Cloudinary variables blank when developing features that do not upload media.

For deployment preparation and provider-specific items that still need confirmation, see the [OneCloud deployment guide](docs/DEPLOYMENT.md). No live service has been provisioned; confirm service pricing and the project's no-card requirement before creating hosted resources.

## Tests and quality checks

Run backend unit and API integration tests:

```powershell
uv run pytest
```

Run Ruff lint and formatting checks, or format Python files after making changes:

```powershell
uv run ruff check .
uv run ruff format --check .
uv run ruff format .
```

Check frontend formatting, format frontend files, and build the production bundle:

```powershell
npm run --prefix frontend format:check
npm run --prefix frontend format
npm run --prefix frontend build
```

Run the browser end-to-end test. Install the local Playwright Chromium browser once, then run the test:

```powershell
npm exec --prefix frontend -- playwright install chromium
npm run --prefix frontend test:e2e
```

Playwright starts its own Django and Vite servers and migrates an isolated `.e2e-test.sqlite3` database. Stop any other local servers using ports `8000` and `5173` before running it. The E2E test registers a new patient through the browser and verifies access to account settings; it does not need demo data or Cloudinary credentials.

## Continuous integration

GitHub Actions runs `.github/workflows/ci.yml` for pushes and pull requests. Its independent jobs install dependencies from the committed lockfiles and run:

- Backend: Ruff lint, Ruff formatting check, and the complete pytest suite.
- Frontend: Prettier check and Vite production build.
- Browser E2E: Playwright Chromium test against fresh test data.

The workflow needs no production credentials, database service, or Cloudinary account. Keep dependencies reproducible by updating the lockfiles whenever dependency declarations change.