/**
 * Surfaces DRF's actual validation/error message (e.g. "Credenciais
 * inválidas.", "user with this email already exists.") instead of the
 * generic axios "Request failed with status code NNN" text.
 * @param {*} error - an Axios error (reads `error.response.data`)
 * @returns {string|null} the first usable error message found, or null if
 *   the error has no DRF-shaped response body
 */
export function extractErrorMessage(error) {
  const data = error.response?.data;
  if (!data) return null;
  if (typeof data.detail === "string") return data.detail;
  const firstValue = Object.values(data)[0];
  if (Array.isArray(firstValue)) return firstValue[0];
  return typeof firstValue === "string" ? firstValue : null;
}

/** Returns all messages DRF attached to a particular field. */
export function extractFieldErrors(error, field) {
  const value = error.response?.data?.[field];
  if (Array.isArray(value)) return value.filter((item) => typeof item === "string");
  return typeof value === "string" ? [value] : [];
}

export const TOO_MANY_ATTEMPTS =
  "Muitas tentativas em pouco tempo. Aguarde um pouco e tente novamente.";

export const SERVICE_UNAVAILABLE =
  "Serviço indisponível no momento. Verifique sua conexão e tente novamente.";

/**
 * True when the request got no answer (network failure) or the server
 * reported a temporary outage, so repeating the same request may succeed.
 * @param {*} error - an Axios error
 */
export function isServiceUnavailable(error) {
  const status = error.response?.status;
  return !error.response || status === 502 || status === 503 || status === 504;
}
