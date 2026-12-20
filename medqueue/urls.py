from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView

from medqueue.views import (
    AbsentTicketView,
    CallTicketView,
    CompleteTicketView,
    ConsultationDayListCreateView,
    DelayTicketView,
    MedQueueTokenObtainPairView,
    OpenConsultationDayListView,
    PatientTicketDetailView,
    PatientTicketListCreateView,
    SpecialtyListView,
    StaffQueueView,
    StartTicketView,
)

urlpatterns = [
    path('auth/token/', MedQueueTokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('auth/token/refresh/', TokenRefreshView.as_view(), name='token_refresh'),
    path('specialties/', SpecialtyListView.as_view(), name='specialty-list'),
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
    path('tickets/<int:pk>/call/', CallTicketView.as_view(), name='ticket-call'),
    path('tickets/<int:pk>/start/', StartTicketView.as_view(), name='ticket-start'),
    path('tickets/<int:pk>/complete/', CompleteTicketView.as_view(), name='ticket-complete'),
    path('tickets/<int:pk>/absent/', AbsentTicketView.as_view(), name='ticket-absent'),
    path('tickets/<int:pk>/delay/', DelayTicketView.as_view(), name='ticket-delay'),
]