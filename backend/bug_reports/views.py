"""Public endpoint for submitting bug reports."""

import logging
import uuid

from django.db import transaction
from rest_framework import status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from .models import BugReport
from .serializers import BugReportSerializer, IMAGE_FORMATS
from .storage import ScreenshotStorageError, delete_screenshot, upload_screenshot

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
