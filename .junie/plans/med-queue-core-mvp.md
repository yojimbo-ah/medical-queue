---
sessionId: session-261220-234948-lbsy
---

# Requirements

### Goal
Build the first usable DZ-MedQueue release for patients and clinic staff, keeping the architecture and feature set intentionally small.

### In Scope
- Patient and staff (Secrétaire/Médecin) login and role-based permissions.
- Staff can open/manage a consultation day; patients can select a specialty and visit reason, book a ticket, and check its queue position/ETA.
- Staff can call, start, complete, mark absent, or record a delay for tickets through the required state rules.
- Queue estimates recalculate after absence, delay, and emergency insertion; `Urgence` is prioritized ahead of ordinary waiting tickets, `Contrôle` takes 10 minutes, and `Consultation` takes 20 minutes.
- Generate a QR code locally for each ticket and import the normalized specialty CSV with useful row-level validation errors.
- Simple responsive React screens, clear loading/error states, and a staff dashboard refreshed by polling.

### Deferred
- CI/CD, production frontend/backend hosting, multilingual/RTL UI, WebSockets, six UML diagrams, ADR, sprint reports, public Kanban, slide outline, and defense exercises. These can be planned after the core flow is working.

### Acceptance Criteria
- Patients cannot access staff queue actions or other patients’ ticket details; staff-only actions are enforced on the server.
- Illegal ticket transitions and attempts to change terminal tickets are rejected with an appropriate `409` response.
- Queue ordering and all subsequent waiting-ticket ETAs update consistently when urgent, absent, or delayed tickets change the queue.

# Technical Design

### Current Implementation
The repository is a Django 4.2 starter. `gl_project/settings.py` has only Django contrib apps, SQLite configuration, a hardcoded development `SECRET_KEY`, and a configured root `templates` directory. `gl_project/urls.py` exposes only `/admin/`; `pyproject.toml` currently depends only on Django. There are no existing feature apps, models, API, or frontend patterns.

### Key Decisions
- Use Django REST Framework for a thin REST API and React/Vite for the separate client, as selected; keep state in React Context API and style with Tailwind CSS rather than adding a state library or component framework.
- Put queue sequencing, transition validation, and ETA calculations in `medqueue/services.py`, not DRF views. Use Django ORM transactions and PostgreSQL locking for queue-changing operations.
- Use JWT authentication with explicit token lifetimes, a custom Django user role (`PATIENT`, `SECRETARY`, `DOCTOR`), and Argon2 password hashing. Keep API CORS restricted to local development and the eventual frontend origin.
- Use Neon PostgreSQL as the free hosted database target; keep connection details and secrets in environment variables. Free app hosting is deferred. Use short-interval REST polling for the staff dashboard instead of adding a WebSocket subsystem.
- Use a local QR-generation library and a Django management command for CSV import; neither requires a paid external service.

### Data Models / API Contracts
- `User`: Django auth user with a role; staff operations accept secretary/doctor roles and patient ticket reads are ownership-scoped.
- `Specialty`: imported specialty name and average-duration metadata. `Ticket` also has a fixed visit-reason choice (`CONTROLE`, `CONSULTATION`, `URGENCE`); ETA rules use the stated 10/20-minute reason durations, while specialty duration remains catalog metadata.
- `ConsultationDay`: assigned staff member, date, and open/closed state.
- `Ticket`: patient, consultation day, specialty, visit reason, daily number, status, delay minutes, and estimated start time. Preserve ticket history; do not delete or rewrite finalized tickets.
- Core routes: JWT token/refresh; list specialties; staff create/list consultation days; patient create/list-own tickets and read-own ticket status; staff read a day queue and invoke explicit call/start/complete/absent/delay actions. Views validate serializers and permissions, then delegate queue changes to services. Invalid transitions return `409`; authentication/role/ownership failures use `401`/`403` (or non-disclosing `404` for another user’s ticket).
- Valid state flow: `EN_ATTENTE → APPELE → EN_CONSULTATION → TERMINE`, with `APPELE → ABSENT`; `TERMINE` and `ABSENT` are terminal. Emergencies go to the front of the waiting queue, preserving FIFO within the same priority.

### Components and File Structure
- Update `gl_project/settings.py`, `gl_project/urls.py`, and `pyproject.toml` for DRF, JWT, Argon2, CORS, environment-based settings, and the backend app.
- Add `medqueue/models.py`, `serializers.py`, `permissions.py`, `services.py`, `views.py`, and `urls.py`; add migrations, focused tests, and `medqueue/management/commands/import_specialties.py` plus a small demo seed command.
- Add `frontend/` as a Vite React app with `src/context/`, patient booking/status screens, and the staff queue dashboard. Keep API calls in a small client module and use a QR library to encode a ticket reference without embedding private patient details.

### Architecture Diagram
```mermaid
graph LR
Patient --> ReactVite
Staff --> ReactVite
ReactVite --> DjangoREST
DjangoREST --> QueueServices
QueueServices --> DjangoORM
DjangoORM --> NeonPostgreSQL
QueueServices --> QRGeneration
CSV --> SpecialtyImport
SpecialtyImport --> DjangoORM
```

# Testing

### Validation Approach
- Add deterministic pytest tests for the service logic, with no production database dependency for pure queue-rule tests.
- Add Django REST Framework API integration tests against a test database for authentication, permissions, booking, and staff actions.
- Validate the React client with the available project checks/build and manually exercised flows through its API-facing screens.

### Key Scenarios
- Verify FIFO ordering for ordinary tickets, urgent-first ordering, and ETA recalculation for 10-minute control and 20-minute consultation tickets.
- Verify absence and staff-entered delay shift later waiting-ticket estimates, and finalized tickets cannot be changed.
- Verify valid state transitions succeed, invalid jumps return `409`, patient/staff permissions are enforced, and one patient cannot read another patient’s ticket.
- Verify CSV rows import cleanly when valid and malformed rows report actionable errors; verify QR output contains only a ticket reference.
- Verify React loading/error states and that the staff queue refreshes through polling.

# Delivery Steps

### ✓ Step 1: Set up the Django API foundation, roles, and consultation catalog
The backend has role-aware authentication, consultation-day/catalog endpoints, and importable specialty data.
- Add the `medqueue` Django app and install/configure Django REST Framework, JWT authentication, Argon2 password hashing, CORS, and environment-based settings in `pyproject.toml` and `gl_project/settings.py`.
- Define the custom role-bearing `User`, `Specialty`, `ConsultationDay`, and initial `Ticket` models in `medqueue/models.py`; set `AUTH_USER_MODEL` before creating the first migrations.
- Add serializers, thin views, permissions, and URL wiring for JWT, specialty listing, and staff consultation-day management.
- Add `import_specialties` CSV validation/import and a small demo seed command; cover role restrictions and valid/invalid CSV rows with tests.

### ✓ Step 2: Implement queue services and protected ticket actions
Patients can book tickets and staff can manage a queue with enforced transitions, priority, and recalculated ETAs.
- Implement queue ordering, ticket numbering, emergency placement, delay adjustment, and cascading ETA recalculation in `medqueue/services.py`.
- Use atomic ORM operations and PostgreSQL row locking where queue order or ticket state changes; keep serializers and views free of business-rule logic.
- Expose patient-owned ticket booking/status routes and staff queue/action routes for call, start, complete, absent, and delay.
- Add unit tests for duration rules, FIFO/urgent ordering, absence/delay shifts, allowed/forbidden transitions, and API tests for status codes, roles, and ticket ownership.

### ✓ Step 3: Build the patient booking and ticket-tracking experience
Patients can sign in, book a visit, receive a QR ticket reference, and view queue progress from the React client.
- Create the Vite React app under `frontend/` and add a compact API client plus Context API authentication state.
- Build responsive login, booking, and ticket-status screens using Tailwind CSS; load available specialties and visit reasons from the Django API.
- Generate a QR code locally from a non-sensitive ticket reference; do not send ticket data to a paid QR service.
- Show loading, validation, authentication, and API error states instead of blank screens.

### ✓ Step 4: Build the staff calling dashboard with simple live updates
Authorized staff can see the active consultation queue and manage ticket progress from a polling dashboard.
- Add staff-only consultation-day and queue screens in `frontend/`, with controls matching the backend’s allowed ticket transitions.
- Refresh queue data on a short polling interval and display current status, priority, and estimated consultation time; avoid a WebSocket dependency for this MVP.
- Include clear action results and handle `403`, `404`, `409`, and server errors without losing the current queue view.