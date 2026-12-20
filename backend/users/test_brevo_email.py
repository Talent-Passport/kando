"""Verify authentication email delivery through Brevo's HTTPS API."""

from types import SimpleNamespace
from unittest.mock import patch

import pytest
from django.core.mail import EmailMessage, get_connection
from django.urls import reverse


@pytest.fixture(autouse=True)
def brevo_settings(settings):
    """Use a fake API key and sender without contacting the provider."""
    settings.EMAIL_BACKEND = "config.brevo_email.EmailBackend"
    settings.BREVO_API_KEY = "test-key"
    settings.DEFAULT_FROM_EMAIL = "Kando <sender@example.invalid>"
    settings.FRONTEND_URL = "https://kando.example.invalid"


@pytest.mark.django_db
def test_reset_email_is_sent_through_brevo(api_client, user):
    """The actual reset flow sends a link, sender and recipient to Brevo."""
    user.full_name = "Ana <script>"
    user.save(update_fields=["full_name"])
    with patch(
        "config.brevo_email.requests.post", return_value=SimpleNamespace(status_code=201)
    ) as post:
        response = api_client.post(
            reverse("password-reset-request"), {"email": user.email}, format="json"
        )

    assert response.status_code == 200
    assert post.call_args.args[0] == "https://api.brevo.com/v3/smtp/email"
    assert post.call_args.kwargs["headers"] == {"api-key": "test-key"}
    assert post.call_args.kwargs["timeout"] == 10
    payload = post.call_args.kwargs["json"]
    assert payload["sender"] == {"name": "Kando", "email": "sender@example.invalid"}
    assert payload["to"] == [{"email": user.email}]
    reset_link = next(
        line for line in payload["textContent"].splitlines()
        if line.startswith("https://kando.example.invalid/reset-password/")
    )
    assert reset_link in payload["htmlContent"]
    assert "Redefinir minha senha" in payload["htmlContent"]
    assert "Ana &lt;script&gt;" in payload["htmlContent"]
    assert "Ana <script>" not in payload["htmlContent"]
    assert "uma hora" in payload["textContent"]
    assert "uma hora" in payload["htmlContent"]


@pytest.mark.django_db
def test_signup_verification_uses_brevo(api_client):
    """The same backend also sends account-verification emails."""
    with patch(
        "config.brevo_email.requests.post", return_value=SimpleNamespace(status_code=201)
    ) as post:
        response = api_client.post(
            reverse("user-create"),
            {
                "email": "signup@example.invalid",
                "full_name": "Ana <script>",
                "password": "Signup#Passw0rd987!",
            },
            format="json",
        )

    assert response.status_code == 201
    payload = post.call_args.kwargs["json"]
    link = next(
        line for line in payload["textContent"].splitlines()
        if line.startswith("https://kando.example.invalid/verify-email/")
    )
    assert link in payload["htmlContent"]
    assert "Confirmar meu e-mail" in payload["htmlContent"]
    assert "Ana &lt;script&gt;" in payload["htmlContent"]
    assert "Ana <script>" not in payload["htmlContent"]
    assert "uma hora" in payload["textContent"]
    assert "uma hora" in payload["htmlContent"]


def test_provider_failure_is_reported_without_response_content():
    """Do not expose provider response details, including email addresses or tokens."""
    email = EmailMessage("Subject", "Body", to=["recipient@example.invalid"])
    with patch("config.brevo_email.requests.post", return_value=SimpleNamespace(status_code=403)):
        with pytest.raises(RuntimeError, match="HTTP 403"):
            email.send()
        assert get_connection(fail_silently=True).send_messages([email]) == 0


def test_missing_key_does_not_send(settings):
    """A missing API key fails before an HTTP request is attempted."""
    settings.BREVO_API_KEY = ""
    email = EmailMessage("Subject", "Body", to=["recipient@example.invalid"])
    with patch("config.brevo_email.requests.post") as post:
        assert get_connection(fail_silently=True).send_messages([email]) == 0
    post.assert_not_called()
