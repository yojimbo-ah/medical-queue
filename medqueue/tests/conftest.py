import pytest
from django.utils import timezone

from medqueue.models import ConsultationDay, Specialty, User


@pytest.fixture
def medqueue_clinic(db):
    patient = User.objects.create_user(username='queue.patient', password='patient-pass')
    staff = User.objects.create_user(
        username='queue.doctor',
        password='doctor-pass',
        role=User.Role.DOCTOR,
    )
    consultation_day = ConsultationDay.objects.create(
        assigned_staff=staff, date=timezone.localdate()
    )
    specialty = Specialty.objects.create(
        name='Queue test specialty', average_duration_minutes=45
    )
    return {
        'patient': patient,
        'staff': staff,
        'consultation_day': consultation_day,
        'specialty': specialty,
    }