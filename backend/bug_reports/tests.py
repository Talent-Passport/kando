"""Tests for bug report submission and staff-only reading of reports and screenshots."""

import uuid
from datetime import timedelta
from io import BytesIO
from unittest.mock import Mock

import pytest
import requests
from django.contrib.auth.models import Permission
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.urls import reverse
from django.utils import timezone
from PIL import Image
from rest_framework_simplejwt.tokens import AccessToken

from . import storage
from .models import BugReport
from .storage import ScreenshotStorageError


@pytest.fixture(autouse=True)
def clear_throttle_cache():
    """Clear throttle cache."""
    cache.clear()
    yield
    cache.clear()


def image_file(fmt="PNG", name="image.png"):
    """Image file."""
    output = BytesIO()
    Image.new("RGB", (2, 2), "red").save(output, format=fmt)
    return SimpleUploadedFile(name, output.getvalue(), content_type="image/png")


@pytest.mark.django_db
def test_anonymous_and_authenticated_submission(api_client, user, other_user):
    """Test anonymous and authenticated submission."""
    url = reverse("bug-report-create")
    result = api_client.post(
        url,
        {
            "title": "  Crash  ",
            "contact_email": "reply@example.com",
            "reporter": str(other_user.pk),
        },
        format="multipart",
    )
    assert result.status_code == 201
    report = BugReport.objects.get(pk=result.data["id"])
    assert (report.title, report.reporter, report.contact_email) == (
        "Crash",
        None,
        "reply@example.com",
    )
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {AccessToken.for_user(user)}")
    result = api_client.post(
        url, {"title": "Another", "reporter": str(other_user.pk)}, format="multipart"
    )
    assert result.status_code == 201
    assert BugReport.objects.get(pk=result.data["id"]).reporter == user


@pytest.mark.django_db
def test_invalid_token_is_not_silently_anonymous(api_client):
    """Test invalid token is not silently anonymous."""
    api_client.credentials(HTTP_AUTHORIZATION="Bearer invalid")
    result = api_client.post(reverse("bug-report-create"), {"title": "Test"}, format="multipart")
    assert result.status_code == 401
    assert not BugReport.objects.exists()


@pytest.mark.django_db
@pytest.mark.parametrize(
    "data,field",
    [
        ({"title": "  "}, "title"),
        ({"title": "x" * 201}, "title"),
        ({"title": "valid", "description": "x" * 5001}, "description"),
        ({"title": "valid", "contact_email": "invalid"}, "contact_email"),
        (
            {
                "title": "valid",
                "screenshot": SimpleUploadedFile("x.png", b"fake", content_type="image/png"),
            },
            "screenshot",
        ),
        (
            {
                "title": "valid",
                "screenshot": SimpleUploadedFile("x.png", b"x" * (5 * 1024 * 1024 + 1)),
            },
            "screenshot",
        ),
    ],
)
def test_invalid_fields(api_client, data, field):
    """Test invalid fields."""
    result = api_client.post(reverse("bug-report-create"), data, format="multipart")
    assert result.status_code == 400
    assert field in result.data
    assert not BugReport.objects.exists()


@pytest.mark.django_db
@pytest.mark.parametrize(
    "fmt,extension,content_type",
    [("PNG", "png", "image/png"), ("JPEG", "jpg", "image/jpeg"), ("WEBP", "webp", "image/webp")],
)
def test_screenshot_uses_verified_content_and_random_key(
    api_client, monkeypatch, fmt, extension, content_type
):
    """Test screenshot uses verified content and random key."""
    upload = Mock()
    monkeypatch.setattr("bug_reports.views.upload_screenshot", upload)
    result = api_client.post(
        reverse("bug-report-create"),
        {"title": "Broken", "screenshot": image_file(fmt)},
        format="multipart",
    )
    assert result.status_code == 201
    report = BugReport.objects.get(pk=result.data["id"])
    assert report.screenshot_key.endswith(f".{extension}")
    assert upload.call_args.args[0] == report.screenshot_key
    assert upload.call_args.args[2] == content_type


@pytest.mark.django_db
def test_unsupported_image_content_is_rejected(api_client):
    """Test unsupported image content is rejected."""
    result = api_client.post(
        reverse("bug-report-create"),
        {"title": "test", "screenshot": image_file("GIF")},
        format="multipart",
    )
    assert result.status_code == 400
    assert "screenshot" in result.data


@pytest.mark.django_db
def test_storage_failure_does_not_create_report(api_client, monkeypatch):
    """Test storage failure does not create report."""
    monkeypatch.setattr(
        "bug_reports.views.upload_screenshot", Mock(side_effect=ScreenshotStorageError)
    )
    result = api_client.post(
        reverse("bug-report-create"),
        {"title": "Broken", "screenshot": image_file()},
        format="multipart",
    )
    assert result.status_code == 503
    assert not BugReport.objects.exists()


@pytest.mark.django_db
def test_database_failure_cleans_up_upload(api_client, monkeypatch):
    """Test database failure cleans up upload."""
    upload, delete = Mock(), Mock()
    monkeypatch.setattr("bug_reports.views.upload_screenshot", upload)
    monkeypatch.setattr("bug_reports.views.delete_screenshot", delete)
    monkeypatch.setattr(
        "bug_reports.views.BugReport.objects.create", Mock(side_effect=RuntimeError("db"))
    )
    with pytest.raises(RuntimeError):
        api_client.post(
            reverse("bug-report-create"),
            {"title": "Broken", "screenshot": image_file()},
            format="multipart",
        )
    delete.assert_called_once_with(upload.call_args.args[0])


@pytest.mark.django_db
def test_submission_throttle(api_client):
    """Test submission throttle."""
    url = reverse("bug-report-create")
    for _ in range(5):
        assert api_client.post(url, {"title": "test"}, format="multipart").status_code == 201
    result = api_client.post(url, {"title": "test"}, format="multipart")
    assert result.status_code == 429
    assert "Retry-After" in result.headers


@pytest.mark.django_db
def test_screenshot_access_requires_staff_and_model_permission(
    client, user, admin_user, monkeypatch
):
    """Test screenshot access requires staff and model permission."""
    report = BugReport.objects.create(title="test", screenshot_key="random.png")
    url = reverse("admin:bug_reports_bugreport_screenshot", args=[report.pk])
    sign = Mock(return_value="https://example.invalid/private")
    monkeypatch.setattr("bug_reports.admin.signed_screenshot_url", sign)
    client.force_login(user)
    assert client.get(url).status_code == 302
    client.force_login(admin_user)
    assert client.get(url).status_code == 403
    admin_user.user_permissions.add(Permission.objects.get(codename="view_bugreport"))
    admin_user = type(admin_user).objects.get(pk=admin_user.pk)
    client.force_login(admin_user)
    response = client.get(url)
    assert response.status_code == 302
    assert response["Location"] == "https://example.invalid/private"
    assert "no-store" in response["Cache-Control"]
    sign.assert_called_once_with("random.png")


def test_storage_signed_url_and_failures(settings, monkeypatch):
    """Test storage signed url and failures."""
    settings.BUG_REPORT_STORAGE_URL = "https://storage.example"
    settings.BUG_REPORT_STORAGE_SECRET = "server-secret"
    settings.BUG_REPORT_STORAGE_BUCKET = "bug-reports"
    response = Mock(status_code=200)
    response.json.return_value = {"signedURL": "/object/sign/bug-reports/a.png?token=abc"}
    request = Mock(return_value=response)
    monkeypatch.setattr(storage.requests, "request", request)
    assert storage.signed_screenshot_url("a.png") == (
        "https://storage.example/storage/v1/object/sign/bug-reports/a.png?token=abc"
    )
    assert request.call_args.kwargs["json"] == {"expiresIn": 300}
    assert request.call_args.kwargs["headers"] == {"apikey": "server-secret"}
    assert request.call_args.kwargs["allow_redirects"] is False
    response.json.return_value = {"signedURL": "https://attacker.invalid"}
    with pytest.raises(ScreenshotStorageError):
        storage.signed_screenshot_url("a.png")
    request.side_effect = requests.Timeout()
    with pytest.raises(ScreenshotStorageError):
        storage.upload_screenshot("a.png", b"x", "image/png")


def with_permission(user, codename):
    """Grant a bug report permission and reload the user, dropping Django's permission cache."""
    user.user_permissions.add(Permission.objects.get(codename=codename))
    return type(user).objects.get(pk=user.pk)


@pytest.fixture(name="report_reader")
def report_reader_fixture(admin_user):
    """Staff account allowed to read reports through the API."""
    return with_permission(admin_user, "view_bugreport")


@pytest.mark.django_db
def test_report_endpoints_require_staff_with_bug_report_permission(
    api_client, user, admin_user, monkeypatch
):
    """Only staff with the bug report permission get in, the same rule as the Django admin."""
    monkeypatch.setattr("bug_reports.views.signed_screenshot_url", Mock(return_value="https://x"))
    report = BugReport.objects.create(title="test", screenshot_key="random.png")
    urls = [
        reverse("bug-report-list"),
        reverse("bug-report-screenshot", args=[report.pk]),
    ]
    for url in urls:
        assert api_client.get(url).status_code == 401
    for account in (user, admin_user, with_permission(user, "view_bugreport")):
        api_client.force_authenticate(user=account)
        for url in urls:
            response = api_client.get(url)
            assert response.status_code == 403
            assert response.data["detail"] == (
                "Sua conta precisa da permissão para ver reportes de erro."
            )
    superuser = type(admin_user).objects.create_superuser(
        email="root@example.invalid", password="Test#Passw0rd!", full_name="Root"
    )
    changer = type(admin_user).objects.create_user(
        email="changer@example.invalid",
        password="Test#Passw0rd!",
        full_name="Changer",
        is_staff=True,
    )
    allowed = (
        with_permission(admin_user, "view_bugreport"),
        with_permission(changer, "change_bugreport"),
        superuser,
    )
    for account in allowed:
        api_client.force_authenticate(user=account)
        for url in urls:
            assert api_client.get(url).status_code == 200


@pytest.mark.django_db
def test_report_list_is_newest_first_without_storage_key(api_client, report_reader, user):
    """The list shows who sent each report and hides where the image is stored."""
    older = BugReport.objects.create(title="Older", description="Steps", screenshot_key="a.png")
    newer = BugReport.objects.create(
        title="Newer", contact_email="reply@example.com", reporter=user
    )
    BugReport.objects.filter(pk=older.pk).update(created_at=timezone.now() - timedelta(days=1))
    api_client.force_authenticate(user=report_reader)
    response = api_client.get(reverse("bug-report-list"))
    assert response.status_code == 200
    assert [row["id"] for row in response.data] == [str(newer.pk), str(older.pk)]
    newest, oldest = response.data
    basic_fields = {"id", "title", "description", "contact_email", "created_at"}
    assert set(newest) == basic_fields | {"has_screenshot", "reporter"}
    assert newest["reporter"] == {
        "id": str(user.pk),
        "full_name": user.full_name,
        "email": user.email,
    }
    assert (newest["has_screenshot"], newest["contact_email"]) == (False, "reply@example.com")
    assert (oldest["reporter"], oldest["has_screenshot"]) == (None, True)
    assert "a.png" not in str(response.content)


@pytest.mark.django_db
def test_report_screenshot_returns_uncached_signed_link(api_client, report_reader, monkeypatch):
    """The panel gets the same five-minute link as the Django admin, never cached."""
    report = BugReport.objects.create(title="test", screenshot_key="random.png")
    sign = Mock(return_value="https://example.invalid/private")
    monkeypatch.setattr("bug_reports.views.signed_screenshot_url", sign)
    api_client.force_authenticate(user=report_reader)
    response = api_client.get(reverse("bug-report-screenshot", args=[report.pk]))
    assert response.status_code == 200
    assert response.data == {"url": "https://example.invalid/private"}
    assert "no-store" in response["Cache-Control"]
    sign.assert_called_once_with("random.png")


@pytest.mark.django_db
def test_report_screenshot_missing_image_or_report(api_client, report_reader, monkeypatch):
    """A report without an image, or an unknown id, is a 404 that never reaches storage."""
    sign = Mock()
    monkeypatch.setattr("bug_reports.views.signed_screenshot_url", sign)
    report = BugReport.objects.create(title="test")
    api_client.force_authenticate(user=report_reader)
    response = api_client.get(reverse("bug-report-screenshot", args=[report.pk]))
    assert response.status_code == 404
    assert response.data["detail"] == "Este reporte não tem imagem."
    response = api_client.get(reverse("bug-report-screenshot", args=[uuid.uuid4()]))
    assert response.status_code == 404
    assert response.data["detail"] == "Reporte não encontrado."
    sign.assert_not_called()


@pytest.mark.django_db
def test_report_screenshot_storage_failure(api_client, report_reader, monkeypatch):
    """A storage failure is a 503 with a message, not a server error."""
    monkeypatch.setattr(
        "bug_reports.views.signed_screenshot_url", Mock(side_effect=ScreenshotStorageError)
    )
    report = BugReport.objects.create(title="test", screenshot_key="random.png")
    api_client.force_authenticate(user=report_reader)
    response = api_client.get(reverse("bug-report-screenshot", args=[report.pk]))
    assert response.status_code == 503
    assert "detail" in response.data
