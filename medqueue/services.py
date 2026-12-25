from datetime import timedelta

from django.db import IntegrityError, transaction
from django.db.models import Case, IntegerField, Q, Value, When
from django.utils import timezone

from medqueue.attachments import (
    CloudinaryUnavailable,
    delete_clinic_image,
    upload_clinic_application_attachment,
    upload_clinic_gallery_photo,
)
from medqueue.models import (
    Clinic,
    ClinicApplication,
    ClinicMembership,
    ClinicMembershipRequest,
    ClinicPhoto,
    ConsultationDay,
    ReviewStatus,
    Ticket,
    User,
)


class ConsultationDayClosed(Exception):
    pass


class InvalidTicketTransition(Exception):
    pass


class ClinicWorkflowConflict(Exception):
    pass


class ClinicStaffRequired(Exception):
    pass


class ClinicGalleryFull(Exception):
    pass


MAX_CLINIC_GALLERY_PHOTOS = 8


def is_clinic_staff(user, clinic):
    return bool(
        user.is_authenticated
        and user.is_active
        and user.role in (User.Role.DOCTOR, User.Role.SECRETARY)
        and ClinicMembership.objects.filter(
            clinic=clinic,
            user=user,
            is_active=True,
            clinic__is_active=True,
        ).exists()
    )


def add_clinic_gallery_photo(*, clinic, uploaded_file):
    public_id = upload_clinic_gallery_photo(uploaded_file, clinic.pk)
    try:
        with transaction.atomic():
            locked_clinic = Clinic.objects.select_for_update().get(pk=clinic.pk)
            if locked_clinic.photos.count() >= MAX_CLINIC_GALLERY_PHOTOS:
                raise ClinicGalleryFull
            return ClinicPhoto.objects.create(
                clinic=locked_clinic,
                public_id=public_id,
            )
    except Exception:
        try:
            delete_clinic_image(public_id)
        except CloudinaryUnavailable:
            pass
        raise


def _is_active_clinic_doctor(user, clinic):
    return ClinicMembership.objects.filter(
        clinic=clinic,
        user=user,
        user__role=User.Role.DOCTOR,
        user__is_active=True,
        is_active=True,
        specialty__isnull=False,
    ).exists()


@transaction.atomic
def create_consultation_day(*, clinic, doctor, assigned_staff, date):
    if not is_clinic_staff(assigned_staff, clinic):
        raise ClinicStaffRequired('You must be an active member of this clinic.')
    if not clinic.is_active or not _is_active_clinic_doctor(doctor, clinic):
        raise ClinicWorkflowConflict('Select an active doctor from this clinic.')
    if ConsultationDay.objects.filter(clinic=clinic, doctor=doctor, date=date).exists():
        raise ClinicWorkflowConflict(
            'This doctor already has a consultation day on that date.'
        )
    try:
        with transaction.atomic():
            return ConsultationDay.objects.create(
                clinic=clinic,
                doctor=doctor,
                assigned_staff=assigned_staff,
                date=date,
            )
    except IntegrityError as exc:
        raise ClinicWorkflowConflict(
            'This doctor already has a consultation day on that date.'
        ) from exc


@transaction.atomic
def create_clinic_application(*, applicant, attachment=None, **application_data):
    if applicant.role != User.Role.DOCTOR or not applicant.is_active:
        raise ClinicWorkflowConflict('Only active doctors can apply to open a clinic.')
    if ClinicApplication.objects.filter(
        applicant=applicant, status=ReviewStatus.PENDING
    ).exists():
        raise ClinicWorkflowConflict('You already have a pending clinic application.')

    attachment_data = (
        upload_clinic_application_attachment(attachment)
        if attachment is not None
        else {}
    )
    try:
        with transaction.atomic():
            return ClinicApplication.objects.create(
                applicant=applicant,
                **application_data,
                **attachment_data,
            )
    except IntegrityError as exc:
        raise ClinicWorkflowConflict(
            'You already have a pending clinic application.'
        ) from exc


@transaction.atomic
def review_clinic_application(*, application_id, reviewer, decision, decision_note=''):
    if not reviewer.is_superuser:
        raise ClinicStaffRequired(
            'Only an administrator can review clinic applications.'
        )

    application = ClinicApplication.objects.select_for_update().get(pk=application_id)
    if application.status != ReviewStatus.PENDING:
        raise ClinicWorkflowConflict(
            'This clinic application has already been reviewed.'
        )
    if decision not in (ReviewStatus.APPROVED, ReviewStatus.REJECTED):
        raise ClinicWorkflowConflict('Choose an approved or rejected decision.')

    if decision == ReviewStatus.APPROVED:
        if application.applicant.role != User.Role.DOCTOR:
            raise ClinicWorkflowConflict('Only doctors can open a clinic.')
        clinic = Clinic.objects.create(
            name=application.clinic_name,
            address=application.address,
            city=application.city,
        )
        ClinicMembership.objects.create(
            clinic=clinic,
            user=application.applicant,
            specialty=application.specialty,
        )

    application.status = decision
    application.decision_note = decision_note
    application.reviewed_by = reviewer
    application.reviewed_at = timezone.now()
    application.save(
        update_fields=('status', 'decision_note', 'reviewed_by', 'reviewed_at')
    )
    return application


@transaction.atomic
def create_membership_request(*, clinic, user, specialty=None):
    if not clinic.is_active:
        raise ClinicWorkflowConflict(
            'This clinic is not accepting membership requests.'
        )
    if user.role not in (User.Role.DOCTOR, User.Role.SECRETARY):
        raise ClinicWorkflowConflict(
            'Only doctors and secretaries can request clinic membership.'
        )
    if user.role == User.Role.DOCTOR and specialty is None:
        raise ClinicWorkflowConflict('Doctors must select a specialty.')
    if user.role == User.Role.SECRETARY and specialty is not None:
        raise ClinicWorkflowConflict('Secretaries do not select a specialty.')
    if ClinicMembership.objects.filter(
        clinic=clinic, user=user, is_active=True
    ).exists():
        raise ClinicWorkflowConflict('You are already a member of this clinic.')
    if ClinicMembershipRequest.objects.filter(
        clinic=clinic, user=user, status=ReviewStatus.PENDING
    ).exists():
        raise ClinicWorkflowConflict('A membership request is already pending.')
    try:
        with transaction.atomic():
            return ClinicMembershipRequest.objects.create(
                clinic=clinic,
                user=user,
                specialty=specialty,
            )
    except IntegrityError as exc:
        raise ClinicWorkflowConflict(
            'A membership request is already pending.'
        ) from exc


@transaction.atomic
def review_membership_request(*, request_id, reviewer, decision, decision_note=''):
    membership_request = (
        ClinicMembershipRequest.objects.select_for_update()
        .select_related('clinic', 'user', 'specialty')
        .get(pk=request_id)
    )
    if not is_clinic_staff(reviewer, membership_request.clinic):
        raise ClinicStaffRequired('Only active clinic staff can review this request.')
    if membership_request.status != ReviewStatus.PENDING:
        raise ClinicWorkflowConflict(
            'This membership request has already been reviewed.'
        )
    if decision not in (ReviewStatus.APPROVED, ReviewStatus.REJECTED):
        raise ClinicWorkflowConflict('Choose an approved or rejected decision.')

    if decision == ReviewStatus.APPROVED:
        if membership_request.user.role == User.Role.DOCTOR:
            if membership_request.specialty is None:
                raise ClinicWorkflowConflict('Doctor membership requires a specialty.')
        elif (
            membership_request.user.role != User.Role.SECRETARY
            or membership_request.specialty
        ):
            raise ClinicWorkflowConflict(
                'Only doctors or secretaries can join a clinic.'
            )
        existing_membership = (
            ClinicMembership.objects.select_for_update()
            .filter(clinic=membership_request.clinic, user=membership_request.user)
            .first()
        )
        if existing_membership is not None:
            if existing_membership.is_active:
                raise ClinicWorkflowConflict('This user is already a clinic member.')
            existing_membership.is_active = True
            existing_membership.specialty = membership_request.specialty
            existing_membership.save(update_fields=('is_active', 'specialty'))
        else:
            ClinicMembership.objects.create(
                clinic=membership_request.clinic,
                user=membership_request.user,
                specialty=membership_request.specialty,
            )

    membership_request.status = decision
    membership_request.decision_note = decision_note
    membership_request.reviewed_by = reviewer
    membership_request.reviewed_at = timezone.now()
    membership_request.save(
        update_fields=('status', 'decision_note', 'reviewed_by', 'reviewed_at')
    )
    return membership_request


def staff_consultation_days(user):
    return ConsultationDay.objects.filter(
        Q(clinic__isnull=True, assigned_staff=user)
        | Q(
            clinic__is_active=True,
            clinic__memberships__user=user,
            clinic__memberships__is_active=True,
        )
    ).distinct()


def get_staff_consultation_day(*, day_id, staff_user):
    day = (
        ConsultationDay.objects.select_related('clinic', 'doctor', 'assigned_staff')
        .filter(pk=day_id)
        .first()
    )
    if day is None:
        raise ConsultationDay.DoesNotExist
    if day.clinic_id:
        if not is_clinic_staff(staff_user, day.clinic):
            raise ConsultationDay.DoesNotExist
    elif day.assigned_staff_id != staff_user.pk:
        raise ConsultationDay.DoesNotExist
    return day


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
        Ticket.objects.filter(pk=ticket_id).values('consultation_day_id').first()
    )
    if ticket_day is None:
        raise Ticket.DoesNotExist

    consultation_day = ConsultationDay.objects.select_for_update().get(
        pk=ticket_day['consultation_day_id']
    )
    if consultation_day.clinic_id:
        if not is_clinic_staff(staff_user, consultation_day.clinic):
            raise Ticket.DoesNotExist
    elif consultation_day.assigned_staff_id != staff_user.pk:
        raise Ticket.DoesNotExist
    ticket = Ticket.objects.select_for_update().get(
        pk=ticket_id, consultation_day=consultation_day
    )
    return consultation_day, ticket


@transaction.atomic
def book_ticket(
    *,
    patient,
    consultation_day_id,
    visit_reason,
    specialty=None,
    share_medical_conditions=False,
    now=None,
):
    now = now or timezone.now()
    consultation_day = ConsultationDay.objects.select_for_update().get(
        pk=consultation_day_id
    )
    if not consultation_day.is_open or (
        consultation_day.clinic_id and not consultation_day.clinic.is_active
    ):
        raise ConsultationDayClosed('This consultation day is closed for booking.')

    if consultation_day.clinic_id:
        doctor_membership = (
            ClinicMembership.objects.filter(
                clinic=consultation_day.clinic,
                user=consultation_day.doctor,
                user__role=User.Role.DOCTOR,
                user__is_active=True,
                is_active=True,
                specialty__isnull=False,
            )
            .select_related('specialty')
            .first()
        )
        if doctor_membership is None:
            raise ConsultationDayClosed(
                'This doctor is not active in the selected clinic.'
            )
        if specialty is not None and specialty.pk != doctor_membership.specialty_id:
            raise ClinicWorkflowConflict(
                'The selected specialty does not match this doctor.'
            )
        specialty = doctor_membership.specialty
    elif specialty is None:
        raise ConsultationDayClosed(
            'A specialty is required for this consultation day.'
        )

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
        share_medical_conditions=share_medical_conditions,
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
        raise InvalidTicketTransition(
            'Delay must keep the total between 1 and 32767 minutes.'
        )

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
