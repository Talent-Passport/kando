"""Tests for the public health check routes."""

import pytest
from django.db import OperationalError
from django.test import Client

from ai_core.models import Prompt


def test_health_check_does_not_touch_the_database(client):
    """The deploy probe answers without any database access."""
    response = client.get("/health/")

    assert response.status_code == 200


@pytest.mark.django_db
def test_database_health_check_runs_a_query(client, django_assert_num_queries):
    """The scheduled ping is public and reaches the database."""
    with django_assert_num_queries(1):
        response = client.get("/health/db/")

    assert response.status_code == 200


def test_database_health_check_fails_when_the_database_is_down(monkeypatch):
    """A database failure must not be reported as healthy."""

    def fail():
        raise OperationalError("database is down")

    monkeypatch.setattr(Prompt.objects, "exists", fail)

    response = Client(raise_request_exception=False).get("/health/db/")

    assert response.status_code == 500
