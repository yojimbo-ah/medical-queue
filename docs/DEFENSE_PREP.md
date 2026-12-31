# Final Presentation and Code-Audit Preparation

> This is a preparation outline, not a finished slide deck or a record of a completed deployment. Replace placeholders only with facts verified by the team.

## Suggested 10-slide outline

1. **Problem and pitch:** remote ticket booking and queue estimates for medical clinics.
2. **MVP users and scope:** patient, doctor, secretary, and administrator boundaries; what the MVP does and does not include.
3. **Architecture:** React/Vite → Django REST Framework → service layer → Django ORM/database; identify Cloudinary as media storage only.
4. **Domain model:** clinic, membership, consultation day, patient, specialty, and ticket relationships; show the class diagram from the course dossier.
5. **Queue rules:** ticket state machine, urgent-first ordering, fixed 10/20-minute slots, delay and absence recalculation.
6. **Critical booking flow:** validation, consultation-day lock, ticket creation, ETA recalculation, and local QR reference generation.
7. **Security and privacy:** JWT/Argon2, clinic membership checks, ticket ownership, private attachments, and opt-in per-ticket condition sharing.
8. **User experience:** patient discovery/booking/history and the staff queue workspace; demonstrate polling and responsive navigation.
9. **Quality and project process:** pytest, Playwright, Ruff, Prettier, GitHub Actions, sprint outcomes, and verified Kanban link.
10. **Live demonstration and next steps:** show a verified end-to-end workflow, then state deployment status and remaining work honestly.

### Details to verify before presenting

- Team names and each person's actual contributions: `[team to complete]`
- Public Kanban board and GitHub repository URLs: `[team to complete]`
- Frontend, API, and Swagger URLs: `[only after deployment and live checks]`
- Demo credentials: use private/safe demo values; do not put production secrets in slides.
- Screenshots and measured queue behavior: capture from the final reviewed build.

## Three individual live code-audit exercises

Each member should be able to perform all three exercises, not only the area they originally implemented. Use a disposable local database and never modify production data during the demonstration.

### 1. Commented walkthrough of a key service

Open `medqueue/services.py` and trace `book_ticket` into `_waiting_tickets` and `recalculate_waiting_estimates`. Explain the atomic transaction and day lock, ticket-number assignment, urgent-first/FIFO ordering, 10/20-minute slot calculation, and the reason estimates are persisted. Then show the service tests that exercise the rule.

### 2. Live edit of a simple business rule

In a disposable branch or working copy, change one clearly bounded rule (for example the urgent slot duration in `_slot_minutes`) and update its focused unit/API expectation. Run the targeted tests and explain why the result changes for subsequent waiting tickets. Restore the original requirement-compliant rule after the demonstration; do not weaken tests or commit an unreviewed demonstration-only behavior.

### 3. Diagnose a simulated browser → API → database bug

Use the browser network panel and Django logs to trace one request end-to-end. A safe scenario is a booking request with a closed/nonexistent consultation day: verify the client payload and API status, inspect serializer/view validation and `book_ticket`, then confirm no ticket row was created. Explain how to distinguish `400` validation, `403` authorization, `404` resource scoping, and `409` state conflict without exposing tokens or patient details.

## Demo sequence

1. Patient searches a clinic, selects a doctor and open day, books a `CONTROLE` or `CONSULTATION`, and opens ticket status/QR.
2. Staff open the corresponding day queue, call and start the head ticket, then complete it or mark a called ticket absent.
3. Show a delay or emergency insertion and verify the queue order/estimated starts recalculate.
4. If time permits, show a clinic membership request and the private-by-default condition-sharing control.

Keep a fallback recording or screenshots in case a free-tier service is sleeping or unavailable; label it as a fallback and do not claim a live deployment if the deployment has not been verified.