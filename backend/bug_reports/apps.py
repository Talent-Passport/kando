"""Django application configuration."""

from django.apps import AppConfig


class BugReportsConfig(AppConfig):
    """Configuration and behavior for BugReportsConfig."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "bug_reports"
    verbose_name = "Bug reports"
