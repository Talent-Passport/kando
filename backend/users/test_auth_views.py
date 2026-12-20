"""Regression coverage for Google sign-in and password recovery."""

from datetime import timedelta
from json import JSONDecodeError
from unittest.mock import patch

import pytest
from django.core.cache import cache
from django.core.exceptions import ImproperlyConfigured
from django.urls import reverse
from google.auth.exceptions import TransportError
from jwt.exceptions import InvalidTokenError

from .models import User

pytestmark = pytest.mark.django_db

GOOGLE_CLIENT_ID = "kando-test.apps.googleusercontent.com"
FRONTEND_URL = "https://kando.example.invalid"
GOOGLE_CLAIMS = {
    "sub": "1087654321",
    "email": "google-user@example.invalid",
    "email_verified": True,
    "name": "Google User",
}
NEW_PASSWORD = "New#Passw0rd987!"
SIGNUP_PASSWORD = "Signup#Passw0rd987!"


@pytest.fixture(autouse=True)
def configure_auth(settings):
    """Set local defaults and isolate throttling between tests."""
    settings.GOOGLE_CLIENT_ID = GOOGLE_CLIENT_ID
    settings.FRONTEND_URL = FRONTEND_URL
    cache.clear()
    yield
    cache.clear()


def test_google_sign_in_reuses_subject_and_issues_kando_token(api_client, user):
    """Google email changes do not create a duplicate or change the local email."""
    with patch("users.auth_views.verify_oauth2_token", return_value=GOOGLE_CLAIMS) as verify:
        first = api_client.post(reverse("google-login"), {"credential": "id-token"}, format="json")
        assert verify.call_args.args[0] == "id-token"
        assert verify.call_args.kwargs["audience"] == GOOGLE_CLIENT_ID
        verify.return_value = {**GOOGLE_CLAIMS, "email": user.email}
        second = api_client.post(reverse("google-login"), {"credential": "id-token"}, format="json")

    assert first.status_code == second.status_code == 200
    assert "no-store" in first["Cache-Control"]
    assert set(first.data) == {"access", "refresh", "user_id", "email"}
    account = User.objects.get(google_sub=GOOGLE_CLAIMS["sub"])
    assert first.data["user_id"] == second.data["user_id"] == str(account.pk)
    assert second.data["email"] == account.email == GOOGLE_CLAIMS["email"]
    assert account.full_name == GOOGLE_CLAIMS["name"]
    assert not account.has_usable_password()
    assert User.objects.count() == 2

    detail = api_client.get(
        reverse("user-detail", kwargs={"pk": account.pk}),
        HTTP_AUTHORIZATION=f"Bearer {first.data['access']}",
    )
    assert detail.status_code == 200
    assert "google_sub" not in detail.data


def test_google_does_not_link_a_matching_local_email(api_client, user):
    """A case-insensitive email match does not grant access to an existing account."""
    with patch(
        "users.auth_views.verify_oauth2_token",
        return_value={**GOOGLE_CLAIMS, "email": user.email.upper()},
    ):
        response = api_client.post(
            reverse("google-login"), {"credential": "id-token"}, format="json"
        )

    assert response.status_code == 409
    assert response.data["code"] == "google_email_conflict"
    user.refresh_from_db()
    assert user.google_sub is None
    assert user.has_usable_password()


@pytest.mark.parametrize(
    ("claims", "error", "expected_status"),
    [
        (GOOGLE_CLAIMS, ValueError("Token rejected"), 401),
        (GOOGLE_CLAIMS, InvalidTokenError("Token rejected"), 401),
        (GOOGLE_CLAIMS, KeyError("iss"), 401),
        ({**GOOGLE_CLAIMS, "email_verified": False}, None, 401),
        (GOOGLE_CLAIMS, TransportError("Network unavailable"), 503),
        (GOOGLE_CLAIMS, JSONDecodeError("Invalid key response", "", 0), 503),
    ],
)
def test_google_rejects_unverified_credentials(api_client, claims, error, expected_status):
    """Only verified credentials can create an account."""
    with patch("users.auth_views.verify_oauth2_token", return_value=claims, side_effect=error):
        response = api_client.post(
            reverse("google-login"), {"credential": "id-token"}, format="json"
        )
    assert response.status_code == expected_status
    assert not User.objects.exists()


def test_google_login_unavailable_without_client_id(api_client, settings):
    """Google sign-in remains unavailable until an audience is configured."""
    settings.GOOGLE_CLIENT_ID = ""
    with patch("users.auth_views.verify_oauth2_token") as verify:
        response = api_client.post(
            reverse("google-login"), {"credential": "id-token"}, format="json"
        )
    assert response.status_code == 503
    verify.assert_not_called()


def test_google_denies_inactive_user(api_client, user_factory):
    """A previously registered but inactive account gets no token."""
    user_factory(google_sub=GOOGLE_CLAIMS["sub"], is_active=False)
    with patch("users.auth_views.verify_oauth2_token", return_value=GOOGLE_CLAIMS):
        response = api_client.post(
            reverse("google-login"), {"credential": "id-token"}, format="json"
        )
    assert response.status_code == 401
    assert "access" not in response.data


def test_reset_requests_use_identical_responses(api_client, user, user_factory, mailoutbox):
    """Only the eligible account receives mail and the request ignores stale JWTs."""
    google_user = user_factory(password=None, google_sub=GOOGLE_CLAIMS["sub"])
    inactive = user_factory(is_active=False)
    url = reverse("password-reset-request")
    responses = [
        api_client.post(url, {"email": email}, format="json", HTTP_AUTHORIZATION="Bearer stale")
        for email in (
            user.email.upper(),
            "unknown@example.invalid",
            google_user.email,
            inactive.email,
        )
    ]
    assert all(response.status_code == 200 for response in responses)
    assert all(response.data == responses[0].data for response in responses)
    assert len(mailoutbox) == 1
    assert mailoutbox[0].to == [user.email]


def test_mail_failure_keeps_reset_response_generic(api_client, user, caplog):
    """A misconfigured email backend cannot expose the account in the HTTP response."""
    url = reverse("password-reset-request")
    with patch(
        "users.auth_views.EmailMultiAlternatives.send", side_effect=ImproperlyConfigured(user.email)
    ):
        existing = api_client.post(url, {"email": user.email}, format="json")
    unknown = api_client.post(url, {"email": "unknown@example.invalid"}, format="json")

    assert existing.status_code == unknown.status_code == 200
    assert existing.data == unknown.data
    assert "Password reset email delivery failed (ImproperlyConfigured)" in caplog.text
    assert user.email not in caplog.text


def test_reset_email_has_per_account_cooldown(api_client, user, other_user, mailoutbox):
    """Changing the address case or source IP does not resend mail for the same user."""
    url = reverse("password-reset-request")
    first = api_client.post(url, {"email": user.email}, format="json", REMOTE_ADDR="192.0.2.10")
    repeated = api_client.post(
        url, {"email": user.email.upper()}, format="json", REMOTE_ADDR="192.0.2.11"
    )
    other = api_client.post(url, {"email": other_user.email}, format="json")

    assert first.status_code == repeated.status_code == other.status_code == 200
    assert first.data == repeated.data == other.data
    assert "no-store" in first["Cache-Control"]
    assert [message.to for message in mailoutbox] == [[user.email], [other_user.email]]


@pytest.mark.parametrize(
    ("debug", "frontend_url", "expected_status"),
    [
        (True, "http://localhost:5173", 200),
        (False, FRONTEND_URL, 200),
        (False, "http://localhost:5173", 503),
        (True, "http://kando.example.invalid", 503),
        (False, f"{FRONTEND_URL}/?next=elsewhere", 503),
        (False, f"{FRONTEND_URL}/#fragment", 503),
        (False, "https://user@kando.example.invalid", 503),
    ],
)
def test_reset_links_require_safe_destination(
    api_client, settings, user, mailoutbox, debug, frontend_url, expected_status
):
    """A misconfigured frontend cannot receive reset tokens over insecure HTTP."""
    settings.DEBUG = debug
    settings.FRONTEND_URL = frontend_url
    response = api_client.post(
        reverse("password-reset-request"), {"email": user.email}, format="json"
    )

    assert response.status_code == expected_status
    if expected_status == 200:
        assert len(mailoutbox) == 1
        assert f"{frontend_url}/reset-password/" in mailoutbox[0].body
    else:
        assert not mailoutbox


def test_reset_request_throttle_includes_retry_after(api_client):
    """The UI can wait before offering another resend."""
    url = reverse("password-reset-request")
    for _ in range(5):
        response = api_client.post(url, {"email": "unknown@example.invalid"}, format="json")
        assert response.status_code == 200
    response = api_client.post(url, {"email": "unknown@example.invalid"}, format="json")
    assert response.status_code == 429
    assert int(response["Retry-After"]) > 0


def _request_reset(api_client, user, mailoutbox):
    response = api_client.post(
        reverse("password-reset-request"), {"email": user.email}, format="json"
    )
    assert response.status_code == 200
    link = next(line for line in mailoutbox[0].body.splitlines() if line.startswith(FRONTEND_URL))
    uid, token = link.removeprefix(f"{FRONTEND_URL}/reset-password/").split("/")
    return {"uid": uid, "token": token, "password": NEW_PASSWORD}


def _verification_link(mailoutbox):
    prefix = f"{FRONTEND_URL}/verify-email/"
    link = next(line for line in mailoutbox[-1].body.splitlines() if line.startswith(prefix))
    uid, token = link.removeprefix(prefix).split("/")
    return {"uid": uid, "token": token, "password": SIGNUP_PASSWORD}


def test_new_password_signup_requires_email_and_original_password(api_client, mailoutbox):
    """A pending signup gets no tokens until the mailbox and signup password are verified."""
    credentials = {"email": "signup@example.invalid", "password": SIGNUP_PASSWORD}
    signup = api_client.post(
        reverse("user-create"), {**credentials, "full_name": "Test Person"}, format="json"
    )
    assert signup.status_code == 201
    assert mailoutbox[0].to == [credentials["email"]]

    login_url = reverse("login")
    pending = api_client.post(login_url, credentials, format="json")
    assert pending.status_code == 403
    assert pending.data["code"] == "email_verification_required"
    assert "access" not in pending.data
    assert (
        api_client.post(
            login_url, {**credentials, "password": "incorrect"}, format="json"
        ).status_code
        == 401
    )

    link = _verification_link(mailoutbox)
    verify_url = reverse("email-verification-confirm")
    assert (
        api_client.post(verify_url, {**link, "password": "incorrect"}, format="json").status_code
        == 400
    )
    assert (
        api_client.post(reverse("password-reset-confirm"), link, format="json").status_code == 400
    )
    assert api_client.post(verify_url, link, format="json").status_code == 204
    assert api_client.post(verify_url, link, format="json").status_code == 400

    login = api_client.post(login_url, credentials, format="json")
    assert login.status_code == 200
    assert login.data["user_id"] == signup.data["id"]


def test_resend_targets_only_pending_signups(api_client, user, user_factory, mailoutbox):
    """Unknown and established accounts receive the same response as a pending account."""
    pending = user_factory(email_verification_pending=True)
    url = reverse("email-verification-request")
    responses = [
        api_client.post(url, {"email": email}, format="json")
        for email in (user.email, "unknown@example.invalid", pending.email, pending.email.upper())
    ]
    assert all(response.status_code == 200 for response in responses)
    assert all(response.data == responses[0].data for response in responses)
    assert [message.to for message in mailoutbox] == [[pending.email]]


def test_password_recovery_claims_pending_signup_with_a_new_password(
    api_client, user_factory, mailoutbox
):
    """Mailbox recovery must replace any password left by the unverified registrant."""
    pending = user_factory(email_verification_pending=True, password=SIGNUP_PASSWORD)
    data = _request_reset(api_client, pending, mailoutbox)
    assert (
        api_client.post(reverse("email-verification-confirm"), data, format="json").status_code
        == 400
    )
    reset_url = reverse("password-reset-confirm")
    same_password = api_client.post(reset_url, {**data, "password": SIGNUP_PASSWORD}, format="json")
    assert same_password.status_code == 400
    assert api_client.post(reset_url, data, format="json").status_code == 204
    pending.refresh_from_db()
    assert not pending.email_verification_pending
    assert not pending.check_password(SIGNUP_PASSWORD)
    assert (
        api_client.post(
            reverse("login"), {"email": pending.email, "password": NEW_PASSWORD}, format="json"
        ).status_code
        == 200
    )


def test_reset_reuses_password_policy_and_consumes_token(api_client, user, mailoutbox):
    """A strong password succeeds once and is accepted by the existing login view."""
    data = _request_reset(api_client, user, mailoutbox)
    confirm_url = reverse("password-reset-confirm")
    for bad_data in ({"uid": "_"}, {"token": "invalid"}, {"password": "weak"}):
        assert api_client.post(confirm_url, {**data, **bad_data}, format="json").status_code == 400

    assert api_client.post(confirm_url, data, format="json").status_code == 204
    assert api_client.post(confirm_url, data, format="json").status_code == 400
    response = api_client.post(
        reverse("login"), {"email": user.email, "password": NEW_PASSWORD}, format="json"
    )
    assert response.status_code == 200
    assert response.data["user_id"] == str(user.pk)


def test_reset_rejects_expired_link(api_client, user, mailoutbox):
    """A link older than the reset timeout cannot change a password."""
    data = _request_reset(api_client, user, mailoutbox)
    from django.contrib.auth.tokens import default_token_generator

    expired_at = default_token_generator._now() + timedelta(hours=2)  # pylint: disable=protected-access
    with patch.object(default_token_generator, "_now", return_value=expired_at):
        response = api_client.post(reverse("password-reset-confirm"), data, format="json")
    assert response.status_code == 400
    user.refresh_from_db()
    assert not user.check_password(NEW_PASSWORD)
