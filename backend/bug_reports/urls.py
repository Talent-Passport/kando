"""URL routes for bug report submissions."""

from django.urls import path

from .views import BugReportCreateView

urlpatterns = [path("bug-reports/", BugReportCreateView.as_view(), name="bug-report-create")]
