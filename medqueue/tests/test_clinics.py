from unittest.mock import patch

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from rest_framework.test import APIClient

from medqueue.models import (
    Clinic,
    ClinicMembership,
    ClinicMembershipRequest,
    ClinicPhoto,
    ReviewStatus,
    Specialty,
    Ticket,
    User,
)


@pytest.mark.django_db
def test_admin_approval_creates_discoverable_clinic_and_initial_doctor_membership():
    doctor = User.objects.create_user(
        username='clinic-doctor',
        first_name='Amina',
        last_name='Doctor',
        password='doctor-pass',
        role=User.Role.DOCTOR,
    )
    specialty = Specialty.objects.create(name='Cardiology', average_duration_minutes=30)
    client = APIClient()
    client.force_authenticate(doctor)

    application_response = client.post(
        '/api/clinics/applications/',
        {
            'clinic_name': 'Central Care',
            'address': '4 Health Road',
            'city': 'Oran',
            'specialty': specialty.pk,
            'request_text': 'I would like to open a clinic for local patients.',
        },
        format='json',
    )

    assert application_response.status_code == 201
    application_id = application_response.data['id']
    admin = User.objects.create_superuser(
        username='platform-admin', password='admin-pass', email='admin@example.test'
    )
    client.force_authenticate(admin)
    review_response = client.post(
        f'/api/clinics/applications/{application_id}/review/',
        {'decision': ReviewStatus.APPROVED, 'decision_note': 'Verified.'},
        format='json',
    )

    assert review_response.status_code == 200
    clinic = Clinic.objects.get(name='Central Care')
    membership = ClinicMembership.objects.get(clinic=clinic, user=doctor)
    assert membership.specialty == specialty
    assert review_response.data['status'] == ReviewStatus.APPROVED

    clinics_response = client.get('/api/clinics/?search=oran')
    doctors_response = client.get(f'/api/clinics/{clinic.pk}/doctors/')
    assert clinics_response.status_code == 200
    assert [item['id'] for item in clinics_response.data] == [clinic.pk]
    assert doctors_response.data == [
        {
            'doctor_id': doctor.pk,
            'name': 'Amina Doctor',
            'specialty_id': specialty.pk,
            'specialty_name': specialty.name,
        }
    ]

    repeated_review = client.post(
        f'/api/clinics/applications/{application_id}/review/',
        {'decision': ReviewStatus.REJECTED},
        format='json',
    )
    assert repeated_review.status_code == 409


@pytest.mark.django_db
def test_only_platform_admin_can_review_clinic_applications():
    doctor = User.objects.create_user(
        username='applicant', password='doctor-pass', role=User.Role.DOCTOR
    )
    specialty = Specialty.objects.create(
        name='Dermatology', average_duration_minutes=20
    )
    application = doctor.clinic_applications.create(
        clinic_name='Private Clinic',
        address='5 Main Road',
        city='Algiers',
        specialty=specialty,
        request_text='Please approve this clinic.',
    )
    client = APIClient()
    client.force_authenticate(doctor)

    response = client.post(
        f'/api/clinics/applications/{application.pk}/review/',
        {'decision': ReviewStatus.APPROVED},
        format='json',
    )

    assert response.status_code == 403
    assert not Clinic.objects.exists()


@pytest.mark.django_db
def test_admin_can_list_and_filter_all_clinic_applications():
    first_doctor = User.objects.create_user(
        username='first-applicant', password='doctor-pass', role=User.Role.DOCTOR
    )
    second_doctor = User.objects.create_user(
        username='second-applicant', password='doctor-pass', role=User.Role.DOCTOR
    )
    specialty = Specialty.objects.create(
        name='Family care', average_duration_minutes=20
    )
    first_application = first_doctor.clinic_applications.create(
        clinic_name='First Clinic',
        address='1 Main Road',
        city='Algiers',
        specialty=specialty,
        request_text='First request',
    )
    second_doctor.clinic_applications.create(
        clinic_name='Second Clinic',
        address='2 Main Road',
        city='Oran',
        specialty=specialty,
        request_text='Second request',
        status=ReviewStatus.REJECTED,
    )
    admin = User.objects.create_superuser(
        username='review-admin',
        password='admin-pass',
        email='review-admin@example.test',
    )
    client = APIClient()
    client.force_authenticate(admin)

    response = client.get('/api/clinics/applications/?status=PENDING')

    assert response.status_code == 200
    assert [item['id'] for item in response.data] == [first_application.pk]
    assert response.data[0]['applicant_username'] == first_doctor.username
    assert client.get('/api/clinics/applications/?status=UNKNOWN').status_code == 400

    client.force_authenticate(first_doctor)
    own_applications = client.get('/api/clinics/applications/')
    assert own_applications.status_code == 200
    assert [item['id'] for item in own_applications.data] == [first_application.pk]


@pytest.mark.django_db
def test_clinic_application_attachment_upload_is_private_and_admin_access_is_signed():
    doctor = User.objects.create_user(
        username='doctor-with-doc', password='doctor-pass', role=User.Role.DOCTOR
    )
    specialty = Specialty.objects.create(name='Neurology', average_duration_minutes=30)
    client = APIClient()
    client.force_authenticate(doctor)
    attachment = SimpleUploadedFile(
        'clinic-license.pdf', b'%PDF-1.7 clinic license', content_type='application/pdf'
    )

    with override_settings(
        CLOUDINARY_CLOUD_NAME='test-cloud',
        CLOUDINARY_API_KEY='test-key',
        CLOUDINARY_API_SECRET='test-secret',
    ):
        with patch(
            'medqueue.attachments.cloudinary.uploader.upload',
            return_value={
                'public_id': 'medqueue/clinic-applications/license.pdf',
                'resource_type': 'raw',
                'format': 'pdf',
            },
        ) as upload:
            response = client.post(
                '/api/clinics/applications/',
                {
                    'clinic_name': 'Secure Clinic',
                    'address': '2 Secure Street',
                    'city': 'Algiers',
                    'specialty': str(specialty.pk),
                    'request_text': 'Please review the attached clinic license.',
                    'attachment': attachment,
                },
                format='multipart',
            )

    assert response.status_code == 201
    assert response.data['has_attachment'] is True
    assert 'attachment_public_id' not in response.data
    assert 'attachment_resource_type' not in response.data
    upload.assert_called_once()
    assert upload.call_args.kwargs['type'] == 'authenticated'
    assert upload.call_args.kwargs['resource_type'] == 'raw'

    application = doctor.clinic_applications.get()
    assert (
        application.attachment_public_id == 'medqueue/clinic-applications/license.pdf'
    )
    client.force_authenticate(doctor)
    forbidden = client.get(f'/api/clinics/applications/{application.pk}/attachment/')
    assert forbidden.status_code == 403

    admin = User.objects.create_superuser(
        username='attachment-admin',
        password='admin-pass',
        email='attachment-admin@example.test',
    )
    client.force_authenticate(admin)
    with patch(
        'medqueue.views.clinic_application_attachment_url',
        return_value='https://cloudinary.example.test/temporary-private-download',
    ) as create_download_url:
        download = client.get(f'/api/clinics/applications/{application.pk}/attachment/')

    assert download.status_code == 302
    assert (
        download['Location']
        == 'https://cloudinary.example.test/temporary-private-download'
    )
    assert download['Cache-Control'] == 'no-store'
    create_download_url.assert_called_once_with(application)


@pytest.mark.django_db
def test_invalid_or_unconfigured_clinic_attachment_is_rejected_without_upload():
    doctor = User.objects.create_user(
        username='invalid-doc', password='doctor-pass', role=User.Role.DOCTOR
    )
    specialty = Specialty.objects.create(name='Radiology', average_duration_minutes=20)
    client = APIClient()
    client.force_authenticate(doctor)
    payload = {
        'clinic_name': 'Validation Clinic',
        'address': '6 Validation Street',
        'city': 'Algiers',
        'specialty': str(specialty.pk),
        'request_text': 'Clinic application details.',
    }

    invalid_file = SimpleUploadedFile(
        'not-a-pdf.pdf', b'not a PDF', content_type='application/pdf'
    )
    with patch('medqueue.attachments.cloudinary.uploader.upload') as upload:
        invalid_response = client.post(
            '/api/clinics/applications/',
            {**payload, 'attachment': invalid_file},
            format='multipart',
        )
    assert invalid_response.status_code == 400
    upload.assert_not_called()

    oversized_file = SimpleUploadedFile(
        'oversized.pdf', b'%PDF-1.7 valid', content_type='application/pdf'
    )
    with patch('medqueue.attachments.MAX_CLINIC_ATTACHMENT_BYTES', 4):
        with patch('medqueue.attachments.cloudinary.uploader.upload') as upload:
            oversized_response = client.post(
                '/api/clinics/applications/',
                {**payload, 'attachment': oversized_file},
                format='multipart',
            )
    assert oversized_response.status_code == 400
    upload.assert_not_called()
    assert not doctor.clinic_applications.exists()

    provider_error_file = SimpleUploadedFile(
        'clinic-license.pdf', b'%PDF-1.7 valid', content_type='application/pdf'
    )
    with override_settings(
        CLOUDINARY_CLOUD_NAME='test-cloud',
        CLOUDINARY_API_KEY='test-key',
        CLOUDINARY_API_SECRET='test-secret',
    ):
        with patch(
            'medqueue.attachments.cloudinary.uploader.upload',
            side_effect=RuntimeError('private provider details'),
        ):
            provider_error_response = client.post(
                '/api/clinics/applications/',
                {**payload, 'attachment': provider_error_file},
                format='multipart',
            )
    assert provider_error_response.status_code == 503
    assert 'private provider details' not in str(provider_error_response.data)

    valid_file = SimpleUploadedFile(
        'clinic-license.pdf', b'%PDF-1.7 valid', content_type='application/pdf'
    )
    with override_settings(
        CLOUDINARY_CLOUD_NAME='', CLOUDINARY_API_KEY='', CLOUDINARY_API_SECRET=''
    ):
        unconfigured_response = client.post(
            '/api/clinics/applications/',
            {**payload, 'attachment': valid_file},
            format='multipart',
        )
    assert unconfigured_response.status_code == 503
    assert not doctor.clinic_applications.exists()


@pytest.mark.django_db
def test_membership_review_is_clinic_scoped_and_doctor_requires_specialty(
    medqueue_clinic,
):
    clinic = medqueue_clinic['clinic']
    existing_doctor = medqueue_clinic['staff']
    specialty = medqueue_clinic['specialty']
    new_doctor = User.objects.create_user(
        username='new-doctor', password='doctor-pass', role=User.Role.DOCTOR
    )
    client = APIClient()
    client.force_authenticate(new_doctor)

    missing_specialty = client.post(
        f'/api/clinics/{clinic.pk}/membership-requests/', {}, format='json'
    )
    assert missing_specialty.status_code == 400

    request_response = client.post(
        f'/api/clinics/{clinic.pk}/membership-requests/',
        {'specialty': specialty.pk},
        format='json',
    )
    assert request_response.status_code == 201
    request_id = request_response.data['id']
    own_requests = client.get('/api/clinic-membership-requests/mine/')
    assert own_requests.status_code == 200
    assert own_requests.data[0]['id'] == request_id

    other_clinic = Clinic.objects.create(
        name='Other Clinic', address='9 Side Road', city='Algiers'
    )
    outsider = User.objects.create_user(
        username='outsider', password='doctor-pass', role=User.Role.SECRETARY
    )
    ClinicMembership.objects.create(clinic=other_clinic, user=outsider)
    client.force_authenticate(outsider)
    forbidden_review = client.post(
        f'/api/clinic-membership-requests/{request_id}/review/',
        {'decision': ReviewStatus.APPROVED},
        format='json',
    )
    assert forbidden_review.status_code == 404
    assert (
        ClinicMembershipRequest.objects.get(pk=request_id).status
        == ReviewStatus.PENDING
    )

    client.force_authenticate(existing_doctor)
    accepted = client.post(
        f'/api/clinic-membership-requests/{request_id}/review/',
        {'decision': ReviewStatus.APPROVED},
        format='json',
    )
    assert accepted.status_code == 200
    assert (
        ClinicMembership.objects.get(clinic=clinic, user=new_doctor).specialty
        == specialty
    )
    my_clinics = client.get('/api/clinics/mine/')
    assert my_clinics.status_code == 200
    assert any(item['clinic'] == clinic.pk for item in my_clinics.data)


@pytest.mark.django_db
def test_secretary_can_request_membership_without_a_specialty(medqueue_clinic):
    clinic = medqueue_clinic['clinic']
    secretary = User.objects.create_user(
        username='new-secretary', password='secretary-pass', role=User.Role.SECRETARY
    )
    client = APIClient()
    client.force_authenticate(secretary)

    request_response = client.post(
        f'/api/clinics/{clinic.pk}/membership-requests/', {}, format='json'
    )

    assert request_response.status_code == 201
    request_id = request_response.data['id']
    client.force_authenticate(medqueue_clinic['staff'])
    accepted = client.post(
        f'/api/clinic-membership-requests/{request_id}/review/',
        {'decision': ReviewStatus.APPROVED},
        format='json',
    )

    assert accepted.status_code == 200
    assert ClinicMembership.objects.get(clinic=clinic, user=secretary).specialty is None


@pytest.mark.django_db
def test_patient_booking_uses_the_selected_doctor_membership_specialty(medqueue_clinic):
    clinic = medqueue_clinic
    client = APIClient()
    client.force_authenticate(clinic['patient'])

    response = client.post(
        '/api/tickets/',
        {
            'consultation_day': clinic['consultation_day'].pk,
            'visit_reason': Ticket.VisitReason.CONSULTATION,
        },
        format='json',
    )

    assert response.status_code == 201
    assert response.data['clinic_name'] == clinic['clinic'].name
    assert response.data['doctor_name'] == clinic['staff'].username
    assert response.data['specialty_name'] == clinic['specialty'].name


@pytest.mark.django_db
def test_staff_from_another_clinic_cannot_manage_the_queue(medqueue_clinic):
    clinic = medqueue_clinic
    patient_client = APIClient()
    patient_client.force_authenticate(clinic['patient'])
    ticket_response = patient_client.post(
        '/api/tickets/',
        {
            'consultation_day': clinic['consultation_day'].pk,
            'visit_reason': Ticket.VisitReason.CONSULTATION,
        },
        format='json',
    )
    other_clinic = Clinic.objects.create(
        name='Separate Clinic', address='10 Separate Road', city='Oran'
    )
    outsider = User.objects.create_user(
        username='other-clinic-doctor', password='doctor-pass', role=User.Role.DOCTOR
    )
    ClinicMembership.objects.create(
        clinic=other_clinic, user=outsider, specialty=clinic['specialty']
    )
    staff_client = APIClient()
    staff_client.force_authenticate(outsider)

    response = staff_client.post(f'/api/tickets/{ticket_response.data["id"]}/call/')

    assert ticket_response.status_code == 201
    assert response.status_code == 404


@pytest.mark.django_db
@override_settings(
    CLOUDINARY_CLOUD_NAME='test-cloud',
    CLOUDINARY_API_KEY='test-key',
    CLOUDINARY_API_SECRET='test-secret',
)
def test_clinic_members_manage_public_images_and_discovery_hides_storage_ids(
    medqueue_clinic,
):
    clinic = medqueue_clinic['clinic']
    client = APIClient()
    client.force_authenticate(medqueue_clinic['staff'])
    image_bytes = b'\x89PNG\r\n\x1a\n' + b'clinic image data'
    uploaded_ids = iter(
        (
            f'clinics/{clinic.pk}/profile/profile-image',
            f'clinics/{clinic.pk}/photos/photo-1',
        )
    )
    upload_patch = patch(
        'medqueue.attachments.cloudinary.uploader.upload',
        side_effect=lambda *args, **kwargs: {'public_id': next(uploaded_ids)},
    )
    destroy_patch = patch('medqueue.attachments.cloudinary.uploader.destroy')
    with upload_patch as upload, destroy_patch as destroy:
        profile_response = client.post(
            f'/api/clinics/{clinic.pk}/profile-photo/',
            {'photo': SimpleUploadedFile('profile.png', image_bytes, 'image/png')},
            format='multipart',
        )
        gallery_response = client.post(
            f'/api/clinics/{clinic.pk}/photos/',
            {'photo': SimpleUploadedFile('waiting-room.png', image_bytes, 'image/png')},
            format='multipart',
        )

        assert profile_response.status_code == 200
        assert profile_response.data['profile_photo_url'].startswith(
            'https://res.cloudinary.com/test-cloud/'
        )
        assert gallery_response.status_code == 201
        assert gallery_response.data['image_url'].startswith(
            'https://res.cloudinary.com/test-cloud/'
        )
        assert upload.call_count == 2

        public_client = APIClient()
        clinic_response = public_client.get('/api/clinics/')
        photo_list_response = public_client.get(f'/api/clinics/{clinic.pk}/photos/')
        clinic_data = next(
            item for item in clinic_response.data if item['id'] == clinic.pk
        )
        assert (
            clinic_data['profile_photo_url']
            == profile_response.data['profile_photo_url']
        )
        assert (
            clinic_data['photos'][0]['image_url'] == gallery_response.data['image_url']
        )
        assert 'profile_photo_public_id' not in clinic_data
        assert 'public_id' not in clinic_data['photos'][0]
        assert photo_list_response.status_code == 200
        assert photo_list_response.data[0]['id'] == gallery_response.data['id']

        profile_delete = client.delete(f'/api/clinics/{clinic.pk}/profile-photo/')
        gallery_delete = client.delete(
            f'/api/clinics/{clinic.pk}/photos/{gallery_response.data["id"]}/'
        )

    assert profile_delete.status_code == 200
    assert profile_delete.data['profile_photo_url'] is None
    assert gallery_delete.status_code == 204
    clinic.refresh_from_db()
    assert clinic.profile_photo_public_id == ''
    assert not ClinicPhoto.objects.filter(clinic=clinic).exists()
    assert {call.args[0] for call in destroy.call_args_list} == {
        f'clinics/{clinic.pk}/profile/profile-image',
        f'clinics/{clinic.pk}/photos/photo-1',
    }


@pytest.mark.django_db
def test_clinic_images_are_public_to_read_but_writes_require_active_membership(
    medqueue_clinic,
):
    clinic = medqueue_clinic['clinic']
    photo = ClinicPhoto.objects.create(clinic=clinic, public_id='clinic-photo')
    outsider = User.objects.create_user(
        username='other-clinic-staff', password='staff-pass', role=User.Role.SECRETARY
    )
    client = APIClient()
    client.force_authenticate(outsider)

    profile_write = client.delete(f'/api/clinics/{clinic.pk}/profile-photo/')
    gallery_write = client.delete(f'/api/clinics/{clinic.pk}/photos/{photo.pk}/')
    public_photos = APIClient().get(f'/api/clinics/{clinic.pk}/photos/')

    assert profile_write.status_code == 404
    assert gallery_write.status_code == 404
    assert public_photos.status_code == 200
    assert ClinicPhoto.objects.filter(pk=photo.pk).exists()

    client.force_authenticate(medqueue_clinic['patient'])
    patient_write = client.delete(f'/api/clinics/{clinic.pk}/profile-photo/')
    assert patient_write.status_code == 403


@pytest.mark.django_db
@override_settings(
    CLOUDINARY_CLOUD_NAME='test-cloud',
    CLOUDINARY_API_KEY='test-key',
    CLOUDINARY_API_SECRET='test-secret',
)
def test_clinic_photo_validation_and_gallery_limit(medqueue_clinic):
    clinic = medqueue_clinic['clinic']
    client = APIClient()
    client.force_authenticate(medqueue_clinic['staff'])
    with patch('medqueue.attachments.cloudinary.uploader.upload') as upload:
        invalid = client.post(
            f'/api/clinics/{clinic.pk}/profile-photo/',
            {'photo': SimpleUploadedFile('not-image.png', b'not png', 'image/png')},
            format='multipart',
        )
        oversized = client.post(
            f'/api/clinics/{clinic.pk}/photos/',
            {
                'photo': SimpleUploadedFile(
                    'large.png',
                    b'\x89PNG\r\n\x1a\n' + b'x' * (5 * 1024 * 1024),
                    'image/png',
                )
            },
            format='multipart',
        )

    assert invalid.status_code == 400
    assert oversized.status_code == 400
    upload.assert_not_called()

    for index in range(8):
        ClinicPhoto.objects.create(clinic=clinic, public_id=f'gallery-photo-{index}')
    upload_patch = patch(
        'medqueue.attachments.cloudinary.uploader.upload',
        return_value={'public_id': 'over-limit-photo'},
    )
    destroy_patch = patch('medqueue.attachments.cloudinary.uploader.destroy')
    with upload_patch, destroy_patch as destroy:
        over_limit = client.post(
            f'/api/clinics/{clinic.pk}/photos/',
            {
                'photo': SimpleUploadedFile(
                    'extra.png', b'\x89PNG\r\n\x1a\n' + b'x', 'image/png'
                )
            },
            format='multipart',
        )

    assert over_limit.status_code == 409
    assert ClinicPhoto.objects.filter(clinic=clinic).count() == 8
    destroy.assert_called_once_with(
        'over-limit-photo', resource_type='image', type='upload'
    )
