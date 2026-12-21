"""Validation for analysis catalog entries."""

import base64
import binascii
from io import BytesIO
from urllib.parse import urlsplit

from PIL import Image, UnidentifiedImageError

from rest_framework import serializers

from .models import Analysis

MAX_COVER_BYTES = 1024 * 1024
MAX_COVER_PIXELS = 16_000_000


class AnalysisSerializer(serializers.ModelSerializer):
    """Expose analysis metadata to staff users."""

    class Meta:
        """Configure editable metadata and timestamps."""

        model = Analysis
        fields = [
            "id", "title", "description", "notebook_url", "image_url", "cover_image",
            "created_at", "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def validate_notebook_url(self, value):
        """Only allow HTTPS links without embedded credentials."""
        return self._validate_link(value)

    def validate_image_url(self, value):
        """Only allow HTTPS image links without embedded credentials."""
        return self._validate_link(value)

    def validate_cover_image(self, value):
        """Accept a bounded PNG or JPEG extracted from a notebook."""
        if not value:
            return value

        header, separator, encoded = value.partition(",")
        formats = {"data:image/png;base64": "PNG", "data:image/jpeg;base64": "JPEG"}
        if (
            not separator
            or header not in formats
            or len(encoded) > 4 * ((MAX_COVER_BYTES + 2) // 3)
        ):
            raise serializers.ValidationError("A capa deve ser uma imagem PNG ou JPEG de até 1 MB.")
        try:
            raw = base64.b64decode(encoded, validate=True)
            if len(raw) > MAX_COVER_BYTES:
                raise ValueError("Image too large")
            with Image.open(BytesIO(raw)) as image:
                if image.format != formats[header] or image.width * image.height > MAX_COVER_PIXELS:
                    raise ValueError("Invalid image")
                image.verify()
        except (
            ValueError, binascii.Error, OSError, UnidentifiedImageError, Image.DecompressionBombError
        ) as exc:
            raise serializers.ValidationError(
                "A capa deve ser uma imagem PNG ou JPEG válida de até 1 MB."
            ) from exc
        return value

    @staticmethod
    def _validate_link(value):
        """Validate optional external links before returning them to the frontend."""
        if value:
            url = urlsplit(value)
            if url.scheme.lower() != "https" or url.username or url.password:
                raise serializers.ValidationError("Informe um link HTTPS sem credenciais.")
        return value
