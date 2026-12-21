from typing import Optional

from django.utils import timezone
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from medqueue import services
from medqueue.attachments import InvalidClinicAttachment, validate_clinic_attachment
from medqueue.models import (
    Clinic,
    ClinicApplication,
    ClinicMembership,
    ClinicMembershipRequest,
    ConsultationDay,
    ReviewStatus,
    Specialty,
    Ticket,
    User,
)


class MedQueueTokenObtainPairSerializer(TokenObtainPairSerializer):
    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token['role'] = user.role
        return token


class SpecialtySerializer(serializers.ModelSerializer):
    class Meta:
        model = Specialty
        fields = ('id', 'name', 'average_duration_minutes')


class HealthSerializer(serializers.Serializer):
    status = serializers.CharField()


class ConsultationDaySerializer(serializers.ModelSerializer):
    assigned_staff = serializers.PrimaryKeyRelatedField(read_only=True)
    clinic_name = serializers.CharField(source='clinic.name', read_only=True, allow_null=True)
    doctor_name = serializers.SerializerMethodField()
    clinic = serializers.PrimaryKeyRelatedField(
        queryset=Clinic.objects.filter(is_active=True)
    )
    doctor = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.filter(role=User.Role.DOCTOR, is_active=True)
    )

    class Meta:
        model = ConsultationDay
        fields = (
            'id',
            'clinic',
            'clinic_name',
            'doctor',
            'doctor_name',
            'assigned_staff',
            'date',
            'is_open',
            'created_at',
        )
        read_only_fields = ('id', 'assigned_staff', 'is_open', 'created_at')

    def validate_date(self, value):
        if value != timezone.localdate():
            raise serializers.ValidationError(
                'Consultation queues can only be opened for today.'
            )
        return value

    def validate(self, attrs):
        request = self.context['request']
        clinic = attrs['clinic']
        doctor = attrs['doctor']
        if not services.is_clinic_staff(request.user, clinic):
            raise serializers.ValidationError(
                {'clinic': 'You must be an active member of this clinic.'}
            )
        if not ClinicMembership.objects.filter(
            clinic=clinic,
            user=doctor,
            is_active=True,
            specialty__isnull=False,
        ).exists():
            raise serializers.ValidationError(
                {'doctor': 'Select an active doctor from this clinic.'}
            )
        return attrs

    def create(self, validated_data):
        return services.create_consultation_day(
            **validated_data,
            assigned_staff=self.context['request'].user,
        )

    def get_doctor_name(self, consultation_day) -> Optional[str]:
        doctor = consultation_day.doctor
        if doctor is None:
            return None
        return doctor.get_full_name() or doctor.username


class OpenConsultationDaySerializer(serializers.ModelSerializer):
    clinic_name = serializers.CharField(source='clinic.name', read_only=True)
    doctor_name = serializers.SerializerMethodField()

    class Meta:
        model = ConsultationDay
        fields = ('id', 'clinic', 'clinic_name', 'doctor', 'doctor_name', 'date')
        read_only_fields = fields

    def get_doctor_name(self, consultation_day) -> str:
        return consultation_day.doctor.get_full_name() or consultation_day.doctor.username


class OpenConsultationDayFilterSerializer(serializers.Serializer):
    clinic = serializers.IntegerField(min_value=1, required=False)
    doctor = serializers.IntegerField(min_value=1, required=False)


class ClinicSerializer(serializers.ModelSerializer):
    class Meta:
        model = Clinic
        fields = ('id', 'name', 'address', 'city')
        read_only_fields = fields


class ClinicDoctorSerializer(serializers.ModelSerializer):
    doctor_id = serializers.IntegerField(source='user_id', read_only=True)
    name = serializers.SerializerMethodField()
    specialty_id = serializers.IntegerField(read_only=True)
    specialty_name = serializers.CharField(
        source='specialty.name', read_only=True, allow_null=True
    )

    class Meta:
        model = ClinicMembership
        fields = ('doctor_id', 'name', 'specialty_id', 'specialty_name')
        read_only_fields = fields

    def get_name(self, membership) -> str:
        return membership.user.get_full_name() or membership.user.username


class StaffClinicMembershipSerializer(serializers.ModelSerializer):
    clinic_name = serializers.CharField(source='clinic.name', read_only=True)
    city = serializers.CharField(source='clinic.city', read_only=True)
    role = serializers.CharField(source='user.role', read_only=True)
    specialty_name = serializers.CharField(
        source='specialty.name', read_only=True, allow_null=True
    )

    class Meta:
        model = ClinicMembership
        fields = ('clinic', 'clinic_name', 'city', 'role', 'specialty', 'specialty_name')
        read_only_fields = fields


class ClinicApplicationSerializer(serializers.ModelSerializer):
    applicant_username = serializers.CharField(source='applicant.username', read_only=True)
    specialty_name = serializers.CharField(source='specialty.name', read_only=True)
    has_attachment = serializers.SerializerMethodField()
    attachment = serializers.FileField(required=False, write_only=True)

    class Meta:
        model = ClinicApplication
        fields = (
            'id',
            'applicant_username',
            'clinic_name',
            'address',
            'city',
            'specialty',
            'specialty_name',
            'request_text',
            'attachment',
            'has_attachment',
            'status',
            'decision_note',
            'reviewed_at',
            'created_at',
        )
        read_only_fields = (
            'id',
            'applicant_username',
            'specialty_name',
            'has_attachment',
            'status',
            'decision_note',
            'reviewed_at',
            'created_at',
        )

    def validate(self, attrs):
        user = self.context['request'].user
        if user.role != User.Role.DOCTOR:
            raise serializers.ValidationError('Only doctors can apply to open a clinic.')
        if ClinicApplication.objects.filter(
            applicant=user, status=ReviewStatus.PENDING
        ).exists():
            raise serializers.ValidationError(
                {'detail': 'You already have a pending clinic application.'}
            )
        attachment = attrs.get('attachment')
        if attachment is not None:
            try:
                validate_clinic_attachment(attachment)
            except InvalidClinicAttachment as exc:
                raise serializers.ValidationError({'attachment': str(exc)}) from exc
        return attrs

    def create(self, validated_data):
        return services.create_clinic_application(**validated_data)

    def get_has_attachment(self, application) -> bool:
        return bool(application.attachment_public_id)


class ClinicMembershipRequestSerializer(serializers.ModelSerializer):
    clinic_name = serializers.CharField(source='clinic.name', read_only=True)
    username = serializers.CharField(source='user.username', read_only=True)
    role = serializers.CharField(source='user.role', read_only=True)
    specialty_name = serializers.CharField(source='specialty.name', read_only=True, allow_null=True)

    class Meta:
        model = ClinicMembershipRequest
        fields = (
            'id',
            'clinic',
            'clinic_name',
            'username',
            'role',
            'specialty',
            'specialty_name',
            'status',
            'decision_note',
            'created_at',
        )
        read_only_fields = fields


class ClinicMembershipRequestCreateSerializer(serializers.Serializer):
    specialty = serializers.PrimaryKeyRelatedField(
        queryset=Specialty.objects.all(), required=False, allow_null=True
    )

    def validate(self, attrs):
        role = self.context['request'].user.role
        specialty = attrs.get('specialty')
        if role == User.Role.DOCTOR and specialty is None:
            raise serializers.ValidationError(
                {'specialty': 'Doctors must select a specialty.'}
            )
        if role == User.Role.SECRETARY and specialty is not None:
            raise serializers.ValidationError(
                {'specialty': 'Secretaries do not select a specialty.'}
            )
        if role not in (User.Role.DOCTOR, User.Role.SECRETARY):
            raise serializers.ValidationError(
                'Only doctors and secretaries can request clinic membership.'
            )
        return attrs


class ReviewDecisionSerializer(serializers.Serializer):
    decision = serializers.ChoiceField(
        choices=(ReviewStatus.APPROVED, ReviewStatus.REJECTED)
    )
    decision_note = serializers.CharField(required=False, allow_blank=True, max_length=2000)


class TicketBookingSerializer(serializers.Serializer):
    consultation_day = serializers.PrimaryKeyRelatedField(
        queryset=ConsultationDay.objects.filter(
            clinic__isnull=False,
            doctor__isnull=False,
        )
    )
    visit_reason = serializers.ChoiceField(choices=Ticket.VisitReason.choices)


class PatientTicketSerializer(serializers.ModelSerializer):
    specialty_name = serializers.CharField(source='specialty.name', read_only=True)
    clinic_name = serializers.CharField(
        source='consultation_day.clinic.name', read_only=True, allow_null=True
    )
    doctor_name = serializers.SerializerMethodField()
    queue_position = serializers.SerializerMethodField()

    class Meta:
        model = Ticket
        fields = (
            'id',
            'public_reference',
            'consultation_day',
            'clinic_name',
            'doctor_name',
            'specialty_name',
            'visit_reason',
            'daily_number',
            'queue_position',
            'status',
            'delay_minutes',
            'estimated_start_at',
            'created_at',
        )
        read_only_fields = fields

    def get_queue_position(self, ticket) -> Optional[int]:
        positions = self.context.get('queue_positions')
        if positions is not None:
            return positions.get(ticket.pk)
        return services.get_ticket_queue_position(ticket)

    def get_doctor_name(self, ticket) -> Optional[str]:
        doctor = ticket.consultation_day.doctor
        if doctor is None:
            return None
        return doctor.get_full_name() or doctor.username


class StaffQueueTicketSerializer(PatientTicketSerializer):
    patient_username = serializers.CharField(source='patient.username', read_only=True)

    class Meta(PatientTicketSerializer.Meta):
        fields = PatientTicketSerializer.Meta.fields + ('patient_username',)


class TicketDelaySerializer(serializers.Serializer):
    minutes = serializers.IntegerField(min_value=1, max_value=1440)