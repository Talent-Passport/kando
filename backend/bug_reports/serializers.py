"""Validation for reports and uploaded images."""

from PIL import Image, UnidentifiedImageError
from rest_framework import serializers

MAX_SCREENSHOT_BYTES = 5 * 1024 * 1024
IMAGE_FORMATS = {
    "PNG": ("png", "image/png"),
    "JPEG": ("jpg", "image/jpeg"),
    "WEBP": ("webp", "image/webp"),
}


class BugReportSerializer(serializers.Serializer):  # pylint: disable=abstract-method
    """Configuration and behavior for BugReportSerializer."""

    title = serializers.CharField(max_length=200, trim_whitespace=True)
    description = serializers.CharField(max_length=5000, required=False, allow_blank=True)
    contact_email = serializers.EmailField(required=False, allow_blank=True)
    screenshot = serializers.FileField(required=False, allow_empty_file=False, write_only=True)

    def validate_screenshot(self, upload):
        """Validate screenshot."""
        if upload.size > MAX_SCREENSHOT_BYTES:
            raise serializers.ValidationError("A imagem excede o tamanho máximo de 5 MB.")
        try:
            with Image.open(upload) as image:
                image_format = image.format
                if image_format not in IMAGE_FORMATS:
                    raise serializers.ValidationError("Envie uma imagem PNG, JPEG ou WebP.")
                image.verify()
        except (
            UnidentifiedImageError,
            OSError,
            SyntaxError,
            ValueError,
            Image.DecompressionBombError,
        ) as exc:
            raise serializers.ValidationError("Envie uma imagem PNG, JPEG ou WebP válida.") from exc
        finally:
            upload.seek(0)
        upload.verified_format = image_format
        return upload
