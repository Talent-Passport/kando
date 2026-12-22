import { apiClient } from "./api";

// Admin-only endpoints (the backend checks is_staff on every call).

/** Every account with its totals per step, newest first. */
export const getUsers = () => {
  return apiClient.get("/users/");
};

/**
 * Everything one user has in each step of the process, read from the same
 * list endpoints the site uses plus `user_id`. GET only: nothing here
 * generates a passport or calls the AI.
 * @param {string} userId
 */
export const getUserRecords = async (userId) => {
  const list = async (path) =>
    (await apiClient.get(path, { params: { user_id: userId } })).data || [];
  const [resumes, jobPostings, matches, assessments, passports, selfAssessments] =
    await Promise.all([
      list("/resumes/"),
      list("/job-postings/"),
      list("/matching/"),
      list("/assessments/"),
      list("/passports/"),
      list("/passports/waiting-readiness/"),
    ]);
  return { resumes, jobPostings, matches, assessments, passports, selfAssessments };
};

/** Lists analysis entries for the admin panel. */
export const getAnalyses = () => {
  return apiClient.get("/analyses/");
};

/** Adds an analysis entry. */
export const createAnalysis = (analysis) => {
  return apiClient.post("/analyses/", analysis);
};

/** Updates an existing analysis entry. */
export const updateAnalysis = (id, analysis) => {
  return apiClient.patch(`/analyses/${id}/`, analysis);
};

/** Summary of every prompt (name, variables, active version), without the texts. */
export const getPromptCatalog = () => {
  return apiClient.get("/prompts/catalog/");
};

/** Every version of one prompt, newest first. @param {string} key */
export const getPromptVersions = (key) => {
  return apiClient.get("/prompts/", { params: { prompt_description: key } });
};

/**
 * Publishes a new active version of `key`. The backend keeps the old versions
 * and refuses a text that drops a variable the code fills in.
 * @param {string} key
 * @param {{ text: string, reasoningEffort: string }} version `reasoningEffort`
 *   is a value of REASONING_LEVELS; empty means the model's default.
 */
export const publishPrompt = (key, { text, reasoningEffort }) => {
  return apiClient.post("/prompts/create/", {
    prompt_description: key,
    prompt_detail: text,
    reasoning_effort: reasoningEffort,
    is_active: true,
  });
};

/**
 * Every bug report, newest first. Needs staff plus the "view bug report"
 * permission; anyone else gets a 403.
 */
export const getBugReports = () => {
  return apiClient.get("/bug-reports/list/");
};

/**
 * `{ url }`: a link to the report's private image, valid for 5 minutes.
 * @param {string} reportId
 */
export const getBugReportScreenshot = (reportId) => {
  return apiClient.get(`/bug-reports/${reportId}/screenshot/`);
};
