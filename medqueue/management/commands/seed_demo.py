import os

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from medqueue.models import (
    Clinic,
    ClinicMembership,
    ConsultationDay,
    Specialty,
    User,
)


class Command(BaseCommand):
    help = 'Create repeatable local demo users, specialties, and a consultation day.'

    def handle(self, *args, **options):
        password = os.environ.get('MEDQUEUE_DEMO_PASSWORD')
        if not password:
            raise CommandError('Set MEDQUEUE_DEMO_PASSWORD before running seed_demo.')

        demo_users = (
            ('demo.patient', 'patient@example.test', User.Role.PATIENT),
            ('demo.secretary', 'secretary@example.test', User.Role.SECRETARY),
            ('demo.doctor', 'doctor@example.test', User.Role.DOCTOR),
        )
        with transaction.atomic():
            users = {}
            for username, email, role in demo_users:
                user, _ = User.objects.get_or_create(username=username)
                user.email = email
                user.role = role
                user.is_staff = role in (User.Role.SECRETARY, User.Role.DOCTOR)
                user.set_password(password)
                user.save()
                users[role] = user

            specialties = {}
            for name, duration in (
                ('Cardiologie', 30),
                ('Dermatologie', 20),
                ('Médecine générale', 20),
                ('Pédiatrie', 20),
            ):
                specialty, _ = Specialty.objects.get_or_create(
                    name=name, defaults={'average_duration_minutes': duration}
                )
                specialties[name] = specialty

            clinic, _ = Clinic.objects.get_or_create(
                name='Cabinet Médical Démo',
                city='Alger',
                defaults={'address': '1 Avenue de la Santé'},
            )
            ClinicMembership.objects.update_or_create(
                clinic=clinic,
                user=users[User.Role.DOCTOR],
                defaults={
                    'specialty': specialties['Cardiologie'],
                    'is_active': True,
                },
            )
            ClinicMembership.objects.update_or_create(
                clinic=clinic,
                user=users[User.Role.SECRETARY],
                defaults={'specialty': None, 'is_active': True},
            )

            day, _ = ConsultationDay.objects.get_or_create(
                assigned_staff=users[User.Role.DOCTOR],
                date=timezone.localdate(),
                defaults={'clinic': clinic, 'doctor': users[User.Role.DOCTOR]},
            )
            day.clinic = clinic
            day.doctor = users[User.Role.DOCTOR]
            day.is_open = True
            day.save(update_fields=('clinic', 'doctor', 'is_open'))

        self.stdout.write(
            self.style.SUCCESS(
                'Demo users, specialties, and consultation day are ready.'
            )
        )
