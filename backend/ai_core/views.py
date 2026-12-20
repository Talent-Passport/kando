"""Views for the ai_core application."""

from rest_framework import generics
from rest_framework.permissions import IsAdminUser
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Prompt
from .prompt_catalog import PROMPT_CATALOG
from .serializers import PromptSerializer


class PromptListView(generics.ListAPIView):
    """List prompts (admin only).

    ``?prompt_description=<key>`` narrows the list to the versions of one
    prompt, newest first.
    """

    serializer_class = PromptSerializer
    permission_classes = [IsAdminUser]

    def get_queryset(self):
        """Return every version, or only those of the requested key."""
        queryset = Prompt.objects.all()
        prompt_key = self.request.query_params.get("prompt_description")
        if prompt_key:
            queryset = queryset.filter(prompt_description=prompt_key)
        return queryset


class PromptCatalogView(APIView):
    """Summarize each prompt for the admin panel, without the prompt texts (admin only).

    Lists the catalog keys in catalog order, then any key that exists in the
    database but not in the catalog, so nothing stays hidden.
    """

    permission_classes = [IsAdminUser]

    def get(self, request):
        """Return one summary per prompt key."""
        rows = Prompt.objects.values(
            "prompt_description", "version", "reasoning_effort", "is_active", "created_at"
        )
        versions_by_key = {}
        for row in rows:
            versions_by_key.setdefault(row["prompt_description"], []).append(row)

        extra_keys = sorted(key for key in versions_by_key if key not in PROMPT_CATALOG)
        summaries = []
        for prompt_key in [*PROMPT_CATALOG, *extra_keys]:
            spec = PROMPT_CATALOG.get(prompt_key)
            versions = versions_by_key.get(prompt_key, [])
            active = next((row for row in versions if row["is_active"]), None)
            summaries.append(
                {
                    "key": prompt_key,
                    "label": spec.label if spec else prompt_key,
                    "description": spec.description if spec else "",
                    "placeholders": list(spec.placeholders) if spec else [],
                    "in_catalog": spec is not None,
                    "active_version": active["version"] if active else None,
                    "reasoning_effort": active["reasoning_effort"] if active else None,
                    "latest_version": max(
                        (row["version"] for row in versions), default=None
                    ),
                    "versions_count": len(versions),
                    # created_at of the active version: updated_at is not
                    # bumped when Prompt.publish() deactivates a version.
                    "active_published_at": active["created_at"] if active else None,
                }
            )
        return Response(summaries)


class PromptCreateView(generics.CreateAPIView):
    """Create (publish) a new prompt (admin only)."""

    queryset = Prompt.objects.all()
    serializer_class = PromptSerializer
    permission_classes = [IsAdminUser]


class PromptDetailView(generics.RetrieveAPIView):
    """Retrieve a single prompt (admin only)."""

    queryset = Prompt.objects.all()
    serializer_class = PromptSerializer
    permission_classes = [IsAdminUser]


class PromptUpdateView(generics.UpdateAPIView):
    """Publish an updated version of a prompt (admin only)."""

    queryset = Prompt.objects.all()
    serializer_class = PromptSerializer
    permission_classes = [IsAdminUser]
