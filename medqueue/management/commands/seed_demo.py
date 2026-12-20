import os

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from medqueue.models import ConsultationDay, Specialty, User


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

            for name, duration in (
                ('Cardiologie', 30),
                ('Dermatologie', 20),
                ('Médecine générale', 20),
                ('Pédiatrie', 20),
            ):
                Specialty.objects.get_or_create(
                    name=name, defaults={'average_duration_minutes': duration}
                )

            ConsultationDay.objects.get_or_create(
                assigned_staff=users[User.Role.DOCTOR], date=timezone.localdate()
            )

        self.stdout.write(
            self.style.SUCCESS('Demo users, specialties, and consultation day are ready.')
        )