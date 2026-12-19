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

/** Summary of every prompt (name, variables, active version), without the texts. */
export const getPromptCatalog = () => {
  return apiClient.get("/prompts/catalog/");
};

/** Every version of one prompt, newest first. @param {string} key */
export const getPromptVersions = (key) => {
  return apiClient.get("/prompts/", { params: { prompt_description: key } });
};

/**
 * Publishes `text` as the new active version of `key`. The backend keeps the
 * old versions and refuses a text that drops a variable the code fills in.
 * @param {string} key
 * @param {string} text
 */
export const publishPrompt = (key, text) => {
  return apiClient.post("/prompts/create/", {
    prompt_description: key,
    prompt_detail: text,
    is_active: true,
  });
};
