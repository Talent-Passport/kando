"""Shared link configuration and email confirmation for local signups."""

import logging
from urllib.parse import urlsplit

from django.conf import settings
from django.contrib.auth.tokens import PasswordResetTokenGenerator
from django.core.cache import cache
from django.core.exceptions import ValidationError
from django.core.mail import EmailMultiAlternatives
from django.core.validators import URLValidator
from django.template.loader import render_to_string
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode

logger = logging.getLogger(__name__)
validate_frontend_url = URLValidator(schemes=["http", "https"])


def auth_frontend_url():
    """Use the configured HTTPS destination, with HTTP allowed for local development."""
    url = settings.FRONTEND_URL.strip().rstrip("/")
    try:
        validate_frontend_url(url)
        destination = urlsplit(url)
    except (ValidationError, ValueError):
        return None

    if destination.username is not None or "?" in url or "#" in url:
        return None
    if destination.scheme == "https" or (
        settings.DEBUG and destination.hostname in {"localhost", "127.0.0.1", "::1"}
    ):
        return url
    return None


class EmailVerificationTokenGenerator(PasswordResetTokenGenerator):
    """Issue a separate kind of token that expires when the email is confirmed."""

    key_salt = "users.auth_email.EmailVerificationTokenGenerator"

    def _make_hash_value(self, user, timestamp):
        return f"{super()._make_hash_value(user, timestamp)}:{user.email_verification_pending}"


email_verification_tokens = EmailVerificationTokenGenerator()


def send_email_verification(user, frontend_url):
    """Send at most one confirmation email per minute for a pending account."""
    if not cache.add(f"email-verification:{user.pk}", True, timeout=60):
        return

    uid = urlsafe_base64_encode(force_bytes(user.pk))
    token = email_verification_tokens.make_token(user)
    link = f"{frontend_url}/verify-email/{uid}/{token}"
    try:
        message = EmailMultiAlternatives(
            subject="Confirme seu e-mail no Talent Passport",
            body="Para confirmar seu e-mail, abra o link e informe a senha que você escolheu "
            f"no cadastro:\n{link}\n\n"
            "O link expira em uma hora. Se você não criou uma conta no Talent Passport, "
            "pode ignorar este e-mail.\n\nAté mais,\nEquipe Kando",
            to=[user.email],
        )
        message.attach_alternative(
            render_to_string(
                "users/emails/email_verification.html", {"name": user.full_name, "link": link}
            ),
            "text/html",
        )
        message.send()
    except Exception as error:  # pylint: disable=broad-exception-caught
        logger.error("Email verification delivery failed (%s)", type(error).__name__)
