# DZ-MedQueue Deployment Guide

> **Status:** Deployment has not been performed. This is the intended deployment plan, not a claim that Render, Neon, Cloudinary, or a frontend host is already configured for this application. The frontend provider and all live URLs remain to be chosen and filled in by the team.

This guide follows the course-approved hosting choices while keeping the original no-cost/no-credit-card constraint visible. Provider plans and signup requirements can change; before creating accounts or services, check each provider's current terms and confirm that the required features are available without entering a payment method. Do not proceed with a paid plan or add a card to get around a free-tier limit.

## Intended hosting arrangement

| Component | Intended option | Current status and important caveat |
| --- | --- | --- |
| Django API | Render free web service, as described in the course brief | Not deployed. Free services can sleep after 15 minutes without traffic and take about a minute to wake. They have ephemeral storage; do not keep database or uploads on the service filesystem. Confirm signup and current plan requirements against the no-card constraint. |
| PostgreSQL | Neon, the selected hosted database target | Not configured. Use the `DATABASE_URL` supplied for the Neon Postgres project. The project already accepts a PostgreSQL URL; it defaults to local SQLite only when the variable is absent. Check the current Neon plan, limits, and payment requirements before provisioning. |
| Media | Cloudinary | Not configured. Used only for profile photos, public clinic images, and private application attachments—not to host the applications. Credentials and media limits must be checked in the Cloudinary console. |
| React/Vite client | Vercel, Cloudflare Pages, or Firebase Hosting | **Provider undecided.** All three are among the course-approved options. Choose one only after checking current free-tier, account, and no-card requirements; then record its actual URL in the README. |

Do not use Render's free PostgreSQL for this project: the course requires a persistent database beyond its 30-day expiry window. The Render web service and the database are separate components; the app's local SQLite file is not a production database.

## Deployment readiness: required before a backend release

The current repository is configured for local Django development and does not yet include all production serving configuration. Resolve these items before creating a public backend service:

1. **Add a production WSGI server.** `pyproject.toml` currently does not include Gunicorn or another production WSGI server. Render's Django guidance uses Gunicorn; add the chosen server as a locked runtime dependency before using a production start command. Do not run `manage.py runserver` as the deployed web server.
2. **Configure Django static assets.** The current settings do not define `STATIC_ROOT` or configure WhiteNoise (and neither is present as a dependency). Configure static-file collection/serving so the Django admin and Swagger UI assets load in production, or choose and document another supported static-file arrangement.
3. **Review production security settings.** Set `DEBUG` off, use the exact backend host and frontend origin, and review HTTPS/proxy, secure-cookie, and other Django deployment checks for the selected provider. The current settings expose environment variables for `DEBUG`, allowed hosts, and CORS; they do not provide a complete production security profile.
4. **Plan migrations on the selected platform.** The project command `uv run python manage.py migrate` is valid, but free web-service plans may not provide a shell or release/pre-deploy task. Decide how migrations run safely before deployment and do not assume an interactive shell is available.

These are deployment prerequisites, not completed configuration. Add the needed runtime dependencies/settings and update `uv.lock` before treating the backend start/build commands as executable deployment instructions.

## Environment-variable checklist

Set backend variables in the backend provider's secret/environment settings, not in the repository. Names below are checked against the root [`.env.example`](../.env.example), [`gl_project/settings.py`](../gl_project/settings.py), and [`frontend/.env.example`](../frontend/.env.example).

| Variable | Required for hosted app? | Production value / purpose |
| --- | --- | --- |
| `DJANGO_SECRET_KEY` | Yes | A fresh, long, random secret unique to the deployment. Never use the example value, commit it, or put it in a frontend variable. |
| `DJANGO_DEBUG` | Yes | Set to `false` in production. |
| `DJANGO_ALLOWED_HOSTS` | Yes | Comma-separated backend host names only (for example, the assigned API hostname); do not include a scheme, path, wildcard, or unrelated hosts. |
| `CORS_ALLOWED_ORIGINS` | Yes | Comma-separated exact browser origins, including `https://` and any required port but no path. Add the final frontend production origin only; keep localhost origins in local development configuration, not the deployed allowlist. |
| `DATABASE_URL` | Yes for production | Neon PostgreSQL connection URL. Use the provider's recommended TLS-enabled URL (Neon documents `sslmode=require` and stronger modes); keep credentials private. |
| `CLOUDINARY_CLOUD_NAME` | For photo/document uploads | Cloudinary environment's cloud name. |
| `CLOUDINARY_API_KEY` | For photo/document uploads | Cloudinary API key; keep it in backend secrets. |
| `CLOUDINARY_API_SECRET` | For photo/document uploads | Cloudinary API secret; backend only, never expose to React. |
| `VITE_API_BASE_URL` | Yes for the hosted frontend | Public, build-time API base URL ending in `/api`, e.g. `https://<backend-host>/api`. It is embedded in the static client bundle and must not contain secrets. |
| `MEDQUEUE_DEMO_PASSWORD` | No; local/demo seed only | Do not configure this on a public production deployment. The `seed_demo` command resets the demo users' passwords. |

`PORT` may be supplied by an application host to the web process. It is not a project setting in `.env.example`; configure the chosen WSGI server to bind to the provider's assigned port. The project's local default API URL is `http://127.0.0.1:8000/api`, which must not be used in the deployed frontend.

## Deployment procedure

### 1. Prepare the repository and provider accounts

1. Push the reviewed branch to the team's GitHub repository and confirm the GitHub Actions workflow is green. The [README](../README.md) documents the local tests and checks.
2. Confirm current no-cost and payment-method requirements for the Render service, Neon database, Cloudinary media account, and the selected frontend host. Check the relevant official pages under [Provider references](#provider-references). Limits, eligibility rules, and account requirements may change.
3. Create a Neon Postgres project and database. Copy its connection URL from the Neon console into the backend's `DATABASE_URL` secret; do not commit it. The repository parses the URL with `dj-database-url` and uses PostgreSQL when this variable is present.
4. Create/configure the Cloudinary account if uploads are part of the deployed demo. Add the three Cloudinary variables to the backend secret store. Application documents are uploaded as authenticated media; keep that workflow private and do not make those assets public to simplify deployment.

### 2. Configure and deploy the Django API

After completing the [backend readiness prerequisites](#deployment-readiness-required-before-a-backend-release):

1. Create a Render **Python web service** connected to the repository. Configure it to install the locked dependencies from `pyproject.toml`/`uv.lock` and run the project's static-asset setup and migrations using the deployment method selected by the team. Ensure the build environment has `uv` available if the build uses `uv sync --locked --no-dev`.
2. Configure the service's start command to launch the production WSGI server against `gl_project.wsgi:application`, binding to the host's assigned port. For example, **after Gunicorn has been added to the project dependencies and lockfile**, a Render-style command is `uv run gunicorn --bind 0.0.0.0:$PORT gl_project.wsgi:application`. This command is not runnable from the current lockfile until that dependency is added.
3. Set `DJANGO_SECRET_KEY`, `DJANGO_DEBUG=false`, `DJANGO_ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`, and `DATABASE_URL` in the service's backend environment settings. Add Cloudinary secrets if the deployment must support uploads. Do not add a public database URL to the React build settings.
4. Configure `/health/` as the host's health-check path if available. The current endpoint returns a lightweight `{"status":"ok"}` response and does **not** test database connectivity; verify database access separately using the API.
5. Apply migrations with the chosen deployment process. For a first deployment, the Django command is `uv run python manage.py migrate`. The Render Django guide demonstrates migrations in its build script, but review this choice for later releases and use backward-compatible migrations when the service may be serving traffic.

Render free web services sleep after 15 minutes without inbound traffic and may take about a minute to wake. This affects perceived first-request latency; verify the client's initial loading state handles the wake-up delay and add a clear wait message if it does not. Render's free filesystem is ephemeral and may be cleared on restart, spin-down, or redeploy. Never store user uploads, the production SQLite database, or durable application state there.

### 3. Build and deploy the React client

Choose one course-approved static host before deployment. For any of the options, set the project/root directory to `frontend`, install from `frontend/package-lock.json`, run `npm run build`, and publish the generated `dist` directory. Add `VITE_API_BASE_URL` in the frontend provider's **build-time** environment settings with the final backend `/api` URL, then trigger a fresh build. Do not put backend secrets in `VITE_` variables.

Provider-specific starting points:

- **Cloudflare Pages:** use `npm run build` and `dist` as the build command/output directory; see the [Pages build configuration](https://developers.cloudflare.com/pages/platform/build-configuration/).
- **Vercel:** import the repository, set the root directory to `frontend`, and use the Vite build/output settings; see [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite).
- **Firebase Hosting:** publish `frontend/dist` as the static Hosting directory, using the standard static Hosting workflow; do not enable Functions or App Hosting for this React-only client unless their billing requirements are separately approved. See [Firebase Hosting quickstart](https://firebase.google.com/docs/hosting/quickstart).

### 4. Set the final origins and verify the deployment

1. After the frontend provider assigns its URL, set that exact HTTPS origin in backend `CORS_ALLOWED_ORIGINS`; set the backend's assigned hostname in `DJANGO_ALLOWED_HOSTS`. Redeploy/restart the backend after changing environment settings.
2. Visit the frontend and test registration/login, clinic search, doctor/day selection, booking, ticket history, and staff queue actions with non-sensitive demo data. Confirm Cloudinary profile/gallery uploads and an administrator-only private application attachment download if those features are enabled.
3. Check `https://<backend-host>/health/`, `/api/specialties/`, `/docs/`, and `/api/schema/`. Then test a database-backed request; `/health/` alone does not establish that the database is reachable.
4. Confirm browser requests target the deployed API and succeed with the expected CORS origin. Confirm that the built JS bundle contains only the public `VITE_API_BASE_URL`, not backend secrets.
5. Add the verified frontend URL, backend API URL, and Swagger URL to the root README. Replace the CI badge's `OWNER/REPOSITORY` placeholder and add the public Kanban URL/team names when provided. Do not write a URL into project documentation until it has actually been deployed and checked.

## Provider references

Check these official sources again when deployment is selected; plan details may have changed:

- [Render: Django deployment](https://render.com/docs/deploy-django)
- [Render: free instance limitations](https://render.com/docs/free) — includes sleep behavior and ephemeral filesystem details.
- [Render: pricing](https://render.com/pricing)
- [Neon: secure database connections](https://neon.tech/docs/connect/connect-securely)
- [Neon: plans and pricing](https://neon.tech/pricing)
- [Cloudinary: authenticated media access](https://cloudinary.com/documentation/control_access_to_media)
- [Cloudinary: billing and plans](https://cloudinary.com/documentation/billing_and_plans)
- [Cloudflare Pages: Vite build settings](https://developers.cloudflare.com/pages/platform/build-configuration/)
- [Vercel: Vite deployment](https://vercel.com/docs/frameworks/frontend/vite) and [pricing](https://vercel.com/pricing)
- [Firebase Hosting: quickstart](https://firebase.google.com/docs/hosting/quickstart) and [pricing](https://firebase.google.com/pricing)

## Related documentation

- [Local development and checks](../README.md)
- [Project architecture and workflows](PROJECT_GUIDE.md)
- [Environment examples](../.env.example) and [frontend environment example](../frontend/.env.example)