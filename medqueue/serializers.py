from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from medqueue import services
from medqueue.models import ConsultationDay, Specialty, Ticket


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


class ConsultationDaySerializer(serializers.ModelSerializer):
    assigned_staff = serializers.PrimaryKeyRelatedField(read_only=True)

    class Meta:
        model = ConsultationDay
        fields = ('id', 'assigned_staff', 'date', 'is_open', 'created_at')
        read_only_fields = ('id', 'assigned_staff', 'created_at')


class OpenConsultationDaySerializer(serializers.ModelSerializer):
    class Meta:
        model = ConsultationDay
        fields = ('id', 'date')
        read_only_fields = fields


class TicketBookingSerializer(serializers.Serializer):
    consultation_day = serializers.PrimaryKeyRelatedField(
        queryset=ConsultationDay.objects.all()
    )
    specialty = serializers.PrimaryKeyRelatedField(queryset=Specialty.objects.all())
    visit_reason = serializers.ChoiceField(choices=Ticket.VisitReason.choices)


class PatientTicketSerializer(serializers.ModelSerializer):
    specialty_name = serializers.CharField(source='specialty.name', read_only=True)
    queue_position = serializers.SerializerMethodField()

    class Meta:
        model = Ticket
        fields = (
            'id',
            'public_reference',
            'consultation_day',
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

    def get_queue_position(self, ticket):
        positions = self.context.get('queue_positions')
        if positions is not None:
            return positions.get(ticket.pk)
        return services.get_ticket_queue_position(ticket)


class StaffQueueTicketSerializer(PatientTicketSerializer):
    patient_username = serializers.CharField(source='patient.username', read_only=True)

    class Meta(PatientTicketSerializer.Meta):
        fields = PatientTicketSerializer.Meta.fields + ('patient_username',)


class TicketDelaySerializer(serializers.Serializer):
    minutes = serializers.IntegerField(min_value=1, max_value=1440)