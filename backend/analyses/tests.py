"""Tests for the staff-only analysis catalog."""

import base64
from io import BytesIO

import pytest
from django.urls import reverse
from PIL import Image

from .models import Analysis

LIST_URL = reverse("analyses:analysis-list")


def detail_url(analysis):
    """Return the detail URL for an analysis."""
    return reverse("analyses:analysis-detail", kwargs={"pk": analysis.pk})


@pytest.mark.django_db
def test_catalog_requires_authentication(api_client):
    """Anonymous users cannot read the catalog."""
    assert api_client.get(LIST_URL).status_code == 401


@pytest.mark.django_db
def test_catalog_requires_staff(auth_client):
    """Non-staff users cannot read or change entries."""
    analysis = Analysis.objects.create(title="Uso de e-mails")
    assert auth_client.get(LIST_URL).status_code == 403
    assert auth_client.post(LIST_URL, {"title": "Outra análise"}, format="json").status_code == 403
    response = auth_client.patch(detail_url(analysis), {"title": "Alterada"}, format="json")
    assert response.status_code == 403
    analysis.refresh_from_db()
    assert analysis.title == "Uso de e-mails"


@pytest.mark.django_db
def test_staff_can_create_list_and_edit_analysis(admin_client):
    """Staff can manage notebook metadata without generating a report."""
    response = admin_client.post(
        LIST_URL,
        {
            "title": "Uso de e-mails",
            "description": "Consumo diário",
            "notebook_url": "https://colab.research.google.com/drive/example",
            "image_url": "https://example.com/cover.png",
        },
        format="json",
    )
    assert response.status_code == 201
    analysis = Analysis.objects.get(pk=response.data["id"])
    assert analysis.image_url == "https://example.com/cover.png"
    assert admin_client.get(LIST_URL).data[0]["title"] == "Uso de e-mails"

    response = admin_client.patch(
        detail_url(analysis), {"title": "Uso de e-mails Brevo", "notebook_url": ""}, format="json"
    )
    assert response.status_code == 200
    analysis.refresh_from_db()
    assert analysis.title == "Uso de e-mails Brevo"
    assert analysis.notebook_url == ""


@pytest.mark.django_db
@pytest.mark.parametrize(
    "url",
    [
        "http://example.com/notebook",
        "https://user:password@example.com/notebook",
        "javascript:alert(1)",
    ],
)
def test_catalog_rejects_unsafe_notebook_links(admin_client, url):
    """Saved links must be HTTPS and cannot contain credentials."""
    response = admin_client.post(LIST_URL, {"title": "Análise", "notebook_url": url}, format="json")
    assert response.status_code == 400
    assert "notebook_url" in response.data


@pytest.mark.django_db
def test_notebook_link_is_optional_but_title_is_required(admin_client):
    """An analysis can be created before its notebook exists."""
    assert admin_client.post(LIST_URL, {"title": "Brevo"}, format="json").status_code == 201
    assert admin_client.post(LIST_URL, {"title": "   "}, format="json").status_code == 400


@pytest.mark.django_db
def test_catalog_rejects_unsafe_image_links(admin_client):
    """Cover images use HTTPS without embedded credentials, too."""
    response = admin_client.post(
        LIST_URL, {"title": "Análise", "image_url": "http://example.com/cover.png"}, format="json"
    )
    assert response.status_code == 400
    assert "image_url" in response.data


@pytest.mark.django_db
def test_staff_can_save_extracted_notebook_cover(admin_client):
    """The card image is retained with the analysis, without its notebook."""
    image = BytesIO()
    Image.new("RGB", (2, 2), "indigo").save(image, format="PNG")
    cover = "data:image/png;base64," + base64.b64encode(image.getvalue()).decode("ascii")

    response = admin_client.post(
        LIST_URL, {"title": "Análise", "cover_image": cover}, format="json"
    )

    assert response.status_code == 201
    assert response.data["cover_image"] == cover
    assert admin_client.get(LIST_URL).data[0]["cover_image"] == cover


@pytest.mark.django_db
@pytest.mark.parametrize(
    "cover", ["data:image/svg+xml;base64,PHN2Zz4=", "data:image/png;base64,YWJj"]
)
def test_catalog_rejects_invalid_cover_data(admin_client, cover):
    """Reject executable formats and data that is not the declared image type."""
    response = admin_client.post(
        LIST_URL, {"title": "Análise", "cover_image": cover}, format="json"
    )
    assert response.status_code == 400
    assert "cover_image" in response.data
