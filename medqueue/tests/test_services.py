from datetime import datetime, timedelta
from datetime import timezone as datetime_timezone

import pytest

from medqueue import services
from medqueue.models import Ticket

NOW = datetime(2026, 12, 21, 9, 0, tzinfo=datetime_timezone.utc)


def book(clinic, reason):
    return services.book_ticket(
        patient=clinic['patient'],
        consultation_day_id=clinic['consultation_day'].pk,
        specialty=clinic['specialty'],
        visit_reason=reason,
        now=NOW,
    )


@pytest.mark.django_db
def test_urgent_tickets_are_fifo_ahead_of_ordinary_tickets_and_etas_cascade(
    medqueue_clinic,
):
    clinic = medqueue_clinic
    first = book(clinic, Ticket.VisitReason.CONSULTATION)
    second = book(clinic, Ticket.VisitReason.CONTROLE)
    urgent_one = book(clinic, Ticket.VisitReason.URGENCE)
    urgent_two = book(clinic, Ticket.VisitReason.URGENCE)

    queue = services.get_day_queue(clinic['consultation_day'])

    assert [ticket.pk for ticket in queue] == [
        urgent_one.pk,
        urgent_two.pk,
        first.pk,
        second.pk,
    ]
    first.refresh_from_db()
    second.refresh_from_db()
    urgent_one.refresh_from_db()
    urgent_two.refresh_from_db()
    assert urgent_one.estimated_start_at == NOW
    assert urgent_two.estimated_start_at == NOW + timedelta(minutes=20)
    assert first.estimated_start_at == NOW + timedelta(minutes=40)
    assert second.estimated_start_at == NOW + timedelta(minutes=60)


@pytest.mark.django_db
def test_staff_cannot_call_an_ordinary_ticket_ahead_of_an_urgent_ticket(
    medqueue_clinic,
):
    clinic = medqueue_clinic
    ordinary = book(clinic, Ticket.VisitReason.CONSULTATION)
    urgent = book(clinic, Ticket.VisitReason.URGENCE)

    with pytest.raises(services.InvalidTicketTransition):
        services.call_ticket(ticket_id=ordinary.pk, staff_user=clinic['staff'], now=NOW)

    called = services.call_ticket(
        ticket_id=urgent.pk, staff_user=clinic['staff'], now=NOW
    )
    assert called.status == Ticket.Status.APPELE


@pytest.mark.django_db
def test_absent_called_ticket_shifts_waiting_estimates_forward(medqueue_clinic):
    clinic = medqueue_clinic
    absent = book(clinic, Ticket.VisitReason.CONTROLE)
    second = book(clinic, Ticket.VisitReason.CONTROLE)
    third = book(clinic, Ticket.VisitReason.CONTROLE)

    services.call_ticket(ticket_id=absent.pk, staff_user=clinic['staff'], now=NOW)
    services.mark_absent(ticket_id=absent.pk, staff_user=clinic['staff'], now=NOW)

    absent.refresh_from_db()
    second.refresh_from_db()
    third.refresh_from_db()
    assert absent.status == Ticket.Status.ABSENT
    assert second.estimated_start_at == NOW
    assert third.estimated_start_at == NOW + timedelta(minutes=10)


@pytest.mark.django_db
def test_delay_shifts_only_subsequent_waiting_ticket_estimates(medqueue_clinic):
    clinic = medqueue_clinic
    first = book(clinic, Ticket.VisitReason.CONTROLE)
    second = book(clinic, Ticket.VisitReason.CONTROLE)
    third = book(clinic, Ticket.VisitReason.CONSULTATION)

    services.add_ticket_delay(
        ticket_id=first.pk, staff_user=clinic['staff'], minutes=5, now=NOW
    )

    first.refresh_from_db()
    second.refresh_from_db()
    third.refresh_from_db()
    assert first.estimated_start_at == NOW
    assert first.delay_minutes == 5
    assert second.estimated_start_at == NOW + timedelta(minutes=15)
    assert third.estimated_start_at == NOW + timedelta(minutes=25)


@pytest.mark.django_db
def test_state_machine_rejects_illegal_and_terminal_ticket_changes(medqueue_clinic):
    clinic = medqueue_clinic
    ticket = book(clinic, Ticket.VisitReason.CONSULTATION)

    with pytest.raises(services.InvalidTicketTransition):
        services.complete_ticket(
            ticket_id=ticket.pk, staff_user=clinic['staff'], now=NOW
        )

    services.call_ticket(ticket_id=ticket.pk, staff_user=clinic['staff'], now=NOW)
    services.start_ticket(ticket_id=ticket.pk, staff_user=clinic['staff'], now=NOW)
    services.complete_ticket(ticket_id=ticket.pk, staff_user=clinic['staff'], now=NOW)

    with pytest.raises(services.InvalidTicketTransition):
        services.add_ticket_delay(
            ticket_id=ticket.pk, staff_user=clinic['staff'], minutes=5, now=NOW
        )

    ticket.refresh_from_db()
    assert ticket.status == Ticket.Status.TERMINE
