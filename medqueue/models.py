import uuid

from django.contrib.auth.models import AbstractUser
from django.db import models
from django.db.models import Q
from django.db.models.functions import Lower


class User(AbstractUser):
    class Role(models.TextChoices):
        PATIENT = 'PATIENT', 'Patient'
        SECRETARY = 'SECRETARY', 'Secrétaire'
        DOCTOR = 'DOCTOR', 'Médecin'

    role = models.CharField(max_length=10, choices=Role.choices, default=Role.PATIENT)
    date_of_birth = models.DateField(null=True, blank=True)
    phone_number = models.CharField(max_length=32, blank=True)
    medical_conditions = models.TextField(max_length=5000, blank=True)
    profile_photo_public_id = models.CharField(max_length=255, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                Lower('email'),
                condition=~Q(email=''),
                name='uniq_user_email_ci_nonblank',
            )
        ]


class Specialty(models.Model):
    name = models.CharField(max_length=120, unique=True)
    average_duration_minutes = models.PositiveSmallIntegerField()

    class Meta:
        ordering = ('name',)

    def __str__(self):
        return self.name


class ReviewStatus(models.TextChoices):
    PENDING = 'PENDING', 'Pending'
    APPROVED = 'APPROVED', 'Approved'
    REJECTED = 'REJECTED', 'Rejected'


class Clinic(models.Model):
    name = models.CharField(max_length=160)
    address = models.CharField(max_length=255)
    city = models.CharField(max_length=120, db_index=True)
    profile_photo_public_id = models.CharField(max_length=255, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ('name', 'city')

    def __str__(self):
        return f'{self.name} — {self.city}'


class ClinicPhoto(models.Model):
    clinic = models.ForeignKey(Clinic, on_delete=models.CASCADE, related_name='photos')
    public_id = models.CharField(max_length=255, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ('created_at', 'pk')


class ClinicApplication(models.Model):
    applicant = models.ForeignKey(
        User, on_delete=models.PROTECT, related_name='clinic_applications'
    )
    clinic_name = models.CharField(max_length=160)
    address = models.CharField(max_length=255)
    city = models.CharField(max_length=120)
    specialty = models.ForeignKey(
        Specialty, on_delete=models.PROTECT, related_name='clinic_applications'
    )
    request_text = models.TextField(max_length=5000)
    status = models.CharField(
        max_length=10, choices=ReviewStatus.choices, default=ReviewStatus.PENDING
    )
    decision_note = models.TextField(max_length=2000, blank=True)
    reviewed_by = models.ForeignKey(
        User,
        on_delete=models.PROTECT,
        related_name='reviewed_clinic_applications',
        null=True,
        blank=True,
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)
    attachment_public_id = models.CharField(max_length=255, blank=True)
    attachment_resource_type = models.CharField(max_length=10, blank=True)
    attachment_format = models.CharField(max_length=10, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ('-created_at',)
        constraints = [
            models.UniqueConstraint(
                fields=('applicant',),
                condition=Q(status=ReviewStatus.PENDING),
                name='uniq_pending_clinic_app',
            )
        ]

    def __str__(self):
        return f'{self.clinic_name} — {self.get_status_display()}'


class ClinicMembership(models.Model):
    clinic = models.ForeignKey(
        Clinic, on_delete=models.PROTECT, related_name='memberships'
    )
    user = models.ForeignKey(
        User, on_delete=models.PROTECT, related_name='clinic_memberships'
    )
    specialty = models.ForeignKey(
        Specialty,
        on_delete=models.PROTECT,
        related_name='clinic_memberships',
        null=True,
        blank=True,
    )
    is_active = models.BooleanField(default=True)
    joined_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ('clinic__name', 'user__username')
        constraints = [
            models.UniqueConstraint(fields=('clinic', 'user'), name='uniq_clinic_user')
        ]

    def __str__(self):
        return f'{self.user} — {self.clinic}'


class ClinicMembershipRequest(models.Model):
    clinic = models.ForeignKey(
        Clinic, on_delete=models.PROTECT, related_name='membership_requests'
    )
    user = models.ForeignKey(
        User, on_delete=models.PROTECT, related_name='clinic_membership_requests'
    )
    specialty = models.ForeignKey(
        Specialty,
        on_delete=models.PROTECT,
        related_name='clinic_membership_requests',
        null=True,
        blank=True,
    )
    status = models.CharField(
        max_length=10, choices=ReviewStatus.choices, default=ReviewStatus.PENDING
    )
    decision_note = models.TextField(max_length=2000, blank=True)
    reviewed_by = models.ForeignKey(
        User,
        on_delete=models.PROTECT,
        related_name='reviewed_clinic_membership_requests',
        null=True,
        blank=True,
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ('-created_at',)
        constraints = [
            models.UniqueConstraint(
                fields=('clinic', 'user'),
                condition=Q(status=ReviewStatus.PENDING),
                name='uniq_pending_membership',
            )
        ]

    def __str__(self):
        return f'{self.user} — {self.clinic} ({self.get_status_display()})'


class ConsultationDay(models.Model):
    assigned_staff = models.ForeignKey(
        User,
        on_delete=models.PROTECT,
        related_name='consultation_days',
        limit_choices_to={'role__in': (User.Role.SECRETARY, User.Role.DOCTOR)},
    )
    clinic = models.ForeignKey(
        Clinic,
        on_delete=models.PROTECT,
        related_name='consultation_days',
        null=True,
        blank=True,
    )
    doctor = models.ForeignKey(
        User,
        on_delete=models.PROTECT,
        related_name='doctor_consultation_days',
        limit_choices_to={'role': User.Role.DOCTOR},
        null=True,
        blank=True,
    )
    date = models.DateField()
    is_open = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ('-date',)
        constraints = [
            models.UniqueConstraint(
                fields=('clinic', 'doctor', 'date'),
                condition=Q(doctor__isnull=False),
                name='uniq_clinic_doc_day',
            )
        ]

    def __str__(self):
        return f'{self.doctor or self.assigned_staff} — {self.date}'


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
    specialty = models.ForeignKey(
        Specialty, on_delete=models.PROTECT, related_name='tickets'
    )
    visit_reason = models.CharField(max_length=16, choices=VisitReason.choices)
    daily_number = models.PositiveIntegerField()
    status = models.CharField(
        max_length=20, choices=Status.choices, default=Status.EN_ATTENTE
    )
    delay_minutes = models.PositiveSmallIntegerField(default=0)
    share_medical_conditions = models.BooleanField(default=False)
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
