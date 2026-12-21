"""URLs for the staff analysis catalog."""

from django.urls import path

from .views import AnalysisDetailView, AnalysisListCreateView

app_name = "analyses"

urlpatterns = [
    path("analyses/", AnalysisListCreateView.as_view(), name="analysis-list"),
    path("analyses/<uuid:pk>/", AnalysisDetailView.as_view(), name="analysis-detail"),
]
