"""Django email backend for Brevo's HTTPS transactional email API."""

import logging
from email.utils import parseaddr

import requests
from django.conf import settings
from django.core.exceptions import ImproperlyConfigured
from django.core.mail.backends.base import BaseEmailBackend

BREVO_EMAIL_URL = "https://api.brevo.com/v3/smtp/email"
logger = logging.getLogger(__name__)


def _address(value):
    name, address = parseaddr(value)
    if not address:
        raise ValueError("Email address is required")
    result = {"email": address}
    if name:
        result["name"] = name
    return result


def _html_alternative(message):
    alternatives = getattr(message, "alternatives", ())
    if not alternatives:
        return None
    if len(alternatives) != 1 or alternatives[0].mimetype != "text/html":
        raise ValueError("Brevo supports one HTML alternative")
    return alternatives[0].content


class EmailBackend(BaseEmailBackend):
    """Send plain-text emails and optional HTML alternatives over HTTPS."""

    def send_messages(self, email_messages):
        sent = 0
        for message in email_messages or []:
            try:
                if not message.recipients():
                    continue
                if not settings.BREVO_API_KEY:
                    raise ImproperlyConfigured("BREVO_API_KEY is required")
                if (
                    message.attachments
                    or message.extra_headers
                    or message.content_subtype != "plain"
                ):
                    raise ValueError("Unsupported Brevo email format")

                payload = {
                    "sender": _address(message.from_email),
                    "to": [_address(address) for address in message.to],
                    "subject": message.subject,
                    "textContent": message.body,
                }
                if html := _html_alternative(message):
                    payload["htmlContent"] = html
                for field in ("cc", "bcc"):
                    if addresses := getattr(message, field):
                        payload[field] = [_address(address) for address in addresses]
                if message.reply_to:
                    if len(message.reply_to) != 1:
                        raise ValueError("Brevo supports one reply-to address")
                    payload["replyTo"] = _address(message.reply_to[0])

                response = requests.post(
                    BREVO_EMAIL_URL,
                    headers={"api-key": settings.BREVO_API_KEY},
                    json=payload,
                    timeout=settings.EMAIL_TIMEOUT,
                )
                if not 200 <= response.status_code < 300:
                    logger.error("Brevo rejected an email request (HTTP %s)", response.status_code)
                    raise RuntimeError(f"Brevo email request failed (HTTP {response.status_code})")
                sent += 1
            except (ImproperlyConfigured, ValueError, RuntimeError, requests.RequestException):
                if not self.fail_silently:
                    raise
        return sent
