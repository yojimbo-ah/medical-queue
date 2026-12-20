import uuid

from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    class Role(models.TextChoices):
        PATIENT = 'PATIENT', 'Patient'
        SECRETARY = 'SECRETARY', 'Secrétaire'
        DOCTOR = 'DOCTOR', 'Médecin'

    role = models.CharField(max_length=10, choices=Role.choices, default=Role.PATIENT)


class Specialty(models.Model):
    name = models.CharField(max_length=120, unique=True)
    average_duration_minutes = models.PositiveSmallIntegerField()

    class Meta:
        ordering = ('name',)

    def __str__(self):
        return self.name


class ConsultationDay(models.Model):
    assigned_staff = models.ForeignKey(
        User,
        on_delete=models.PROTECT,
        related_name='consultation_days',
        limit_choices_to={'role__in': (User.Role.SECRETARY, User.Role.DOCTOR)},
    )
    date = models.DateField()
    is_open = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ('-date',)
        constraints = [
            models.UniqueConstraint(
                fields=('assigned_staff', 'date'), name='unique_staff_consultation_day'
            )
        ]

    def __str__(self):
        return f'{self.assigned_staff} — {self.date}'


class Ticket(models.Model):
    class VisitReason(models.TextChoices):
        CONTROLE = 'CONTROLE', 'Contrôle'
        CONSULTATION = 'CONSULTATION', 'Consultation'
        URGENCE = 'URGENCE', 'Urgence'

    class Status(models.TextChoices):
        EN_ATTENTE = 'EN_ATTENTE', 'En attente'
        APPELE = 'APPELE', 'Appelé'
        EN_CONSULTATION = 'EN_CONSULTATION', 'En consultation'
        TERMINE = 'TERMINE', 'Terminé'
        ABSENT = 'ABSENT', 'Absent'

    public_reference = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    patient = models.ForeignKey(
        User,
        on_delete=models.PROTECT,
        related_name='tickets',
        limit_choices_to={'role': User.Role.PATIENT},
    )
    consultation_day = models.ForeignKey(
        ConsultationDay, on_delete=models.PROTECT, related_name='tickets'
    )
    specialty = models.ForeignKey(Specialty, on_delete=models.PROTECT, related_name='tickets')
    visit_reason = models.CharField(max_length=16, choices=VisitReason.choices)
    daily_number = models.PositiveIntegerField()
    status = models.CharField(
        max_length=20, choices=Status.choices, default=Status.EN_ATTENTE
    )
    delay_minutes = models.PositiveSmallIntegerField(default=0)
    estimated_start_at = models.DateTimeField(null=True, blank=True)
    called_at = models.DateTimeField(null=True, blank=True)
    started_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ('daily_number',)
        constraints = [
            models.UniqueConstraint(
                fields=('consultation_day', 'daily_number'),
                name='unique_ticket_number_per_day',
            )
        ]
        indexes = [models.Index(fields=('consultation_day', 'status'))]

    def __str__(self):
        return f'{self.consultation_day_id} — {self.daily_number}'