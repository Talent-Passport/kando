"""Metadata for analyses managed in the administration panel."""

import uuid

from django.db import models


class Analysis(models.Model):
    """An analysis and the notebook used to develop it."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    notebook_url = models.URLField(max_length=2048, blank=True)
    image_url = models.URLField(max_length=2048, blank=True)
    cover_image = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        """Show recently updated entries first."""

        ordering = ["-updated_at", "title"]

    def __str__(self):
        return self.title
