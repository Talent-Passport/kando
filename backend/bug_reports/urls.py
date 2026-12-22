"""URL routes for submitting bug reports and reading them in the admin panel."""

from django.urls import path

from .views import BugReportCreateView, BugReportListView, BugReportScreenshotView

urlpatterns = [
    path("bug-reports/", BugReportCreateView.as_view(), name="bug-report-create"),
    path("bug-reports/list/", BugReportListView.as_view(), name="bug-report-list"),
    path(
        "bug-reports/<uuid:pk>/screenshot/",
        BugReportScreenshotView.as_view(),
        name="bug-report-screenshot",
    ),
]
