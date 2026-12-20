import { useState } from "react";
import { Link } from "react-router-dom";
import AuthFlowLayout from "../components/auth/AuthFlowLayout";
import useRetryAfter from "../hooks/useRetryAfter";
import { requestPasswordReset } from "../services/api";
import {
  extractErrorMessage,
  extractFieldErrors,
  isServiceUnavailable,
  SERVICE_UNAVAILABLE,
  TOO_MANY_ATTEMPTS,
} from "../utils/errors";

const ACCEPTED_MESSAGE =
  "Se o endereço informado estiver associado a uma conta, você receberá um link para redefinir sua senha.";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [pending, setPending] = useState(false);
  const [retryable, setRetryable] = useState(false);
  const { secondsRemaining, startRetryAfter } = useRetryAfter();

  const handleSubmit = async (event) => {
    event.preventDefault();
    setEmailError("");
    setError("");
    setSuccess("");
    setRetryable(false);

    if (!email) {
      setEmailError("Digite seu e-mail.");
      return;
    }

    setPending(true);
    try {
      await requestPasswordReset(email);
      setSuccess(ACCEPTED_MESSAGE);
    } catch (requestError) {
      const fieldError = extractFieldErrors(requestError, "email")[0];
      if (fieldError) setEmailError(fieldError);
      else if (requestError.response?.status === 429) {
        startRetryAfter(requestError);
        setError(TOO_MANY_ATTEMPTS);
      } else if (isServiceUnavailable(requestError)) {
        setError(SERVICE_UNAVAILABLE);
        setRetryable(true);
      } else {
        setError(
          extractErrorMessage(requestError) ||
            "Não foi possível solicitar um link agora. Tente novamente.",
        );
      }
    } finally {
      setPending(false);
    }
  };

  return (
    <AuthFlowLayout
      title="Redefinir senha"
      intro="Informe o e-mail da sua conta para solicitar um link de redefinição."
    >
      <form className="auth-flow__form" onSubmit={handleSubmit} noValidate>
        <div className="auth-flow__field">
          <label htmlFor="forgot-email">E-mail</label>
          <input
            id="forgot-email"
            type="email"
            autoComplete="email"
            value={email}
            aria-invalid={Boolean(emailError)}
            onChange={(event) => setEmail(event.target.value)}
          />
          {emailError && <p className="auth-flow__error">{emailError}</p>}
        </div>
        {success && (
          <p className="auth-flow__success" role="status">
            <strong>Confira seu e-mail</strong><br />
            {success}
          </p>
        )}
        {error && <p className="auth-flow__error" role="alert">{error}</p>}
        {secondsRemaining > 0 && (
          <p className="auth-flow__hint">Tente novamente em {secondsRemaining}s.</p>
        )}
        <button
          className="auth-flow__button"
          disabled={pending || secondsRemaining > 0}
        >
          {pending ? "Enviando…" : retryable ? "Tentar novamente" : "Enviar link"}
        </button>
      </form>
      <div className="auth-flow__links"><Link to="/login">Voltar para entrar</Link></div>
    </AuthFlowLayout>
  );
}
