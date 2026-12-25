import pytest
from django.utils import timezone

from medqueue.models import Clinic, ClinicMembership, ConsultationDay, Specialty, User


@pytest.fixture
def medqueue_clinic(db):
    patient = User.objects.create_user(
        username='queue.patient', password='patient-pass'
    )
    staff = User.objects.create_user(
        username='queue.doctor',
        password='doctor-pass',
        role=User.Role.DOCTOR,
    )
    specialty = Specialty.objects.create(
        name='Queue test specialty', average_duration_minutes=45
    )
    clinic = Clinic.objects.create(
        name='Queue Test Clinic',
        address='1 Test Street',
        city='Algiers',
    )
    ClinicMembership.objects.create(clinic=clinic, user=staff, specialty=specialty)
    consultation_day = ConsultationDay.objects.create(
        assigned_staff=staff,
        clinic=clinic,
        doctor=staff,
        date=timezone.localdate(),
    )
    return {
        'patient': patient,
        'staff': staff,
        'consultation_day': consultation_day,
        'specialty': specialty,
        'clinic': clinic,
    }
