---
sessionId: session-261220-234948-lbsy
---

# Requirements

### Goal
Build the first usable DZ-MedQueue release for patients and clinic staff, keeping the architecture and feature set intentionally small.

### In Scope
- Patient and staff (Secrétaire/Médecin) login and role-based permissions.
- Doctors can apply to open a clinic with clinic details, a written request, and supporting attachments; administrators review and approve or reject applications.
- Doctors and secretaries can request membership in an approved clinic; clinic doctors or secretaries review requests, and doctor requests include a specialty.
- Patients can search clinics, open a clinic, browse its approved doctors, and book with a selected doctor.
- Patients can create their own account with an email address and password, then sign in without staff provisioning.
- Users can manage profile details and a Cloudinary-hosted profile photo; patients may optionally share their medical conditions with the doctor assigned to a specific ticket.
- Staff can open/manage a consultation day; patients can select a specialty and visit reason, book a ticket, and check its queue position/ETA.
- Staff can call, start, complete, mark absent, or record a delay for tickets through the required state rules.
- Queue estimates recalculate after absence, delay, and emergency insertion; `Urgence` is prioritized ahead of ordinary waiting tickets, `Contrôle` takes 10 minutes, and `Consultation` takes 20 minutes.
- Generate a QR code locally for each ticket and import the normalized specialty CSV with useful row-level validation errors.
- Store clinic application attachments in Cloudinary; Cloudinary is media storage, not the Django/React application host.
- Let active clinic staff manage a public clinic profile image and a small gallery of clinic photos stored in Cloudinary, separate from private application attachments.
- Responsive React screens with separate navigation destinations, account profile/password settings, vivid but accessible motion, clear loading/error states, and a staff dashboard refreshed by polling; desktop navigation collapses to an icon rail until hover/focus, while mobile navigation opens in a sliding menu.
- Let users switch the interface between English and French and between light and dark themes, saving preferences in the browser.
- Ruff backend checks and Prettier frontend formatting, with unit and browser end-to-end tests run by GitHub Actions.
- A root README with the required environment variables and practical local setup, run, test, and formatting instructions.

### Deferred
- Live production deployment and creating/publishing the public Kanban board remain deferred until the team confirms provider access/details; OneCloud is the selected deployment target for preparation, but service selection, pricing, and no-card eligibility remain unverified.
- Course documentation must stay code-aligned; deployment, team, contribution, sprint-history, and public-board details remain placeholders until verified.

### Acceptance Criteria
- Patients cannot access staff queue actions or other patients’ ticket details; staff-only actions are enforced on the server.
- Illegal ticket transitions and attempts to change terminal tickets are rejected with an appropriate `409` response.
- Queue ordering and all subsequent waiting-ticket ETAs update consistently when urgent, absent, or delayed tickets change the queue.
- Only approved clinics and active clinic doctors are discoverable for patient booking; a doctor’s specialty and clinic membership are granted only through an accepted request.
- Only administrators can approve/reject clinic-opening applications; only active clinic doctors or secretaries can decide membership requests for their clinic.
- Application attachments are validated, stored outside the app filesystem, and not exposed through public clinic/patient discovery responses.
- Only active clinic members can add, replace, or remove that clinic's profile image and gallery photos; approved clinic images are available to patient discovery, while application attachments remain private.
- Authenticated users can navigate between their role-appropriate screens and securely view/update their own account profile and password.
- Users can securely update their own profile photo and personal details; medical-condition notes are private by default and visible to a ticket's assigned doctor only when the patient explicitly opts in for that ticket.
- Users can choose English or French and light or dark appearance; choices persist across reloads and apply throughout the application.
- Public registration creates patient accounts only, validates unique email and password strength, and permits email-based login.
- GitHub Actions runs backend unit/API tests, Ruff, frontend formatting checks/build, and browser end-to-end tests on pushes and pull requests.
- The README provides reproducible local environment setup, database migration, demo seeding, app startup, and test commands.

### Documentation Follow-up Scope
- Keep the root README as the contributor and project entry point, adding only course-required details that are currently missing and placeholders for information the team has not supplied.
- Add `docs/PROJECT_GUIDE.md` to explain the implemented architecture, main role-based workflows, queue business rules, privacy boundaries, and links to the API reference.
- Add `docs/DEPLOYMENT.md` with a deployment procedure for the user-selected OneCloud target and an environment-variable checklist, clearly distinguishing the intended setup from what has actually been deployed and flagging cost/no-card eligibility for confirmation.
- Add the six course-required UML diagrams, an ADR, sprint-report templates, and defense preparation notes, all grounded in current code and with unknown team-provided details marked as pending.
- Deliver a readable PDF dossier together with editable LaTeX source; do not claim a live deployment or create/publish an external Kanban board without the team's details and access.

# Technical Design

### Current Implementation
The repository is a Django 5.2 LTS + Django REST Framework backend and React/Vite frontend. Core domain models and queue workflows live in `medqueue/models.py` and `medqueue/services.py`; API routes and validation are in `medqueue/views.py`, `medqueue/serializers.py`, and `medqueue/urls.py`. `gl_project/settings.py` configures JWT, Argon2, CORS, environment-based settings, local SQLite by default, optional PostgreSQL through `DATABASE_URL`, Cloudinary credentials, Gunicorn, WhiteNoise, and production security toggles. Swagger UI is exposed at `/docs/` and the OpenAPI schema at `/api/schema/`; `.github/workflows/ci.yml` runs automated checks. The root `README.md` documents local setup, environment variables, test commands, and CI; no production deployment is currently completed.

### Key Decisions
- Use Django REST Framework for a thin REST API and React/Vite for the separate client, as selected; keep state in React Context API and style with Tailwind CSS rather than adding a state library or component framework.
- Put queue sequencing, transition validation, and ETA calculations in `medqueue/services.py`, not DRF views. Use Django ORM transactions and PostgreSQL locking for queue-changing operations.
- Use JWT authentication with explicit token lifetimes, a custom Django user role (`PATIENT`, `SECRETARY`, `DOCTOR`), and Argon2 password hashing. Keep API CORS restricted to local development and the eventual frontend origin.
- OneCloud is the user-selected deployment target. Its public FAQ lists VMs, containers, and managed PostgreSQL, but the exact service, prices, account access, and no-card eligibility are unverified; keep credentials in environment variables and do not claim a live deployment. Use short-interval REST polling for the staff dashboard instead of adding a WebSocket subsystem.
- Use a local QR-generation library and a Django management command for CSV import; neither requires a paid external service.
- Model clinic applications separately from approved clinics, and clinic membership requests separately from active clinic membership; use Django admin/superuser authorization for clinic-opening decisions and clinic-scoped active staff for membership decisions.
- Use Cloudinary only for doctor-submitted application attachments, with credentials in environment variables and private/signed access for reviewers; do not treat it as the frontend or backend host.
- Store profile photos in Cloudinary as media; keep medical-condition notes in the private patient profile and expose them only to the assigned doctor for tickets where the patient explicitly enabled sharing.
- Store approved clinic profile/gallery images in a distinct public Cloudinary media workflow; clinic membership permissions control management, and private application attachments remain isolated.

### Documentation Approach
- Treat the running code, settings, migrations, tests, and generated OpenAPI schema as the source of truth; explain behavior without duplicating every endpoint contract already available through Swagger at `/docs/`.
- Keep `README.md` as the short entry point; put domain/architecture guidance in `docs/PROJECT_GUIDE.md` and deployment instructions in `docs/DEPLOYMENT.md`.
- Use explicit placeholders for team names, live URLs, and the Kanban URL until supplied; describe the frontend host and OneCloud service details as pending, and do not imply any deployment is already active.
- Keep the diagrams and course artifacts code-aligned; identify diagrams that show intended deployment rather than current deployed infrastructure.

### Data Models / API Contracts
- `User`: Django auth user with a role; staff operations accept secretary/doctor roles and patient ticket reads are ownership-scoped.
- Patient profile data includes date of birth, optional contact details, private medical-condition notes, and a Cloudinary profile-photo reference; each ticket records whether those notes may be shared with its assigned doctor.
- `Specialty`: imported specialty name and average-duration metadata. `Ticket` also has a fixed visit-reason choice (`CONTROLE`, `CONSULTATION`, `URGENCE`); ETA rules use the stated 10/20-minute reason durations, while specialty duration remains catalog metadata.
- `ConsultationDay`: assigned staff member, date, and open/closed state.
- `Clinic`: approved clinic identity and searchable location details; clinic-scoped active doctor/secretary memberships.
- `ClinicApplication`: doctor applicant, proposed clinic details, request statement, attachment references, review status, and admin decision metadata.
- `ClinicMembershipRequest`: user, clinic, requested role, required specialty for doctors, status, and clinic staff reviewer; accepted requests create active memberships.
- `ConsultationDay`: clinic, assigned doctor/staff, date, and open/closed state. `Ticket` must remain scoped to the selected clinic and doctor while preserving its existing queue fields/history.
- Core routes also include clinic application submission/review, membership request/decision, patient clinic search and clinic doctor listing, and clinic/doctor-specific day booking. Views validate serializers and permissions, then delegate workflow changes to services. Invalid transitions return `409`; authentication/role/ownership failures use `401`/`403` (or non-disclosing `404` for another user’s resource).
- Public patient registration accepts email and password; role assignment remains server-controlled, and JWT login supports registered email addresses while preserving existing username login.
- Valid state flow: `EN_ATTENTE → APPELE → EN_CONSULTATION → TERMINE`, with `APPELE → ABSENT`; `TERMINE` and `ABSENT` are terminal. Emergencies go to the front of the waiting queue, preserving FIFO within the same priority.

### Components and File Structure
- Update `gl_project/settings.py`, `gl_project/urls.py`, and `pyproject.toml` for DRF, JWT, Argon2, CORS, environment-based settings, and the backend app.
- Add `medqueue/models.py`, `serializers.py`, `permissions.py`, `services.py`, `views.py`, and `urls.py`; add migrations, focused tests, and `medqueue/management/commands/import_specialties.py` plus a small demo seed command.
- Extend the backend with clinic/application/membership models and APIs, clinic-scoped permissions, and Cloudinary-backed private attachment storage configured only through environment variables.
- Add `frontend/` as a Vite React app with `src/context/`, patient clinic search/doctor selection/booking, clinic application and membership request screens, and the staff queue dashboard. Keep API calls in a small client module and use a QR library to encode a ticket reference without embedding private patient details.
- Add clinic profile/gallery management to the authorized clinic workspace and show approved clinic images in patient clinic discovery.

### Architecture Diagram
```mermaid
graph LR
Patient --> ReactVite
Staff --> ReactVite
ReactVite --> DjangoREST
DjangoREST --> QueueServices
QueueServices --> DjangoORM
DjangoORM --> PersistentPostgreSQL
QueueServices --> QRGeneration
CSV --> SpecialtyImport
SpecialtyImport --> DjangoORM
```

# Testing

### Validation Approach
- Add deterministic pytest tests for the service logic, with no production database dependency for pure queue-rule tests.
- Add Django REST Framework API integration tests against a test database for authentication, permissions, booking, and staff actions.
- Validate the React client with the available project checks/build and manually exercised flows through its API-facing screens.
- Check new documentation links and commands against the repository; verify stated environment-variable names against `.env.example` files and ensure deployed/live values are clearly marked as pending rather than fabricated.

### Key Scenarios
- Verify FIFO ordering for ordinary tickets, urgent-first ordering, and ETA recalculation for 10-minute control and 20-minute consultation tickets.
- Verify absence and staff-entered delay shift later waiting-ticket estimates, and finalized tickets cannot be changed.
- Verify valid state transitions succeed, invalid jumps return `409`, patient/staff permissions are enforced, and one patient cannot read another patient’s ticket.
- Verify CSV rows import cleanly when valid and malformed rows report actionable errors; verify QR output contains only a ticket reference.
- Verify React loading/error states and that the staff queue refreshes through polling.
- Verify public registration rejects duplicate/invalid emails and weak passwords, never allows self-assigned staff roles, and supports signing in with email.
- Verify the improved booking flow supports clinic/doctor search, open-day selection, clear visit reason selection, validation, and successful ticket confirmation.
- Verify clinic search returns only approved clinics, doctor listings include only active clinic doctors with their specialty, and booking targets the selected doctor.
- Verify only superusers can decide clinic applications, only clinic staff can decide membership requests for their clinic, rejected/pending members cannot manage queues, and specialty is required for doctors.
- Verify attachment type/size validation and storage behavior with Cloudinary mocked; confirm private attachment references are not exposed in public clinic results.
- Verify clinic image type/size validation, Cloudinary behavior, active-member-only image management, public discovery visibility, and separation from private application attachments.
- Verify profile-photo type/size validation and Cloudinary failures, account-only profile updates, future birth-date rejection, and per-ticket medical sharing/revocation; only the assigned doctor sees opted-in notes, never the secretary or another patient.
- Verify the desktop sidebar expands on hover/focus and the mobile menu opens, closes on route selection, and supports Escape.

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

### ✓ Step 5: Add clinic workflows, approvals, and clinic-scoped booking APIs
Doctors can apply to open clinics, staff can request clinic membership, and patients can discover approved clinics and their doctors.
- Add clinic, clinic application, clinic membership, and membership request models with migrations; represent clinic request text and attachment metadata without exposing files through public API responses.
- Restrict clinic-opening application decisions to administrators; allow only active doctors/secretaries in the relevant clinic to approve or reject membership requests, requiring a specialty for doctor requests.
- Add clinic search and clinic-doctor listing APIs, and scope consultation days, ticket booking, and staff queue permissions to the selected clinic/doctor.
- Add service and API tests for approval paths, cross-clinic isolation, discovery filters, specialty validation, and unauthorized access.

### ✓ Step 6: Build clinic discovery and onboarding screens
Patients can search clinics and choose a doctor; doctors and secretaries can apply for clinic access from the React client.
- Add patient clinic search and clinic detail/doctor-list screens, then connect doctor selection to the existing booking and ticket-status flow.
- Add doctor clinic-opening application and doctor/secretary membership-request forms, including application statement and attachment selection.
- Add clinic staff membership-request review controls and clear pending/approved/rejected states; preserve loading and API error handling.

### ✓ Step 7: Integrate Cloudinary for private clinic application attachments
Doctor-submitted clinic application files are stored externally and available only to authorized reviewers.
- Configure Cloudinary credentials and storage behavior through environment variables; do not use Cloudinary as the React or Django application host.
- Validate allowed attachment formats and size on the server, store private Cloudinary identifiers, and provide reviewer-only access without exposing signed links in patient-facing responses.
- Add mocked storage tests for uploads, validation failures, and provider errors; document required environment variables in `.env.example`.

### ✓ Step 8: Audit API and queue behavior, then polish the React experience
All API routes and queue rules have meaningful integration coverage, and the frontend is ready to support the planned patient and staff workflows rather than acting as a test-only shell.
- Inventory every API route and verify response shapes, authentication, role/clinic scoping, ownership, validation, and error behavior; add focused regression tests for gaps.
- Exercise queue ordering, state transitions, urgent placement, delays, absence, and ETA recalculation through service and API tests, fixing any confirmed defects.
- Improve the patient and staff screens with consistent responsive layout, clear navigation, polished clinic/doctor selection and ticket status, and complete loading/empty/error/success states.
- Run backend and frontend validation and, when local servers are available, smoke-test the key user journeys in the IDE browser.

### ✓ Step 9: Add navigable account workspaces and an expressive, accessible frontend
Patients and clinic staff can move between focused pages, manage their own account details, and use the app with smooth, reduced-motion-aware transitions.
- Replace single-screen/tabbed navigation with role-aware route destinations for booking, tickets, staff queue, clinic access, and account settings.
- Add authenticated profile read/update and password-change API actions with server-side validation and tests that prevent role changes and cross-account access.
- Create a cohesive responsive workspace/navigation shell, account settings forms, lively transitions, and reduced-motion support without adding unnecessary UI dependencies.
- Build and test the frontend/backend, then keep the local API/client servers available and the IDE Browser on the running frontend for review.

### ✓ Step 10: Improve patient booking and add email self-registration
Patients can create their own patient account and reserve a ticket through a clearer, guided clinic-to-ticket flow.
- Add a public registration API that accepts email and password, assigns the patient role server-side, validates password strength and unique email, and supports JWT login using email.
- Add a patient signup screen reachable from login, with loading, validation, duplicate-email, and success states.
- Refine ticket reservation with a clearer step sequence, searchable clinic and doctor selection, day availability, visit reason explanations, and confirmation feedback.
- Add API tests for registration/login validation and frontend/backend checks for booking and signup; keep the local preview open for review.

### ✓ Step 11: Add profile details, Cloudinary photos, and optional condition sharing
Users can manage personal account details and photos; patients control whether medical conditions are shared with the doctor assigned to each ticket.
- Extend the authenticated profile API and settings screen with date of birth, optional contact information, and Cloudinary-backed profile-photo upload/removal.
- Keep medical-condition notes private by default and let patients opt in per ticket when booking; only that ticket's assigned doctor may read opted-in notes.
- Add migration, validation, authorization, mocked Cloudinary/API tests, and frontend build checks for profile updates and ticket-scoped sharing.

### ✓ Step 12: Add browser end-to-end coverage
The primary patient flow is exercised through the running React application and Django API in an automated browser test.
- Add a Playwright end-to-end test that registers a patient through the UI, confirms authenticated workspace access, and verifies navigation to account settings.
- Provide deterministic test startup and teardown for the API and frontend without relying on paid services or existing local demo data.
- Keep the existing pytest unit and API integration tests as distinct test layers.

### ✓ Step 13: Configure Ruff, Prettier, and GitHub Actions
Local and CI checks consistently lint/format the backend and frontend and execute the project test suites.
- Configure Ruff for Python linting/format checking and Prettier for frontend formatting/checking.
- Add GitHub Actions workflows for backend unit/API tests, frontend format/build checks, and Playwright end-to-end tests on pushes and pull requests.
- Keep dependency installation reproducible from the committed Python and npm lockfiles.

### ✓ Step 14: Document local development and verification
Contributors can configure, run, and test the project locally by following the root README.
- Document prerequisites, environment variables, dependency installation, migrations, optional demo seeding, and separate API/frontend startup commands.
- Document pytest unit/API tests, Playwright end-to-end tests, Ruff, Prettier, frontend build, and CI behavior.
- Explain local-only defaults and Cloudinary requirements without publishing secrets.

### ✓ Step 15: Add clinic profile images and a photo gallery
Active clinic staff can maintain public clinic imagery without exposing private clinic-application documents.
- Add Cloudinary-backed clinic profile-image and gallery-photo management, with server-side image validation and clear upload/removal behavior.
- Restrict clinic image management to active members of that clinic and expose approved clinic images through clinic discovery APIs.
- Add focused API/storage tests and clinic workspace/discovery UI, then run backend and frontend checks.

### ✓ Step 16: Add persisted language and appearance preferences
Users can switch the whole interface between English/French and light/dark themes, with accessible controls and preferences preserved on reload.
- Add a shared React preference context that loads and saves validated choices in browser storage and updates the document language/theme.
- Localize the sign-in, patient, staff, booking, ticket, clinic-access, and account-settings screens in English and French.
- Apply a coherent dark color scheme to all screens and form states while preserving existing light styling and reduced-motion behavior.
- Add focused preference/localization coverage and run Prettier, frontend build, and the existing browser E2E test.

### ✓ Step 17: Add patient ticket history and improve the doctor workspace
Patients can find all of their retained tickets by status, date, and doctor, while doctors have clearer workspace navigation and queue controls.
- Keep ticket history ownership-scoped and expose validated server-side status, date-range, and doctor filters without deleting tickets.
- Add patient ticket-history controls, useful empty states, and clear visit details for both active and completed/absent tickets.
- Improve doctor navigation and staff workspace menus while preserving role-aware clinic and queue access.
- Add API/UI regression coverage and run Ruff, pytest, Prettier, the frontend build, and browser E2E checks.

### ✓ Step 18: Refine desktop sidebar layout
Keep the desktop sidebar visually centered and ensure it never covers workspace content when expanded.
- Reserve sidebar width in the desktop workspace layout and center the collapsed navigation controls.
- Verify expanded/collapsed behavior at desktop widths and preserve the mobile drawer behavior.
- Run frontend formatting/build checks and browser E2E coverage.

### ✓ Step 19: Align the README with the course project brief
The README remains the concise entry point and covers the project facts needed to orient contributors and reviewers.
- Preserve its existing local setup, environment, seed, test, and CI instructions; verify every command and link against the repository.
- Add the course-required team-member, live URL, public Kanban, and per-role demo-account fields using clearly labeled placeholders where details are not yet available.
- Add the CI status badge and links to the project guide, deployment guide, and Swagger UI; use an owner/repository placeholder for the badge until the public GitHub URL is known, and do not publish secrets or claim a deployment is live.

### ✓ Step 20: Add a code-aligned MedQueue project guide
`docs/PROJECT_GUIDE.md` explains the implemented system and core workflows without duplicating the generated API contract.
- Document the Django REST Framework and React/Vite boundaries, relevant app/module responsibilities, and how to open `/docs/` and `/api/schema/`.
- Describe clinic approval and membership flows, patient clinic/doctor booking, the ticket lifecycle, urgent-first ordering, 10/20-minute durations, and cascading ETA updates from the implementation and tests.
- Explain role/ownership protections, optional per-ticket medical-condition sharing, and the separation between public clinic imagery and private application attachments.
- Link to the root setup guide and relevant source locations; keep the UML diagrams in the separate course dossier.

### ✓ Step 21: Write an honest deployment guide
`docs/DEPLOYMENT.md` provides a reproducible deployment checklist while accurately identifying what remains undecided or undeployed, including OneCloud service details and costs.
- Document OneCloud as the selected deployment target for preparation, the unconfirmed container/VM and managed-PostgreSQL products, Cloudinary media, and the still-undecided frontend host; note that OneCloud pricing and no-card eligibility must be confirmed.
- List required and optional backend/frontend environment variables, production-safe secret/CORS/allowed-host settings, database migration steps, Cloudinary media configuration, and post-deploy health/API-doc checks.
- Explicitly warn against relying on ephemeral app storage for uploads and distinguish the intended deployment target from the current local SQLite development setup.
- Cross-check every variable against `.env.example` and every endpoint/command against settings, URL configuration, and the README.

### ✓ Step 22: Create the UML and course documentation dossier
The course-required diagrams and supporting documentation are available as readable project docs and as one PDF, with the editable LaTeX source included.
- Add six UML diagrams (use case, class, booking sequence, ticket state machine, ETA recalculation activity, and deployment/components) matching current models, services, API, and known deployment status.
- Add `docs/ADR.md`, `docs/SPRINT_1.md`, `docs/SPRINT_2.md`, and `docs/DEFENSE_PREP.md`; use explicit placeholders for team contributions, obstacles, board URL, and any facts not available in the repository.
- Generate `docs/DZ-MedQueue_Course_Dossier.pdf` from an editable LaTeX source and link it and the supporting docs from the README.
- Check the LaTeX source and resulting PDF for successful compilation, readable diagram layout, and consistency with the implementation; do not fabricate external project details.

### ✓ Step 23: Expand the technical dossier and appendices
The printable dossier explains the verified backend/frontend technology stack and libraries, adds functional workflow diagrams, and ends with useful appendices.
- Inventory runtime and development dependencies from the Python and npm manifests/lockfiles; explain each library's actual responsibility and distinguish installed tools from planned hosting.
- Add code-aligned diagrams for more implemented workflows, including account registration/login, clinic opening approval and membership review, staff queue actions, and patient profile/medical-consent privacy.
- Add appendices containing the verified endpoint map, environment-variable reference, test/quality commands, and glossary or data-field reference; link the expanded source and PDF from the relevant documentation.
- Rebuild and inspect the PDF, verify all diagrams/appendices appear, and check documentation links and repository consistency.

### ✓ Step 24: Polish dossier layout and standardize pages
The course dossier has consistent page furniture and paper size, more readable diagrams and typography, and clearly separated appendices.
- Improve LaTeX typography, spacing, and diagram layout while preserving code-aligned content.
- Add a running header/footer identifying DZ-MedQueue and the dossier, and ensure the title page and all content use the same paper size.
- Start each appendix on a new page and add further useful functionality diagrams where they improve explanation without duplicating existing diagrams.
- Rebuild and inspect the PDF, verify uniform page dimensions and appendix starts, and check the editable source and generated PDF together.

### ✓ Step 25: Prepare the backend for OneCloud deployment
The Django backend has a production-oriented runtime and configuration baseline that can be adapted after OneCloud's application and database contract is confirmed.
- Confirm the repository's current Django, static-file, and runtime-server configuration before selecting deployment changes.
- Add a production application server and static-file handling without using Django's development server or ephemeral local storage for persistent data.
- Make production security settings environment-driven, preserve local development defaults, and validate them with Django deployment checks and the existing test suite.
- Document any OneCloud-specific runtime, port, health-check, database, or ingress details that remain unverified instead of assuming them.

### ✓ Step 26: Add a generic backend container recipe
The repository includes a reproducible Docker build recipe for the Django API without claiming a completed OneCloud deployment or adding orchestration.
- Add a root `Dockerfile` that installs locked production dependencies, collects static assets, and runs Gunicorn as a non-root user.
- Add a root `.dockerignore` that excludes local secrets, databases, caches, frontend build artifacts, and unrelated documentation from the backend build context.
- Update deployment instructions to explain image build/run expectations and keep database migrations as a separate one-off release operation.
- Validate the backend checks and Docker build where the local container engine is available; push the requested deployment branch.