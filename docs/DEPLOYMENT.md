# DZ-MedQueue Deployment Guide

> **Status:** No deployment has been performed. OneCloud is the selected target for deployment preparation, not a claim that an account, service, database, or live URL is configured. The frontend host and the exact OneCloud products remain unconfirmed.

The course brief originally required free services without a credit card. OneCloud's [public FAQ](https://onecloud.dz/faq.html) lists virtual machines, containers, and managed databases; as checked on 2027-01-01, it says pricing is to be published in 2027 and directs customers to request a quotation, so it does not establish a free/no-card plan. Confirm the price and the course constraint with the team/professor before requesting or provisioning services. No paid resource has been created by this work.

## Intended hosting arrangement

| Component | Intended option | Current status and important caveat |
| --- | --- | --- |
| Django API | OneCloud container service or Linux VM | Selected target for preparation; not deployed. The public FAQ lists containers and VMs, but the available account's build/start contract, assigned port, HTTPS ingress, health-check behavior, and resource limits must be confirmed. |
| PostgreSQL | Persistent managed PostgreSQL | OneCloud's FAQ lists managed PostgreSQL, but the specific database product, connection format, TLS, backups, price, and access are unconfirmed. The application accepts `DATABASE_URL`; local SQLite must not be used for production. |
| Media | Cloudinary | Not configured. Used only for profile photos, public clinic images, and private application attachments—not to host the applications. Credentials and media limits must be checked in the Cloudinary console. |
| React/Vite client | Static frontend host | **Provider undecided.** Choose a host after checking current course approval, pricing, and no-card requirements; then record its actual URL in the README. |

The OneCloud target does not remove the need to verify costs against the original no-card requirement. Keep the API, database, and static frontend as separate deployment components unless the team confirms a different supported arrangement. Never use the repository's SQLite file or an ephemeral application filesystem as production persistence.

## Deployment readiness: required before a backend release

The repository now has a production-oriented backend baseline, but provider configuration and launch prerequisites remain:

1. **Supported backend runtime:** the dependency lock now uses Django 5.2 LTS (`5.2.20`) and the project requires Python 3.10 or newer. Gunicorn is a runtime dependency; CI currently uses Python 3.12.
2. **Static assets:** WhiteNoise serves collected Django admin and Swagger assets. `STATIC_ROOT` is `staticfiles/`; run `uv run python manage.py collectstatic --noinput` as part of the deployment build. This generated directory is not committed.
3. **Production security:** set `DJANGO_DEBUG=false`, exact `DJANGO_ALLOWED_HOSTS`, production `CORS_ALLOWED_ORIGINS`, and any required `CSRF_TRUSTED_ORIGINS`. Secure session/CSRF cookies turn on automatically when debug is false. Set `DJANGO_SECURE_SSL_REDIRECT=true` only after HTTPS ingress is ready. Set `DJANGO_SECURE_HSTS_SECONDS` only after confirming the domain is permanently served over HTTPS; begin without subdomain/preload flags unless every relevant domain is verified. Set `DJANGO_TRUST_X_FORWARDED_PROTO=true` only if the trusted ingress overwrites that header.
4. **Provider launch contract:** before configuring a OneCloud release, confirm its application product, container requirements, assigned port, ingress headers/TLS, health-check path, persistent PostgreSQL URL, and safe migration/release mechanism. These details are not established by the public FAQ; the generic image below does not prove OneCloud compatibility.

The generic WSGI command below is a starting point, not proof that a OneCloud service has been configured or that a hosted release will work unchanged.

### Generic backend container image

The root `Dockerfile` builds only the Django API. The React client remains a separately built static application, and `.dockerignore` excludes it and local secrets/data from the backend build context. The image installs locked production dependencies, collects Django static assets, runs Gunicorn as a non-root user, and does not run database migrations automatically.

Build the image from the repository root:

```text
docker build -t dz-medqueue-api .
```

For a local container smoke test, first configure the root `.env` with a development `DJANGO_SECRET_KEY`, then run:

```text
docker run --rm --env-file .env -p 8000:8000 -e PORT=8000 dz-medqueue-api
```

The image listens on the supplied `PORT` (default `8000`). Run `python manage.py migrate` separately as a one-off release operation using the same backend environment and persistent database connection as the service; do not run migrations in every web worker. For a hosted service, inject secrets through its environment/secret manager rather than copying `.env` into the image, set production security values, and use persistent PostgreSQL. The local SQLite fallback and writable container filesystem are not production persistence. OneCloud's container contract remains unverified.

## Environment-variable checklist

Set backend variables in the backend provider's secret/environment settings, not in the repository. Names below are checked against the root [`.env.example`](../.env.example), [`gl_project/settings.py`](../gl_project/settings.py), and [`frontend/.env.example`](../frontend/.env.example).

| Variable | Required for hosted app? | Production value / purpose |
| --- | --- | --- |
| `DJANGO_SECRET_KEY` | Yes | A fresh, long, random secret unique to the deployment. Never use the example value, commit it, or put it in a frontend variable. |
| `DJANGO_DEBUG` | Yes | Set to `false` in production. |
| `DJANGO_ALLOWED_HOSTS` | Yes | Comma-separated backend host names only (for example, the assigned API hostname); do not include a scheme, path, wildcard, or unrelated hosts. |
| `CORS_ALLOWED_ORIGINS` | Yes | Comma-separated exact browser origins, including `https://` and any required port but no path. Add the final frontend production origin only; keep localhost origins in local development configuration, not the deployed allowlist. |
| `CSRF_TRUSTED_ORIGINS` | If cross-origin browser POSTs need Django CSRF | Exact trusted origins, including scheme; normally needed for the Django admin only when it is accessed through a distinct origin. |
| `DJANGO_SECURE_SSL_REDIRECT` | Yes for production after HTTPS ingress | Set to `true` when the service can recognize HTTPS requests correctly. |
| `DJANGO_SECURE_HSTS_SECONDS` | After HTTPS is verified | Start with `31536000` only after confirming HTTPS is stable; include-subdomains and preload remain disabled unless separately reviewed. |
| `DJANGO_SECURE_HSTS_INCLUDE_SUBDOMAINS` | No; only after review | Enable only when every subdomain is permanently HTTPS-only. |
| `DJANGO_SECURE_HSTS_PRELOAD` | No; only after review | Enable only when intentionally applying for browser preload and all requirements are satisfied. |
| `DJANGO_TRUST_X_FORWARDED_PROTO` | Only behind a trusted TLS proxy | Set to `true` only if the verified ingress overwrites `X-Forwarded-Proto`; this tells Django to trust that header. |
| `DATABASE_URL` | Yes for production | TLS-enabled URL for the selected persistent PostgreSQL service. The OneCloud managed PostgreSQL product and its connection requirements still need confirmation. |
| `CLOUDINARY_CLOUD_NAME` | For photo/document uploads | Cloudinary environment's cloud name. |
| `CLOUDINARY_API_KEY` | For photo/document uploads | Cloudinary API key; keep it in backend secrets. |
| `CLOUDINARY_API_SECRET` | For photo/document uploads | Cloudinary API secret; backend only, never expose to React. |
| `VITE_API_BASE_URL` | Yes for the hosted frontend | Public, build-time API base URL ending in `/api`, e.g. `https://<backend-host>/api`. It is embedded in the static client bundle and must not contain secrets. |
| `MEDQUEUE_DEMO_PASSWORD` | No; local/demo seed only | Do not configure this on a public production deployment. The `seed_demo` command resets the demo users' passwords. |

`PORT` may be supplied by the selected application host to the web process. It is not a project setting in `.env.example`; configure Gunicorn to bind to the assigned port. The project's local default API URL is `http://127.0.0.1:8000/api`, which must not be used in the deployed frontend.

## Deployment procedure

### 1. Prepare the repository and provider accounts

1. Push the reviewed deployment branch to the team's GitHub repository and confirm the GitHub Actions workflow is green. The [README](../README.md) documents local checks.
2. Ask OneCloud to confirm account access, the intended container/VM product, current prices, payment requirements, resource limits, HTTPS ingress, and managed PostgreSQL details. Resolve the original no-cost/no-card course constraint before creating billable resources.
3. Choose a persistent PostgreSQL service and obtain its TLS-enabled connection URL. If OneCloud Managed PostgreSQL is selected, place its connection URL in the backend's `DATABASE_URL` secret. The repository parses PostgreSQL URLs with `dj-database-url`; do not commit credentials.
4. Create/configure Cloudinary if uploads are part of the hosted demo. Add the three Cloudinary variables to the backend secret store. Keep private application documents on the private workflow and separate from public images.

### 2. Configure and deploy the Django API

After confirming the [provider launch contract](#deployment-readiness-required-before-a-backend-release):

1. Configure the confirmed OneCloud service to install the locked dependencies (`uv sync --locked --no-dev`) and run `uv run python manage.py collectstatic --noinput` during its build/release process. The exact OneCloud configuration screen or container contract is not yet verified.
2. Configure the process to run Gunicorn against `gl_project.wsgi:application`, binding to the service's assigned port. A generic Linux shell command is `uv run gunicorn --bind 0.0.0.0:${PORT:-8000} gl_project.wsgi:application`; do not deploy Django's `runserver`.
3. Set the required backend secrets and production settings in the provider's secret store. Add Cloudinary secrets only if hosted uploads are required. Never add backend secrets or the database URL to React's `VITE_` build variables.
4. Use `/health/` as the health-check path if supported. The endpoint returns `{"status":"ok"}` but does **not** test database connectivity; verify database access separately.
5. Apply migrations through a provider-supported release/pre-deploy task or an explicit one-off release command. Do not run migrations concurrently from every application worker. Use backward-compatible migrations when the service may be serving traffic.

Treat the application filesystem as ephemeral unless OneCloud explicitly confirms persistent storage. Do not store user uploads or production database data there; Cloudinary and PostgreSQL are separate services.

### 3. Build and deploy the React client

Choose a static frontend host before deployment. Set the project/root directory to `frontend`, install from `frontend/package-lock.json`, run `npm run build`, and publish the generated `dist` directory. Add `VITE_API_BASE_URL` in the frontend provider's **build-time** environment settings with the final backend `/api` URL, then trigger a fresh build. Do not put backend secrets in `VITE_` variables. Check hosting cost/payment requirements against the course constraint.

Course-approved provider options from the project brief (verify current pricing and payment requirements before selecting):

- **Cloudflare Pages:** use `npm run build` and `dist` as the build command/output directory; see the [Pages build configuration](https://developers.cloudflare.com/pages/platform/build-configuration/).
- **Vercel:** import the repository, set the root directory to `frontend`, and use the Vite build/output settings; see [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite).
- **Firebase Hosting:** publish `frontend/dist` as the static Hosting directory, using the standard static Hosting workflow; do not enable Functions or App Hosting for this React-only client unless their billing requirements are separately approved. See [Firebase Hosting quickstart](https://firebase.google.com/docs/hosting/quickstart).

### 4. Set the final origins and verify the deployment

1. After the frontend provider assigns its URL, set that exact HTTPS origin in backend `CORS_ALLOWED_ORIGINS`; set the backend's assigned hostname in `DJANGO_ALLOWED_HOSTS`. Configure CSRF origins only where required. Redeploy/restart the backend after changing environment settings.
2. Visit the frontend and test registration/login, clinic search, doctor/day selection, booking, ticket history, and staff queue actions with non-sensitive demo data. Confirm Cloudinary profile/gallery uploads and an administrator-only private application attachment download if those features are enabled.
3. Check `https://<backend-host>/health/`, `/api/specialties/`, `/docs/`, and `/api/schema/`. Then test a database-backed request; `/health/` alone does not establish that the database is reachable.
4. Confirm browser requests target the deployed API and succeed with the expected CORS origin. Confirm that the built JS bundle contains only the public `VITE_API_BASE_URL`, not backend secrets.
5. Add the verified frontend URL, backend API URL, and Swagger URL to the root README. Replace the CI badge's `OWNER/REPOSITORY` placeholder and add the public Kanban URL/team names when provided. Do not write a URL into project documentation until it has actually been deployed and checked.

## Provider references

Check these official sources again when deployment is selected; plan details may have changed:

- [OneCloud Algeria: FAQ and public service/pricing information](https://onecloud.dz/faq.html) — confirm account, product, payment, and network details with OneCloud before deployment.
- [Django 5.2 release notes](https://docs.djangoproject.com/en/5.2/releases/5.2/) — Django 5.2 is the selected LTS release line.
- [Gunicorn deployment documentation](https://docs.gunicorn.org/en/stable/deploy.html)
- [WhiteNoise Django documentation](https://whitenoise.readthedocs.io/en/stable/django.html)
- [Cloudinary: authenticated media access](https://cloudinary.com/documentation/control_access_to_media)
- [Cloudinary: billing and plans](https://cloudinary.com/documentation/billing_and_plans)
- [Cloudflare Pages: Vite build settings](https://developers.cloudflare.com/pages/platform/build-configuration/)
- [Vercel: Vite deployment](https://vercel.com/docs/frameworks/frontend/vite) and [pricing](https://vercel.com/pricing)
- [Firebase Hosting: quickstart](https://firebase.google.com/docs/hosting/quickstart) and [pricing](https://firebase.google.com/pricing)

## Related documentation

- [Local development and checks](../README.md)
- [Project architecture and workflows](PROJECT_GUIDE.md)
- [Environment examples](../.env.example) and [frontend environment example](../frontend/.env.example)