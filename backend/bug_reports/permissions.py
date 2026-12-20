"""Access rule for reading bug reports through the admin panel API."""

from rest_framework.permissions import BasePermission


class CanViewBugReports(BasePermission):
    """Allow staff who may view bug reports in the Django admin.

    Mirrors ``BugReportAdmin``: the account must be staff and hold the view or
    the change permission of ``BugReport`` (superusers hold every permission).
    Being staff alone is not enough, because reports carry contact e-mails and
    screenshots of other people's screens.
    """

    message = "Sua conta precisa da permissão para ver reportes de erro."

    def has_permission(self, request, view):
        """Return True for active staff with the view or change permission."""
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and user.is_staff
            and (
                user.has_perm("bug_reports.view_bugreport")
                or user.has_perm("bug_reports.change_bugreport")
            )
        )
