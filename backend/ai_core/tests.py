"""Endpoint tests for the ai_core app: prompt list/create/detail/update."""

import uuid

import pytest
from django.urls import reverse

from .models import Prompt
from .prompt_catalog import PROMPT_CATALOG, missing_placeholders, placeholders_in

LIST_URL = reverse("ai_core:prompt-list")
CREATE_URL = reverse("ai_core:prompt-create")


def detail_url(pk):
    """Return the retrieve URL for a given prompt id."""
    return reverse("ai_core:prompt-detail", kwargs={"pk": pk})


def update_url(pk):
    """Return the update URL for a given prompt id."""
    return reverse("ai_core:prompt-update", kwargs={"pk": pk})


@pytest.mark.django_db
def test_list_requires_authentication(api_client):
    """An anonymous request is rejected."""
    response = api_client.get(LIST_URL)

    assert response.status_code == 401


@pytest.mark.django_db
def test_list_forbidden_for_non_admin(auth_client):
    """A regular authenticated user cannot list prompts."""
    response = auth_client.get(LIST_URL)

    assert response.status_code == 403


@pytest.mark.django_db
def test_list_returns_prompts_for_admin(admin_client):
    """Existing prompts are returned to an admin caller."""
    Prompt.objects.create(prompt_description="job_normalization", prompt_detail="v1")

    response = admin_client.get(LIST_URL)

    assert response.status_code == 200
    assert len(response.data) == 1


@pytest.mark.django_db
def test_create_forbidden_for_non_admin(auth_client):
    """A regular authenticated user cannot publish a prompt."""
    response = auth_client.post(
        CREATE_URL,
        {"prompt_description": "job_normalization", "prompt_detail": "hello $job"},
        format="json",
    )

    assert response.status_code == 403


@pytest.mark.django_db
def test_create_rejects_missing_fields(admin_client):
    """Missing required fields return 400."""
    response = admin_client.post(CREATE_URL, {}, format="json")

    assert response.status_code == 400
    assert "prompt_description" in response.data
    assert "prompt_detail" in response.data


@pytest.mark.django_db
def test_create_publishes_a_new_prompt(admin_client):
    """A valid create returns 201 with version 1 and is_active True by default."""
    response = admin_client.post(
        CREATE_URL,
        {"prompt_description": "job_normalization", "prompt_detail": "hello $job"},
        format="json",
    )

    assert response.status_code == 201
    assert response.data["version"] == 1
    assert response.data["is_active"] is True


@pytest.mark.django_db
def test_create_publishes_a_second_version_of_an_existing_description(admin_client):
    """Creating with an already-used prompt_description publishes version 2.

    DRF's automatic uniqueness checks can't see that prompt_description is
    only conditionally unique (and mis-derive a check on the read-only
    version field), which would otherwise reject every republish of an
    existing prompt; Prompt.publish() is the actual source of truth here.
    """
    Prompt.objects.create(prompt_description="job_normalization", prompt_detail="v1")

    response = admin_client.post(
        CREATE_URL,
        {"prompt_description": "job_normalization", "prompt_detail": "v2 $job"},
        format="json",
    )

    assert response.status_code == 201
    assert response.data["version"] == 2
    assert Prompt.objects.filter(prompt_description="job_normalization").count() == 2


@pytest.mark.django_db
def test_detail_forbidden_for_non_admin(auth_client):
    """A regular authenticated user cannot retrieve a prompt."""
    prompt = Prompt.objects.create(prompt_description="job_normalization", prompt_detail="v1")

    response = auth_client.get(detail_url(prompt.id))

    assert response.status_code == 403


@pytest.mark.django_db
def test_detail_returns_404_for_unknown_id(admin_client):
    """A nonexistent id returns 404 for an admin."""
    response = admin_client.get(detail_url(uuid.uuid4()))

    assert response.status_code == 404


@pytest.mark.django_db
def test_detail_returns_existing_prompt(admin_client):
    """An existing prompt is returned by id to an admin."""
    prompt = Prompt.objects.create(prompt_description="job_normalization", prompt_detail="v1")

    response = admin_client.get(detail_url(prompt.id))

    assert response.status_code == 200
    assert response.data["id"] == str(prompt.id)


@pytest.mark.django_db
def test_update_forbidden_for_non_admin(auth_client):
    """A regular authenticated user cannot update a prompt."""
    prompt = Prompt.objects.create(prompt_description="job_normalization", prompt_detail="v1")

    response = auth_client.put(
        update_url(prompt.id),
        {"prompt_description": "job_normalization", "prompt_detail": "v2 $job"},
        format="json",
    )

    assert response.status_code == 403


@pytest.mark.django_db
def test_update_returns_404_for_unknown_id(admin_client):
    """A nonexistent id returns 404 for an admin."""
    response = admin_client.put(
        update_url(uuid.uuid4()),
        {"prompt_description": "x", "prompt_detail": "y"},
        format="json",
    )

    assert response.status_code == 404


@pytest.mark.django_db
def test_update_publishes_a_new_version_when_detail_changes(admin_client):
    """Editing the detail publishes a new, separate version row."""
    prompt = Prompt.objects.create(prompt_description="job_normalization", prompt_detail="v1")

    response = admin_client.put(
        update_url(prompt.id),
        {"prompt_description": "job_normalization", "prompt_detail": "v2 $job"},
        format="json",
    )

    assert response.status_code == 200
    assert response.data["version"] == 2
    assert response.data["id"] != str(prompt.id)
    assert Prompt.objects.filter(prompt_description="job_normalization").count() == 2


@pytest.mark.django_db
def test_update_does_not_duplicate_when_detail_is_unchanged(admin_client):
    """Submitting the same detail again does not create a redundant version."""
    prompt = Prompt.objects.create(
        prompt_description="job_normalization", prompt_detail="v1 $job"
    )

    response = admin_client.put(
        update_url(prompt.id),
        {"prompt_description": "job_normalization", "prompt_detail": "v1 $job"},
        format="json",
    )

    assert response.status_code == 200
    assert response.data["id"] == str(prompt.id)
    assert Prompt.objects.filter(prompt_description="job_normalization").count() == 1


@pytest.mark.django_db
def test_create_publishes_a_version_when_only_the_effort_changes(admin_client):
    """The effort is part of the version: changing it alone publishes a new one."""
    Prompt.publish("job_normalization", "v1 $job")

    response = admin_client.post(
        CREATE_URL,
        {
            "prompt_description": "job_normalization",
            "prompt_detail": "v1 $job",
            "reasoning_effort": "low",
        },
        format="json",
    )

    assert response.status_code == 201
    assert response.data["version"] == 2
    assert response.data["reasoning_effort"] == "low"
    previous = Prompt.objects.get(prompt_description="job_normalization", version=1)
    assert previous.reasoning_effort == ""
    assert previous.is_active is False


@pytest.mark.django_db
def test_create_without_effort_keeps_the_active_one(admin_client):
    """A caller that only sends the text does not reset the effort."""
    Prompt.publish("job_normalization", "v1 $job", reasoning_effort="low")

    response = admin_client.post(
        CREATE_URL,
        {"prompt_description": "job_normalization", "prompt_detail": "v2 $job"},
        format="json",
    )

    assert response.status_code == 201
    assert response.data["version"] == 2
    assert response.data["reasoning_effort"] == "low"


@pytest.mark.django_db
def test_create_with_empty_effort_goes_back_to_the_model_default(admin_client):
    """An empty effort is a choice, different from leaving the field out."""
    Prompt.publish("job_normalization", "v1 $job", reasoning_effort="low")

    response = admin_client.post(
        CREATE_URL,
        {
            "prompt_description": "job_normalization",
            "prompt_detail": "v1 $job",
            "reasoning_effort": "",
        },
        format="json",
    )

    assert response.status_code == 201
    assert response.data["version"] == 2
    assert response.data["reasoning_effort"] == ""


@pytest.mark.django_db
@pytest.mark.parametrize("effort", ["turbo", "LOW", None])
def test_create_rejects_an_unknown_effort(admin_client, effort):
    """Only the listed efforts are accepted."""
    response = admin_client.post(
        CREATE_URL,
        {
            "prompt_description": "job_normalization",
            "prompt_detail": "v1 $job",
            "reasoning_effort": effort,
        },
        format="json",
    )

    assert response.status_code == 400
    assert "reasoning_effort" in response.data
    assert not Prompt.objects.exists()


@pytest.mark.django_db
def test_update_changes_only_the_effort(admin_client):
    """PATCH with just the effort publishes a version with the same text."""
    prompt, _ = Prompt.publish("job_normalization", "v1 $job")

    response = admin_client.patch(
        update_url(prompt.id), {"reasoning_effort": "high"}, format="json"
    )

    assert response.status_code == 200
    assert response.data["version"] == 2
    assert response.data["prompt_detail"] == "v1 $job"
    assert response.data["reasoning_effort"] == "high"


@pytest.mark.django_db
def test_publish_does_not_duplicate_the_same_text_and_effort():
    """Publishing exactly what the latest version holds creates nothing."""
    first, _ = Prompt.publish("job_normalization", "v1 $job", reasoning_effort="low")

    same, created = Prompt.publish("job_normalization", "v1 $job", reasoning_effort="low")

    assert created is False
    assert same == first


@pytest.mark.django_db
def test_publish_inherits_the_effort_of_the_active_version_not_the_latest():
    """An inactive draft does not decide the effort of the next version."""
    Prompt.publish("job_normalization", "v1 $job", reasoning_effort="low")
    Prompt.publish("job_normalization", "draft $job", reasoning_effort="max", is_active=False)

    prompt, created = Prompt.publish("job_normalization", "v3 $job")

    assert created is True
    assert prompt.version == 3
    assert prompt.reasoning_effort == "low"


CATALOG_URL = reverse("ai_core:prompt-catalog")


def valid_text(prompt_key):
    """Return a prompt text that uses every variable the catalog lists for a key."""
    return "Prompt " + " ".join(f"${name}" for name in PROMPT_CATALOG[prompt_key].placeholders)


@pytest.mark.django_db
def test_catalog_requires_authentication(api_client):
    """An anonymous request is rejected."""
    assert api_client.get(CATALOG_URL).status_code == 401


@pytest.mark.django_db
def test_catalog_forbidden_for_non_admin(auth_client):
    """A regular authenticated user cannot read the catalog."""
    assert auth_client.get(CATALOG_URL).status_code == 403


@pytest.mark.django_db
def test_catalog_lists_every_catalog_key_in_order(admin_client):
    """Every catalog key is listed, even before any version exists."""
    response = admin_client.get(CATALOG_URL)

    assert response.status_code == 200
    assert [item["key"] for item in response.data] == list(PROMPT_CATALOG)
    first = response.data[0]
    assert first["label"] == PROMPT_CATALOG[first["key"]].label
    assert first["placeholders"] == list(PROMPT_CATALOG[first["key"]].placeholders)
    assert first["in_catalog"] is True
    assert first["active_version"] is None
    assert first["latest_version"] is None
    assert first["versions_count"] == 0
    assert first["active_published_at"] is None
    assert first["reasoning_effort"] is None


@pytest.mark.django_db
def test_catalog_summarizes_versions_without_texts(admin_client):
    """The summary reports the active and latest versions and leaves out the texts."""
    Prompt.publish("job_normalization", "v1 $job")
    Prompt.publish("job_normalization", "v2 $job", reasoning_effort="low")
    Prompt.publish("job_normalization", "v3 $job", reasoning_effort="max", is_active=False)

    response = admin_client.get(CATALOG_URL)

    item = next(row for row in response.data if row["key"] == "job_normalization")
    assert item["active_version"] == 2
    assert item["latest_version"] == 3
    assert item["versions_count"] == 3
    assert item["active_published_at"] is not None
    assert item["reasoning_effort"] == "low"
    assert "prompt_detail" not in item


@pytest.mark.django_db
def test_catalog_lists_unknown_database_keys_last(admin_client):
    """A key stored in the database but missing from the catalog still shows up."""
    Prompt.publish("legacy_prompt", "old text")

    response = admin_client.get(CATALOG_URL)

    last = response.data[-1]
    assert last["key"] == "legacy_prompt"
    assert last["in_catalog"] is False
    assert last["label"] == "legacy_prompt"
    assert last["placeholders"] == []
    assert last["active_version"] == 1


@pytest.mark.django_db
def test_list_filters_by_prompt_description(admin_client):
    """?prompt_description= returns only the versions of that prompt, newest first."""
    Prompt.publish("job_normalization", "v1 $job")
    Prompt.publish("job_normalization", "v2 $job")
    Prompt.publish("resume_normalization", "v1 $resume")

    response = admin_client.get(LIST_URL, {"prompt_description": "job_normalization"})

    assert response.status_code == 200
    assert [row["version"] for row in response.data] == [2, 1]
    assert {row["prompt_description"] for row in response.data} == {"job_normalization"}


@pytest.mark.django_db
def test_create_rejects_text_missing_a_variable(admin_client):
    """Publishing a text without a variable the code fills in returns 400."""
    response = admin_client.post(
        CREATE_URL,
        {"prompt_description": "job_resume_matching_analysis", "prompt_detail": "Só $resume"},
        format="json",
    )

    assert response.status_code == 400
    assert "$job" in str(response.data["prompt_detail"])
    assert not Prompt.objects.exists()


@pytest.mark.django_db
def test_create_accepts_text_with_every_variable(admin_client):
    """A text using every catalog variable is published."""
    response = admin_client.post(
        CREATE_URL,
        {
            "prompt_description": "question_generation",
            "prompt_detail": valid_text("question_generation"),
        },
        format="json",
    )

    assert response.status_code == 201


@pytest.mark.django_db
def test_create_does_not_check_keys_outside_the_catalog(admin_client):
    """Keys the code does not call have no variables to check."""
    response = admin_client.post(
        CREATE_URL,
        {"prompt_description": "experimental_prompt", "prompt_detail": "no variables"},
        format="json",
    )

    assert response.status_code == 201


@pytest.mark.django_db
def test_update_rejects_text_missing_a_variable(admin_client):
    """Editing a prompt into a text without its variable returns 400 and keeps the active version."""
    prompt, _ = Prompt.publish("resume_normalization", "v1 $resume")

    response = admin_client.put(
        update_url(prompt.id),
        {"prompt_description": "resume_normalization", "prompt_detail": "v2 sem variável"},
        format="json",
    )

    assert response.status_code == 400
    assert "$resume" in str(response.data["prompt_detail"])
    assert Prompt.objects.get(prompt_description="resume_normalization", is_active=True) == prompt


def test_placeholders_follow_string_template_rules():
    """${name} counts, the $$ escape does not, exactly as run_prompt substitutes."""
    assert placeholders_in("a ${job} b $resume c $$seniority d $10") == {"job", "resume"}
    assert missing_placeholders("job_resume_matching_analysis", "$$job ${resume}") == ["job"]
    assert missing_placeholders("not_in_catalog", "") == []


def test_every_service_prompt_key_is_in_the_catalog():
    """A renamed or new PROMPT_KEY in a service must be added to the catalog too."""
    from assessments.services import answer_evaluation, question_generation
    from jobs.services import job_llm_normalization
    from matching.services import matching_llm_analysis
    from passports.services import profile_recommendations, study_track
    from resumes.services import resume_llm_normalization

    service_keys = {
        module.PROMPT_KEY
        for module in (
            answer_evaluation,
            question_generation,
            job_llm_normalization,
            matching_llm_analysis,
            profile_recommendations,
            study_track,
            resume_llm_normalization,
        )
    }

    assert service_keys == set(PROMPT_CATALOG)
