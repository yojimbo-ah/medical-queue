# Architecture Decision Records

These decisions describe the current implementation and its intended deployment direction. They should be revisited if the team changes the data model, hosting provider, or measured workload.

## ADR-001 — Keep a small REST API and a separate React client

- **Status:** Accepted
- **Context:** The project needs a responsive patient/staff interface, protected role-specific actions, and a generated API reference without putting queue policy in request handlers.
- **Decision:** Use Django REST Framework for the API, Django ORM/migrations for persistence, and React/Vite for the browser client. Keep API validation and authorization in serializers/permissions/views; keep workflow and queue decisions in `medqueue/services.py`. Use React Context for the compact client state.
- **Alternatives considered:** A single Django template application would have fewer moving parts, while FastAPI would require a separate persistence/migration stack. Neither is used because the selected repository is already Django-based and the course MVP calls for a separate React client.
- **Consequences:** There are two local development servers and an explicit CORS boundary. OpenAPI is generated through `drf-spectacular` at `/api/schema/` and shown through Swagger UI at `/docs/`. React receives only public API configuration; secrets stay on the backend.

## ADR-002 — Persist tickets and serialize changes per consultation day

- **Status:** Accepted
- **Context:** Ticket status is a strict state machine, tickets must remain in patient history, and urgent insertion, delay, absence, and active work can shift later estimates. Concurrent booking/action requests must not independently assign a daily number or reorder the same queue.
- **Decision:** Persist each ticket with a status, visit reason, daily number, delay, and estimated start. Keep a unique `(consultation_day, daily_number)` constraint and an index on `(consultation_day, status)`. Derive urgency priority from the visit reason, then order waiting tickets by urgency and daily number. In `medqueue/services.py`, run changes atomically and lock the consultation day/ticket with `select_for_update`; recalculate waiting estimates in one service operation. `CONTROLE` occupies 10 minutes; `CONSULTATION` and `URGENCE` occupy 20 minutes (the brief does not specify a fixed urgent duration, so 20 minutes is the selected project rule).
- **Alternatives considered:** Deleting finished tickets would lose history; storing a manually maintained queue position would become stale after changes; putting transition and ETA code in views would duplicate policy.
- **Consequences:** State conflicts return `409`, while patient reads are ownership-scoped. The local default is SQLite; PostgreSQL is supported through `DATABASE_URL` and is the intended hosted target. SQLite does not provide PostgreSQL-equivalent row-lock behavior, so production concurrency must be exercised against PostgreSQL before a public release.

## ADR-003 — Keep integrations minimal and protect media and patient data

- **Status:** Accepted
- **Context:** The course requires a free QR workflow and normalized CSV import, private application attachments, and secure patient/staff authorization. The no-card hosting requirement must be checked against provider terms at deployment time.
- **Decision:** Generate QR codes in the browser from a non-sensitive ticket reference; import specialties with a Django management command; use Cloudinary only for media (private application attachments and profile/clinic imagery). Use JWT with explicit lifetimes, Argon2 password hashing, server-side role/membership/ownership checks, and ORM queries. Keep API queries bounded and use `select_related`/`prefetch_related` where the code needs related data. Keep current database indexes/unique constraints on queue lookup and identity keys.
- **Alternatives considered:** A paid QR API, placing uploads on the application filesystem, adding sockets/caching, and introducing a separate external data API would add dependencies without helping this small MVP. Short-interval REST polling is used for the staff view. No application-level response cache is currently configured.
- **Consequences and limits:** Cloudinary failures are represented as service errors; private application attachments do not become public clinic data. The current health endpoint only returns application status and does not check database connectivity. Intended hosting is Render + Neon with a frontend host not yet selected; none is documented as deployed. The team must confirm current provider free-tier and no-payment-card terms before provisioning.