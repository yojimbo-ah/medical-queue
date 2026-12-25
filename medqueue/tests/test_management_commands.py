from unittest.mock import patch

import pytest
from django.core.management import call_command
from django.core.management.base import CommandError
from django.utils import timezone

from medqueue.models import (
    Clinic,
    ClinicMembership,
    ConsultationDay,
    Specialty,
    User,
)


@pytest.mark.django_db
def test_import_specialties_reads_valid_rows(tmp_path):
    csv_file = tmp_path / 'specialties.csv'
    csv_file.write_text(
        'name,average_duration_minutes\nCardiologie,30\nMédecine générale,20\n',
        encoding='utf-8',
    )

    call_command('import_specialties', csv_file)

    assert Specialty.objects.count() == 2
    assert Specialty.objects.get(name='Cardiologie').average_duration_minutes == 30


@pytest.mark.django_db
def test_import_specialties_reports_rows_and_does_not_partially_import(tmp_path):
    csv_file = tmp_path / 'invalid.csv'
    csv_file.write_text(
        'name,average_duration_minutes\nCardiologie,30\nPédiatrie,invalid\n',
        encoding='utf-8',
    )

    with pytest.raises(
        CommandError, match=r'Row 3: average_duration_minutes must be a whole number'
    ):
        call_command('import_specialties', csv_file)

    assert Specialty.objects.count() == 0


@pytest.mark.django_db
def test_seed_demo_requires_password_and_is_repeatable():
    with patch.dict('os.environ', {'MEDQUEUE_DEMO_PASSWORD': ''}):
        with pytest.raises(CommandError, match='Set MEDQUEUE_DEMO_PASSWORD'):
            call_command('seed_demo')

    with patch.dict('os.environ', {'MEDQUEUE_DEMO_PASSWORD': 'local-demo-password'}):
        call_command('seed_demo')
        call_command('seed_demo')

    assert User.objects.count() == 3
    assert Specialty.objects.count() == 4
    assert ConsultationDay.objects.filter(date=timezone.localdate()).count() == 1
    assert User.objects.get(username='demo.doctor').role == User.Role.DOCTOR
    clinic = Clinic.objects.get(name='Cabinet Médical Démo')
    doctor = User.objects.get(username='demo.doctor')
    assert (
        ClinicMembership.objects.get(clinic=clinic, user=doctor).specialty.name
        == 'Cardiologie'
    )
    assert (
        ClinicMembership.objects.get(
            clinic=clinic, user__username='demo.secretary'
        ).specialty
        is None
    )
    demo_day = ConsultationDay.objects.get(date=timezone.localdate())
    assert demo_day.clinic == clinic
    assert demo_day.doctor == doctor
