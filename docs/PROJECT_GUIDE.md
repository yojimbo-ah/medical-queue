# DZ-MedQueue Project Guide

This guide describes the behavior implemented in the repository. The Django models, services, API, and tests are the source of truth if this guide and the code ever differ. It complements the local setup instructions in the [root README](../README.md); it does not replace the generated API reference.

## Project overview

DZ-MedQueue lets patients find an active clinic, select one of its active doctors, reserve a consultation ticket, and follow queue status and estimated start time. Doctors and secretaries manage consultation days and tickets within clinics where they have active membership. Doctors can request approval to open a clinic, while doctors and secretaries can request membership in an existing clinic.

The first release is intentionally a small Django REST API and a separate React/Vite client. The app uses JWT for API authentication, Django ORM and migrations for persistence, and Cloudinary for media. Local development defaults to SQLite; PostgreSQL can be selected with `DATABASE_URL`.

## Architecture and code map

| Area | Responsibility | Main files |
| --- | --- | --- |
| Django configuration | Installed apps, environment variables, database, JWT, CORS, and media credentials | [`gl_project/settings.py`](../gl_project/settings.py), [`gl_project/urls.py`](../gl_project/urls.py) |
| Domain and persistence | Users, roles, clinics, applications, memberships, consultation days, specialties, and tickets | [`medqueue/models.py`](../medqueue/models.py), [`medqueue/migrations/`](../medqueue/migrations/) |
| API boundary | Route wiring, request validation, response serialization, and permission checks | [`medqueue/urls.py`](../medqueue/urls.py), [`medqueue/views.py`](../medqueue/views.py), [`medqueue/serializers.py`](../medqueue/serializers.py), [`medqueue/permissions.py`](../medqueue/permissions.py) |
| Business workflows | Clinic approvals and membership, day creation, ticket booking, queue ordering, state transitions, and ETA recalculation | [`medqueue/services.py`](../medqueue/services.py) |
| Media storage | Format/size checks and Cloudinary upload, deletion, and private application-file access | [`medqueue/attachments.py`](../medqueue/attachments.py) |
| React client | App shell, API client, authentication/preferences contexts, and patient/staff screens | [`frontend/src/App.jsx`](../frontend/src/App.jsx), [`frontend/src/api/client.js`](../frontend/src/api/client.js), [`frontend/src/context/`](../frontend/src/context/), [`frontend/src/components/`](../frontend/src/components/) |

The browser sends REST requests to Django under `/api/`. Views authenticate and authorize the request, serializers validate data, and queue or clinic workflow changes are delegated to services. Services use Django ORM operations and transactions; queue-changing operations lock the relevant consultation day and ticket so concurrent updates do not independently assign the same queue order. The API uses bearer JWT access tokens (30-minute lifetime) and refresh tokens (one-day lifetime); Django is configured to hash passwords with Argon2.

## Main role-based workflows

### Patient account, discovery, and booking

1. A patient can register from the sign-in flow using an email and password. The registration API assigns the patient role; callers cannot register themselves as staff. Existing users can obtain JWT tokens using their login credentials.
2. The patient searches active clinics. Clinic results can be filtered by name, address, or city. Opening a clinic shows only its active doctors with an assigned specialty; doctor search matches the doctor's name, username, or specialty.
3. The patient selects an available clinic/doctor consultation day, visit reason, and optional per-ticket medical-condition sharing. The API revalidates the selected day, clinic, doctor membership, and specialty before booking.
4. The patient can view their retained tickets and filter them by status, date range, or doctor. The ticket reference QR is generated locally by the frontend and contains a reference rather than private patient details.

The public discovery endpoints return active clinics and active clinic doctors, not pending applications or unapproved clinic memberships. Open booking days are filtered to the current local date and must still be open when the ticket is created.

### Doctor clinic-opening application

An active doctor submits proposed clinic details, a specialty, a written request, and optionally one attachment. The application remains pending until a platform administrator (a Django superuser) approves or rejects it. Approval creates the active clinic and an active doctor membership for the applicant; rejection does not publish the proposed clinic. A doctor may have only one pending opening application at a time.

Applications and their attachment references are separate from public clinic records. Application uploads are restricted to PDF, PNG, or JPEG files up to 5 MiB and are stored as authenticated Cloudinary media. Only platform administrators can request a temporary attachment download URL; the application API does not expose a public file URL.

### Clinic membership requests

An active clinic accepts membership requests from doctors and secretaries. A doctor must select a specialty; a secretary must not submit one. An active doctor or secretary who already belongs to that clinic reviews the pending request. Acceptance creates or reactivates the clinic membership, and an accepted doctor membership retains its requested specialty. Pending or rejected requests do not grant clinic access.

### Consultation days and staff queue

Active clinic staff can create consultation days for active doctors in their clinic and view/manage only clinic days to which their membership grants access. Patients can only book an open day. Staff actions are exposed separately from patient ticket reads and are checked against the ticket's clinic/day scope on the server.

The staff dashboard refreshes queue data by polling the API. Ticket actions refresh the queue so staff can see the current order and the latest estimates without requiring a persistent socket connection.

## Ticket lifecycle and queue rules

The implemented ticket lifecycle is:

```text
EN_ATTENTE → APPELE → EN_CONSULTATION → TERMINE
                    ↘ ABSENT
```

`ABSENT` can only be recorded for a called ticket. `TERMINE` and `ABSENT` are terminal. Skipped transitions, calling a ticket out of order, or changing a terminal ticket are rejected; state conflicts are returned as HTTP `409` responses.

Waiting tickets are ordered by priority and then by their daily ticket number:

| Visit reason | Queue behavior | Estimated service slot |
| --- | --- | --- |
| `URGENCE` | Ahead of ordinary waiting tickets; urgent tickets keep FIFO order among themselves | 20 minutes |
| `CONTROLE` | FIFO among ordinary waiting tickets | 10 minutes |
| `CONSULTATION` | FIFO among ordinary waiting tickets | 20 minutes |

`medqueue/services.py` recalculates the estimates for all waiting tickets after booking, calling, starting/completing a visit, marking a called ticket absent, or adding a delay. The calculation starts after the active ticket's expected end (or at the current time if none is active), then adds each queued ticket's service slot and recorded delay. Thus, an emergency insertion changes the ordinary queue's estimates, and an absence frees its expected slot for the next waiting ticket. The specialty catalog's average duration is metadata; the queue's slot calculation follows the visit-reason rules above.

The day queue and ticket numbering operations are protected by database transactions and row locks. Ticket records remain available as patient history after completion or absence; the lifecycle updates their state rather than deleting them.

## Privacy and authorization boundaries

- **Patient tickets:** Patient list and detail queries are scoped to the authenticated patient. Patients cannot call staff queue actions or read another patient's ticket.
- **Staff actions:** Staff must have an active doctor/secretary role and an active membership in the clinic owning the consultation day. Cross-clinic queue access is not granted by membership in a different clinic.
- **Medical-condition notes:** Notes are private on the patient's profile by default. A patient can opt in per ticket only when notes exist and can change that consent while the ticket is active. The staff queue response includes the notes only when consent is enabled and the requester is the doctor assigned to that ticket; it returns no notes to secretaries or other doctors.
- **Profile photo:** An authenticated user can manage only their own profile photo and personal information. The API does not allow profile updates to change the user's role.
- **Clinic imagery:** Active clinic members may manage that clinic's public profile image and gallery. Gallery uploads are capped at eight images. Approved clinic imagery is returned through clinic discovery; it is a separate workflow from application documents.
- **Clinic application documents:** Attachments remain authenticated/private Cloudinary media. Public discovery responses do not include application files or their Cloudinary identifiers.
- **Cloudinary:** Stores media only; it is not the Django or React application host. Keep its credentials in environment variables and never place secrets in frontend `VITE_` variables.

## API reference and health check

Run the backend using the instructions in the [README](../README.md#run-the-application), then open:

- Swagger UI: `http://127.0.0.1:8000/docs/`
- OpenAPI schema: `http://127.0.0.1:8000/api/schema/`
- Health endpoint: `http://127.0.0.1:8000/health/`

The API routes are grouped in [`medqueue/urls.py`](../medqueue/urls.py). They include authentication and account settings, specialties, clinic and doctor discovery, clinic applications and membership, consultation days, patient tickets, and staff queue actions. Swagger is generated from the current serializers and views; consult it for request/response fields and endpoint-specific validation.

## Validation and tests

The backend tests cover service behavior and API authorization, including urgent ordering and ETA shifts, legal/illegal ticket transitions, patient ownership, clinic approval and membership boundaries, and privacy of shared medical notes. Frontend browser tests cover core patient registration/navigation flows. Use the README's commands for `pytest`, Ruff, Prettier, the frontend build, and Playwright E2E tests.

## Related documentation

- [Local setup and verification](../README.md)
- [Deployment checklist](DEPLOYMENT.md) — intended target only; the app is not yet documented as deployed.
- [Architecture decisions](ADR.md), [Sprint 1 report](SPRINT_1.md), [Sprint 2 report](SPRINT_2.md), and [defense preparation](DEFENSE_PREP.md)
- [Printable course dossier](DZ-MedQueue_Course_Dossier.pdf) and its [editable LaTeX source](DZ-MedQueue_Course_Dossier.tex)
- [Django models](../medqueue/models.py), [queue and clinic services](../medqueue/services.py), and [API routes](../medqueue/urls.py)

The expanded course dossier documents the backend and frontend libraries from the dependency manifests, contains six code-aligned UML diagrams plus five functionality workflows, and ends with API, environment-variable, test-command, and glossary appendices. Sprint dates, member-by-member contributions, real obstacles, and the public Kanban URL are intentionally left for the team to complete from its actual project records.