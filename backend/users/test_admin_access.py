"""Tests for the admin panel's read access to other users' data.

Covers the ``user_id`` parameter of every list endpoint and the progress
totals returned by the user list.
"""

# Pytest injects fixtures by matching function argument names, which
# intentionally references fixture functions defined in this module.
# pylint: disable=redefined-outer-name

import uuid
from datetime import timedelta

import pytest
from django.urls import reverse
from django.utils import timezone

from matching.models import MatchResult
from passports.models import CandidatePreparationSelfAssessment, StudyTrack, TalentPassport
from resumes.models import ResumeNormalization, ResumeSubmission

LIST_ROUTES = [
    "resumes:resume-list-create",
    "jobs:job-posting-list-create",
    "matching:match-list-create",
    "assessments:assessment-list-create",
    "passports:passport-list-create",
    "passports:waiting-readiness",
]
READINESS_URL = reverse("passports:waiting-readiness")


@pytest.fixture
def complete_flow_factory(
    normalized_resume_factory,
    normalized_job_posting_factory,
    match_result_factory,
    graded_assessment_factory,
):
    """Return a callable creating one row per step, and their ids by route."""

    def create(owner):
        resume = normalized_resume_factory(owner)
        job = normalized_job_posting_factory(owner)
        readiness = CandidatePreparationSelfAssessment.objects.create(
            user=owner,
            resume=resume,
            job_posting=job,
            perceived_preparation_percentage=40,
            application_threshold_percentage=70,
        )
        match = match_result_factory(resume, job)
        result = graded_assessment_factory(resume, job)
        passport = TalentPassport.objects.create(
            user=owner,
            resume=resume,
            job_posting=job,
            match_result=match,
            assessment_result=result,
            success=True,
        )
        StudyTrack.objects.create(talent_passport=passport, success=True)
        rows = [resume, job, match, result.assessment, passport, readiness]
        return dict(zip(LIST_ROUTES, (str(row.id) for row in rows)))

    return create


@pytest.mark.django_db
@pytest.mark.parametrize("route", LIST_ROUTES)
def test_admin_reads_only_the_requested_users_rows(
    admin_client, admin_user, user, other_user, complete_flow_factory, route
):
    """With user_id, an admin gets that user's rows and nobody else's."""
    expected = complete_flow_factory(user)
    complete_flow_factory(other_user)
    complete_flow_factory(admin_user)

    response = admin_client.get(reverse(route), {"user_id": str(user.id)})

    assert response.status_code == 200
    assert [str(row["id"]) for row in response.data] == [expected[route]]


@pytest.mark.django_db
@pytest.mark.parametrize("route", LIST_ROUTES)
def test_user_id_is_forbidden_for_regular_users(
    auth_client, user, other_user, complete_flow_factory, route
):
    """A regular user is refused, even when asking for their own id."""
    complete_flow_factory(other_user)

    for requested in (other_user, user):
        response = auth_client.get(reverse(route), {"user_id": str(requested.id)})

        assert response.status_code == 403


@pytest.mark.django_db
@pytest.mark.parametrize("route", LIST_ROUTES)
def test_user_id_requires_authentication(api_client, user, route):
    """An anonymous request is rejected."""
    response = api_client.get(reverse(route), {"user_id": str(user.id)})

    assert response.status_code == 401


@pytest.mark.django_db
@pytest.mark.parametrize("route", LIST_ROUTES)
@pytest.mark.parametrize("user_id", [str(uuid.uuid4()), "not-a-uuid", ""])
def test_unknown_user_id_returns_404(
    admin_client, admin_user, complete_flow_factory, route, user_id
):
    """An unknown or malformed id never falls back to the admin's own rows."""
    complete_flow_factory(admin_user)

    response = admin_client.get(reverse(route), {"user_id": user_id})

    assert response.status_code == 404


@pytest.mark.django_db
@pytest.mark.parametrize("route", LIST_ROUTES[:-1])
def test_admin_without_user_id_reads_own_rows(
    admin_client, admin_user, user, complete_flow_factory, route
):
    """Without user_id, the site keeps showing an admin only their own data."""
    complete_flow_factory(user)
    expected = complete_flow_factory(admin_user)

    response = admin_client.get(reverse(route))

    assert [str(row["id"]) for row in response.data] == [expected[route]]


@pytest.mark.django_db
def test_admin_reads_one_readiness_pair_of_another_user(
    admin_client, user, complete_flow_factory
):
    """user_id also works together with the resume and job identifiers."""
    ids = complete_flow_factory(user)
    pair = {
        "resume_id": ids["resumes:resume-list-create"],
        "job_id": ids["jobs:job-posting-list-create"],
    }

    response = admin_client.get(READINESS_URL, {**pair, "user_id": str(user.id)})

    assert response.status_code == 200
    assert response.data["id"] == ids["passports:waiting-readiness"]
    assert admin_client.get(READINESS_URL, pair).status_code == 404


@pytest.mark.django_db
def test_create_ignores_user_id(admin_client, admin_user, user, monkeypatch):
    """A resume posted with user_id still belongs to the authenticated admin."""
    monkeypatch.setattr(
        "resumes.views.normalize_resume",
        lambda text: {"resume_title": "Backend Developer", "technical_skills": []},
    )

    response = admin_client.post(
        f"{reverse('resumes:resume-list-create')}?user_id={user.id}",
        {"source": "text", "raw_text": "Experiência profissional com Python. " * 20},
        format="json",
    )

    assert response.status_code == 201
    assert ResumeSubmission.objects.get().submitted_by == admin_user


@pytest.mark.django_db
def test_detail_and_delete_ignore_user_id(admin_client, user, complete_flow_factory):
    """user_id opens the lists only: it cannot delete another user's match."""
    match_id = complete_flow_factory(user)["matching:match-list-create"]
    url = f"{reverse('matching:match-detail', kwargs={'pk': match_id})}?user_id={user.id}"

    assert admin_client.get(url).status_code == 404
    assert admin_client.delete(url).status_code == 404
    assert MatchResult.objects.filter(pk=match_id).exists()


def user_row(client, user):
    """Return the user's row from the admin user list."""
    response = client.get(reverse("user-list"))
    assert response.status_code == 200
    return next(row for row in response.data if row["id"] == str(user.id))


def step_totals(row):
    """Return the row's totals in step order, ending with the failures."""
    return [
        row[f"{step}_count"]
        for step in (
            "submissions",
            "matches",
            "assessments",
            "graded_assessments",
            "passports",
            "study_tracks",
            "failures",
        )
    ]


@pytest.mark.django_db
def test_user_list_counts_each_step(admin_client, user, other_user, complete_flow_factory):
    """Totals are per user and are not multiplied by the rows of other steps."""
    for _ in range(3):
        complete_flow_factory(user)
    complete_flow_factory(other_user)

    assert step_totals(user_row(admin_client, user)) == [3, 3, 3, 3, 3, 3, 0]
    assert step_totals(user_row(admin_client, other_user)) == [1, 1, 1, 1, 1, 1, 0]


@pytest.mark.django_db
def test_user_list_counts_failures(
    admin_client, user, complete_flow_factory, normalized_job_posting_factory
):
    """A failed step counts as a failure and not as a completed step."""
    complete_flow_factory(user)
    failed = ResumeSubmission.objects.create(submitted_by=user, source="text", raw_text="x")
    ResumeNormalization.objects.create(resume=failed, success=False, error_message="LLM")
    MatchResult.objects.create(
        resume=failed, job_posting=normalized_job_posting_factory(user), success=False
    )

    assert step_totals(user_row(admin_client, user)) == [2, 1, 1, 1, 1, 1, 2]


@pytest.mark.django_db
def test_user_list_reports_account_without_submissions(admin_client, user):
    """An account that never submitted has zero totals and its sign-up as last activity."""
    user.email_verification_pending = True
    user.save()

    row = user_row(admin_client, user)

    assert step_totals(row) == [0] * 7
    assert row["email_verification_pending"] is True
    assert row["last_activity_at"] == row["date_joined"]


@pytest.mark.django_db
def test_user_list_last_activity_is_the_newest_step(admin_client, user, complete_flow_factory):
    """The newest step wins, whichever step it is."""
    complete_flow_factory(user)
    newest = timezone.now() + timedelta(days=1)
    TalentPassport.objects.filter(user=user).update(updated_at=newest)

    row = user_row(admin_client, user)

    assert row["last_activity_at"] == timezone.localtime(newest).isoformat().replace("+00:00", "Z")


@pytest.mark.django_db
def test_user_list_query_count_does_not_grow(
    admin_client, user_factory, complete_flow_factory, django_assert_num_queries
):
    """The totals come in the same query as the users."""
    for _ in range(3):
        complete_flow_factory(user_factory())

    with django_assert_num_queries(1):
        admin_client.get(reverse("user-list"))


@pytest.mark.django_db
def test_user_list_never_exposes_password(admin_client, user):
    """The extended serializer keeps the password write-only."""
    assert "password" not in user_row(admin_client, user)
