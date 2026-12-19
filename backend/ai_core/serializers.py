"""Serializers for the ai_core application."""

from rest_framework import serializers

from .models import Prompt
from .prompt_catalog import missing_placeholders


class PromptSerializer(serializers.ModelSerializer):
    """Serialize Prompt instances for reading and writing."""

    class Meta:
        """Configure writable, readable, and protected model fields."""

        model = Prompt
        fields = [
            "id",
            "prompt_description",
            "prompt_detail",
            "reasoning_effort",
            "version",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "version",
            "created_at",
            "updated_at",
        ]
        extra_kwargs = {
            # prompt_description is only unique conditionally (per the
            # is_active constraint in Prompt.Meta), but DRF's automatic
            # uniqueness check can't see the condition and treats it as
            # globally unique — blocking every re-publish of an existing
            # prompt. Prompt.publish() already owns this invariant.
            "prompt_description": {"validators": []},
        }
        # DRF also auto-adds a UniqueTogetherValidator for
        # (prompt_description, version) from Prompt.Meta.constraints. Since
        # version is read-only, DRF checks it against the field's static
        # default (1) instead of the version Prompt.publish() will actually
        # assign, so it always collides once a prompt has a version 1 row.
        # Prompt.publish() already owns this invariant too.
        validators = []

    def validate(self, attrs):
        """Refuse a text that drops a variable the code fills in for this key.

        ``run_prompt`` leaves a missing ``$variable`` in the text and sends it
        to the model as-is, so the flow would break silently. On update the
        key always comes from the existing row (see ``update``).
        """
        if self.instance is not None:
            prompt_key = self.instance.prompt_description
            text = attrs.get("prompt_detail", self.instance.prompt_detail)
        else:
            prompt_key = attrs.get("prompt_description")
            text = attrs.get("prompt_detail", "")
        missing = missing_placeholders(prompt_key, text)
        if missing:
            names = ", ".join(f"${name}" for name in missing)
            raise serializers.ValidationError(
                {"prompt_detail": f"Faltam variáveis que o código preenche: {names}."}
            )
        return attrs

    def create(self, validated_data):
        """Publish a new version instead of a raw insert (append-only).

        A request without reasoning_effort keeps the one of the active version.
        """
        prompt = Prompt.publish(
            validated_data["prompt_description"],
            validated_data["prompt_detail"],
            reasoning_effort=validated_data.get("reasoning_effort"),
            is_active=validated_data.get("is_active", True),
        )[0]
        return prompt

    def update(self, instance, validated_data):
        """An edit publishes a new version of the same prompt; never overwrites.

        The prompt_description is kept from the existing row so the edit stays a
        new version of the same prompt rather than moving it to another key.
        """
        prompt = Prompt.publish(
            instance.prompt_description,
            validated_data.get("prompt_detail", instance.prompt_detail),
            reasoning_effort=validated_data.get(
                "reasoning_effort", instance.reasoning_effort
            ),
            is_active=validated_data.get("is_active", instance.is_active),
        )[0]
        return prompt
