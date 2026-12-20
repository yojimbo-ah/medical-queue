from datetime import date

import pytest
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from medqueue.models import ConsultationDay, Specialty, User


@pytest.mark.django_db
def test_patient_cannot_create_consultation_day():
    patient = User.objects.create_user(username='patient', password='patient-pass')
    client = APIClient()
    client.force_authenticate(patient)

    response = client.post('/api/consultation-days/', {'date': date.today().isoformat()})

    assert response.status_code == 403
    assert ConsultationDay.objects.count() == 0


@pytest.mark.django_db
def test_staff_creates_day_assigned_to_the_authenticated_user():
    secretary = User.objects.create_user(
        username='secretary', password='secretary-pass', role=User.Role.SECRETARY
    )
    client = APIClient()
    client.force_authenticate(secretary)

    response = client.post('/api/consultation-days/', {'date': date.today().isoformat()})

    assert response.status_code == 201
    assert response.data['assigned_staff'] == secretary.pk
    assert ConsultationDay.objects.get().assigned_staff == secretary


@pytest.mark.django_db
def test_patient_jwt_contains_role_claim():
    patient = User.objects.create_user(username='patient', password='patient-pass')
    assert patient.password.startswith('argon2$')

    response = APIClient().post(
        '/api/auth/token/',
        {'username': patient.username, 'password': 'patient-pass'},
        format='json',
    )

    assert response.status_code == 200
    assert AccessToken(response.data['access'])['role'] == User.Role.PATIENT


@pytest.mark.django_db
def test_specialty_list_is_public_and_returns_catalog_metadata():
    Specialty.objects.create(name='Cardiologie', average_duration_minutes=30)

    response = APIClient().get('/api/specialties/')

    assert response.status_code == 200
    assert response.data == [
        {'id': 1, 'name': 'Cardiologie', 'average_duration_minutes': 30}
    ]


def test_openapi_schema_and_docs_are_available():
    client = APIClient()

    assert client.get('/api/schema/').status_code == 200
    assert client.get('/docs/').status_code == 200


@pytest.mark.django_db
def test_patients_can_list_only_open_consultation_days_for_today():
    staff = User.objects.create_user(
        username='staff-day-list', password='staff-pass', role=User.Role.DOCTOR
    )
    today = ConsultationDay.objects.create(assigned_staff=staff, date=timezone.localdate())
    closed_staff = User.objects.create_user(
        username='staff-closed-day', password='staff-pass', role=User.Role.DOCTOR
    )
    ConsultationDay.objects.create(
        assigned_staff=closed_staff,
        date=timezone.localdate(),
        is_open=False,
    )

    response = APIClient().get('/api/consultation-days/open/')

    assert response.status_code == 200
    assert response.data == [{'id': today.pk, 'date': today.date.isoformat()}]