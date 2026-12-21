"""Staff-only endpoints for analysis metadata."""

from rest_framework import generics
from rest_framework.permissions import IsAdminUser

from .models import Analysis
from .serializers import AnalysisSerializer


class AnalysisListCreateView(generics.ListCreateAPIView):
    """List or add analyses."""

    queryset = Analysis.objects.all()
    serializer_class = AnalysisSerializer
    permission_classes = [IsAdminUser]


class AnalysisDetailView(generics.RetrieveUpdateAPIView):
    """Retrieve or edit an analysis."""

    queryset = Analysis.objects.all()
    serializer_class = AnalysisSerializer
    permission_classes = [IsAdminUser]
