import pytest
from rest_framework.test import APIClient

from medqueue.models import Ticket, User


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
def test_staff_actions_follow_state_rules_and_reject_illegal_transitions(medqueue_clinic):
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
        f"/api/consultation-days/{clinic['consultation_day'].pk}/queue/"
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
    assert staff_client.post(f'/api/tickets/{ticket_id}/delay/', {'minutes': 5}).status_code == 200
    assert staff_client.post(f'/api/tickets/{ticket_id}/delay/', {'minutes': 0}).status_code == 400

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