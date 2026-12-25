from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView

from medqueue.views import (
    AbsentTicketView,
    AccountPasswordChangeView,
    AccountProfilePhotoView,
    AccountProfileView,
    CallTicketView,
    ClinicApplicationAttachmentView,
    ClinicApplicationListCreateView,
    ClinicApplicationReviewView,
    ClinicDoctorListView,
    ClinicListView,
    ClinicMembershipRequestListCreateView,
    ClinicMembershipRequestReviewView,
    ClinicPhotoDeleteView,
    ClinicPhotoListCreateView,
    ClinicProfilePhotoView,
    CompleteTicketView,
    ConsultationDayListCreateView,
    DelayTicketView,
    MedQueueTokenObtainPairView,
    MyClinicMembershipListView,
    MyClinicMembershipRequestListView,
    OpenConsultationDayListView,
    PatientRegistrationView,
    PatientTicketDetailView,
    PatientTicketListCreateView,
    PatientTicketMedicalSharingView,
    SpecialtyListView,
    StaffQueueView,
    StartTicketView,
)

urlpatterns = [
    path('auth/register/', PatientRegistrationView.as_view(), name='patient-register'),
    path(
        'auth/token/', MedQueueTokenObtainPairView.as_view(), name='token_obtain_pair'
    ),
    path('auth/token/refresh/', TokenRefreshView.as_view(), name='token_refresh'),
    path('auth/me/', AccountProfileView.as_view(), name='account-profile'),
    path(
        'auth/me/photo/',
        AccountProfilePhotoView.as_view(),
        name='account-profile-photo',
    ),
    path(
        'auth/password/',
        AccountPasswordChangeView.as_view(),
        name='account-password-change',
    ),
    path('specialties/', SpecialtyListView.as_view(), name='specialty-list'),
    path('clinics/', ClinicListView.as_view(), name='clinic-list'),
    path(
        'clinics/<int:clinic_id>/profile-photo/',
        ClinicProfilePhotoView.as_view(),
        name='clinic-profile-photo',
    ),
    path(
        'clinics/<int:clinic_id>/photos/',
        ClinicPhotoListCreateView.as_view(),
        name='clinic-photo-list-create',
    ),
    path(
        'clinics/<int:clinic_id>/photos/<int:photo_id>/',
        ClinicPhotoDeleteView.as_view(),
        name='clinic-photo-delete',
    ),
    path(
        'clinics/mine/',
        MyClinicMembershipListView.as_view(),
        name='my-clinic-memberships',
    ),
    path(
        'clinic-membership-requests/mine/',
        MyClinicMembershipRequestListView.as_view(),
        name='my-clinic-membership-requests',
    ),
    path(
        'clinics/<int:clinic_id>/doctors/',
        ClinicDoctorListView.as_view(),
        name='clinic-doctor-list',
    ),
    path(
        'clinics/applications/',
        ClinicApplicationListCreateView.as_view(),
        name='clinic-application-list-create',
    ),
    path(
        'clinics/applications/<int:pk>/review/',
        ClinicApplicationReviewView.as_view(),
        name='clinic-application-review',
    ),
    path(
        'clinics/applications/<int:pk>/attachment/',
        ClinicApplicationAttachmentView.as_view(),
        name='clinic-application-attachment',
    ),
    path(
        'clinics/<int:clinic_id>/membership-requests/',
        ClinicMembershipRequestListCreateView.as_view(),
        name='clinic-membership-request-list-create',
    ),
    path(
        'clinic-membership-requests/<int:pk>/review/',
        ClinicMembershipRequestReviewView.as_view(),
        name='clinic-membership-request-review',
    ),
    path(
        'consultation-days/open/',
        OpenConsultationDayListView.as_view(),
        name='open-consultation-day-list',
    ),
    path(
        'consultation-days/',
        ConsultationDayListCreateView.as_view(),
        name='consultation-day-list-create',
    ),
    path(
        'consultation-days/<int:day_id>/queue/',
        StaffQueueView.as_view(),
        name='consultation-day-queue',
    ),
    path('tickets/', PatientTicketListCreateView.as_view(), name='ticket-list-create'),
    path('tickets/<int:pk>/', PatientTicketDetailView.as_view(), name='ticket-detail'),
    path(
        'tickets/<int:pk>/medical-sharing/',
        PatientTicketMedicalSharingView.as_view(),
        name='ticket-medical-sharing',
    ),
    path('tickets/<int:pk>/call/', CallTicketView.as_view(), name='ticket-call'),
    path('tickets/<int:pk>/start/', StartTicketView.as_view(), name='ticket-start'),
    path(
        'tickets/<int:pk>/complete/',
        CompleteTicketView.as_view(),
        name='ticket-complete',
    ),
    path('tickets/<int:pk>/absent/', AbsentTicketView.as_view(), name='ticket-absent'),
    path('tickets/<int:pk>/delay/', DelayTicketView.as_view(), name='ticket-delay'),
]
