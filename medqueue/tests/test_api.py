from datetime import timedelta

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from medqueue.models import Clinic, ClinicMembership, ConsultationDay, Specialty, User


def test_vite_port_5174_is_allowed_by_cors():
    origin = 'http://127.0.0.1:5174'

    response = APIClient().options(
        '/api/auth/token/',
        HTTP_ORIGIN=origin,
        HTTP_ACCESS_CONTROL_REQUEST_METHOD='POST',
        HTTP_ACCESS_CONTROL_REQUEST_HEADERS='content-type',
    )

    assert response.get('Access-Control-Allow-Origin') == origin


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
    specialty = Specialty.objects.create(
        name='Family medicine', average_duration_minutes=20
    )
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
def test_patient_can_register_with_email_and_sign_in_with_email_or_username():
    client = APIClient()
    registration = client.post(
        '/api/auth/register/',
        {
            'email': 'new.patient@example.test',
            'first_name': 'Nadia',
            'last_name': 'Patient',
            'password': 'HealthyPass92!Secure',
            'role': User.Role.DOCTOR,
        },
        format='json',
    )

    assert registration.status_code == 201
    patient = User.objects.get(email='new.patient@example.test')
    assert patient.role == User.Role.PATIENT
    assert patient.is_staff is False
    assert patient.is_superuser is False
    assert patient.check_password('HealthyPass92!Secure')
    assert registration.data['user']['email'] == patient.email
    assert AccessToken(registration.data['access'])['role'] == User.Role.PATIENT

    email_login = client.post(
        '/api/auth/token/',
        {'username': 'NEW.PATIENT@example.test', 'password': 'HealthyPass92!Secure'},
        format='json',
    )
    username_login = client.post(
        '/api/auth/token/',
        {'username': patient.username, 'password': 'HealthyPass92!Secure'},
        format='json',
    )

    assert email_login.status_code == 200
    assert username_login.status_code == 200


@pytest.mark.django_db
def test_patient_registration_rejects_duplicate_email_and_weak_password():
    User.objects.create_user(
        username='existing-patient',
        email='taken@example.test',
        password='ExistingPass92!Secure',
    )
    client = APIClient()

    duplicate = client.post(
        '/api/auth/register/',
        {'email': 'TAKEN@example.test', 'password': 'HealthyPass92!Secure'},
        format='json',
    )
    weak_password = client.post(
        '/api/auth/register/',
        {'email': 'new.patient@example.test', 'password': 'password'},
        format='json',
    )
    invalid_email = client.post(
        '/api/auth/register/',
        {'email': 'not-an-email', 'password': 'HealthyPass92!Secure'},
        format='json',
    )

    assert duplicate.status_code == 400
    assert weak_password.status_code == 400
    assert invalid_email.status_code == 400
    assert User.objects.count() == 1


@pytest.mark.django_db
def test_account_profile_is_private_and_role_cannot_be_changed():
    patient = User.objects.create_user(
        username='profile-patient',
        password='patient-pass',
        role=User.Role.PATIENT,
    )
    client = APIClient()

    assert client.get('/api/auth/me/').status_code == 401
    client.force_authenticate(patient)
    response = client.get('/api/auth/me/')

    assert response.status_code == 200
    assert response.data['username'] == patient.username
    assert response.data['role'] == User.Role.PATIENT

    response = client.patch(
        '/api/auth/me/',
        {
            'first_name': 'Samira',
            'last_name': 'Benali',
            'email': 'samira@example.test',
            'date_of_birth': '1994-06-12',
            'phone_number': '+213555010203',
            'medical_conditions': 'Asthme léger',
            'role': User.Role.DOCTOR,
        },
        format='json',
    )

    patient.refresh_from_db()
    assert response.status_code == 200
    assert response.data['first_name'] == 'Samira'
    assert response.data['date_of_birth'] == '1994-06-12'
    assert response.data['phone_number'] == '+213555010203'
    assert response.data['medical_conditions'] == 'Asthme léger'
    assert patient.role == User.Role.PATIENT

    future_date = client.patch(
        '/api/auth/me/', {'date_of_birth': '2999-01-01'}, format='json'
    )
    assert future_date.status_code == 400


@pytest.mark.django_db
@override_settings(
    CLOUDINARY_CLOUD_NAME='test-cloud',
    CLOUDINARY_API_KEY='test-key',
    CLOUDINARY_API_SECRET='test-secret',
)
def test_profile_photo_upload_and_removal_use_cloudinary(monkeypatch):
    from medqueue import attachments

    uploaded = {}
    removed = []

    def fake_upload(file, **kwargs):
        uploaded.update(kwargs)
        return {'public_id': f'{kwargs["folder"]}/{kwargs["public_id"]}'}

    monkeypatch.setattr(attachments.cloudinary.uploader, 'upload', fake_upload)
    monkeypatch.setattr(
        attachments.cloudinary.uploader,
        'destroy',
        lambda public_id, **kwargs: removed.append((public_id, kwargs)),
    )
    patient = User.objects.create_user(
        username='photo-patient', password='patient-pass'
    )
    client = APIClient()
    client.force_authenticate(patient)

    response = client.post(
        '/api/auth/me/photo/',
        {
            'photo': SimpleUploadedFile(
                'avatar.png', b'\x89PNG\r\n\x1a\nimage-bytes', content_type='image/png'
            )
        },
        format='multipart',
    )

    patient.refresh_from_db()
    assert response.status_code == 200
    assert patient.profile_photo_public_id.startswith('medqueue/profile-photos/')
    assert response.data['profile_photo_url'].startswith(
        'https://res.cloudinary.com/test-cloud/image/upload/'
    )
    assert 'profile_photo_public_id' not in response.data
    assert uploaded['type'] == 'upload'

    removed_response = client.delete('/api/auth/me/photo/')
    patient.refresh_from_db()
    assert removed_response.status_code == 200
    assert patient.profile_photo_public_id == ''
    assert removed[0][0].startswith('medqueue/profile-photos/')


@pytest.mark.django_db
def test_profile_photo_rejects_invalid_files_and_reports_cloudinary_failure(
    monkeypatch,
):
    from medqueue import attachments

    patient = User.objects.create_user(
        username='photo-error-patient', password='patient-pass'
    )
    client = APIClient()
    client.force_authenticate(patient)

    invalid = client.post(
        '/api/auth/me/photo/',
        {
            'photo': SimpleUploadedFile(
                'avatar.txt', b'not an image', content_type='text/plain'
            )
        },
        format='multipart',
    )
    assert invalid.status_code == 400

    oversized = client.post(
        '/api/auth/me/photo/',
        {
            'photo': SimpleUploadedFile(
                'avatar.png',
                b'\x89PNG\r\n\x1a\n' + b'x' * attachments.MAX_PROFILE_PHOTO_BYTES,
                content_type='image/png',
            )
        },
        format='multipart',
    )
    assert oversized.status_code == 400

    monkeypatch.setattr(
        attachments,
        '_configure_cloudinary',
        lambda: None,
    )
    monkeypatch.setattr(
        attachments.cloudinary.uploader,
        'upload',
        lambda *args, **kwargs: (_ for _ in ()).throw(
            RuntimeError('provider unavailable')
        ),
    )
    unavailable = client.post(
        '/api/auth/me/photo/',
        {
            'photo': SimpleUploadedFile(
                'avatar.png', b'\x89PNG\r\n\x1a\nimage-bytes', content_type='image/png'
            )
        },
        format='multipart',
    )
    assert unavailable.status_code == 503


@pytest.mark.django_db
def test_account_password_change_requires_current_password_and_valid_new_password():
    patient = User.objects.create_user(
        username='password-patient', password='patient-pass'
    )
    client = APIClient()
    client.force_authenticate(patient)

    invalid = client.post(
        '/api/auth/password/',
        {'current_password': 'wrong-password', 'new_password': 'BrandNewPass92!'},
        format='json',
    )
    assert invalid.status_code == 400
    assert patient.check_password('patient-pass')

    weak_password = client.post(
        '/api/auth/password/',
        {'current_password': 'patient-pass', 'new_password': 'password123'},
        format='json',
    )
    assert weak_password.status_code == 400
    assert patient.check_password('patient-pass')

    response = client.post(
        '/api/auth/password/',
        {'current_password': 'patient-pass', 'new_password': 'BrandNewPass92!'},
        format='json',
    )

    patient.refresh_from_db()
    assert response.status_code == 204
    assert patient.check_password('BrandNewPass92!')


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
