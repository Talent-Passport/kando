// Pure functions that turn the API lists of one user into "flows", and the
// user list into the funnel. No React and no requests, so the rules can be
// checked on their own.
//
// A flow is one resume + job posting pair. The API has no such record: the
// pair only appears inside the self-assessment, match, assessment and
// passport, so the flows are the union of the pairs found in those lists.

/** Stands for the missing half of a flow whose resume or job has no pair. */
export const NO_PAIR = "-";

/** Steps of a flow, in the order they happen. */
export const FLOW_STEPS = [
  { key: "resume", label: "Currículo" },
  { key: "job", label: "Vaga" },
  { key: "match", label: "Matching" },
  { key: "assessment", label: "Simulado" },
  { key: "result", label: "Respostas" },
  { key: "passport", label: "Passaporte" },
  { key: "track", label: "Trilha" },
];

function stepState(record) {
  if (!record) return { status: "pending", error: null };
  if (record.success) return { status: "done", error: null };
  return { status: "failed", error: record.error_message || null };
}

function pairKey(resumeId, jobId) {
  return `${resumeId ?? NO_PAIR}:${jobId ?? NO_PAIR}`;
}

function indexBy(records, getKey) {
  return new Map(records.map((record) => [getKey(record), record]));
}

const recordPair = (record) => pairKey(record.resume, record.job_posting);

/**
 * Joins the lists returned by getUserRecords() into flows, newest first.
 * A resume or job posting without any pair becomes a flow with only that half.
 */
export function buildFlows({
  resumes = [],
  jobPostings = [],
  matches = [],
  assessments = [],
  passports = [],
  selfAssessments = [],
}) {
  const resumeById = indexBy(resumes, (resume) => resume.id);
  const jobById = indexBy(jobPostings, (job) => job.id);
  const matchByPair = indexBy(matches, recordPair);
  const assessmentByPair = indexBy(assessments, recordPair);
  const passportByPair = indexBy(passports, recordPair);
  const selfAssessmentByPair = indexBy(selfAssessments, recordPair);

  const pairs = new Map();
  for (const record of [...selfAssessments, ...matches, ...assessments, ...passports]) {
    pairs.set(recordPair(record), [record.resume, record.job_posting]);
  }
  const pairedResumes = new Set([...pairs.values()].map(([resumeId]) => resumeId));
  const pairedJobs = new Set([...pairs.values()].map(([, jobId]) => jobId));
  for (const { id } of resumes) {
    if (!pairedResumes.has(id)) pairs.set(pairKey(id, null), [id, null]);
  }
  for (const { id } of jobPostings) {
    if (!pairedJobs.has(id)) pairs.set(pairKey(null, id), [null, id]);
  }

  return [...pairs]
    .map(([key, [resumeId, jobId]]) => {
      const resume = resumeById.get(resumeId) ?? null;
      const job = jobById.get(jobId) ?? null;
      const match = matchByPair.get(key) ?? null;
      const assessment = assessmentByPair.get(key) ?? null;
      const result = assessment?.result ?? null;
      const passport = passportByPair.get(key) ?? null;
      const track = passport?.study_track ?? null;

      return {
        key,
        resumeId: resumeId ?? NO_PAIR,
        jobId: jobId ?? NO_PAIR,
        resume,
        job,
        match,
        assessment,
        result,
        passport,
        track,
        selfAssessment: selfAssessmentByPair.get(key) ?? null,
        submittedAt: [resume?.created_at, job?.created_at].filter(Boolean).sort().at(-1) ?? null,
        steps: {
          resume: stepState(resume?.normalization),
          job: stepState(job?.normalization),
          match: stepState(match),
          assessment: stepState(assessment),
          result: stepState(result),
          passport: stepState(passport),
          track: stepState(track),
        },
      };
    })
    .sort((a, b) => (b.submittedAt ?? "").localeCompare(a.submittedAt ?? ""));
}

/** The flow of the pair in the URL, or undefined. Either id may be NO_PAIR. */
export function findFlow(flows, resumeId, jobId) {
  return flows.find((flow) => flow.resumeId === resumeId && flow.jobId === jobId);
}

/** Combined state of several steps: any failure wins, then anything missing. */
export function combinedStatus(flow, stepKeys) {
  const statuses = stepKeys.map((key) => flow.steps[key].status);
  if (statuses.includes("failed")) return "failed";
  return statuses.every((status) => status === "done") ? "done" : "pending";
}

/** Stages of the funnel. `field` is the matching total in GET /users/. */
export const FUNNEL_STAGES = [
  { key: "cadastro", label: "Cadastro" },
  { key: "envio", label: "Currículos enviados", field: "submissions_count" },
  { key: "matching", label: "Matching", field: "matches_count" },
  { key: "simulado", label: "Simulado gerado", field: "assessments_count" },
  { key: "respostas", label: "Simulado corrigido", field: "graded_assessments_count" },
  { key: "passaporte", label: "Passaporte", field: "passports_count" },
  { key: "trilha", label: "Trilha", field: "study_tracks_count" },
];

const reached = (user, stage) => !stage.field || user[stage.field] > 0;

/** The most advanced stage the user completed at least once. */
export function furthestStage(user) {
  return FUNNEL_STAGES.findLast((stage) => reached(user, stage));
}

/** How many users reached each stage. */
export function buildFunnel(users) {
  return FUNNEL_STAGES.map((stage) => ({
    ...stage,
    count: users.filter((user) => reached(user, stage)).length,
  }));
}
