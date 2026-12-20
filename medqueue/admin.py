from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from medqueue.models import ConsultationDay, Specialty, Ticket, User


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