from datetime import datetime, timedelta, timezone

import pytest
from django.utils import timezone as django_timezone
from rest_framework.test import APIClient

from medqueue.models import ClinicMembership, ConsultationDay, Ticket, User


@pytest.mark.django_db
def test_queue_api_recalculates_urgent_delay_and_absence(medqueue_clinic, monkeypatch):
    from medqueue import services

    now = datetime(2026, 12, 21, 10, 0, tzinfo=timezone.utc)
    monkeypatch.setattr(services.timezone, 'now', lambda: now)
    clinic = medqueue_clinic
    patient_client = APIClient()
    patient_client.force_authenticate(clinic['patient'])
    staff_client = APIClient()
    staff_client.force_authenticate(clinic['staff'])

    def book(reason):
        return patient_client.post(
            '/api/tickets/',
            {
                'consultation_day': clinic['consultation_day'].pk,
                'visit_reason': reason,
            },
            format='json',
        )

    first = book(Ticket.VisitReason.CONTROLE)
    second = book(Ticket.VisitReason.CONSULTATION)
    urgent = book(Ticket.VisitReason.URGENCE)
    assert [first.status_code, second.status_code, urgent.status_code] == [
        201,
        201,
        201,
    ]
    assert [
        urgent.data['daily_number'],
        first.data['daily_number'],
        second.data['daily_number'],
    ] == [3, 1, 2]
    initial_queue = patient_client.get('/api/tickets/').data
    scheduled = {
        ticket['daily_number']: ticket['estimated_start_at'] for ticket in initial_queue
    }
    assert scheduled[3] == django_timezone.localtime(now).isoformat()
    assert (
        scheduled[1]
        == django_timezone.localtime(now + timedelta(minutes=20)).isoformat()
    )
    assert (
        scheduled[2]
        == django_timezone.localtime(now + timedelta(minutes=30)).isoformat()
    )

    urgent_id = urgent.data['id']
    assert staff_client.post(f'/api/tickets/{urgent_id}/call/').status_code == 200
    assert staff_client.post(f'/api/tickets/{urgent_id}/start/').status_code == 200
    assert (
        staff_client.post(
            f'/api/tickets/{urgent_id}/delay/', {'minutes': 5}
        ).status_code
        == 200
    )
    queue = staff_client.get(
        f'/api/consultation-days/{clinic["consultation_day"].pk}/queue/'
    )
    assert queue.status_code == 200
    assert [ticket['daily_number'] for ticket in queue.data] == [3, 1, 2]
    assert (
        queue.data[1]['estimated_start_at']
        == django_timezone.localtime(now + timedelta(minutes=25)).isoformat()
    )
    assert (
        queue.data[2]['estimated_start_at']
        == django_timezone.localtime(now + timedelta(minutes=35)).isoformat()
    )

    assert staff_client.post(f'/api/tickets/{urgent_id}/complete/').status_code == 200
    assert (
        staff_client.post(f'/api/tickets/{first.data["id"]}/call/').status_code == 200
    )
    assert (
        staff_client.post(f'/api/tickets/{first.data["id"]}/absent/').status_code == 200
    )
    after_absence = staff_client.get(
        f'/api/consultation-days/{clinic["consultation_day"].pk}/queue/'
    )
    assert after_absence.data[0]['daily_number'] == 2
    assert (
        after_absence.data[0]['estimated_start_at']
        == django_timezone.localtime(now).isoformat()
    )
    assert (
        staff_client.post(f'/api/tickets/{first.data["id"]}/absent/').status_code == 409
    )


@pytest.mark.django_db
def test_patient_books_and_can_only_read_their_own_ticket(medqueue_clinic):
    clinic = medqueue_clinic
    patient_client = APIClient()
    patient_client.force_authenticate(clinic['patient'])
    booking = {
        'consultation_day': clinic['consultation_day'].pk,
        'specialty': clinic['specialty'].pk,
        'visit_reason': Ticket.VisitReason.CONTROLE,
    }

    response = patient_client.post('/api/tickets/', booking)

    assert response.status_code == 201
    ticket_id = response.data['id']
    assert response.data['daily_number'] == 1
    assert response.data['estimated_start_at'] is not None
    assert response.data['queue_position'] == 1
    assert patient_client.get('/api/tickets/').data[0]['id'] == ticket_id
    assert patient_client.get(f'/api/tickets/{ticket_id}/').status_code == 200

    another_patient = User.objects.create_user(
        username='another.patient', password='another-pass'
    )
    another_client = APIClient()
    another_client.force_authenticate(another_patient)
    urgent_response = another_client.post(
        '/api/tickets/',
        {
            'consultation_day': clinic['consultation_day'].pk,
            'specialty': clinic['specialty'].pk,
            'visit_reason': Ticket.VisitReason.URGENCE,
        },
    )
    assert urgent_response.status_code == 201
    assert urgent_response.data['queue_position'] == 1
    assert patient_client.get(f'/api/tickets/{ticket_id}/').data['queue_position'] == 2
    assert another_client.get(f'/api/tickets/{ticket_id}/').status_code == 404
    assert len(another_client.get('/api/tickets/').data) == 1


@pytest.mark.django_db
def test_patient_ticket_history_filters_by_status_date_and_doctor(medqueue_clinic):
    clinic = medqueue_clinic
    other_doctor = User.objects.create_user(
        username='history.doctor',
        first_name='Maya',
        last_name='Rami',
        role=User.Role.DOCTOR,
    )
    older_day = ConsultationDay.objects.create(
        assigned_staff=other_doctor,
        clinic=clinic['clinic'],
        doctor=other_doctor,
        date=django_timezone.localdate() - timedelta(days=14),
    )
    absent_ticket = Ticket.objects.create(
        patient=clinic['patient'],
        consultation_day=clinic['consultation_day'],
        specialty=clinic['specialty'],
        visit_reason=Ticket.VisitReason.CONTROLE,
        daily_number=1,
        status=Ticket.Status.ABSENT,
    )
    completed_ticket = Ticket.objects.create(
        patient=clinic['patient'],
        consultation_day=older_day,
        specialty=clinic['specialty'],
        visit_reason=Ticket.VisitReason.CONSULTATION,
        daily_number=1,
        status=Ticket.Status.TERMINE,
    )
    client = APIClient()
    client.force_authenticate(clinic['patient'])

    history = client.get('/api/tickets/')
    assert history.status_code == 200
    assert [ticket['id'] for ticket in history.data] == [
        absent_ticket.pk,
        completed_ticket.pk,
    ]
    assert history.data[0]['consultation_date'] == str(clinic['consultation_day'].date)

    filtered = client.get(
        '/api/tickets/',
        {
            'status': Ticket.Status.TERMINE,
            'date_from': str(older_day.date),
            'date_to': str(older_day.date),
            'doctor': 'maya rami',
        },
    )
    assert filtered.status_code == 200
    assert [ticket['id'] for ticket in filtered.data] == [completed_ticket.pk]

    invalid_range = client.get(
        '/api/tickets/',
        {
            'date_from': str(clinic['consultation_day'].date),
            'date_to': str(older_day.date),
        },
    )
    assert invalid_range.status_code == 400


@pytest.mark.django_db
def test_staff_actions_follow_state_rules_and_reject_illegal_transitions(
    medqueue_clinic,
):
    clinic = medqueue_clinic
    patient_client = APIClient()
    patient_client.force_authenticate(clinic['patient'])
    booking_response = patient_client.post(
        '/api/tickets/',
        {
            'consultation_day': clinic['consultation_day'].pk,
            'specialty': clinic['specialty'].pk,
            'visit_reason': Ticket.VisitReason.CONSULTATION,
        },
    )
    ticket_id = booking_response.data['id']

    assert patient_client.post(f'/api/tickets/{ticket_id}/call/').status_code == 403

    staff_client = APIClient()
    staff_client.force_authenticate(clinic['staff'])
    queue_response = staff_client.get(
        f'/api/consultation-days/{clinic["consultation_day"].pk}/queue/'
    )
    assert queue_response.status_code == 200
    assert queue_response.data[0]['queue_position'] == 1
    assert staff_client.post(f'/api/tickets/{ticket_id}/complete/').status_code == 409
    assert staff_client.post(f'/api/tickets/{ticket_id}/call/').status_code == 200
    assert staff_client.post(f'/api/tickets/{ticket_id}/start/').status_code == 200
    assert staff_client.post(f'/api/tickets/{ticket_id}/complete/').status_code == 200
    assert staff_client.post(f'/api/tickets/{ticket_id}/complete/').status_code == 409


@pytest.mark.django_db
def test_delay_action_validates_input_and_closed_day_rejects_booking(medqueue_clinic):
    clinic = medqueue_clinic
    staff_client = APIClient()
    staff_client.force_authenticate(clinic['staff'])
    patient_client = APIClient()
    patient_client.force_authenticate(clinic['patient'])

    booking_response = patient_client.post(
        '/api/tickets/',
        {
            'consultation_day': clinic['consultation_day'].pk,
            'specialty': clinic['specialty'].pk,
            'visit_reason': Ticket.VisitReason.CONTROLE,
        },
    )
    ticket_id = booking_response.data['id']
    assert (
        staff_client.post(
            f'/api/tickets/{ticket_id}/delay/', {'minutes': 5}
        ).status_code
        == 200
    )
    assert (
        staff_client.post(
            f'/api/tickets/{ticket_id}/delay/', {'minutes': 0}
        ).status_code
        == 400
    )

    clinic['consultation_day'].is_open = False
    clinic['consultation_day'].save(update_fields=('is_open',))
    closed_booking = patient_client.post(
        '/api/tickets/',
        {
            'consultation_day': clinic['consultation_day'].pk,
            'specialty': clinic['specialty'].pk,
            'visit_reason': Ticket.VisitReason.CONTROLE,
        },
    )
    assert closed_booking.status_code == 409


@pytest.mark.django_db
def test_patient_cannot_opt_in_to_sharing_without_medical_notes(medqueue_clinic):
    clinic = medqueue_clinic
    patient_client = APIClient()
    patient_client.force_authenticate(clinic['patient'])
    booking_data = {
        'consultation_day': clinic['consultation_day'].pk,
        'visit_reason': Ticket.VisitReason.CONSULTATION,
        'share_medical_conditions': True,
    }

    booking = patient_client.post('/api/tickets/', booking_data, format='json')

    assert booking.status_code == 400
    assert 'share_medical_conditions' in booking.data
    assert Ticket.objects.count() == 0


@pytest.mark.django_db
def test_patient_cannot_enable_sharing_without_medical_notes_after_booking(
    medqueue_clinic,
):
    clinic = medqueue_clinic
    patient_client = APIClient()
    patient_client.force_authenticate(clinic['patient'])
    booking = patient_client.post(
        '/api/tickets/',
        {
            'consultation_day': clinic['consultation_day'].pk,
            'visit_reason': Ticket.VisitReason.CONSULTATION,
        },
        format='json',
    )
    assert booking.status_code == 201

    sharing_update = patient_client.patch(
        f'/api/tickets/{booking.data["id"]}/medical-sharing/',
        {'share_medical_conditions': True},
        format='json',
    )

    assert sharing_update.status_code == 400
    assert 'share_medical_conditions' in sharing_update.data


@pytest.mark.django_db
def test_medical_notes_are_shared_only_with_ticket_doctor_after_patient_opt_in(
    medqueue_clinic,
):
    clinic = medqueue_clinic
    patient = clinic['patient']
    patient.medical_conditions = 'Asthma and a medication allergy.'
    patient.save(update_fields=('medical_conditions',))
    patient_client = APIClient()
    patient_client.force_authenticate(patient)

    booking = patient_client.post(
        '/api/tickets/',
        {
            'consultation_day': clinic['consultation_day'].pk,
            'visit_reason': Ticket.VisitReason.CONSULTATION,
            'share_medical_conditions': True,
        },
        format='json',
    )
    assert booking.status_code == 201
    assert booking.data['share_medical_conditions'] is True
    assert 'medical_conditions' not in booking.data

    assigned_doctor = APIClient()
    assigned_doctor.force_authenticate(clinic['staff'])
    doctor_queue = assigned_doctor.get(
        f'/api/consultation-days/{clinic["consultation_day"].pk}/queue/'
    )
    assert doctor_queue.status_code == 200
    assert (
        doctor_queue.data[0]['shared_medical_conditions'] == patient.medical_conditions
    )

    secretary = User.objects.create_user(
        username='queue-secretary', role=User.Role.SECRETARY, password='secretary-pass'
    )
    ClinicMembership.objects.create(clinic=clinic['clinic'], user=secretary)
    secretary_client = APIClient()
    secretary_client.force_authenticate(secretary)
    secretary_queue = secretary_client.get(
        f'/api/consultation-days/{clinic["consultation_day"].pk}/queue/'
    )
    assert secretary_queue.status_code == 200
    assert secretary_queue.data[0]['shared_medical_conditions'] is None
    assert 'share_medical_conditions' not in secretary_queue.data[0]

    another_doctor = User.objects.create_user(
        username='other-clinic-doctor', role=User.Role.DOCTOR, password='doctor-pass'
    )
    ClinicMembership.objects.create(
        clinic=clinic['clinic'], user=another_doctor, specialty=clinic['specialty']
    )
    other_doctor_client = APIClient()
    other_doctor_client.force_authenticate(another_doctor)
    other_doctor_queue = other_doctor_client.get(
        f'/api/consultation-days/{clinic["consultation_day"].pk}/queue/'
    )
    assert other_doctor_queue.status_code == 200
    assert other_doctor_queue.data[0]['shared_medical_conditions'] is None

    sharing_update = patient_client.patch(
        f'/api/tickets/{booking.data["id"]}/medical-sharing/',
        {'share_medical_conditions': False},
        format='json',
    )
    assert sharing_update.status_code == 200
    assert sharing_update.data['share_medical_conditions'] is False
    revoked_queue = assigned_doctor.get(
        f'/api/consultation-days/{clinic["consultation_day"].pk}/queue/'
    )
    assert revoked_queue.data[0]['shared_medical_conditions'] is None

    another_patient = User.objects.create_user(
        username='non-owner-patient', password='another-pass'
    )
    another_client = APIClient()
    another_client.force_authenticate(another_patient)
    denied = another_client.patch(
        f'/api/tickets/{booking.data["id"]}/medical-sharing/',
        {'share_medical_conditions': True},
        format='json',
    )
    assert denied.status_code == 404

    assert (
        patient_client.patch(
            f'/api/tickets/{booking.data["id"]}/medical-sharing/',
            {'share_medical_conditions': True},
            format='json',
        ).status_code
        == 200
    )
    assert (
        assigned_doctor.post(f'/api/tickets/{booking.data["id"]}/call/').status_code
        == 200
    )
    assert (
        assigned_doctor.post(f'/api/tickets/{booking.data["id"]}/start/').status_code
        == 200
    )
    assert (
        assigned_doctor.post(f'/api/tickets/{booking.data["id"]}/complete/').status_code
        == 200
    )
    finalized_update = patient_client.patch(
        f'/api/tickets/{booking.data["id"]}/medical-sharing/',
        {'share_medical_conditions': False},
        format='json',
    )
    assert finalized_update.status_code == 409
