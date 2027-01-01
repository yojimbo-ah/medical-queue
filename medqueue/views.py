from django.db import IntegrityError
from django.db.models import F, Q
from django.http import HttpResponseRedirect
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import status
from rest_framework.exceptions import APIException, NotFound, ValidationError
from rest_framework.generics import ListAPIView, ListCreateAPIView, RetrieveAPIView
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenObtainPairView

from medqueue import services
from medqueue.attachments import (
    CloudinaryUnavailable,
    InvalidClinicImage,
    InvalidProfilePhoto,
    clinic_application_attachment_url,
    delete_clinic_image,
    delete_profile_photo,
    upload_clinic_profile_photo,
    upload_profile_photo,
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
from medqueue.permissions import (
    IsDoctor,
    IsDoctorOrPlatformAdmin,
    IsMedQueueStaff,
    IsPatient,
    IsPlatformAdmin,
)
from medqueue.serializers import (
    AccountPasswordChangeSerializer,
    AccountProfileSerializer,
    ClinicApplicationSerializer,
    ClinicDoctorSerializer,
    ClinicImageUploadSerializer,
    ClinicMembershipRequestCreateSerializer,
    ClinicMembershipRequestSerializer,
    ClinicPhotoSerializer,
    ClinicSerializer,
    ConsultationDaySerializer,
    HealthSerializer,
    MedQueueTokenObtainPairSerializer,
    OpenConsultationDayFilterSerializer,
    OpenConsultationDaySerializer,
    PatientRegistrationSerializer,
    PatientTicketFilterSerializer,
    PatientTicketSerializer,
    ProfilePhotoUploadSerializer,
    ReviewDecisionSerializer,
    SpecialtySerializer,
    StaffClinicMembershipSerializer,
    StaffQueueTicketSerializer,
    TicketBookingSerializer,
    TicketDelaySerializer,
    TicketMedicalSharingSerializer,
)
from medqueue.services import (
    ClinicGalleryFull,
    ClinicStaffRequired,
    ClinicWorkflowConflict,
    ConsultationDayClosed,
    InvalidTicketTransition,
)


class MedQueueTokenObtainPairView(TokenObtainPairView):
    serializer_class = MedQueueTokenObtainPairSerializer


class PatientRegistrationView(APIView):
    permission_classes = (AllowAny,)
    serializer_class = PatientRegistrationSerializer

    def post(self, request):
        serializer = PatientRegistrationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            user = serializer.save()
        except IntegrityError as exc:
            raise ValidationError(
                {'email': 'An account with this email address already exists.'}
            ) from exc

        refresh = MedQueueTokenObtainPairSerializer.get_token(user)
        return Response(
            {
                'refresh': str(refresh),
                'access': str(refresh.access_token),
                'user': AccountProfileSerializer(user).data,
            },
            status=status.HTTP_201_CREATED,
        )


class AccountProfileView(APIView):
    permission_classes = (IsAuthenticated,)
    serializer_class = AccountProfileSerializer

    def get(self, request):
        return Response(AccountProfileSerializer(request.user).data)

    def patch(self, request):
        serializer = AccountProfileSerializer(
            request.user, data=request.data, partial=True
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class AccountProfilePhotoView(APIView):
    permission_classes = (IsAuthenticated,)
    parser_classes = (MultiPartParser, FormParser)
    serializer_class = ProfilePhotoUploadSerializer

    def post(self, request):
        uploaded_file = request.FILES.get('photo')
        if uploaded_file is None:
            raise ValidationError({'photo': 'Choose a JPEG, PNG, or WebP image.'})
        try:
            new_public_id = upload_profile_photo(uploaded_file)
        except InvalidProfilePhoto as exc:
            raise ValidationError({'photo': str(exc)}) from exc
        except CloudinaryUnavailable as exc:
            raise AttachmentServiceUnavailable() from exc

        previous_public_id = request.user.profile_photo_public_id
        request.user.profile_photo_public_id = new_public_id
        request.user.save(update_fields=('profile_photo_public_id',))
        if previous_public_id:
            try:
                delete_profile_photo(previous_public_id)
            except CloudinaryUnavailable:
                pass
        return Response(AccountProfileSerializer(request.user).data)

    def delete(self, request):
        public_id = request.user.profile_photo_public_id
        try:
            delete_profile_photo(public_id)
        except CloudinaryUnavailable as exc:
            raise AttachmentServiceUnavailable() from exc
        request.user.profile_photo_public_id = ''
        request.user.save(update_fields=('profile_photo_public_id',))
        return Response(AccountProfileSerializer(request.user).data)


class AccountPasswordChangeView(APIView):
    permission_classes = (IsAuthenticated,)
    serializer_class = AccountPasswordChangeSerializer

    def post(self, request):
        serializer = AccountPasswordChangeSerializer(
            data=request.data, context={'request': request}
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(status=status.HTTP_204_NO_CONTENT)


class HealthView(APIView):
    permission_classes = (AllowAny,)

    @extend_schema(responses=HealthSerializer)
    def get(self, request):
        return Response({'status': 'ok'})


class SpecialtyListView(ListAPIView):
    queryset = Specialty.objects.all()
    serializer_class = SpecialtySerializer
    permission_classes = (AllowAny,)


class ClinicConflict(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = 'The requested clinic action conflicts with its current state.'
    default_code = 'clinic_conflict'


class AttachmentServiceUnavailable(APIException):
    status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    default_detail = 'The attachment service is temporarily unavailable.'
    default_code = 'attachment_service_unavailable'


class ClinicListView(ListAPIView):
    serializer_class = ClinicSerializer
    permission_classes = (AllowAny,)

    def get_queryset(self):
        queryset = Clinic.objects.filter(is_active=True).prefetch_related('photos')
        search = self.request.query_params.get('search', '').strip()
        if search:
            queryset = queryset.filter(
                Q(name__icontains=search)
                | Q(city__icontains=search)
                | Q(address__icontains=search)
            )
        return queryset


def get_active_clinic_for_member(clinic_id, user):
    clinic = get_object_or_404(Clinic.objects.filter(is_active=True), pk=clinic_id)
    if not services.is_clinic_staff(user, clinic):
        raise NotFound()
    return clinic


class ClinicProfilePhotoView(APIView):
    permission_classes = (IsMedQueueStaff,)
    parser_classes = (MultiPartParser, FormParser)
    serializer_class = ClinicImageUploadSerializer

    @extend_schema(request=ClinicImageUploadSerializer, responses=ClinicSerializer)
    def post(self, request, clinic_id):
        clinic = get_active_clinic_for_member(clinic_id, request.user)
        serializer = ClinicImageUploadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            public_id = upload_clinic_profile_photo(
                serializer.validated_data['photo'], clinic.pk
            )
        except InvalidClinicImage as exc:
            raise ValidationError({'photo': str(exc)}) from exc
        except CloudinaryUnavailable as exc:
            raise AttachmentServiceUnavailable() from exc

        previous_public_id = clinic.profile_photo_public_id
        clinic.profile_photo_public_id = public_id
        clinic.save(update_fields=('profile_photo_public_id',))
        if previous_public_id:
            try:
                delete_clinic_image(previous_public_id)
            except CloudinaryUnavailable:
                pass
        return Response(ClinicSerializer(clinic).data)

    @extend_schema(request=None, responses=ClinicSerializer)
    def delete(self, request, clinic_id):
        clinic = get_active_clinic_for_member(clinic_id, request.user)
        try:
            delete_clinic_image(clinic.profile_photo_public_id)
        except CloudinaryUnavailable as exc:
            raise AttachmentServiceUnavailable() from exc
        clinic.profile_photo_public_id = ''
        clinic.save(update_fields=('profile_photo_public_id',))
        return Response(ClinicSerializer(clinic).data)


class ClinicPhotoListCreateView(APIView):
    parser_classes = (MultiPartParser, FormParser)
    serializer_class = ClinicImageUploadSerializer

    def get_permissions(self):
        permission_class = (
            AllowAny
            if self.request.method in ('GET', 'HEAD', 'OPTIONS')
            else IsMedQueueStaff
        )
        return [permission_class()]

    @extend_schema(responses=ClinicPhotoSerializer(many=True))
    def get(self, request, clinic_id):
        clinic = get_object_or_404(Clinic.objects.filter(is_active=True), pk=clinic_id)
        return Response(ClinicPhotoSerializer(clinic.photos.all(), many=True).data)

    @extend_schema(
        request=ClinicImageUploadSerializer,
        responses={201: ClinicPhotoSerializer},
    )
    def post(self, request, clinic_id):
        clinic = get_active_clinic_for_member(clinic_id, request.user)
        serializer = ClinicImageUploadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            photo = services.add_clinic_gallery_photo(
                clinic=clinic,
                uploaded_file=serializer.validated_data['photo'],
            )
        except InvalidClinicImage as exc:
            raise ValidationError({'photo': str(exc)}) from exc
        except ClinicGalleryFull as exc:
            raise ClinicConflict(
                'A clinic gallery can contain at most 8 photos.'
            ) from exc
        except CloudinaryUnavailable as exc:
            raise AttachmentServiceUnavailable() from exc
        return Response(
            ClinicPhotoSerializer(photo).data, status=status.HTTP_201_CREATED
        )


class ClinicPhotoDeleteView(APIView):
    permission_classes = (IsMedQueueStaff,)

    @extend_schema(request=None, responses={204: None})
    def delete(self, request, clinic_id, photo_id):
        clinic = get_active_clinic_for_member(clinic_id, request.user)
        photo = get_object_or_404(ClinicPhoto, clinic=clinic, pk=photo_id)
        try:
            delete_clinic_image(photo.public_id)
        except CloudinaryUnavailable as exc:
            raise AttachmentServiceUnavailable() from exc
        photo.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class ClinicDoctorListView(ListAPIView):
    serializer_class = ClinicDoctorSerializer
    permission_classes = (AllowAny,)

    def get_queryset(self):
        clinic = get_object_or_404(
            Clinic.objects.filter(is_active=True), pk=self.kwargs['clinic_id']
        )
        queryset = ClinicMembership.objects.filter(
            clinic=clinic,
            is_active=True,
            user__role=User.Role.DOCTOR,
            user__is_active=True,
            specialty__isnull=False,
        ).select_related('user', 'specialty')
        search = self.request.query_params.get('search', '').strip()
        if search:
            queryset = queryset.filter(
                Q(user__first_name__icontains=search)
                | Q(user__last_name__icontains=search)
                | Q(user__username__icontains=search)
                | Q(specialty__name__icontains=search)
            )
        return queryset


class ClinicApplicationListCreateView(ListCreateAPIView):
    serializer_class = ClinicApplicationSerializer
    permission_classes = (IsDoctor,)

    def get_permissions(self):
        if self.request.method == 'GET':
            return [IsDoctorOrPlatformAdmin()]
        return [permission() for permission in self.permission_classes]

    def get_queryset(self):
        if self.request.user.is_superuser:
            queryset = ClinicApplication.objects.all()
        else:
            queryset = ClinicApplication.objects.filter(applicant=self.request.user)
        queryset = queryset.select_related('applicant', 'specialty', 'reviewed_by')
        status_filter = self.request.query_params.get('status')
        if status_filter:
            if status_filter not in ReviewStatus.values:
                raise ValidationError({'status': 'Select a valid application status.'})
            queryset = queryset.filter(status=status_filter)
        return queryset

    def perform_create(self, serializer):
        try:
            serializer.save(applicant=self.request.user)
        except ClinicWorkflowConflict as exc:
            raise ClinicConflict(str(exc)) from exc
        except CloudinaryUnavailable as exc:
            raise AttachmentServiceUnavailable(str(exc)) from exc


class MyClinicMembershipListView(ListAPIView):
    serializer_class = StaffClinicMembershipSerializer
    permission_classes = (IsMedQueueStaff,)

    def get_queryset(self):
        return ClinicMembership.objects.filter(
            user=self.request.user,
            is_active=True,
            clinic__is_active=True,
        ).select_related('clinic', 'specialty', 'user')


class MyClinicMembershipRequestListView(ListAPIView):
    serializer_class = ClinicMembershipRequestSerializer
    permission_classes = (IsMedQueueStaff,)

    def get_queryset(self):
        return ClinicMembershipRequest.objects.filter(
            user=self.request.user
        ).select_related('clinic', 'user', 'specialty')


class ClinicApplicationReviewView(APIView):
    permission_classes = (IsPlatformAdmin,)
    serializer_class = ReviewDecisionSerializer

    @extend_schema(
        request=ReviewDecisionSerializer, responses=ClinicApplicationSerializer
    )
    def post(self, request, pk):
        serializer = ReviewDecisionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            application = services.review_clinic_application(
                application_id=pk,
                reviewer=request.user,
                decision=serializer.validated_data['decision'],
                decision_note=serializer.validated_data.get('decision_note', ''),
            )
        except ClinicApplication.DoesNotExist as exc:
            raise NotFound() from exc
        except ClinicWorkflowConflict as exc:
            raise ClinicConflict(str(exc)) from exc
        return Response(ClinicApplicationSerializer(application).data)


class ClinicApplicationAttachmentView(APIView):
    permission_classes = (IsPlatformAdmin,)
    serializer_class = ClinicApplicationSerializer

    @extend_schema(
        request=None,
        responses={
            302: OpenApiResponse(
                description='Redirect to a temporary private download URL.'
            )
        },
    )
    def get(self, request, pk):
        application = get_object_or_404(ClinicApplication, pk=pk)
        if not application.attachment_public_id:
            raise NotFound()
        try:
            url = clinic_application_attachment_url(application)
        except CloudinaryUnavailable as exc:
            raise AttachmentServiceUnavailable(str(exc)) from exc
        response = HttpResponseRedirect(url)
        response['Cache-Control'] = 'no-store'
        return response


class ClinicMembershipRequestListCreateView(ListCreateAPIView):
    permission_classes = (IsMedQueueStaff,)

    def get_serializer_class(self):
        if self.request.method == 'POST':
            return ClinicMembershipRequestCreateSerializer
        return ClinicMembershipRequestSerializer

    def get_clinic(self):
        return get_object_or_404(
            Clinic.objects.filter(is_active=True), pk=self.kwargs['clinic_id']
        )

    def get_queryset(self):
        clinic = self.get_clinic()
        if not services.is_clinic_staff(self.request.user, clinic):
            raise NotFound()
        return ClinicMembershipRequest.objects.filter(clinic=clinic).select_related(
            'clinic', 'user', 'specialty'
        )

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            membership_request = services.create_membership_request(
                clinic=self.get_clinic(),
                user=request.user,
                specialty=serializer.validated_data.get('specialty'),
            )
        except ClinicWorkflowConflict as exc:
            raise ClinicConflict(str(exc)) from exc
        return Response(
            ClinicMembershipRequestSerializer(membership_request).data,
            status=status.HTTP_201_CREATED,
        )


class ClinicMembershipRequestReviewView(APIView):
    permission_classes = (IsMedQueueStaff,)
    serializer_class = ReviewDecisionSerializer

    @extend_schema(
        request=ReviewDecisionSerializer,
        responses=ClinicMembershipRequestSerializer,
    )
    def post(self, request, pk):
        serializer = ReviewDecisionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            membership_request = services.review_membership_request(
                request_id=pk,
                reviewer=request.user,
                decision=serializer.validated_data['decision'],
                decision_note=serializer.validated_data.get('decision_note', ''),
            )
        except ClinicMembershipRequest.DoesNotExist as exc:
            raise NotFound() from exc
        except ClinicStaffRequired as exc:
            raise NotFound() from exc
        except ClinicWorkflowConflict as exc:
            raise ClinicConflict(str(exc)) from exc
        return Response(ClinicMembershipRequestSerializer(membership_request).data)


class ConsultationDayListCreateView(ListCreateAPIView):
    serializer_class = ConsultationDaySerializer
    permission_classes = (IsMedQueueStaff,)

    def get_queryset(self):
        return services.staff_consultation_days(self.request.user).select_related(
            'assigned_staff', 'clinic', 'doctor'
        )

    def perform_create(self, serializer):
        try:
            serializer.save()
        except ClinicWorkflowConflict as exc:
            raise ClinicConflict(str(exc)) from exc
        except ClinicStaffRequired as exc:
            raise NotFound() from exc


class OpenConsultationDayListView(ListAPIView):
    serializer_class = OpenConsultationDaySerializer
    permission_classes = (AllowAny,)

    def get_queryset(self):
        filters = OpenConsultationDayFilterSerializer(data=self.request.query_params)
        filters.is_valid(raise_exception=True)
        queryset = (
            ConsultationDay.objects.filter(
                date=timezone.localdate(),
                is_open=True,
                clinic__is_active=True,
                doctor__isnull=False,
                doctor__is_active=True,
                doctor__clinic_memberships__clinic_id=F('clinic_id'),
                doctor__clinic_memberships__is_active=True,
            )
            .select_related('clinic', 'doctor')
            .order_by('date')
        )
        clinic_id = filters.validated_data.get('clinic')
        doctor_id = filters.validated_data.get('doctor')
        if clinic_id:
            queryset = queryset.filter(clinic_id=clinic_id)
        if doctor_id:
            queryset = queryset.filter(doctor_id=doctor_id)
        return queryset.distinct()


class TicketConflict(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = 'The requested ticket action conflicts with its current state.'
    default_code = 'ticket_conflict'


class PatientTicketListCreateView(ListCreateAPIView):
    permission_classes = (IsPatient,)

    def get_queryset(self):
        queryset = (
            Ticket.objects.filter(patient=self.request.user)
            .select_related(
                'consultation_day',
                'consultation_day__clinic',
                'consultation_day__doctor',
                'specialty',
            )
            .order_by('-consultation_day__date', '-created_at', '-pk')
        )
        filters = PatientTicketFilterSerializer(data=self.request.query_params)
        filters.is_valid(raise_exception=True)
        values = filters.validated_data
        if values.get('status'):
            queryset = queryset.filter(status=values['status'])
        if values.get('date_from'):
            queryset = queryset.filter(consultation_day__date__gte=values['date_from'])
        if values.get('date_to'):
            queryset = queryset.filter(consultation_day__date__lte=values['date_to'])
        doctor_query = values.get('doctor', '').strip()
        if doctor_query:
            for term in doctor_query.split():
                queryset = queryset.filter(
                    Q(consultation_day__doctor__first_name__icontains=term)
                    | Q(consultation_day__doctor__last_name__icontains=term)
                    | Q(consultation_day__doctor__username__icontains=term)
                )
        return queryset.distinct()

    def get_serializer_class(self):
        if self.request.method == 'POST':
            return TicketBookingSerializer
        return PatientTicketSerializer

    @extend_schema(
        parameters=[PatientTicketFilterSerializer],
        responses=PatientTicketSerializer(many=True),
    )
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
                visit_reason=booking['visit_reason'],
                share_medical_conditions=booking['share_medical_conditions'],
            )
        except ConsultationDayClosed as exc:
            raise TicketConflict(str(exc)) from exc
        except ClinicWorkflowConflict as exc:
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
            'consultation_day',
            'consultation_day__clinic',
            'consultation_day__doctor',
            'specialty',
        )


class PatientTicketMedicalSharingView(APIView):
    permission_classes = (IsPatient,)
    serializer_class = TicketMedicalSharingSerializer

    def patch(self, request, pk):
        ticket = get_object_or_404(Ticket, pk=pk, patient=request.user)
        if ticket.status in (Ticket.Status.TERMINE, Ticket.Status.ABSENT):
            raise TicketConflict(
                'Medical sharing cannot be changed for a finalized ticket.'
            )
        serializer = TicketMedicalSharingSerializer(
            data=request.data, context={'request': request}
        )
        serializer.is_valid(raise_exception=True)
        ticket.share_medical_conditions = serializer.validated_data[
            'share_medical_conditions'
        ]
        ticket.save(update_fields=('share_medical_conditions',))
        return Response(PatientTicketSerializer(ticket).data)


class StaffQueueView(APIView):
    permission_classes = (IsMedQueueStaff,)
    serializer_class = StaffQueueTicketSerializer

    @extend_schema(responses=StaffQueueTicketSerializer(many=True))
    def get(self, request, day_id):
        try:
            consultation_day = services.get_staff_consultation_day(
                day_id=day_id, staff_user=request.user
            )
        except ConsultationDay.DoesNotExist as exc:
            raise NotFound() from exc
        tickets = services.get_day_queue(consultation_day)
        context = {
            'queue_positions': services.get_ticket_queue_positions(tickets),
            'requester': request.user,
        }
        return Response(
            StaffQueueTicketSerializer(tickets, many=True, context=context).data
        )


class StaffTicketActionView(APIView):
    permission_classes = (IsMedQueueStaff,)
    serializer_class = StaffQueueTicketSerializer
    action_service = None

    @extend_schema(request=None, responses=StaffQueueTicketSerializer)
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
    serializer_class = TicketDelaySerializer

    @extend_schema(
        request=TicketDelaySerializer,
        responses=StaffQueueTicketSerializer,
    )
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
