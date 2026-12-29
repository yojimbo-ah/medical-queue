import hashlib
from typing import Optional

from django.contrib.auth import password_validation
from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils import timezone
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from medqueue import services
from medqueue.attachments import (
    InvalidClinicAttachment,
    InvalidClinicImage,
    clinic_image_url,
    profile_photo_url,
    validate_clinic_attachment,
    validate_clinic_image,
)
from medqueue.models import (
    Clinic,
    ClinicApplication,
    ClinicMembership,
    ClinicMembershipRequest,
    ClinicPhoto,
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

    def validate(self, attrs):
        identifier = attrs.get(self.username_field, '').strip()
        if '@' in identifier:
            username = (
                User.objects.filter(email__iexact=identifier)
                .values_list('username', flat=True)
                .first()
            )
            attrs[self.username_field] = username or identifier
        return super().validate(attrs)


class PatientRegistrationSerializer(serializers.Serializer):
    email = serializers.EmailField(max_length=254)
    password = serializers.CharField(
        write_only=True, min_length=8, trim_whitespace=False
    )
    first_name = serializers.CharField(max_length=150, required=False, allow_blank=True)
    last_name = serializers.CharField(max_length=150, required=False, allow_blank=True)

    def validate_email(self, value):
        email = value.strip().casefold()
        if User.objects.filter(email__iexact=email).exists():
            raise serializers.ValidationError(
                'An account with this email address already exists.'
            )
        return email

    def validate(self, attrs):
        candidate = User(
            username=self.username_for_email(attrs['email']),
            email=attrs['email'],
            first_name=attrs.get('first_name', ''),
            last_name=attrs.get('last_name', ''),
        )
        try:
            password_validation.validate_password(attrs['password'], candidate)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({'password': exc.messages}) from exc
        return attrs

    def create(self, validated_data):
        return User.objects.create_user(
            username=self.username_for_email(validated_data['email']),
            email=validated_data['email'],
            password=validated_data['password'],
            first_name=validated_data.get('first_name', ''),
            last_name=validated_data.get('last_name', ''),
            role=User.Role.PATIENT,
        )

    @staticmethod
    def username_for_email(email):
        digest = hashlib.sha256(email.encode('utf-8')).hexdigest()
        return f'patient_{digest}'


class SpecialtySerializer(serializers.ModelSerializer):
    class Meta:
        model = Specialty
        fields = ('id', 'name', 'average_duration_minutes')


class HealthSerializer(serializers.Serializer):
    status = serializers.CharField()


class AccountProfileSerializer(serializers.ModelSerializer):
    profile_photo_url = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = (
            'id',
            'username',
            'first_name',
            'last_name',
            'email',
            'role',
            'date_of_birth',
            'phone_number',
            'medical_conditions',
            'profile_photo_url',
        )
        read_only_fields = ('id', 'username', 'role')

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_profile_photo_url(self, user):
        return profile_photo_url(user.profile_photo_public_id)

    def validate_date_of_birth(self, value):
        if value and value > timezone.localdate():
            raise serializers.ValidationError(
                'The date of birth cannot be in the future.'
            )
        return value

    def validate_email(self, value):
        email = value.strip().casefold()
        duplicates = User.objects.filter(email__iexact=email).exclude(
            pk=self.instance.pk
        )
        if email and duplicates.exists():
            raise serializers.ValidationError(
                'An account with this email address already exists.'
            )
        return email


class AccountPasswordChangeSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True, trim_whitespace=False)
    new_password = serializers.CharField(
        write_only=True, min_length=8, trim_whitespace=False
    )

    def validate_current_password(self, value):
        if not self.context['request'].user.check_password(value):
            raise serializers.ValidationError('The current password is incorrect.')
        return value

    def validate_new_password(self, value):
        try:
            password_validation.validate_password(value, self.context['request'].user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages) from exc
        return value

    def save(self, **kwargs):
        user = self.context['request'].user
        user.set_password(self.validated_data['new_password'])
        user.save(update_fields=('password',))
        return user


class ProfilePhotoUploadSerializer(serializers.Serializer):
    photo = serializers.FileField()


class ConsultationDaySerializer(serializers.ModelSerializer):
    assigned_staff = serializers.PrimaryKeyRelatedField(read_only=True)
    clinic_name = serializers.CharField(
        source='clinic.name', read_only=True, allow_null=True
    )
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
        return (
            consultation_day.doctor.get_full_name() or consultation_day.doctor.username
        )


class OpenConsultationDayFilterSerializer(serializers.Serializer):
    clinic = serializers.IntegerField(min_value=1, required=False)
    doctor = serializers.IntegerField(min_value=1, required=False)


class ClinicPhotoSerializer(serializers.ModelSerializer):
    image_url = serializers.SerializerMethodField()

    class Meta:
        model = ClinicPhoto
        fields = ('id', 'image_url', 'created_at')
        read_only_fields = fields

    def get_image_url(self, photo) -> Optional[str]:
        return clinic_image_url(photo.public_id)


class ClinicImageUploadSerializer(serializers.Serializer):
    photo = serializers.FileField()

    def validate_photo(self, uploaded_file):
        try:
            validate_clinic_image(uploaded_file)
        except InvalidClinicImage as exc:
            raise serializers.ValidationError(str(exc)) from exc
        return uploaded_file


class ClinicSerializer(serializers.ModelSerializer):
    profile_photo_url = serializers.SerializerMethodField()
    photos = ClinicPhotoSerializer(many=True, read_only=True)

    class Meta:
        model = Clinic
        fields = ('id', 'name', 'address', 'city', 'profile_photo_url', 'photos')
        read_only_fields = fields

    def get_profile_photo_url(self, clinic) -> Optional[str]:
        return clinic_image_url(clinic.profile_photo_public_id)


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
        fields = (
            'clinic',
            'clinic_name',
            'city',
            'role',
            'specialty',
            'specialty_name',
        )
        read_only_fields = fields


class ClinicApplicationSerializer(serializers.ModelSerializer):
    applicant_username = serializers.CharField(
        source='applicant.username', read_only=True
    )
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
            raise serializers.ValidationError(
                'Only doctors can apply to open a clinic.'
            )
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
    specialty_name = serializers.CharField(
        source='specialty.name', read_only=True, allow_null=True
    )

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
    decision_note = serializers.CharField(
        required=False, allow_blank=True, max_length=2000
    )


class TicketMedicalSharingValidationMixin:
    def validate(self, attrs):
        if attrs.get('share_medical_conditions'):
            request = self.context.get('request')
            user = getattr(request, 'user', None)
            medical_conditions = getattr(user, 'medical_conditions', '')
            if not medical_conditions.strip():
                raise serializers.ValidationError(
                    {
                        'share_medical_conditions': (
                            'Add medical-condition notes in your profile before sharing them.'
                        )
                    }
                )
        return attrs


class TicketBookingSerializer(
    TicketMedicalSharingValidationMixin, serializers.Serializer
):
    consultation_day = serializers.PrimaryKeyRelatedField(
        queryset=ConsultationDay.objects.filter(
            clinic__isnull=False,
            doctor__isnull=False,
        )
    )
    visit_reason = serializers.ChoiceField(choices=Ticket.VisitReason.choices)
    share_medical_conditions = serializers.BooleanField(required=False, default=False)


class TicketMedicalSharingSerializer(
    TicketMedicalSharingValidationMixin, serializers.Serializer
):
    share_medical_conditions = serializers.BooleanField()


class PatientTicketFilterSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=Ticket.Status.choices, required=False)
    date_from = serializers.DateField(required=False)
    date_to = serializers.DateField(required=False)
    doctor = serializers.CharField(
        required=False, allow_blank=True, max_length=100, trim_whitespace=True
    )

    def validate(self, attrs):
        date_from = attrs.get('date_from')
        date_to = attrs.get('date_to')
        if date_from and date_to and date_from > date_to:
            raise serializers.ValidationError(
                {'date_to': 'The end date must be on or after the start date.'}
            )
        return attrs


class PatientTicketSerializer(serializers.ModelSerializer):
    specialty_name = serializers.CharField(source='specialty.name', read_only=True)
    consultation_date = serializers.DateField(
        source='consultation_day.date', read_only=True
    )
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
            'consultation_date',
            'clinic_name',
            'doctor_name',
            'specialty_name',
            'visit_reason',
            'daily_number',
            'queue_position',
            'status',
            'delay_minutes',
            'share_medical_conditions',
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
    shared_medical_conditions = serializers.SerializerMethodField()

    class Meta(PatientTicketSerializer.Meta):
        fields = tuple(
            field
            for field in PatientTicketSerializer.Meta.fields
            if field != 'share_medical_conditions'
        ) + (
            'patient_username',
            'shared_medical_conditions',
        )

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_shared_medical_conditions(self, ticket):
        requester = self.context.get('requester')
        if (
            ticket.share_medical_conditions
            and requester is not None
            and requester.role == User.Role.DOCTOR
            and requester.pk == ticket.consultation_day.doctor_id
        ):
            return ticket.patient.medical_conditions
        return None


class TicketDelaySerializer(serializers.Serializer):
    minutes = serializers.IntegerField(min_value=1, max_value=1440)
