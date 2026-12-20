"""Permission classes and access rules for the users app."""

from django.core.exceptions import ValidationError
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.permissions import BasePermission

from .models import User


class IsSelfOrAdmin(BasePermission):
    """Allow admins, or a user retrieving their own record."""

    def has_object_permission(self, request, view, obj):
        """Return True if the requester is staff or the object is their own record."""
        return request.user.is_staff or obj == request.user


def target_user(request):
    """Return whose data a list endpoint should read.

    Defaults to the authenticated user. The admin panel passes ``user_id`` in
    the query string to read another user's data; anyone who is not staff is
    refused instead of having the parameter silently ignored. Meant for read
    endpoints only: writes always act on ``request.user``.
    """
    user_id = request.query_params.get("user_id")
    if user_id is None:
        return request.user
    if not request.user.is_staff:
        raise PermissionDenied("Apenas administradores podem ver os dados de outro usuário.")
    try:
        return User.objects.get(pk=user_id)
    except (User.DoesNotExist, ValidationError) as exc:
        raise NotFound("Usuário não encontrado.") from exc
