import { resetUploadTracker } from "./uploadTracker";

/**
 * Completes every successful sign-in in one place. Google credentials and
 * refresh tokens intentionally stay out of browser storage.
 */
export function completeSignIn(response, navigate) {
  const { access, user_id: userId } = response?.data ?? {};

  if (!access || !userId) {
    throw new Error("Resposta de autenticação inválida.");
  }

  resetUploadTracker();
  localStorage.setItem("token", access);
  localStorage.setItem("user_id", userId);
  navigate("/upload");
}
