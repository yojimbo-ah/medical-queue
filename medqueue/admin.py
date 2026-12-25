from django.contrib import admin, messages
from django.contrib.auth.admin import UserAdmin
from django.urls import reverse
from django.utils.html import format_html

from medqueue import services
from medqueue.models import (
    Clinic,
    ClinicApplication,
    ConsultationDay,
    ReviewStatus,
    Specialty,
    Ticket,
    User,
)


@admin.register(User)
class MedQueueUserAdmin(UserAdmin):
    fieldsets = UserAdmin.fieldsets + (('MedQueue role', {'fields': ('role',)}),)
    add_fieldsets = UserAdmin.add_fieldsets + (
        ('MedQueue role', {'fields': ('role',)}),
    )
    list_display = ('username', 'email', 'role', 'is_staff')
    list_filter = ('role', 'is_staff', 'is_active')


@admin.register(Specialty)
class SpecialtyAdmin(admin.ModelAdmin):
    list_display = ('name', 'average_duration_minutes')
    search_fields = ('name',)


@admin.register(ConsultationDay)
class ConsultationDayAdmin(admin.ModelAdmin):
    list_display = ('date', 'assigned_staff', 'is_open')
    list_filter = ('date', 'is_open')
    list_select_related = ('assigned_staff',)


@admin.register(Ticket)
class TicketAdmin(admin.ModelAdmin):
    list_display = (
        'daily_number',
        'consultation_day',
        'patient',
        'visit_reason',
        'status',
    )
    list_filter = ('status', 'visit_reason')
    list_select_related = ('patient', 'consultation_day', 'specialty')


class SuperuserOnlyAdmin(admin.ModelAdmin):
    def has_module_permission(self, request):
        return request.user.is_superuser

    def has_view_permission(self, request, obj=None):
        return request.user.is_superuser

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return request.user.is_superuser

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(Clinic)
class ClinicAdmin(SuperuserOnlyAdmin):
    list_display = ('name', 'city', 'is_active', 'created_at')
    list_filter = ('city', 'is_active')
    search_fields = ('name', 'city', 'address')
    readonly_fields = ('name', 'address', 'city', 'created_at')


@admin.register(ClinicApplication)
class ClinicApplicationAdmin(SuperuserOnlyAdmin):
    list_display = ('clinic_name', 'applicant', 'city', 'status', 'created_at')
    list_filter = ('status', 'city')
    search_fields = ('clinic_name', 'city', 'applicant__username')
    list_select_related = ('applicant', 'specialty', 'reviewed_by')
    readonly_fields = tuple(field.name for field in ClinicApplication._meta.fields) + (
        'attachment_link',
    )
    actions = ('approve_applications', 'reject_applications')

    @admin.display(description='Supporting attachment')
    def attachment_link(self, application):
        if not application.attachment_public_id:
            return 'No attachment uploaded.'
        return format_html(
            '<a href="{}">Open secure attachment</a>',
            reverse('clinic-application-attachment', args=(application.pk,)),
        )

    @admin.action(description='Approve selected clinic applications')
    def approve_applications(self, request, queryset):
        self._review_applications(request, queryset, ReviewStatus.APPROVED)

    @admin.action(description='Reject selected clinic applications')
    def reject_applications(self, request, queryset):
        self._review_applications(request, queryset, ReviewStatus.REJECTED)

    def _review_applications(self, request, queryset, decision):
        updated = 0
        for application in queryset:
            try:
                services.review_clinic_application(
                    application_id=application.pk,
                    reviewer=request.user,
                    decision=decision,
                )
            except services.ClinicWorkflowConflict as exc:
                self.message_user(request, str(exc), level=messages.ERROR)
            else:
                updated += 1
        self.message_user(
            request,
            f'{updated} clinic application(s) {decision.lower()}.',
            level=messages.SUCCESS,
        )
