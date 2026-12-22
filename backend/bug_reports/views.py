"""Public endpoint for submitting bug reports, and staff-only endpoints for reading them."""

import logging
import uuid

from django.db import transaction
from rest_framework import generics, status
from rest_framework.exceptions import NotFound
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from .models import BugReport
from .permissions import CanViewBugReports
from .serializers import AdminBugReportSerializer, BugReportSerializer, IMAGE_FORMATS
from .storage import (
    ScreenshotStorageError,
    delete_screenshot,
    signed_screenshot_url,
    upload_screenshot,
)

logger = logging.getLogger(__name__)


class BugReportCreateView(APIView):
    """Configuration and behavior for BugReportCreateView."""

    permission_classes = [AllowAny]
    parser_classes = [MultiPartParser, FormParser]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "bug-report"

    def post(self, request):
        """Post."""
        serializer = BugReportSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        screenshot = data.pop("screenshot", None)
        screenshot_key = ""
        if screenshot:
            extension, content_type = IMAGE_FORMATS[screenshot.verified_format]
            screenshot_key = f"{uuid.uuid4()}.{extension}"
            try:
                upload_screenshot(screenshot_key, screenshot, content_type)
            except ScreenshotStorageError:
                logger.warning("Bug report screenshot upload failed")
                return Response(
                    {"detail": "Não foi possível enviar a imagem. Tente novamente."},
                    status=status.HTTP_503_SERVICE_UNAVAILABLE,
                )
        try:
            with transaction.atomic():
                report = BugReport.objects.create(
                    **data,
                    screenshot_key=screenshot_key,
                    reporter=request.user if request.user.is_authenticated else None,
                )
        except Exception:
            if screenshot_key:
                try:
                    delete_screenshot(screenshot_key)
                except ScreenshotStorageError:
                    logger.exception("Failed to clean up bug report screenshot %s", screenshot_key)
            raise
        return Response({"id": str(report.pk)}, status=status.HTTP_201_CREATED)


class BugReportListView(generics.ListAPIView):
    """List every report, newest first (staff with the bug report permission)."""

    queryset = BugReport.objects.select_related("reporter").order_by("-created_at")
    serializer_class = AdminBugReportSerializer
    permission_classes = [CanViewBugReports]


class BugReportScreenshotView(APIView):
    """Return a link to a report's private image, valid for five minutes.

    Same rule and same signed link as the screenshot view of ``BugReportAdmin``,
    returned as JSON so the admin panel can show the image. The link must not be
    cached: it grants access to the image until it expires.
    """

    permission_classes = [CanViewBugReports]

    def get(self, request, pk):
        """Sign the report's screenshot key and return ``{"url": ...}``."""
        report = BugReport.objects.filter(pk=pk).first()
        if report is None:
            raise NotFound("Reporte não encontrado.")
        if not report.screenshot_key:
            raise NotFound("Este reporte não tem imagem.")
        try:
            url = signed_screenshot_url(report.screenshot_key)
        except ScreenshotStorageError:
            logger.warning("Bug report screenshot signing failed")
            return Response(
                {"detail": "Imagem indisponível no momento. Tente novamente mais tarde."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        response = Response({"url": url})
        response["Cache-Control"] = "no-store"
        return response
