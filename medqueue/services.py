from datetime import timedelta

from django.db import transaction
from django.db.models import Case, IntegerField, Value, When
from django.utils import timezone

from medqueue.models import ConsultationDay, Ticket


class ConsultationDayClosed(Exception):
    pass


class InvalidTicketTransition(Exception):
    pass


def _waiting_tickets(consultation_day):
    return (
        Ticket.objects.filter(
            consultation_day=consultation_day,
            status=Ticket.Status.EN_ATTENTE,
        )
        .select_related('patient', 'specialty')
        .order_by(
            Case(
                When(visit_reason=Ticket.VisitReason.URGENCE, then=Value(0)),
                default=Value(1),
                output_field=IntegerField(),
            ),
            'daily_number',
        )
    )


def _slot_minutes(ticket):
    if ticket.visit_reason == Ticket.VisitReason.CONTROLE:
        return 10
    return 20


def _active_queue_end(consultation_day, now):
    active_ticket = (
        Ticket.objects.filter(
            consultation_day=consultation_day,
            status__in=(Ticket.Status.APPELE, Ticket.Status.EN_CONSULTATION),
        )
        .order_by('called_at', 'daily_number')
        .first()
    )
    if active_ticket is None:
        return now

    active_since = active_ticket.started_at or active_ticket.called_at or now
    expected_end = active_since + timedelta(
        minutes=_slot_minutes(active_ticket) + active_ticket.delay_minutes
    )
    return max(now, expected_end)


def recalculate_waiting_estimates(consultation_day, now=None):
    now = now or timezone.now()
    cursor = _active_queue_end(consultation_day, now)
    waiting_tickets = list(_waiting_tickets(consultation_day))

    for ticket in waiting_tickets:
        ticket.estimated_start_at = cursor
        cursor += timedelta(minutes=_slot_minutes(ticket) + ticket.delay_minutes)

    if waiting_tickets:
        Ticket.objects.bulk_update(waiting_tickets, ('estimated_start_at',))
    return waiting_tickets


def _lock_staff_ticket(ticket_id, staff_user):
    ticket_day = (
        Ticket.objects.filter(
            pk=ticket_id,
            consultation_day__assigned_staff=staff_user,
        )
        .values('consultation_day_id')
        .first()
    )
    if ticket_day is None:
        raise Ticket.DoesNotExist

    consultation_day = ConsultationDay.objects.select_for_update().get(
        pk=ticket_day['consultation_day_id']
    )
    ticket = Ticket.objects.select_for_update().get(
        pk=ticket_id, consultation_day=consultation_day
    )
    return consultation_day, ticket


@transaction.atomic
def book_ticket(*, patient, consultation_day_id, specialty, visit_reason, now=None):
    now = now or timezone.now()
    consultation_day = ConsultationDay.objects.select_for_update().get(
        pk=consultation_day_id
    )
    if not consultation_day.is_open:
        raise ConsultationDayClosed('This consultation day is closed for booking.')

    last_number = (
        Ticket.objects.filter(consultation_day=consultation_day)
        .order_by('-daily_number')
        .values_list('daily_number', flat=True)
        .first()
    )
    ticket = Ticket.objects.create(
        patient=patient,
        consultation_day=consultation_day,
        specialty=specialty,
        visit_reason=visit_reason,
        daily_number=(last_number or 0) + 1,
    )
    recalculate_waiting_estimates(consultation_day, now)
    ticket.refresh_from_db()
    return ticket


@transaction.atomic
def call_ticket(*, ticket_id, staff_user, now=None):
    now = now or timezone.now()
    consultation_day, ticket = _lock_staff_ticket(ticket_id, staff_user)
    if ticket.status != Ticket.Status.EN_ATTENTE:
        raise InvalidTicketTransition('Only a waiting ticket can be called.')
    if Ticket.objects.filter(
        consultation_day=consultation_day,
        status__in=(Ticket.Status.APPELE, Ticket.Status.EN_CONSULTATION),
    ).exists():
        raise InvalidTicketTransition('Another ticket is already active.')
    if _waiting_tickets(consultation_day).first().pk != ticket.pk:
        raise InvalidTicketTransition('Only the first ticket in queue can be called.')

    ticket.status = Ticket.Status.APPELE
    ticket.called_at = now
    ticket.estimated_start_at = now
    ticket.save(update_fields=('status', 'called_at', 'estimated_start_at'))
    recalculate_waiting_estimates(consultation_day, now)
    return ticket


@transaction.atomic
def start_ticket(*, ticket_id, staff_user, now=None):
    now = now or timezone.now()
    consultation_day, ticket = _lock_staff_ticket(ticket_id, staff_user)
    if ticket.status != Ticket.Status.APPELE:
        raise InvalidTicketTransition('Only a called ticket can start consultation.')

    ticket.status = Ticket.Status.EN_CONSULTATION
    ticket.started_at = now
    ticket.estimated_start_at = now
    ticket.save(update_fields=('status', 'started_at', 'estimated_start_at'))
    recalculate_waiting_estimates(consultation_day, now)
    return ticket


@transaction.atomic
def complete_ticket(*, ticket_id, staff_user, now=None):
    now = now or timezone.now()
    consultation_day, ticket = _lock_staff_ticket(ticket_id, staff_user)
    if ticket.status != Ticket.Status.EN_CONSULTATION:
        raise InvalidTicketTransition('Only a ticket in consultation can be completed.')

    ticket.status = Ticket.Status.TERMINE
    ticket.save(update_fields=('status',))
    recalculate_waiting_estimates(consultation_day, now)
    return ticket


@transaction.atomic
def mark_absent(*, ticket_id, staff_user, now=None):
    now = now or timezone.now()
    consultation_day, ticket = _lock_staff_ticket(ticket_id, staff_user)
    if ticket.status != Ticket.Status.APPELE:
        raise InvalidTicketTransition('Only a called ticket can be marked absent.')

    ticket.status = Ticket.Status.ABSENT
    ticket.save(update_fields=('status',))
    recalculate_waiting_estimates(consultation_day, now)
    return ticket


@transaction.atomic
def add_ticket_delay(*, ticket_id, staff_user, minutes, now=None):
    now = now or timezone.now()
    consultation_day, ticket = _lock_staff_ticket(ticket_id, staff_user)
    if ticket.status in (Ticket.Status.TERMINE, Ticket.Status.ABSENT):
        raise InvalidTicketTransition('A terminal ticket cannot be delayed.')
    if minutes < 1 or ticket.delay_minutes + minutes > 32767:
        raise InvalidTicketTransition('Delay must keep the total between 1 and 32767 minutes.')

    ticket.delay_minutes += minutes
    ticket.save(update_fields=('delay_minutes',))
    recalculate_waiting_estimates(consultation_day, now)
    ticket.refresh_from_db()
    return ticket


def get_day_queue(consultation_day):
    active = list(
        Ticket.objects.filter(
            consultation_day=consultation_day,
            status__in=(Ticket.Status.APPELE, Ticket.Status.EN_CONSULTATION),
        )
        .select_related('patient', 'specialty')
        .order_by('called_at', 'daily_number')
    )
    return active + list(_waiting_tickets(consultation_day))


def get_ticket_queue_position(ticket):
    if ticket.status in (Ticket.Status.TERMINE, Ticket.Status.ABSENT):
        return None
    if ticket.status in (Ticket.Status.APPELE, Ticket.Status.EN_CONSULTATION):
        return 1
    if ticket.status != Ticket.Status.EN_ATTENTE:
        return None

    waiting = Ticket.objects.filter(
        consultation_day_id=ticket.consultation_day_id,
        status=Ticket.Status.EN_ATTENTE,
    )
    active_count = Ticket.objects.filter(
        consultation_day_id=ticket.consultation_day_id,
        status__in=(Ticket.Status.APPELE, Ticket.Status.EN_CONSULTATION),
    ).count()
    if ticket.visit_reason == Ticket.VisitReason.URGENCE:
        ahead_count = waiting.filter(
            visit_reason=Ticket.VisitReason.URGENCE,
            daily_number__lt=ticket.daily_number,
        ).count()
    else:
        urgent_count = waiting.filter(visit_reason=Ticket.VisitReason.URGENCE).count()
        ordinary_ahead_count = waiting.filter(
            visit_reason__in=(
                Ticket.VisitReason.CONTROLE,
                Ticket.VisitReason.CONSULTATION,
            ),
            daily_number__lt=ticket.daily_number,
        ).count()
        ahead_count = urgent_count + ordinary_ahead_count
    return active_count + ahead_count + 1


def get_ticket_queue_positions(tickets):
    tickets = list(tickets)
    positions = {ticket.pk: None for ticket in tickets}
    days = {ticket.consultation_day_id: ticket.consultation_day for ticket in tickets}
    for consultation_day in days.values():
        for position, ticket in enumerate(get_day_queue(consultation_day), start=1):
            positions[ticket.pk] = position
    return positions