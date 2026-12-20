"""Staff-only, read-only review of submitted reports."""

from django.contrib import admin
from django.core.exceptions import PermissionDenied
from django.urls import path, reverse
from django.http import HttpResponse, HttpResponseRedirect
from django.utils.html import format_html
from django.utils.translation import gettext_lazy as _

from .models import BugReport
from .storage import ScreenshotStorageError, signed_screenshot_url


@admin.register(BugReport)
class BugReportAdmin(admin.ModelAdmin):
    """Configuration and behavior for BugReportAdmin."""

    list_display = ("title", "reporter", "contact_email", "created_at")
    list_filter = ("created_at",)
    search_fields = ("title", "description", "contact_email", "reporter__email")
    readonly_fields = (
        "id",
        "title",
        "description",
        "contact_email",
        "reporter",
        "created_at",
        "screenshot_link",
    )
    fields = readonly_fields

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def get_urls(self):
        return [
            path(
                "<uuid:object_id>/screenshot/",
                self.admin_site.admin_view(self.screenshot_view),
                name="bug_reports_bugreport_screenshot",
            )
        ] + super().get_urls()

    @admin.display(description=_("Screenshot"))
    def screenshot_link(self, obj):
        """Screenshot link."""
        if not obj.screenshot_key:
            return "—"
        url = reverse("admin:bug_reports_bugreport_screenshot", args=[obj.pk])
        return format_html('<a href="{}" target="_blank" rel="noopener">View screenshot</a>', url)

    def screenshot_view(self, request, object_id):
        """Screenshot view."""
        obj = self.get_object(request, object_id)
        if obj is None or not self.has_view_permission(request, obj) or not obj.screenshot_key:
            raise PermissionDenied
        try:
            url = signed_screenshot_url(obj.screenshot_key)
        except ScreenshotStorageError:
            return HttpResponse("Screenshot unavailable. Try again later.", status=503)
        response = HttpResponseRedirect(url)
        response["Cache-Control"] = "no-store"
        response["Referrer-Policy"] = "no-referrer"
        return response
