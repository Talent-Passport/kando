"""User-submitted bug reports and their private screenshot references."""

import uuid

from django.conf import settings
from django.db import models


class BugReport(models.Model):
    """Configuration and behavior for BugReport."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True, max_length=5000)
    contact_email = models.EmailField(blank=True)
    screenshot_key = models.CharField(max_length=255, blank=True)
    reporter = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="bug_reports",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "bug_reports"
        ordering = ["-created_at"]

    def __str__(self):
        return self.title
