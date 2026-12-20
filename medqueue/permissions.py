from rest_framework.permissions import BasePermission

from medqueue.models import User


class IsMedQueueStaff(BasePermission):
    message = 'Only clinic staff can manage consultation days.'

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role in (User.Role.SECRETARY, User.Role.DOCTOR)
        )


class IsPatient(BasePermission):
    message = 'Only patients can access their personal tickets.'

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role == User.Role.PATIENT
        )