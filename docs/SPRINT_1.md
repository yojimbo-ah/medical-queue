# Sprint 1 Report — Draft for Team Confirmation

> This is a repository-based draft, not a verified historical sprint log. Confirm the sprint dates, the team's actual task assignments, blockers, and retrospective before submitting it as a final report.

## Goal

Establish the MedQueue backend foundation and implement the core clinic-day ticket workflow with enforced queue rules.

## Work evidenced in the repository

| Work area | Current implementation evidence | Team member / actual assignment |
| --- | --- | --- |
| Django API foundation, role-aware users, JWT and API schema | `gl_project/settings.py`, `medqueue/models.py`, `medqueue/views.py` | `[Member name and actual contribution — confirm]` |
| Specialty import and demo data | `medqueue/management/commands/import_specialties.py`, `seed_demo.py` | `[Member name and actual contribution — confirm]` |
| Ticket booking, queue ordering, state transitions, and cascading estimates | `medqueue/services.py`, `medqueue/tests/test_services.py` | `[Member name and actual contribution — confirm]` |
| API authorization and endpoint tests | `medqueue/tests/` | `[Member name and actual contribution — confirm]` |

## Obstacles encountered

- `[Add only obstacles actually encountered by the team, their impact, and resolution.]`
- `[Add any real integration, concurrency, or environment issue and how it was addressed.]`

## Changement de Cap et Leçons Apprises

- **Change of direction:** `[Record whether the team changed scope or implementation during Sprint 1; if not, say “No significant change” and explain briefly.]`
- **Lessons learned:** The implemented queue policy belongs in the service layer so that state validation, urgent ordering, and ETA recalculation share one rule set. Confirm with the team whether this matches the lessons from the sprint itself.
- **Next sprint focus:** Patient/staff screens, clinic discovery/onboarding, and end-to-end verification (confirm against the team's actual backlog).

## Details to complete

- Sprint dates: `[start date]` to `[end date]`
- Team members: `[Member 1]`, `[Member 2]`, `[Member 3]`
- Public Kanban board: `[URL, after the team creates and verifies it]`