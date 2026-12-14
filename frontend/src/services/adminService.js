import { apiClient } from "./api";

// Admin-only endpoints (the backend checks is_staff on every call).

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
