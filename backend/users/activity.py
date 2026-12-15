"""Per-user progress totals shown in the admin panel's user list."""

from django.db.models import Count, IntegerField, Max, OuterRef, Subquery, Value
from django.db.models.functions import Coalesce, Greatest

from assessments.models import Assessment, AssessmentResult
from jobs.models import JobPostingNormalization, JobPostingSubmission
from matching.models import MatchResult
from passports.models import StudyTrack, TalentPassport
from resumes.models import ResumeNormalization, ResumeSubmission

# Every step that stores a ``success`` flag, with the lookup to its owner.
STEP_OWNERS = {
    ResumeNormalization: "resume__submitted_by",
    JobPostingNormalization: "job_posting__submitted_by",
    MatchResult: "resume__submitted_by",
    Assessment: "resume__submitted_by",
    AssessmentResult: "assessment__resume__submitted_by",
    TalentPassport: "user",
    StudyTrack: "talent_passport__user",
}


def _per_user(queryset, owner, aggregate):
    """Return a subquery aggregating one user's rows, or NULL without any row.

    Separate subqueries keep the totals independent: joining every step in a
    single query would multiply the rows and inflate the counts.
    """
    return Subquery(
        queryset.filter(**{owner: OuterRef("pk")})
        .order_by()
        .values(owner)
        .annotate(value=aggregate)
        .values("value")
    )


def _count(queryset, owner):
    """Return how many rows of the queryset belong to each user."""
    return Coalesce(_per_user(queryset, owner, Count("pk")), 0, output_field=IntegerField())


def _steps(model, success):
    """Return the count of one step's rows with the given outcome."""
    return _count(model.objects.filter(success=success), STEP_OWNERS[model])


def _latest(model, owner, field):
    """Return the newest timestamp, falling back to the sign-up date.

    The fallback matters because GREATEST returns NULL on SQLite as soon as
    one argument is NULL.
    """
    return Coalesce(_per_user(model.objects.all(), owner, Max(field)), "date_joined")


def with_activity(users):
    """Annotate a User queryset with totals per step, failures, and last activity."""
    return users.annotate(
        submissions_count=_count(ResumeSubmission.objects.all(), "submitted_by"),
        matches_count=_steps(MatchResult, True),
        assessments_count=_steps(Assessment, True),
        graded_assessments_count=_steps(AssessmentResult, True),
        passports_count=_steps(TalentPassport, True),
        study_tracks_count=_steps(StudyTrack, True),
        failures_count=sum((_steps(model, False) for model in STEP_OWNERS), start=Value(0)),
        last_activity_at=Greatest(
            _latest(ResumeSubmission, "submitted_by", "created_at"),
            _latest(JobPostingSubmission, "submitted_by", "created_at"),
            _latest(MatchResult, "resume__submitted_by", "updated_at"),
            _latest(Assessment, "resume__submitted_by", "updated_at"),
            _latest(AssessmentResult, "assessment__resume__submitted_by", "created_at"),
            _latest(TalentPassport, "user", "updated_at"),
        ),
    )
