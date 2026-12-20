from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import APIException, NotFound
from rest_framework.generics import ListAPIView, ListCreateAPIView, RetrieveAPIView
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework_simplejwt.views import TokenObtainPairView
from rest_framework.views import APIView

from medqueue import services
from medqueue.models import ConsultationDay, Specialty, Ticket
from medqueue.permissions import IsMedQueueStaff, IsPatient
from medqueue.serializers import (
    ConsultationDaySerializer,
    MedQueueTokenObtainPairSerializer,
    OpenConsultationDaySerializer,
    PatientTicketSerializer,
    SpecialtySerializer,
    StaffQueueTicketSerializer,
    TicketBookingSerializer,
    TicketDelaySerializer,
)
from medqueue.services import ConsultationDayClosed, InvalidTicketTransition


class MedQueueTokenObtainPairView(TokenObtainPairView):
    serializer_class = MedQueueTokenObtainPairSerializer


class SpecialtyListView(ListAPIView):
    queryset = Specialty.objects.all()
    serializer_class = SpecialtySerializer
    permission_classes = (AllowAny,)


class ConsultationDayListCreateView(ListCreateAPIView):
    serializer_class = ConsultationDaySerializer
    permission_classes = (IsMedQueueStaff,)

    def get_queryset(self):
        return ConsultationDay.objects.filter(assigned_staff=self.request.user).select_related(
            'assigned_staff'
        )

    def perform_create(self, serializer):
        serializer.save(assigned_staff=self.request.user)


class OpenConsultationDayListView(ListAPIView):
    serializer_class = OpenConsultationDaySerializer
    permission_classes = (AllowAny,)

    def get_queryset(self):
        return ConsultationDay.objects.filter(
            date=timezone.localdate(), is_open=True
        ).order_by('date')


class TicketConflict(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = 'The requested ticket action conflicts with its current state.'
    default_code = 'ticket_conflict'


class PatientTicketListCreateView(ListCreateAPIView):
    permission_classes = (IsPatient,)

    def get_queryset(self):
        return Ticket.objects.filter(patient=self.request.user).select_related(
            'consultation_day', 'specialty'
        )

    def get_serializer_class(self):
        if self.request.method == 'POST':
            return TicketBookingSerializer
        return PatientTicketSerializer

    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(queryset)
        tickets = page if page is not None else queryset
        context = self.get_serializer_context()
        context['queue_positions'] = services.get_ticket_queue_positions(tickets)
        serializer = self.get_serializer(tickets, many=True, context=context)
        if page is not None:
            return self.get_paginated_response(serializer.data)
        return Response(serializer.data)

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        booking = serializer.validated_data
        try:
            ticket = services.book_ticket(
                patient=request.user,
                consultation_day_id=booking['consultation_day'].pk,
                specialty=booking['specialty'],
                visit_reason=booking['visit_reason'],
            )
        except ConsultationDayClosed as exc:
            raise TicketConflict(str(exc)) from exc
        return Response(
            PatientTicketSerializer(ticket).data,
            status=status.HTTP_201_CREATED,
        )


class PatientTicketDetailView(RetrieveAPIView):
    permission_classes = (IsPatient,)
    serializer_class = PatientTicketSerializer

    def get_queryset(self):
        return Ticket.objects.filter(patient=self.request.user).select_related(
            'consultation_day', 'specialty'
        )

class StaffQueueView(APIView):
    permission_classes = (IsMedQueueStaff,)

    def get(self, request, day_id):
        try:
            consultation_day = ConsultationDay.objects.get(
                pk=day_id, assigned_staff=request.user
            )
        except ConsultationDay.DoesNotExist as exc:
            raise NotFound() from exc
        tickets = services.get_day_queue(consultation_day)
        context = {'queue_positions': services.get_ticket_queue_positions(tickets)}
        return Response(
            StaffQueueTicketSerializer(tickets, many=True, context=context).data
        )


class StaffTicketActionView(APIView):
    permission_classes = (IsMedQueueStaff,)
    action_service = None

    def post(self, request, pk):
        try:
            ticket = self.action_service(ticket_id=pk, staff_user=request.user)
        except Ticket.DoesNotExist as exc:
            raise NotFound() from exc
        except InvalidTicketTransition as exc:
            raise TicketConflict(str(exc)) from exc
        return Response(StaffQueueTicketSerializer(ticket).data)


class CallTicketView(StaffTicketActionView):
    action_service = staticmethod(services.call_ticket)


class StartTicketView(StaffTicketActionView):
    action_service = staticmethod(services.start_ticket)


class CompleteTicketView(StaffTicketActionView):
    action_service = staticmethod(services.complete_ticket)


class AbsentTicketView(StaffTicketActionView):
    action_service = staticmethod(services.mark_absent)


class DelayTicketView(APIView):
    permission_classes = (IsMedQueueStaff,)

    def post(self, request, pk):
        serializer = TicketDelaySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            ticket = services.add_ticket_delay(
                ticket_id=pk,
                staff_user=request.user,
                minutes=serializer.validated_data['minutes'],
            )
        except Ticket.DoesNotExist as exc:
            raise NotFound() from exc
        except InvalidTicketTransition as exc:
            raise TicketConflict(str(exc)) from exc
        return Response(StaffQueueTicketSerializer(ticket).data)