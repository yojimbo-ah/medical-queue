from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from medqueue.models import Clinic, ClinicMembership, ConsultationDay, Specialty, User


@pytest.mark.django_db
def test_patient_cannot_create_consultation_day():
    patient = User.objects.create_user(username='patient', password='patient-pass')
    client = APIClient()
    client.force_authenticate(patient)

    response = client.post(
        '/api/consultation-days/', {'date': timezone.localdate().isoformat()}
    )

    assert response.status_code == 403
    assert ConsultationDay.objects.count() == 0


@pytest.mark.django_db
def test_staff_creates_day_assigned_to_the_authenticated_user():
    secretary = User.objects.create_user(
        username='secretary', password='secretary-pass', role=User.Role.SECRETARY
    )
    doctor = User.objects.create_user(
        username='clinic-doctor', password='doctor-pass', role=User.Role.DOCTOR
    )
    specialty = Specialty.objects.create(name='Family medicine', average_duration_minutes=20)
    clinic = Clinic.objects.create(
        name='Staff Test Clinic', address='1 Main Street', city='Algiers'
    )
    ClinicMembership.objects.create(clinic=clinic, user=secretary)
    ClinicMembership.objects.create(clinic=clinic, user=doctor, specialty=specialty)
    client = APIClient()
    client.force_authenticate(secretary)

    response = client.post(
        '/api/consultation-days/',
        {
            'date': timezone.localdate().isoformat(),
            'clinic': clinic.pk,
            'doctor': doctor.pk,
        },
    )

    assert response.status_code == 201
    assert response.data['assigned_staff'] == secretary.pk
    assert ConsultationDay.objects.get().assigned_staff == secretary


@pytest.mark.django_db
def test_duplicate_consultation_day_returns_conflict(medqueue_clinic):
    client = APIClient()
    client.force_authenticate(medqueue_clinic['staff'])

    response = client.post(
        '/api/consultation-days/',
        {
            'date': medqueue_clinic['consultation_day'].date.isoformat(),
            'clinic': medqueue_clinic['clinic'].pk,
            'doctor': medqueue_clinic['staff'].pk,
        },
    )

    assert response.status_code == 409


@pytest.mark.django_db
def test_staff_cannot_open_consultation_days_outside_today(medqueue_clinic):
    client = APIClient()
    client.force_authenticate(medqueue_clinic['staff'])

    response = client.post(
        '/api/consultation-days/',
        {
            'date': (timezone.localdate() + timedelta(days=1)).isoformat(),
            'clinic': medqueue_clinic['clinic'].pk,
            'doctor': medqueue_clinic['staff'].pk,
        },
    )

    assert response.status_code == 400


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


def test_health_endpoint_is_public_and_lightweight():
    response = APIClient().get('/health/')

    assert response.status_code == 200
    assert response.data == {'status': 'ok'}


@pytest.mark.django_db
def test_patients_can_list_only_open_consultation_days_for_today(medqueue_clinic):
    clinic = medqueue_clinic['clinic']
    today = medqueue_clinic['consultation_day']
    closed_staff = User.objects.create_user(
        username='staff-closed-day', password='staff-pass', role=User.Role.DOCTOR
    )
    ClinicMembership.objects.create(
        clinic=clinic, user=closed_staff, specialty=medqueue_clinic['specialty']
    )
    ConsultationDay.objects.create(
        assigned_staff=closed_staff,
        clinic=clinic,
        doctor=closed_staff,
        date=timezone.localdate(),
        is_open=False,
    )

    response = APIClient().get('/api/consultation-days/open/')

    assert response.status_code == 200
    assert response.data == [
        {
            'id': today.pk,
            'clinic': clinic.pk,
            'clinic_name': clinic.name,
            'doctor': today.doctor_id,
            'doctor_name': today.doctor.username,
            'date': today.date.isoformat(),
        }
    ]


@pytest.mark.django_db
@pytest.mark.parametrize('query', ('?clinic=not-a-number', '?doctor=not-a-number'))
def test_open_consultation_day_filters_reject_malformed_ids(medqueue_clinic, query):
    client = APIClient(raise_request_exception=False)

    response = client.get(f'/api/consultation-days/open/{query}')

    assert response.status_code == 400